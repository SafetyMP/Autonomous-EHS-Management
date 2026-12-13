import { describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import type { TRPCContext } from "@/server/trpc/context";
import { capaRouter } from "@/server/trpc/routers/capa";
import { auditLog, correctiveAction, workflowTransition } from "@/server/db/schema";
import { createListEntityFakeDb } from "../../helpers/fake-db";

const organizationId = "00000000-0000-4000-8000-000000000001";
const correctiveActionId = "10000000-0000-4000-8000-000000000002";
const actor = "reviewer";
const request = { organizationId, correctiveActionId, status: "verified" as const };
const notes = "12345678901234567890";

// Exercise the real procedure and compile its Drizzle WHERE clause. An empty
// RETURNING result represents a row whose status changed since the initial read.
function review(rowStillCurrent: boolean, permission = true, count = 0) {
  const reads = createListEntityFakeDb({
    rbacHit: permission,
    entityTable: correctiveAction,
    listRows: [{ id: correctiveActionId, organizationId, status: "completed" }],
  });
  const values = vi.fn().mockResolvedValue(undefined);
  const insert = vi.fn(() => ({ values }));
  const set = vi.fn((change: Record<string, unknown>) => ({
    where: (guard: SQL) => {
      const query = new PgDialect().sqlToQuery(guard);
      expect(query.params).toEqual([correctiveActionId, organizationId, "completed"]);
      expect(query.sql).toMatch(/"id" = \$1 and .*"organization_id" = \$2 and .*"status" = \$3/);
      return { returning: async () => rowStillCurrent ? [change] : [] };
    },
  }));
  const lock = vi.fn(async () => [{ status: "completed" }]);
  const update = vi.fn(() => ({ set }));
  const tx = {
    update, insert,
    select: () => ({ from: (table: unknown) => ({
      where: (guard: SQL) => {
        const query = new PgDialect().sqlToQuery(guard);
        if (table === correctiveAction) {
          expect(query.params).toEqual([correctiveActionId, organizationId]);
          return { limit: () => ({ for: lock }) };
        }
        expect(table).toBe(workflowTransition);
        expect(lock).toHaveBeenCalledWith("update");
        expect(query.params).toEqual([organizationId, "capa_shift_review", correctiveActionId]);
        return Array.from({ length: count }, (_, i) => ({
          actor, notes: JSON.stringify({
            format: 1, sequence: i + 1, revision: i + 1, at: "2026-11-17T21:42:00Z",
            entry: { kind: "scope", condition: "Same text each time" },
          }),
        }));
      },
    }) }),
  };
  const transaction = vi.fn(async (apply: (db: typeof tx) => Promise<unknown>) => apply(tx));
  const caller = capaRouter.createCaller({
    db: { ...reads, transaction } as unknown as TRPCContext["db"],
    session: { user: { id: actor } } as NonNullable<TRPCContext["session"]>,
    ip: "127.0.0.1",
  });
  return { caller, insert, values, transaction, update };
}

describe("CAPA verification commit", () => {
  it("records trimmed boundary-length evidence, verifier and both history records", async () => {
    const { caller, insert, values } = review(true);
    await expect(caller.updateStatus({ ...request, verificationNotes: " " + notes + " " }))
      .resolves.toMatchObject({ status: "verified", verificationNotes: notes, verificationPerformedByUserId: actor });
    expect(insert.mock.calls).toEqual([[workflowTransition], [auditLog]]);
    expect(values.mock.calls[0]?.[0]).toMatchObject({ fromStatus: "completed", toStatus: "verified", actorUserId: actor });
    expect(values.mock.calls[1]?.[0]).toMatchObject({ action: "capa.update_status", actorUserId: actor });
  });

  it.each([undefined, 0, 1, 3])("stops a stale or absent sequence (%s) before any writes", async (expectedShiftVersion) => {
    const { caller, update, insert } = review(true, true, 2);
    await expect(caller.updateStatus({ ...request, expectedShiftVersion, verificationNotes: notes }))
      .rejects.toMatchObject({ code: "CONFLICT", message: expect.stringContaining("Shift evidence changed") });
    expect(update).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it.each([0, 1, 2])("records exactly the sequence seen (%i) without requiring completed shift coverage", async (version) => {
    const { caller, values } = review(true, true, version);
    await caller.updateStatus({ ...request, expectedShiftVersion: version, verificationNotes: notes });
    expect(values.mock.calls[1]?.[0]).toMatchObject({ payload: { verified: true, shiftVersion: version } });
  });

  it("refuses a note that trims below the threshold before writing", async () => {
    const { caller, transaction } = review(true);
    await expect(caller.updateStatus({ ...request, verificationNotes: notes.slice(1) + " " }))
      .rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("requires CAPA update permission before writing", async () => {
    const { caller, transaction } = review(true, false);
    await expect(caller.updateStatus({ ...request, verificationNotes: notes })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("suppresses the transition and audit event when the write loses the status race", async () => {
    const { caller, insert } = review(false);
    await expect(caller.updateStatus({ ...request, verificationNotes: notes })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(insert).not.toHaveBeenCalled();
  });
});
