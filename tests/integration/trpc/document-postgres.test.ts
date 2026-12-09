import { setTimeout as delay } from "node:timers/promises";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { expect, it } from "vitest";
import type { Db } from "@/server/db";
import { auditLog, authUser, controlledDocument, membership } from "@/server/db/schema";
import type { TRPCContext } from "@/server/trpc/context";
import { documentRouter } from "@/server/trpc/routers/document";

it.runIf(process.env.DOCUMENT_POSTGRES_TEST === "1")("preserves independent metadata edits and rejects a concurrent retirement", async () => {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);
  const editor = await pool.connect();
  try {
    const [reviewer] = await db.select({ id: authUser.id, org: membership.organizationId })
      .from(authUser).innerJoin(membership, eq(membership.userId, authUser.id))
      .where(eq(authUser.email, process.env.CI_E2E_USER_EMAIL!)).limit(1);
    if (!reviewer) throw new Error("Seed the CI reviewer before running the document test.");
    const [doc] = await db.insert(controlledDocument).values({
      organizationId: reviewer.org, title: "Original title", documentNumber: crypto.randomUUID(),
    }).returning({ id: controlledDocument.id });
    if (!doc) throw new Error("Could not insert the document fixture.");
    const caller = documentRouter.createCaller({
      db: db as unknown as Db, ip: "127.0.0.1",
      session: { user: { id: reviewer.id } } as NonNullable<TRPCContext["session"]>,
    });
    const scope = { organizationId: reviewer.org, documentId: doc.id };

    // A separate transaction holds the row until the real router update is waiting.
    async function race(change: string, value: string, title: string) {
      await editor.query("BEGIN");
      try {
        await editor.query(change, [value, scope.documentId]);
        const attempt = Promise.allSettled([caller.updateMetadata({ ...scope, title })]);
        const deadline = Date.now() + 3000;
        while (true) {
          await editor.query("SELECT pg_stat_clear_snapshot()");
          const { rows } = await editor.query(`
            SELECT EXISTS (SELECT 1 FROM pg_stat_activity
              WHERE pg_backend_pid() = ANY(pg_blocking_pids(pid))) AS waiting`);
          if (rows[0].waiting) break;
          expect(Date.now(), "metadata update must wait for the other writer").toBeLessThan(deadline);
          await delay(20);
        }
        await editor.query("COMMIT");
        return (await attempt)[0];
      } catch (error) {
        await editor.query("ROLLBACK");
        throw error;
      }
    }

    const revised = await race('UPDATE controlled_document SET revision = $1 WHERE id = $2',
      "2.0", "Updated title");
    expect(revised).toMatchObject({ status: "fulfilled", value: { title: "Updated title", revision: "2.0" } });
    const retired = await race('UPDATE controlled_document SET status = $1 WHERE id = $2',
      "obsolete", "Retired edit");
    expect(retired).toMatchObject({ status: "rejected", reason: { code: "BAD_REQUEST" } });
    await db.update(controlledDocument).set({ status: "obsolete_retained" }).where(eq(controlledDocument.id, doc.id));
    await expect(caller.updateMetadata({ ...scope, revision: "3.0" })).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const [row] = await db.select().from(controlledDocument).where(eq(controlledDocument.id, doc.id));
    expect(row).toMatchObject({ title: "Updated title", revision: "2.0", status: "obsolete_retained" });
    const events = await db.select().from(auditLog).where(eq(auditLog.entityId, doc.id));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ action: "document.update_metadata", actorUserId: reviewer.id });
  } finally {
    editor.release();
    await pool.end();
  }
});
