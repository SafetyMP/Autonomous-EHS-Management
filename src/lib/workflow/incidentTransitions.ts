import { incidentEdges } from "./incidentEdges.generated";
import { incidentStatusEnum } from "@/server/db/schema";

type IncidentStatus = (typeof incidentStatusEnum.enumValues)[number];

/** Org admin override: reopen a closed incident for further investigation (audit-logged). */
export function allowedIncidentAdminReopen(from: IncidentStatus, to: IncidentStatus): boolean {
  return incidentEdges[from]?.[to] === "adminReopen";
}

export function allowedIncidentTransition(from: IncidentStatus, to: IncidentStatus): boolean {
  return incidentEdges[from]?.[to] === "forward";
}
