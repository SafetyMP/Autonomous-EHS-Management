import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { approvalDecision } from "@/lib/workflow/approvalDecision.generated";
import { TRPCError } from "@trpc/server";
import { PERMISSIONS, assertPermission, userHasPermission } from "@/lib/rbac";
import {
  approvalRequest,
  approvalStep,
  correctiveAction,
  environmentalRegulatoryPermit,
  escalationEvent,
  workPermit,
} from "@/server/db/schema";
import { insertCapaApprovalSteps } from "@/server/services/capaApprovalSteps";
import { writeAuditLog } from "@/server/services/audit";
import { approvalRequestEntityTypeCondition } from "@/server/services/approvalRequestEntityTypeCondition";
import { insertWorkPermitApprovalRequestTx } from "@/server/services/workPermitApproval";
import { assertOrgMemberUserId } from "../assertOrgScoped";
import { protectedMutation, protectedProcedure, router } from "../init";
import { orgScope } from "../schemas/orgScope";

export const approvalRouter = router({
  listOpenCapaRequests: protectedProcedure.input(orgScope).query(async ({ ctx, input }) => {
    await assertPermission(ctx.db, ctx.user.id, input.organizationId, PERMISSIONS.CAPA_READ);
    return ctx.db
      .select()
      .from(approvalRequest)
      .where(
        and(
          eq(approvalRequest.organizationId, input.organizationId),
          eq(approvalRequest.entityType, "capa"),
          eq(approvalRequest.status, "open"),
        ),
      )
      .orderBy(desc(approvalRequest.createdAt));
  }),

  listOpenWorkPermitRequests: protectedProcedure.input(orgScope).query(async ({ ctx, input }) => {
    await assertPermission(
      ctx.db,
      ctx.user.id,
      input.organizationId,
      PERMISSIONS.WORK_PERMIT_READ,
    );
    return ctx.db
      .select()
      .from(approvalRequest)
      .where(
        and(
          eq(approvalRequest.organizationId, input.organizationId),
          eq(approvalRequest.entityType, "work_permit"),
          eq(approvalRequest.status, "open"),
        ),
      )
      .orderBy(desc(approvalRequest.createdAt));
  }),

  listOpenEnvironmentalRegulatoryPermitRequests: protectedProcedure
    .input(orgScope)
    .query(async ({ ctx, input }) => {
      await assertPermission(
        ctx.db,
        ctx.user.id,
        input.organizationId,
        PERMISSIONS.ENVIRONMENTAL_PERMIT_READ,
      );
      return ctx.db
        .select()
        .from(approvalRequest)
        .where(
          and(
            eq(approvalRequest.organizationId, input.organizationId),
            eq(approvalRequest.entityType, "environmental_regulatory_permit"),
            eq(approvalRequest.status, "open"),
          ),
        )
        .orderBy(desc(approvalRequest.createdAt));
    }),

  listMyPendingSteps: protectedProcedure.input(orgScope).query(async ({ ctx, input }) => {
    const capaOk = await userHasPermission(
      ctx.db,
      ctx.user.id,
      input.organizationId,
      PERMISSIONS.CAPA_APPROVE,
    );
    const wpOk = await userHasPermission(
      ctx.db,
      ctx.user.id,
      input.organizationId,
      PERMISSIONS.WORK_PERMIT_APPROVE,
    );
    const envPermOk = await userHasPermission(
      ctx.db,
      ctx.user.id,
      input.organizationId,
      PERMISSIONS.ENVIRONMENTAL_PERMIT_APPROVE,
    );

    if (!capaOk && !wpOk && !envPermOk) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "No approval inbox permissions.",
      });
    }

    const entityCond = approvalRequestEntityTypeCondition({
      capaApprove: capaOk,
      permitApprove: wpOk,
      environmentalPermitApprove: envPermOk,
    });

    const rows = await ctx.db
      .select({
        step: approvalStep,
        request: approvalRequest,
      })
      .from(approvalStep)
      .innerJoin(approvalRequest, eq(approvalStep.requestId, approvalRequest.id))
      .where(
        and(
          eq(approvalRequest.organizationId, input.organizationId),
          eq(approvalStep.approverUserId, ctx.user.id),
          eq(approvalStep.status, "pending"),
          eq(approvalRequest.status, "open"),
          entityCond,
        ),
      )
      .orderBy(desc(approvalRequest.createdAt), asc(approvalStep.stepOrder));

    return rows;
  }),

  listEscalations: protectedProcedure.input(orgScope).query(async ({ ctx, input }) => {
    await assertPermission(ctx.db, ctx.user.id, input.organizationId, PERMISSIONS.CAPA_READ);
    return ctx.db
      .select()
      .from(escalationEvent)
      .where(
        and(
          eq(escalationEvent.organizationId, input.organizationId),
          eq(escalationEvent.entityType, "approval_step"),
        ),
      )
      .orderBy(desc(escalationEvent.detectedAt))
      .limit(100);
  }),

  submitCapaPlanApproval: protectedMutation
    .input(
      orgScope
        .extend({
          correctiveActionId: z.string().uuid(),
          /** @deprecated Prefer `approvers`. */
          approverUserId: z.string().min(1).optional(),
          approvers: z.array(z.string().min(1)).min(1).max(5).optional(),
          slaDaysPerStep: z.number().int().min(1).max(90).optional(),
        })
        .refine(
          (i) =>
            (i.approvers !== undefined && i.approvers.length > 0) ||
            (i.approverUserId !== undefined && i.approverUserId.length > 0),
          { message: "Provide approverUserId or approvers.", path: ["approverUserId"] },
        ),
    )
    .mutation(async ({ ctx, input }) => {
      await assertPermission(ctx.db, ctx.user.id, input.organizationId, PERMISSIONS.CAPA_UPDATE);

      const [capa] = await ctx.db
        .select()
        .from(correctiveAction)
        .where(
          and(
            eq(correctiveAction.id, input.correctiveActionId),
            eq(correctiveAction.organizationId, input.organizationId),
          ),
        )
        .limit(1);

      if (!capa) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Corrective action not found." });
      }

      if (capa.status !== "pending_approval") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "CAPA must be in pending approval to submit an approval request.",
        });
      }

      const approverList = input.approvers?.length
        ? [...new Set(input.approvers)]
        : input.approverUserId
          ? [input.approverUserId]
          : [];
      if (approverList.length === 0 || approverList.length > 5) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Provide 1–5 distinct approvers.",
        });
      }

      for (const uid of approverList) {
        await assertOrgMemberUserId(ctx.db, input.organizationId, uid);
      }

      const open = await ctx.db
        .select({ id: approvalRequest.id })
        .from(approvalRequest)
        .where(
          and(
            eq(approvalRequest.organizationId, input.organizationId),
            eq(approvalRequest.entityType, "capa"),
            eq(approvalRequest.entityId, input.correctiveActionId),
            eq(approvalRequest.status, "open"),
          ),
        )
        .limit(1);

      if (open.length > 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "An open approval request already exists for this CAPA.",
        });
      }

      return ctx.db.transaction(async (tx) => {
        const [req] = await tx
          .insert(approvalRequest)
          .values({
            organizationId: input.organizationId,
            entityType: "capa",
            entityId: input.correctiveActionId,
            status: "open",
            createdByUserId: ctx.user.id,
          })
          .returning();

        if (!req) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create approval request.",
          });
        }

        await insertCapaApprovalSteps(tx, {
          organizationId: input.organizationId,
          requestId: req.id,
          correctiveActionId: input.correctiveActionId,
          approverUserIds: approverList,
          actorUserId: ctx.user.id,
          slaDaysPerStep: input.slaDaysPerStep,
        });

        return req;
      });
    }),

  submitWorkPermitApproval: protectedMutation
    .input(
      orgScope.extend({
        permitId: z.string().uuid(),
        /** @deprecated Prefer `approvers`. */
        approverUserId: z.string().min(1).optional(),
        approvers: z.array(z.string().min(1)).min(1).max(5).optional(),
        slaDaysPerStep: z.number().int().min(1).max(90).optional(),
      }).refine(
        (i) =>
          (i.approvers !== undefined && i.approvers.length > 0) ||
          (i.approverUserId !== undefined && i.approverUserId.length > 0),
        { message: "Provide approverUserId or approvers.", path: ["approverUserId"] },
      ),
    )
    .mutation(async ({ ctx, input }) => {
      await assertPermission(ctx.db, ctx.user.id, input.organizationId, PERMISSIONS.WORK_PERMIT_UPDATE);

      const [permit] = await ctx.db
        .select()
        .from(workPermit)
        .where(
          and(
            eq(workPermit.id, input.permitId),
            eq(workPermit.organizationId, input.organizationId),
          ),
        )
        .limit(1);

      if (!permit) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Work permit not found." });
      }

      if (permit.status !== "pending_approval") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Permit must be pending approval.",
        });
      }

      const approverList = input.approvers?.length
        ? [...new Set(input.approvers)]
        : input.approverUserId
          ? [input.approverUserId]
          : [];
      if (approverList.length === 0 || approverList.length > 5) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Provide 1–5 distinct approvers.",
        });
      }

      for (const uid of approverList) {
        await assertOrgMemberUserId(ctx.db, input.organizationId, uid);
      }

      const open = await ctx.db
        .select({ id: approvalRequest.id })
        .from(approvalRequest)
        .where(
          and(
            eq(approvalRequest.organizationId, input.organizationId),
            eq(approvalRequest.entityType, "work_permit"),
            eq(approvalRequest.entityId, input.permitId),
            eq(approvalRequest.status, "open"),
          ),
        )
        .limit(1);

      if (open.length > 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "An open approval request already exists for this permit.",
        });
      }

      return ctx.db.transaction(async (tx) => {
        const rid = await insertWorkPermitApprovalRequestTx(tx, {
          organizationId: input.organizationId,
          workPermitId: input.permitId,
          approverUserIds: approverList,
          actorUserId: ctx.user.id,
          slaDaysPerStep: input.slaDaysPerStep,
        });

        const [row] = await tx
          .select()
          .from(approvalRequest)
          .where(eq(approvalRequest.id, rid))
          .limit(1);

        if (!row) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Approval request missing after creation.",
          });
        }

        return row;
      });
    }),

  decideRequest: protectedMutation
    .input(
      orgScope.extend({
        requestId: z.string().uuid(),
        decision: z.enum(["approved", "rejected"]),
        comment: z.string().max(20_000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return ctx.db.transaction(async (tx) => {
        // Serialize decisions on the request before reading its ordered steps.
        const [req] = await tx
          .select()
          .from(approvalRequest)
          .where(
            and(
              eq(approvalRequest.id, input.requestId),
              eq(approvalRequest.organizationId, input.organizationId),
            ),
          )
          .limit(1)
          .for("update");

        if (!req) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Approval request not found." });
        }

        if (req.entityType === "capa") {
          await assertPermission(tx, ctx.user.id, input.organizationId, PERMISSIONS.CAPA_APPROVE);
        } else if (req.entityType === "work_permit") {
          await assertPermission(
            tx,
            ctx.user.id,
            input.organizationId,
            PERMISSIONS.WORK_PERMIT_APPROVE,
          );
        } else if (req.entityType === "environmental_regulatory_permit") {
          await assertPermission(
            tx,
            ctx.user.id,
            input.organizationId,
            PERMISSIONS.ENVIRONMENTAL_PERMIT_APPROVE,
          );
        } else if (req.entityType === "incident") {
          await assertPermission(tx, ctx.user.id, input.organizationId, PERMISSIONS.CAPA_APPROVE);
        } else {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Unsupported approval entity type.",
          });
        }

        const permitted = approvalDecision[req.status];
        if (!permitted) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "This approval request is already resolved.",
          });
        }

        const steps = await tx
          .select()
          .from(approvalStep)
          .where(eq(approvalStep.requestId, input.requestId))
          .orderBy(asc(approvalStep.stepOrder));

        const myPending = steps.find((s) => s.status === "pending" && s.approverUserId === ctx.user.id);

        if (!myPending) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You are not the pending approver on this request.",
          });
        }

        const earlierPending = steps.some(
          (s) => s.stepOrder < myPending.stepOrder && s.status === "pending",
        );
        if (earlierPending) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Earlier approval steps must be completed first.",
          });
        }
        const morePending = steps.some((s) => s.id !== myPending.id && s.status === "pending");
        const outcome = permitted[input.decision][morePending ? "more" : "last"];
        const now = new Date();

        await tx
          .update(approvalStep)
          .set({
            status: input.decision,
            comment: input.comment?.trim() ?? null,
            decidedAt: now,
            updatedAt: now,
          })
          .where(eq(approvalStep.id, myPending.id));

        if (outcome === "rejected") {
          await tx
            .update(approvalRequest)
            .set({
              status: "rejected",
              resolvedAt: now,
              updatedAt: now,
            })
            .where(eq(approvalRequest.id, req.id));

          if (req.entityType === "work_permit") {
            await tx
              .update(workPermit)
              .set({ status: "rejected", updatedAt: now })
              .where(
                and(eq(workPermit.id, req.entityId), eq(workPermit.organizationId, req.organizationId)),
              );
          }

          if (req.entityType === "environmental_regulatory_permit") {
            await tx
              .update(environmentalRegulatoryPermit)
              .set({ status: "draft", updatedAt: now })
              .where(
                and(
                  eq(environmentalRegulatoryPermit.id, req.entityId),
                  eq(environmentalRegulatoryPermit.organizationId, req.organizationId),
                ),
              );
          }

          await writeAuditLog(tx, {
            organizationId: input.organizationId,
            actorUserId: ctx.user.id,
            action: "approval.reject",
            entityType: "approval_request",
            entityId: req.id,
            payload: { entityType: req.entityType, entityId: req.entityId },
          });

          return { status: "rejected" as const };
        }

        if (outcome === "approved") {
          await tx
            .update(approvalRequest)
            .set({
              status: "approved",
              resolvedAt: now,
              updatedAt: now,
            })
            .where(eq(approvalRequest.id, req.id));

          if (req.entityType === "work_permit") {
            await tx
              .update(workPermit)
              .set({
                status: "active",
                approvedByUserId: ctx.user.id,
                approvedAt: now,
                updatedAt: now,
              })
              .where(
                and(eq(workPermit.id, req.entityId), eq(workPermit.organizationId, req.organizationId)),
              );
          }

          if (req.entityType === "environmental_regulatory_permit") {
            await tx
              .update(environmentalRegulatoryPermit)
              .set({ status: "active", updatedAt: now })
              .where(
                and(
                  eq(environmentalRegulatoryPermit.id, req.entityId),
                  eq(environmentalRegulatoryPermit.organizationId, req.organizationId),
                ),
              );
          }
        }

        await writeAuditLog(tx, {
          organizationId: input.organizationId,
          actorUserId: ctx.user.id,
          action: outcome === "approved" ? "approval.complete" : "approval.step_approved",
          entityType: "approval_request",
          entityId: req.id,
          payload: { entityType: req.entityType, entityId: req.entityId, stepOrder: myPending.stepOrder },
        });

        return { status: outcome };
      });
    }),
});
