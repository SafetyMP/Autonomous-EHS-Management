import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { DashboardGroupedNav } from "@/components/dashboard-grouped-nav";

vi.mock("next/navigation", () => ({usePathname: () => "/dashboard"}));
vi.mock("next/link", () => ({default: "a"}));
vi.mock("@/components/dashboard-nav-badge-context", () => ({useDashboardNavBadges: () => ({})}));
vi.mock("@/components/org-context", () => ({useOrg: () => ({organizationId:"example"})}));
vi.mock("@/trpc/react", () => ({
  trpc: { organization: { dashboardHomeLayout: { useQuery: () => ({
    data: {
      layout:"field", isAdmin:false,
      permissions:{canIncidentCreate:true, canIntegrationRead:false, canAuditTrailRead:false},
    },
  }) } } },
}));

test.each(["sidebar", "drawer"] as const)("the %s keeps limited features labelled and preserves field restrictions", variant => {
  const html = renderToStaticMarkup(createElement(DashboardGroupedNav, {variant}));
  const ring = variant === "sidebar" ? "focus-visible:ring-primary-on-dark" : "focus-visible:ring-focus";
  for (const control of ["input", "select"]) {
    expect(html.match(new RegExp(`<${control}[^>]+>`))?.[0]).toContain("focus-visible:ring-2 " + ring);
  }
  expect(html.match(/href="/g)).toHaveLength(25);
  expect(html).toContain("Workspace guide");
  expect(html).toContain("Start a field record");
  expect(html).toContain("Limited feature");
  expect(html).toContain("No agency submission");
  expect(html).not.toContain("Privacy requests");
  expect(html).not.toContain("Administration");
  expect(html).not.toContain("/dashboard/integrations");
});
