import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { expect, it } from "vitest";
import type { Db } from "@/server/db";
import { approvalRequest, approvalStep, auditLog, authUser, correctiveAction, membership, workflowTransition } from "@/server/db/schema";
import type { TRPCContext } from "@/server/trpc/context";
import { approvalRouter } from "@/server/trpc/routers/approval";
import { capaRouter } from "@/server/trpc/routers/capa";

async function seededReviewer(db: ReturnType<typeof drizzle>) {
  const [reviewer] = await db.select({ id: authUser.id, org: membership.organizationId })
    .from(authUser).innerJoin(membership, eq(membership.userId, authUser.id))
    .where(eq(authUser.email, process.env.CI_E2E_USER_EMAIL!)).limit(1);
  if (!reviewer) throw new Error("Seed the CI reviewer before running the CAPA PostgreSQL check.");
  return reviewer;
}

// Enabled only in the disposable, migrated and seeded database job.
it.runIf(process.env.CAPA_POSTGRES_TEST === "1")("only one verification of the same completed CAPA commits", async () => {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);
  try {
    const reviewer = await seededReviewer(db);
    const [capa] = await db.insert(correctiveAction).values({
      organizationId: reviewer.org, status: "completed", title: "Concurrent review fixture",
    }).returning({ id: correctiveAction.id });
    if (!capa) throw new Error("Could not insert the CAPA fixture.");

    // Pause at transaction entry. Both procedures have authorized the caller,
    // observed 'completed', and checked their notes before either UPDATE runs.
    let release!: () => void;
    const bothObserved = new Promise<void>((resolve) => { release = resolve; });
    let arrivals = 0;
    const synchronized = {
      select: db.select.bind(db),
      transaction: async (...args: Parameters<typeof db.transaction>) => {
        if (++arrivals === 2) release();
        await bothObserved;
        return db.transaction(...args);
      },
    } as unknown as Db;
    const caller = capaRouter.createCaller({
      db: synchronized,
      ip: "127.0.0.1",
      session: { user: { id: reviewer.id } } as NonNullable<TRPCContext["session"]>,
    });
    const notes = ["First shift verification fixture.", "Second shift verification fixture."];
    const replies = await Promise.allSettled(notes.map((verificationNotes) =>
      caller.updateStatus({
        organizationId: reviewer.org, correctiveActionId: capa.id, status: "verified", verificationNotes,
      }).finally(release),
    ));
    expect(arrivals).toBe(2);
    expect(replies.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const winner = replies.findIndex((result) => result.status === "fulfilled");
    expect(replies[1 - winner]).toMatchObject({ status: "rejected", reason: { code: "CONFLICT" } });

    const [row] = await db.select().from(correctiveAction).where(eq(correctiveAction.id, capa.id));
    expect(row).toMatchObject({
      status: "verified", verificationNotes: notes[winner], verificationPerformedByUserId: reviewer.id,
    });
    const history = await db.select().from(workflowTransition).where(eq(workflowTransition.entityId, capa.id));
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ fromStatus: "completed", toStatus: "verified", actorUserId: reviewer.id });
    const audit = await db.select().from(auditLog).where(eq(auditLog.entityId, capa.id));
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ action: "capa.update_status", actorUserId: reviewer.id });
  } finally {
    await pool.end();
  }
});

