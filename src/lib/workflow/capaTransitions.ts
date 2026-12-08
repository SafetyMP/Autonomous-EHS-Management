import type { correctiveActionStatusEnum } from "@/server/db/schema";
import { nextCapaStatus } from "./capaPolicy.generated";

type CapaStatus = (typeof correctiveActionStatusEnum.enumValues)[number];
const transitions: Record<CapaStatus, CapaStatus | null> = nextCapaStatus;

export function allowedCapaTransition(from: CapaStatus, to: CapaStatus): boolean {
  const next = transitions[from];
  return next != null && next === to;
}
