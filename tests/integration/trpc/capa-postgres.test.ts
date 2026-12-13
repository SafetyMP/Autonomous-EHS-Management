import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { expect, it } from "vitest";
import type { Db } from "@/server/db";
import { approvalRequest, approvalStep, auditLog, authUser, correctiveAction, environmentalRegulatoryPermit, membership, workflowTransition, workPermit } from "@/server/db/schema";
import type { TRPCContext } from "@/server/trpc/context";
import { approvalRouter } from "@/server/trpc/routers/approval";
import { capaRouter } from "@/server/trpc/routers/capa";
import { environmentalRegulatoryPermitRouter } from "@/server/trpc/routers/environmentalRegulatoryPermit";
import { permitRouter } from "@/server/trpc/routers/permit";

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

it.runIf(process.env.CAPA_POSTGRES_TEST === "1").each(["work_permit", "environmental_regulatory_permit"] as const)(
  "a stale %s withdrawal cannot supersede the final approval", async (entityType) => {
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    const db = drizzle(pool);
    try {
      const reviewer = await seededReviewer(db);
      const [permit] = entityType === "work_permit"
        ? await db.insert(workPermit).values({
            organizationId: reviewer.org, requesterUserId: reviewer.id, status: "pending_approval",
            title: "Concurrent work permit", workSummary: "Synthetic approval fixture",
            validFrom: new Date(), validTo: new Date(Date.now() + 3_600_000),
          }).returning({ id: workPermit.id })
        : await db.insert(environmentalRegulatoryPermit).values({
            organizationId: reviewer.org, status: "pending_approval", title: "Concurrent environmental permit",
            permitIdentifier: "synthetic-approval-fixture",
          }).returning({ id: environmentalRegulatoryPermit.id });
      if (!permit) throw new Error("Could not insert the permit.");
      const [request] = await db.insert(approvalRequest).values({
        entityType, entityId: permit.id, organizationId: reviewer.org, createdByUserId: reviewer.id,
      }).returning({ id: approvalRequest.id });
      if (!request) throw new Error("Could not insert the approval request.");
      await db.insert(approvalStep).values({ requestId: request.id, approverUserId: reviewer.id, stepOrder: 1 });

      const ctx = {
        db: db as unknown as Db, ip: "127.0.0.1",
        session: { user: { id: reviewer.id } } as NonNullable<TRPCContext["session"]>,
      };
      // Interleave at transaction entry, after the withdrawal read a pending
      // permit. Complete the actual approval before letting the stale write run.
      const withdrawalCtx = { ...ctx, db: {
        select: db.select.bind(db),
        transaction: async (...args: Parameters<typeof db.transaction>) => {
          await approvalRouter.createCaller(ctx).decideRequest({
            organizationId: reviewer.org, requestId: request.id, decision: "approved",
          });
          return db.transaction(...args);
        },
      } as unknown as Db };
      const input = { organizationId: reviewer.org, permitId: permit.id };
      const withdrawal = entityType === "work_permit"
        ? permitRouter.createCaller(withdrawalCtx).updateStatus({ ...input, toStatus: "cancelled" })
        : environmentalRegulatoryPermitRouter.createCaller(withdrawalCtx).withdrawSubmission(input);
      await expect(withdrawal).rejects.toMatchObject({ code: "CONFLICT" });
      const [stored] = entityType === "work_permit"
        ? await db.select({ status: workPermit.status }).from(workPermit).where(eq(workPermit.id, permit.id))
        : await db.select({ status: environmentalRegulatoryPermit.status }).from(environmentalRegulatoryPermit)
            .where(eq(environmentalRegulatoryPermit.id, permit.id));
      expect(stored?.status).toBe("active");
      const history = await db.select().from(auditLog).where(eq(auditLog.entityId, permit.id));
      expect(history).toHaveLength(0);
    } finally {
      await pool.end();
    }
  },
);

