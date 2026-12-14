import type { DashboardNavSection } from "@/lib/dashboard-nav-links";
import type { intakeActions } from "./field-intake";

export const tierLabels = {
  Core: "Core workflow",
  Connected: "Connected workspace",
  Plumbing: "Limited feature",
} as const;

type Tier = keyof typeof tierLabels;
type Guide = { tier: Tier; task: string; keywords: string };
const core = (task: string, keywords = ""): Guide => ({ tier: "Core", task, keywords });
const linked = (task: string, keywords = ""): Guide => ({ tier: "Connected", task, keywords });
const limited = (task: string, keywords = ""): Guide => ({ tier: "Plumbing", task, keywords });

// Reviewed against docs/module-maturity.md. Descriptions never introduce routes.
export const workspaceGuide: Record<string, Guide> = {
  "/dashboard": core("Switch between the desk queue and field launcher.", "home today"),
  "/dashboard/tasks": core("Find your due dates, renewals and pending reviews.", "overdue queue assignments"),
  "/dashboard/capa": core("Assign an action, check shift evidence and verify completion.", "handoff challenge dispute"),
  "/dashboard/approvals": core("Review pending steps and escalations for actions and permits.", "inbox approve reject"),
  "/dashboard/incidents": core("Report an event, investigate causes and follow linked actions.", "near miss five whys fishbone"),
  "/dashboard/observations": core("Record a concern and assign follow-up.", "recognition field notes"),
  "/dashboard/audits": linked("Track audit plans, findings and follow-up work.", "nonconformance"),
  "/dashboard/inspections": core("Schedule an inspection and review its status.", "checklist"),
  "/dashboard/assurance": linked("Compare certificates, external audits and open actions.", "certification body"),
  "/dashboard/management-review": linked("Record meeting decisions, actions and the next review."),
  "/dashboard/program": linked("Review scope, performance measures and external parties.", "KPI"),
  "/dashboard/planning": linked("Connect hazards, risks, objectives, indicators and controls.", "KPI"),
  "/dashboard/risk-assessments": linked("Compare inherent and residual ratings for task steps.", "JSA"),
  "/dashboard/permits": linked("Track work authorization, approvals and expiry.", "permit to work"),
  "/dashboard/environment": linked("Review aspects, obligations and monitoring results."),
  "/dashboard/environmental-permits": linked("Track conditions and renewal dates. Filing stays external."),
  "/dashboard/chemicals": limited("Inventory and hazard fields only. No agency submission.", "SDS EPCRA HCS Tier II"),
  "/dashboard/heat-program": linked("Review checklist and condition logs. No compliance decision.", "NEP"),
  "/dashboard/training": linked("Check completions and renewals from learning records.", "LMS"),
  "/dashboard/contractors": linked("Review credential expiry and renewal dates.", "external party"),
  "/dashboard/emergency": linked("Review scenarios, drill records and contacts."),
  "/dashboard/moc": linked("Record a proposed change and its planning fields.", "MOC"),
  "/dashboard/analytics": linked("Compare leading indicators, escalations and follow-up times.", "analytics SLA"),
  "/dashboard/analytics/incidence-rates": linked("Review establishment hours and TRIR calculations. No agency filing.", "monthly annual"),
  "/dashboard/documents": core("Review document metadata and retirement status."),
  "/dashboard/audit-trail": core("Trace recorded changes by actor and entity. Coverage varies.", "event history audit log"),
  "/dashboard/rag": linked("Search policy excerpts and review sources for AI drafts.", "RAG retrieval"),
  "/dashboard/retention": linked("Inspect policies for scheduled record handling.", "anonymize deletion"),
  "/dashboard/import": limited("Simple CSV intake for hazards and aspects only.", "bulk"),
  "/dashboard/integrations": linked("Inspect event errors, mappings, roster drift and identity settings.", "SCIM OIDC HRIS LMS Context Sync webhook"),
  "/dashboard/privacy-requests": limited("Track intake and status. Erasure and export stay manual.", "DSAR"),
  "/dashboard/context": linked("Review scope, issues and interested parties."),
  "/dashboard/workflow-catalog": linked("Read the transition rules for registered workflows.", "status lifecycle"),
};

export function findWorkspaces(
  sections: readonly DashboardNavSection[],
  actions: ReturnType<typeof intakeActions>,
  query: string,
  filter: string,
) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  // Start from the server-filtered menu. A search can only narrow it.
  return sections.map(section => ({
    ...section,
    items: section.items.flatMap(item => {
      const guide = workspaceGuide[item.href];
      if (!guide) return [];
      const action = actions.find(candidate => candidate.href === item.href + "/new");
      if (filter === "intake" ? !action : filter !== "all" && filter !== guide.tier) return [];
      const words = [section.title, item.label, guide.task, guide.keywords, action?.label].join(" ").toLowerCase();
      if (!terms.every(term => words.includes(term))) return [];
      return [{ ...item, guide, action }];
    }),
  })).filter(section => section.items.length > 0);
}
