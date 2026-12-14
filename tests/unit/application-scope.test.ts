import { readFileSync, statSync } from "node:fs";
import { expect, test } from "vitest";
import { DASHBOARD_NAV_SECTIONS } from "@/lib/dashboard-nav-links";
import { navSectionsForUser } from "@/lib/dashboard-nav-filter";
import { computeTrirRate } from "@/server/services/complianceMetricTrir";
import { areas, modules, menuFor, exampleRate } from "../../demo/application-scope.mjs";

test("Pages describes every dashboard destination at its registered maturity", () => {
  const tiers = new Map([...readFileSync("docs/module-maturity.md", "utf8")
    .matchAll(/^\| `([^`]+)` \| [^|]+ \| (Core|Connected|Plumbing) \|/gm)]
    .map(match => [match[1], match[2]]));
  expect(modules.length).toBe(tiers.size);
  expect(areas.flatMap(area => area.items.filter(item => item.route)
    .map(item => [area.name, item.title, item.route, item.stage])))
    .toEqual(DASHBOARD_NAV_SECTIONS.flatMap(group => group.items
      .map(item => [group.title, item.label, item.href, tiers.get(item.href)])));
});

test("Pages examples match server arithmetic and menu visibility for the displayed options", () => {
  for (const hours of [0, 200000, 400000]) expect(exampleRate(hours)).toBe(computeTrirRate(2, hours));
  for (const layout of ["field", "desk"] as const) {
    const actual = navSectionsForUser({layout, isAdmin:false, canIntegrationRead:false, canAuditTrailRead:false});
    expect(menuFor(layout).map(item => item.route)).toEqual(actual.flatMap(group => group.items.map(item => item.href)));
  }
});

test("all repository references resolve, stay in the README and include the router families", () => {
  const features = areas.map(group => group.items).flat();
  const readme = readFileSync("README.md", "utf8");
  expect(new Set(features.map(item => item.key)).size).toBe(features.length);
  const files = new Set<string>();
  for (const feature of features) {
    const row = readme.split("\n").find(line => line.startsWith("| **" + feature.title + "** · " + feature.stage));
    expect(row).toContain(feature.description);
    for (const path of [...feature.source, feature.check]) {
      expect(path).not.toMatch(/\.\.|[:?#]/);
      expect(statSync(path).isDirectory()).toBe(path.endsWith("/"));
      expect(row).toContain("](" + path + ")");
      files.add(path);
    }
  }
  for (const name of ["root", "routers/complianceRouter"]) {
    const path = "src/server/trpc/" + name + ".ts";
    for (const match of readFileSync(path, "utf8").matchAll(/from "\.\/(?!init")([^"]+)"/g)) {
      expect(files).toContain(path.slice(0, path.lastIndexOf("/") + 1) + match[1] + ".ts");
    }
  }
});
