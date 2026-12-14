import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/trpc/root";

type Permissions = inferRouterOutputs<AppRouter>["organization"]["dashboardHomeLayout"]["permissions"];
type CreateFlags = Pick<Permissions, "canIncidentCreate" | "canObservationCreate" | "canInspectionCreate" | "canPermitCreate">;

/** The field launcher and the workspace guide use the same server-supplied create flags. */
export function intakeActions(permissions: CreateFlags) {
  return [
    { href: "/dashboard/incidents/new", label: "Report incident", show: permissions.canIncidentCreate },
    { href: "/dashboard/observations/new", label: "Log observation", show: permissions.canObservationCreate },
    { href: "/dashboard/inspections/new", label: "Start inspection", show: permissions.canInspectionCreate },
    { href: "/dashboard/permits/new", label: "New permit", show: permissions.canPermitCreate },
  ].filter(action => action.show);
}