it.runIf(process.env.CAPA_POSTGRES_TEST === "1")("shift history survives revision, conflicts and human follow-up without changing the CAPA", async () => {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);
  try {
    const { id, org } = await seededReviewer(db);
    const [admin] = await db.select().from(membership).where(eq(membership.userId, id)).limit(1);
    if (!admin) throw new Error("Missing seeded membership");
    const observerId = crypto.randomUUID();
    await db.insert(authUser).values({ id: observerId, email: observerId + "@ci.local", name: "Synthetic observer" });
    await db.insert(membership).values({ userId: observerId, organizationId: org, roleId: admin.roleId });
    const [action] = await db.insert(correctiveAction).values({
      organizationId: org, status: "completed", title: "Revision fixture",
    }).returning({ id: correctiveAction.id });
    if (!action) throw new Error("Missing completed action");
    const caller = (userId: string) => capaRouter.createCaller({
      db: db as unknown as Db, ip: "127.0.0.1",
      session: { user: { id: userId } } as NonNullable<TRPCContext["session"]>,
    });
    const reviewer = caller(id);
    const observer = caller(observerId);
    const packet = { organizationId: org, correctiveActionId: action.id };
    const first = { ...packet, expectedVersion: 0, entry: { kind: "scope", condition: "Original condition" } } as const;
    await expect(caller("not-a-member").recordShift(first)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(reviewer.shiftHistory({ ...packet, organizationId: crypto.randomUUID() })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const writes = await Promise.allSettled([reviewer.recordShift(first), reviewer.recordShift(first)]);
    expect(writes.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    expect(writes.find((item) => item.status === "rejected")).toMatchObject({ reason: { code: "CONFLICT" } });

    const observation = {
      kind: "observe", shift: "Day", reference: "D1", note: "Day observer note", result: "supports",
    } as const;
    await expect(reviewer.recordShift({ ...packet, expectedVersion: 1, entry: observation }))
      .rejects.toMatchObject({ code: "BAD_REQUEST" });
    await observer.recordShift({ ...packet, expectedVersion: 1, entry: observation });
    await observer.recordShift({ ...packet, expectedVersion: 2, entry: { ...observation, reference: "N1", shift: "Night" } });
    const sign = { ...packet, expectedVersion: 3, entry: { kind: "review", note: "Both observations reviewed." } } as const;
    await expect(observer.recordShift(sign)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await reviewer.recordShift(sign);
    expect((await observer.shiftHistory(packet)).state.reviewed).toBe(true);
    await observer.recordShift({ ...packet, expectedVersion: 4, entry: {
      ...observation, reference: "C1", result: "concern", note: "Contrary observation received",
    } });
    expect((await reviewer.shiftHistory(packet)).state.reviewed).toBe(false);
    const verify = { ...packet, status: "verified", verificationNotes: "Separate field follow-up documented." } as const;
    // A late concern arrived while the reviewer was drafting the note.
    await expect(reviewer.updateStatus({ ...verify, expectedShiftVersion: 4 })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(reviewer.updateStatus(verify)).rejects.toMatchObject({ code: "CONFLICT" });
    await reviewer.recordShift({ ...packet, expectedVersion: 5, entry: { kind: "scope", condition: "Changed condition" } });
    await expect(observer.recordShift({ ...packet, expectedVersion: 5, entry: { ...observation, reference: "old" } }))
      .rejects.toMatchObject({ code: "CONFLICT" });
    const { state, events } = await observer.shiftHistory(packet);
    expect(state).toMatchObject({ revision: 2, missing: ["Day", "Night"], ready: false, reviewed: false });
    expect(state.concerns.map((row) => row.reference)).toEqual(["C1"]);
    expect(state.historical).toHaveLength(3);
    expect(events[1]?.actor).toBe(observerId);
    await reviewer.recordShift({ ...packet, expectedVersion: 6, entry: { kind: "resolve", reference: "C1", note: "See follow-up F1." } });
    expect((await observer.shiftHistory(packet)).state.concerns).toEqual([]);
    const log = await db.select().from(auditLog).where(eq(auditLog.entityId, action.id));
    expect(log).toHaveLength(7);
    expect(log.find((row) => row.action === "capa.shift_resolve")?.payload)
      .toEqual({ sequence: 7, revision: 2, state: "collecting" });
    const [stored] = await db.select().from(correctiveAction).where(eq(correctiveAction.id, action.id));
    expect(stored).toMatchObject({ status: "completed", verificationNotes: null });
    await expect(reviewer.updateStatus({
      ...verify, correctiveActionId: action.id.toUpperCase(), expectedShiftVersion: 7,
    })).resolves.toMatchObject({ status: "verified" });
    await expect(reviewer.recordShift({ ...packet, expectedVersion: 7, entry: first.entry }))
      .rejects.toMatchObject({ code: "BAD_REQUEST" });
    const audit = await db.select().from(auditLog).where(eq(auditLog.entityId, action.id));
    expect(audit.filter((row) => row.action === "capa.update_status"))
      .toEqual([expect.objectContaining({ payload: expect.objectContaining({ shiftVersion: 7 }) })]);
  } finally {
    await pool.end();
  }
});
