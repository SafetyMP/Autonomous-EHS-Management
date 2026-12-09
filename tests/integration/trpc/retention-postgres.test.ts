import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { expect, it } from "vitest";
import type { Db } from "@/server/db";
import { auditLog, authUser, dataRetentionPolicy, incident, membership, organization, safetyObservation } from "@/server/db/schema";
import type { TRPCContext } from "@/server/trpc/context";
import { observationRouter } from "@/server/trpc/routers/observation";
import { runDataRetentionCron } from "@/server/services/dataRetention";

it.runIf(process.env.RETENTION_POSTGRES_TEST === "1")("honors new holds, extensions and policy changes between selection and retention", async () => {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);
  const org = crypto.randomUUID();
  const other = crypto.randomUUID();
  try {
    await db.insert(organization).values([{ id: org, name: "Retention test" }, { id: other, name: "Changed policy test" }]);
    await db.insert(dataRetentionPolicy).values([org, other].map(organizationId => ({
      organizationId, jurisdiction: "fixture", recordClass: "incident_general" as const, minimumYears: 1, action: "delete" as const,
    })));
    const ids = { held: crypto.randomUUID(), extended: crypto.randomUUID(), processed: crypto.randomUUID(),
      remove: crypto.randomUUID(), reclassified: crypto.randomUUID() };
    const past = new Date("2000-01-01T00:00:00Z");
    const future = new Date("2200-01-01T00:00:00Z");
    await db.insert(incident).values(Object.entries(ids).map(([title, id]) => ({
      id, organizationId: id === ids.reclassified ? other : org, title, description: "Original content", retainUntil: past,
    })));
    let changed = false;
    const concurrent = {
      select: db.select.bind(db), insert: db.insert.bind(db),
      transaction: async (...args: Parameters<typeof db.transaction>) => {
        // Candidate IDs are selected. Commit independent changes before the scheduler takes a row lock.
        if (!changed) {
          changed = true;
          await db.transaction(async tx => {
            await tx.update(incident).set({ legalHold: true }).where(eq(incident.id, ids.held));
            await tx.update(incident).set({ retainUntil: future }).where(eq(incident.id, ids.extended));
            await tx.update(incident).set({ anonymizedAt: past }).where(eq(incident.id, ids.processed));
            await tx.update(dataRetentionPolicy).set({ action: "anonymize" }).where(eq(dataRetentionPolicy.organizationId, other));
          });
        }
        return db.transaction(...args);
      },
    } as unknown as Db;
    await runDataRetentionCron(concurrent);
    expect(changed).toBe(true);
    const records = await db.select().from(incident).where(inArray(incident.id, Object.values(ids)));
    const byId = new Map(records.map(row => [row.id, row]));
    expect(byId.get(ids.held)).toMatchObject({ legalHold: true, description: "Original content", anonymizedAt: null });
    expect(byId.get(ids.extended)).toMatchObject({ retainUntil: future, description: "Original content", anonymizedAt: null });
    expect(byId.get(ids.processed)).toMatchObject({ anonymizedAt: past });
    expect(byId.has(ids.remove)).toBe(false);
    expect(byId.get(ids.reclassified)?.anonymizedAt).toBeInstanceOf(Date);
    const events = await db.select().from(auditLog).where(inArray(auditLog.entityId, Object.values(ids)));
    expect(events.map(e => [e.entityId, e.action]).sort()).toEqual([
      [ids.remove, "data_lifecycle.delete_incident"], [ids.reclassified, "data_lifecycle.anonymize_incident"],
    ].sort());
  } finally {
    await db.delete(organization).where(inArray(organization.id, [org, other]));
    await pool.end();
  }
});

it.runIf(process.env.RETENTION_POSTGRES_TEST === "1")("an unrelated observation edit preserves newly committed retention instructions", async () => {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);
  const id = crypto.randomUUID();
  try {
    const [user] = await db.select({ id: authUser.id, org: membership.organizationId }).from(authUser)
      .innerJoin(membership, eq(membership.userId, authUser.id)).where(eq(authUser.email, process.env.CI_E2E_USER_EMAIL!)).limit(1);
    if (!user) throw new Error("Seed the CI reviewer before running the retention editor check.");
    await db.insert(safetyObservation).values({ id, organizationId: user.org, reporterUserId: user.id, summary: "Synthetic observation" });
    const caller = (conn: Db) => observationRouter.createCaller({ db: conn, ip: "127.0.0.1",
      session: { user: { id: user.id } } as NonNullable<TRPCContext["session"]> });
    const scope = { organizationId: user.org, observationId: id };
    const future = new Date("2200-01-01T00:00:00Z");
    const editor = caller({
      select: db.select.bind(db),
      transaction: async (...args: Parameters<typeof db.transaction>) => {
        await caller(db as unknown as Db).update({ ...scope, legalHold: true, retainUntil: future });
        return db.transaction(...args);
      },
    } as unknown as Db);
    const saved = await editor.update({ ...scope, summary: "Reviewer corrected the summary" });
    expect(saved).toMatchObject({ legalHold: true, retainUntil: future, summary: "Reviewer corrected the summary" });
  } finally {
    await db.delete(safetyObservation).where(eq(safetyObservation.id, id));
    await pool.end();
  }
});
