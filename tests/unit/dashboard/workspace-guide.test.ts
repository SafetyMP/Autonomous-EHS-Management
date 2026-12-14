import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { navSectionsForUser } from "@/lib/dashboard-nav-filter";
import { DASHBOARD_NAV_LINKS, DASHBOARD_NAV_SECTIONS } from "@/lib/dashboard-nav-links";
import { intakeActions } from "@/lib/dashboard/field-intake";
import { findWorkspaces, workspaceGuide } from "@/lib/dashboard/workspace-guide";
import { modules } from "../../../demo/application-scope.mjs";

const field = navSectionsForUser({layout:"field", isAdmin:false, canIntegrationRead:false, canAuditTrailRead:false});
const find = (query: string, filter = "all", sections = DASHBOARD_NAV_SECTIONS) =>
  findWorkspaces(sections, [], query, filter).flatMap(group => group.items.map(item => item.href));

test("the complete guide preserves the menu and matches the published tiers", () => {
  expect(find("")).toEqual(DASHBOARD_NAV_LINKS.map(item => item.href));
  expect(Object.keys(workspaceGuide).sort()).toEqual(modules.map(item => item.route).sort());
  for (const {route, stage} of modules) {
    expect(workspaceGuide[route!]?.tier).toBe(stage);
  }
  expect(find("", "Core")).toHaveLength(9);
  expect(find("", "Connected")).toHaveLength(21);
  expect(find("", "Plumbing")).toHaveLength(3);
});

test("task terms lead to real destinations and retain the narrower role menu", () => {
  expect(find("  Shift   EVIDENCE ")).toEqual(["/dashboard/capa"]);
  expect(find("trir")).toEqual(["/dashboard/analytics/incidence-rates"]);
  expect(find("credential expiry")).toEqual(["/dashboard/contractors"]);
  expect(find("SCIM")).toEqual(["/dashboard/integrations"]);
  expect(find("SCIM", "all", field)).toEqual([]);
  expect(find("", "Plumbing", field)).toEqual(["/dashboard/chemicals"]);
  expect(find("TRIR", "Core")).toEqual([]);
  expect(find("TRIR", "all", [])).toEqual([]);
});

test("all 16 combinations of field permissions show only granted forms under visible parents", () => {
  const paths = ["incidents","observations","inspections","permits"].map(slug => "/dashboard/" + slug + "/new");
  for (let mask = 0; mask < 16; mask++) {
    const actions = intakeActions({
      canIncidentCreate: Boolean(mask & 1), canObservationCreate: Boolean(mask & 2),
      canInspectionCreate: Boolean(mask & 4), canPermitCreate: Boolean(mask & 8),
    });
    const items = findWorkspaces(field, actions, "", "intake").flatMap(group => group.items);
    expect(items.map(item => item.action?.href)).toEqual(paths.filter((_, index) => mask & (1 << index)));
    for (const item of items) {
      expect(existsSync("src/app" + item.action?.href + "/page.tsx")).toBe(true);
    }
    expect(findWorkspaces([], actions, "", "intake")).toEqual([]);
  }
});
