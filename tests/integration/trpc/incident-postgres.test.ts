import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { expect, it } from "vitest";
import type { Db } from "@/server/db";
import { auditLog, authUser, incident, membership, workflowTransition } from "@/server/db/schema";
import type { TRPCContext } from "@/server/trpc/context";
import { incidentRouter } from "@/server/trpc/routers/incident";

it.runIf(process.env.INCIDENT_POSTGRES_TEST === "1")("commits only the reviewed incident transition and close basis", async () => {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);
  try {
    const [reviewer] = await db.select({ id: authUser.id, org: membership.organizationId })
      .from(authUser).innerJoin(membership, eq(membership.userId, authUser.id))
      .where(eq(authUser.email, process.env.CI_E2E_USER_EMAIL!)).limit(1);
    if (!reviewer) throw new Error("Seed the CI reviewer before running the incident test.");
    const caller = (conn: Db) => incidentRouter.createCaller({
      db: conn, ip: "127.0.0.1",
      session: { user: { id: reviewer.id } } as NonNullable<TRPCContext["session"]>,
    });
    const other = caller(db as unknown as Db);
    for (const competingChange of ["close", "clear root cause"]) {
      const [row] = await db.insert(incident).values({ organizationId: reviewer.org, status: "investigating",
        title: "Concurrent review", description: "Incident closure fixture", rootCauseSummary: "Validated closure fixture description.",
      }).returning();
      if (!row) throw new Error("Missing incident fixture.");
      const scope = { organizationId: reviewer.org, incidentId: row.id };
      const close = { ...scope, status: "closed" as const, closureJustification: "First reviewer authorizes closure." };
      // Commit a second writer after status and evidence were read, before the first write.
      const observed = caller({
        select: db.select.bind(db),
        transaction: async (...args: Parameters<typeof db.transaction>) => {
          if (competingChange === "close") await other.updateStatus(close);
          else await other.update({ ...scope, rootCauseSummary: null });
          return db.transaction(...args);
        },
      } as unknown as Db);
      await expect(observed.updateStatus(close)).rejects.toMatchObject({ code: "CONFLICT" });
      const [saved] = await db.select().from(incident).where(eq(incident.id, row.id));
      expect(saved?.status).toBe(competingChange === "close" ? "closed" : "investigating");
      const transitions = await db.select().from(workflowTransition).where(eq(workflowTransition.entityId, row.id));
      expect(transitions.length).toBe(competingChange === "close" ? 1 : 0);
      const history = await db.select().from(auditLog).where(eq(auditLog.entityId, row.id));
      expect(history.map(entry => entry.action)).toEqual([competingChange === "close" ? "incident.update_status" : "incident.update"]);
    }

    const [fresh] = await db.insert(incident).values({ organizationId: reviewer.org, status: "investigating",
      title: "Unrelated edit", description: "Independent metadata test", rootCauseSummary: "Earlier cause recorded by investigator.",
    }).returning();
    if (!fresh) throw new Error("Missing incident fixture.");
    const scope = { organizationId: reviewer.org, incidentId: fresh.id };
    const checkedCause = "The closing reviewer recorded this more detailed cause.";
    const staleEditor = caller({
      select: db.select.bind(db),
      transaction: async (...args: Parameters<typeof db.transaction>) => {
        await other.update({ ...scope, rootCauseSummary: checkedCause, legalHold: true });
        await other.updateStatus({ ...scope, status: "closed", closureJustification: "Closure reviewed with the corrected cause." });
        return db.transaction(...args);
      },
    } as unknown as Db);
    const updated = await staleEditor.update({ ...scope, title: "Retitled by investigator" });
    expect(updated).toMatchObject({ status: "closed", title: "Retitled by investigator", rootCauseSummary: checkedCause, legalHold: true });
  } finally {
    await pool.end();
  }
});