it.runIf(process.env.CAPA_POSTGRES_TEST === "1")("planning holds the plan approval through commit", async () => {
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    // Turn a blocked row lock into an observable PostgreSQL error in this test.
    options: "-c lock_timeout=500ms",
  });
  const db = drizzle(pool);
  try {
    const reviewer = await seededReviewer(db);
    const [capa] = await db.insert(correctiveAction).values({
      organizationId: reviewer.org, status: "pending_approval", title: "Concurrent plan fixture",
    }).returning({ id: correctiveAction.id });
    if (!capa) throw new Error("Could not insert the CAPA fixture.");
    const [approval] = await db.insert(approvalRequest).values({
      organizationId: reviewer.org, entityType: "capa", entityId: capa.id,
      status: "approved", createdByUserId: reviewer.id,
    }).returning({ id: approvalRequest.id });
    if (!approval) throw new Error("Could not insert the plan approval.");
    const observed = {
      select: db.select.bind(db),
      transaction: (apply: Parameters<typeof db.transaction>[0]) => db.transaction(async (tx) => {
        const result = await apply(tx);
        // The router has finished its writes. A second connection still cannot
        // invalidate the approval before this transaction's COMMIT.
        await expect(db.update(approvalRequest).set({ status: "rejected" })
          .where(eq(approvalRequest.id, approval.id))).rejects.toMatchObject({ cause: { code: "55P03" } });
        return result;
      }),
    } as unknown as Db;
    const caller = capaRouter.createCaller({
      db: observed, ip: "127.0.0.1",
      session: { user: { id: reviewer.id } } as NonNullable<TRPCContext["session"]>,
    });
    const plan = () => caller.updateStatus({
      organizationId: reviewer.org, correctiveActionId: capa.id, status: "planned",
    });

    await db.transaction(async (decision) => {
      await decision.update(approvalRequest).set({ status: "rejected" }).where(eq(approvalRequest.id, approval.id));
      // An unlocked SELECT sees the old approved version and could incorrectly advance the CAPA.
      await expect(plan()).rejects.toMatchObject({ cause: { cause: { code: "55P03" } } });
    });
    await expect(plan()).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const [row] = await db.select().from(correctiveAction).where(eq(correctiveAction.id, capa.id));
    expect(row?.status).toBe("pending_approval");
    expect(await db.select().from(workflowTransition).where(eq(workflowTransition.entityId, capa.id))).toHaveLength(0);
    expect(await db.select().from(auditLog).where(eq(auditLog.entityId, capa.id))).toHaveLength(0);

    await db.update(approvalRequest).set({ status: "approved" }).where(eq(approvalRequest.id, approval.id));
    await expect(plan()).resolves.toMatchObject({ status: "planned" });
  } finally {
    await pool.end();
  }
});

it.runIf(process.env.CAPA_POSTGRES_TEST === "1")("competing final votes persist exactly one decision and audit event", async () => {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);
  try {
    const reviewer = await seededReviewer(db);
    const [capa] = await db.insert(correctiveAction).values({
      organizationId: reviewer.org, status: "pending_approval", title: "Conflicting decision fixture",
    }).returning({ id: correctiveAction.id });
    if (!capa) throw new Error("Could not insert the CAPA fixture.");
    const [request] = await db.insert(approvalRequest).values({
      organizationId: reviewer.org, entityType: "capa", entityId: capa.id, createdByUserId: reviewer.id,
    }).returning({ id: approvalRequest.id });
    if (!request) throw new Error("Could not insert the approval request.");
    await db.insert(approvalStep).values({ requestId: request.id, approverUserId: reviewer.id, stepOrder: 1 });

    let arrivals = 0;
    let release!: () => void;
    const bothEntered = new Promise<void>((resolve) => { release = resolve; });
    const synchronized = {
      select: db.select.bind(db),
      transaction: async (...args: Parameters<typeof db.transaction>) => {
        if (++arrivals === 2) release();
        await bothEntered;
        return db.transaction(...args);
      },
    } as unknown as Db;
    const caller = approvalRouter.createCaller({
      db: synchronized, ip: "127.0.0.1",
      session: { user: { id: reviewer.id } } as NonNullable<TRPCContext["session"]>,
    });
    const votes = ["approved", "rejected"] as const;
    const replies = await Promise.allSettled(votes.map((decision) => caller.decideRequest({
      organizationId: reviewer.org, requestId: request.id, decision,
    }).finally(release)));
    expect(arrivals).toBe(2);
    expect(replies.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const winner = replies.findIndex((r) => r.status === "fulfilled");
    expect(replies[winner]).toMatchObject({ value: { status: votes[winner] } });
    expect(replies[1 - winner]).toMatchObject({ status: "rejected", reason: { code: "BAD_REQUEST" } });
    const [stored] = await db.select().from(approvalRequest).where(eq(approvalRequest.id, request.id));
    const [step] = await db.select().from(approvalStep).where(eq(approvalStep.requestId, request.id));
    expect(stored?.status).toBe(votes[winner]);
    expect(step?.status).toBe(votes[winner]);
    const events = await db.select().from(auditLog).where(eq(auditLog.entityId, request.id));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ actorUserId: reviewer.id, action: winner === 0 ? "approval.complete" : "approval.reject" });
  } finally {
    await pool.end();
  }
});
