import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { matchesShiftVersion, ReviewError, reviewShifts } from "../../../../demo/revision-review.mjs";
import { PERMISSIONS, assertPermission, userHasPermission } from "@/lib/rbac";
import type { Db } from "@/server/db";
import { correctiveAction, workflowTransition } from "@/server/db/schema";
import { writeAuditLog } from "@/server/services/audit";
import { protectedMutation, protectedProcedure } from "../init";
import { orgScope } from "../schemas/orgScope";

const packet = orgScope.extend({ correctiveActionId: z.string().uuid().toLowerCase() });
const reference = z.string().trim().min(1).max(120);
const note = z.string().trim().min(5).max(1000);
const entry = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("scope"), condition: z.string().trim().min(5).max(320) }),
  z.strictObject({
    kind: z.literal("observe"), shift: z.enum(["Day", "Night"]), reference,
    result: z.enum(["supports", "concern"]), note,
  }),
  z.strictObject({ kind: z.literal("resolve"), reference, note }),
  z.strictObject({ kind: z.literal("review"), note }),
]);
const record = z.strictObject({
  format: z.literal(1), sequence: z.number().int().positive(),
  revision: z.number().int().positive(), at: z.iso.datetime(), entry,
});
const entityType = "capa_shift_review";
type Packet = z.infer<typeof packet>;

async function loadEvents(db: Pick<Db, "select">, input: Packet) {
  const rows = await db.select({
    actor: workflowTransition.actorUserId, notes: workflowTransition.notes,
  }).from(workflowTransition).where(and(
    eq(workflowTransition.organizationId, input.organizationId),
    eq(workflowTransition.entityType, entityType),
    eq(workflowTransition.entityId, input.correctiveActionId),
  ));
  // A partial stream or missing recorder cannot silently remove a concern.
  const ordered = rows.map(({ actor, notes }) => {
    if (!actor || !notes) throw new Error("Incomplete shift history");
    return { actor, ...record.parse(JSON.parse(notes)) };
  }).sort((a, b) => a.sequence - b.sequence);
  return ordered.map(({ sequence, revision, at, actor, entry }, i) => {
    if (sequence !== i + 1) throw new Error("Invalid shift history sequence");
    return { actionId: input.correctiveActionId, revision, at, actor, ...entry };
  });
}

function actionFilter(input: Packet) {
  return and(
    eq(correctiveAction.id, input.correctiveActionId),
    eq(correctiveAction.organizationId, input.organizationId),
  );
}

// All shift writers and final verification lock this row before reading the
// stream. A separate read after the lock sees the previous writer's commit.
async function lockPacket(tx: Pick<Db, "select">, input: Packet) {
  const [action] = await tx.select({ status: correctiveAction.status })
    .from(correctiveAction).where(actionFilter(input)).limit(1).for("update");
  if (!action) throw new TRPCError({ code: "NOT_FOUND" });
  return action;
}

export async function checkVerificationVersion(
  tx: Pick<Db, "select">, input: Packet, expected: number,
) {
  const key = packet.parse(input);
  const action = await lockPacket(tx, key);
  if (action.status !== "completed") {
    throw new TRPCError({ code: "CONFLICT", message: "The corrective action changed. Reload it before recording a transition." });
  }
  const events = await loadEvents(tx, key);
  if (!matchesShiftVersion(expected, events.length)) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Shift evidence changed. Verification was not saved. Choose Check for changes and review the new entries before submitting again.",
    });
  }
  // Validate the append-only prefix without imposing a packet-review requirement.
  reviewShifts(key.correctiveActionId, events);
}

function status(state: ReturnType<typeof reviewShifts>) {
  if (!state.revision) return "unstarted";
  if (state.concerns.length) return "concern";
  if (state.reviewed) return "reviewed";
  return state.ready ? "ready" : "collecting";
}

export const shiftHistory = protectedProcedure.input(packet).query(async ({ ctx, input }) => {
  const { db, user } = ctx;
  await assertPermission(db, user.id, input.organizationId, PERMISSIONS.CAPA_READ);
  const [action] = await db.select({ id: correctiveAction.id })
    .from(correctiveAction).where(actionFilter(input)).limit(1);
  if (!action) throw new TRPCError({ code: "NOT_FOUND" });
  const events = await loadEvents(db, input);
  return {
    events, state: reviewShifts(action.id, events), userId: user.id,
    canRecord: await userHasPermission(db, user.id, input.organizationId, PERMISSIONS.CAPA_UPDATE),
    canReview: await userHasPermission(db, user.id, input.organizationId, PERMISSIONS.CAPA_APPROVE),
  };
});

export const recordShift = protectedMutation.input(packet.extend({
  expectedVersion: z.number().int().nonnegative(), entry,
})).mutation(async ({ ctx, input }) => {
  const { db, user } = ctx;
  const { organizationId, correctiveActionId: actionId, entry } = input;
  const isReview = entry.kind === "review" || entry.kind === "resolve";
  return db.transaction(async (tx) => {
    await assertPermission(tx, user.id, organizationId, PERMISSIONS.CAPA_READ);
    await assertPermission(tx, user.id, organizationId, isReview ? PERMISSIONS.CAPA_APPROVE : PERMISSIONS.CAPA_UPDATE);
    const action = await lockPacket(tx, input);
    if (action.status !== "completed") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Record evidence on a completed action awaiting verification." });
    }
    const events = await loadEvents(tx, input);
    if (events.length !== input.expectedVersion) {
      throw new TRPCError({ code: "CONFLICT", message: "Another entry arrived. Reload the packet and check the condition before recording." });
    }
    const before = reviewShifts(actionId, events);
    const revision = before.revision + Number(entry.kind === "scope");
    const sequence = events.length + 1;
    const at = new Date().toISOString();
    let after;
    try {
      after = reviewShifts(actionId, [...events, { ...entry, actionId, revision, at, actor: user.id }]);
    } catch (err) {
      if (err instanceof ReviewError) throw new TRPCError({ code: "BAD_REQUEST", message: err.message });
      throw err;
    }
    await tx.insert(workflowTransition).values({
      entityType, entityId: actionId, organizationId, actorUserId: user.id,
      fromStatus: status(before), toStatus: status(after),
      notes: JSON.stringify({ format: 1, sequence, revision, at, entry }),
    });
    await writeAuditLog(tx, {
      action: "capa.shift_" + entry.kind, entityType, entityId: actionId,
      organizationId, actorUserId: user.id, payload: { sequence, revision, state: status(after) },
    });
    return { sequence, revision };
  });
});
