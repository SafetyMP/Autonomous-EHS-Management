import { readFileSync, statSync } from "node:fs";
import { expect, test } from "vitest";
import { navSectionsForUser } from "@/lib/dashboard-nav-filter";
import { intakeActions } from "@/lib/dashboard/field-intake";
import { findWorkspaces } from "@/lib/dashboard/workspace-guide";
import { scoreActionQueueItem } from "@/lib/tasks/actionQueue";
import { exampleMenu, exampleQueue, exampleReview } from "../../demo/workspace.mjs";
import { compileWorkspace } from "../../scripts/pages-workspace.mjs";

test("the published workspace uses the browser-safe application sources", () => {
  expect(readFileSync("demo/workspace-rules.mjs","utf8"), "Run node scripts/pages-workspace.mjs").toBe(compileWorkspace());
  for (const [,path] of readFileSync("demo/workspace.mjs","utf8").matchAll(/"((?:src|tests|demo)\/[a-zA-Z0-9/.-]+\.(?:tsx?|mjs))"/g)) {
    expect(statSync(path!).isFile()).toBe(true);
  }
});

test("menu examples preserve actual search, filter and create-permission results", () => {
  for (const layout of ["field", "desk"] as const) {
    const sections = navSectionsForUser({layout, isAdmin:false, canIntegrationRead:false, canAuditTrailRead:false});
    for (let mask = 0; mask < 16; mask++) {
      const flags = {canIncidentCreate:Boolean(mask & 1), canObservationCreate:Boolean(mask & 2),
        canInspectionCreate:Boolean(mask & 4), canPermitCreate:Boolean(mask & 8)};
      for (const filter of ["all","Core","Connected","Plumbing","intake"]) {
        for (const query of ["", "  SHIFT  evidence ", "SCIM", "report incident"]) {
          const expected = findWorkspaces(sections,intakeActions(flags),query,filter);
          expect(exampleMenu(layout,flags,query,filter))
            .toEqual(expected.map(({title,items}) => ({title,items})));
        }
      }
    }
  }
});

test("only assigned, active tasks inside seven days appear on Maya’s field strip", () => {
  const now = new Date("2026-11-16T12:00:00Z");
  for (const days of [-1,7,8]) {
    const {desk, field} = exampleQueue("Maya", days, "planned");
    const expected = scoreActionQueueItem({type:"capa",dueAt:new Date(now.getTime() + days * 86400000),now});
    expect(desk.map(item => item.type)).toEqual(["approval_step","capa","training"]);
    expect(desk[1]).toMatchObject(expected);
    expect(field.map(item => item.type)).toEqual(days <= 7 ? ["approval_step","capa"] : ["approval_step"]);
  }
  for (const [owner, status] of [["Lee","planned"],["","planned"],["Maya","completed"],["Maya","verified"]]) {
    const result = exampleQueue(owner, 1, status);
    expect(result.field).toHaveLength(1);
    expect(result.desk).toHaveLength(2);
  }
});

test("a current observer cannot record the sample review", () => {
  for (const observer of ["Jo","Lee"]) expect(() => exampleReview(observer)).toThrow(/separate reviewer/);
  expect(exampleReview("Alex").reviewed).toBe(true);
});
