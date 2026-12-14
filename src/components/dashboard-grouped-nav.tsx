"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useDashboardNavBadges } from "@/components/dashboard-nav-badge-context";
import { useOrg } from "@/components/org-context";
import { intakeActions } from "@/lib/dashboard/field-intake";
import { findWorkspaces, tierLabels } from "@/lib/dashboard/workspace-guide";
import { dashboardDestinationForPath } from "@/lib/dashboard-nav-links";
import { navSectionsForUser, sectionShouldExpandByDefault } from "@/lib/dashboard-nav-filter";
import { trpc } from "@/trpc/react";

export function DashboardGroupedNav({
  onNavigate,
  variant = "sidebar",
}: {
  onNavigate?: () => void;
  variant?: "sidebar" | "drawer";
}) {
  const pathname = usePathname();
  const badges = useDashboardNavBadges();
  const { organizationId } = useOrg();
  const [search, setSearch] = useState("");
  const searchId = useId();
  const [filter, setFilter] = useState("all");
  const isRail = variant === "sidebar";
  const { data: homeLayout, isLoading, isError, refetch } = trpc.organization.dashboardHomeLayout.useQuery(
    { organizationId: organizationId ?? "" },
    { enabled: !!organizationId },
  );
  const sections = organizationId && homeLayout && !isError ? navSectionsForUser({
    layout: homeLayout.layout,
    isAdmin: homeLayout.isAdmin,
    canIntegrationRead: homeLayout.permissions.canIntegrationRead,
    canAuditTrailRead: homeLayout.permissions.canAuditTrailRead,
  }) : [];
  const guiding = Boolean(search.trim()) || filter !== "all";
  const actions = organizationId && homeLayout && !isError ? intakeActions(homeLayout.permissions) : [];
  const matches = findWorkspaces(sections, actions, search, filter);
  const total = matches.reduce((count, group) => count + group.items.length, 0);
  const activeHref = dashboardDestinationForPath(pathname)?.href;
  const controlFocus = isRail ? "focus-visible:ring-primary-on-dark" : "focus-visible:ring-focus";
  const itemClass = isRail
    ? "nav-rail-item inline-flex min-h-11 w-full items-center gap-2 rounded-md text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-on-dark"
    : "inline-flex min-h-11 w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-foreground hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

  function renderLink(item: (typeof matches)[number]["items"][number]) {
    const count = item.href === "/dashboard/tasks" ? badges.tasksCount : item.href === "/dashboard/approvals" ? badges.approvalsCount : 0;
    const active = item.href === activeHref;
    const hint = guiding || item.guide.tier === "Plumbing";
    const hintId = searchId + "-" + item.href.replaceAll("/", "-");
    return (
      <div key={item.href}>
        <Link href={item.href} aria-describedby={hint ? hintId : undefined} aria-current={active ? "page" : undefined}
          className={`${itemClass}${active && !isRail ? " bg-primary-soft font-semibold text-primary" : ""}`}
          onClick={onNavigate}>
          <span>{item.label}</span>
          {count > 0 ? <span className="ml-auto rounded-full bg-amber-500 px-1.5 text-xs font-bold text-amber-950" aria-label={`${count} pending`}>{count > 99 ? "99+" : count}</span> : null}
        </Link>
        {hint && (
          <p id={hintId} className={`px-3 pb-2 text-xs leading-5 ${isRail ? "text-slate-300" : "text-text-muted"}`}>
            <strong>{tierLabels[item.guide.tier]}</strong> · {item.guide.task}
          </p>
        )}
        {guiding && item.action && (
          <Link href={item.action.href} onClick={onNavigate} className={`${itemClass} underline underline-offset-4`}>
            {item.action.label}
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-2 px-3 py-4 ${isRail ? "text-slate-200" : "min-h-0 flex-1 overflow-y-auto text-foreground"}`}>
      <label htmlFor={searchId} className="px-1 text-xs font-semibold">Find a workspace</label>
      <input id={searchId} type="search" value={search} onChange={(event) => setSearch(event.target.value)}
        placeholder="Try shift, TRIR or renewal"
        className={`min-h-11 w-full min-w-0 rounded-md border border-border bg-surface px-3 text-sm text-foreground placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 ${controlFocus}`} />
      {sections.length > 0 && (
        <label className="text-xs font-semibold">
          Workspace guide
          <select value={filter} onChange={event => setFilter(event.target.value)}
            className={`mt-2 block min-h-11 w-full min-w-0 rounded-md border border-border bg-surface px-2 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 ${controlFocus}`}>
            <option value="all">All workspaces</option>
            <option value="intake">Start a field record</option>
            <option value="Core">Core workflows</option>
            <option value="Connected">Connected workspaces</option>
            <option value="Plumbing">Limited features</option>
          </select>
        </label>
      )}
      {sections.length > 0 && guiding && (
        <div className="flex items-center justify-between gap-1 px-1 text-xs">
          <p role="status">{total ? `${total} ${total === 1 ? "match" : "matches"}` : "No matches in this view."}</p>
          <button type="button" className={`min-h-11 px-2 underline focus-visible:outline-none focus-visible:ring-2 ${controlFocus}`} onClick={() => {
            setFilter("all");
            setSearch("");
            document.getElementById(searchId)?.focus();
          }}>Clear filters</button>
        </div>
      )}
      {!organizationId ? <p className="px-1 text-sm" role="status">Choose an organization above to open your workspace.</p> : null}
      {organizationId && isLoading ? <p className="px-1 text-sm" role="status">Loading navigation…</p> : null}
      {isError ? <div className="px-1 text-sm" role="alert"><p>Navigation could not be loaded.</p><button type="button" onClick={() => void refetch()} className="min-h-11 underline">Try again</button></div> : null}
      {matches.map((section) => {
        if (section.title === "Overview") return <nav key={section.title} aria-label="Overview">{section.items.map(renderLink)}</nav>;
        const current = sectionShouldExpandByDefault(section, pathname);
        return (
          <details key={`${section.title}:${pathname}:${guiding}`} open={current || guiding}
            className={section.cluster === "secondary" ? `mt-4 border-t pt-4 ${isRail ? "border-slate-700" : "border-border"}` : ""}>
            <summary className={`min-h-11 cursor-pointer rounded-md px-2 py-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 ${isRail ? "marker:text-primary-on-dark focus-visible:ring-primary-on-dark" : "marker:text-primary focus-visible:ring-focus"} ${current ? isRail ? "text-primary-on-dark" : "text-primary" : ""}`}>
              {section.title}
            </summary>
            <nav aria-label={section.ariaLabel ?? section.title} className={`ml-3 flex flex-col gap-1 border-l pl-2 ${isRail ? "border-slate-700" : "border-border"}`}>
              {section.items.map(renderLink)}
            </nav>
          </details>
        );
      })}
    </div>
  );
}
