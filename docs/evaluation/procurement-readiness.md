# Procurement readiness (strategy Pack)

This document implements the **business and GTM** recommendations from the internal critique Pack (strategy PDF; not shipped in the public repo).

It covers: ROI framing, pilot structure, economic moat narrative, implementation methodology, and repository presentation—**without** overstating shipped product scope.

**Technical counterpart:** [architecture-map.md](../engineering/architecture-map.md).

**PortCo module value & pilot pack:** [portco-module-value-assessment.md](portco-module-value-assessment.md) — Tier 1 scope, UAT sign-off, integration budget, regulatory boundary.

**Market / competitor snapshot (engineering-grounded):** [competitive-intelligence-market-viability.md](../history/competitive-intelligence-market-viability.md).

---

## 1. Positioning (replace generic “AI EHS”)

**Preferred phrase:** *Self-hosted corporate EHS management* — emphasizes finding work, incident-to-corrective-action traceability, and ownership of records. **“Autonomous”** here means **scheduled reliability, SLA escalation records, integrations, and field outbox replay**, with optional **proposal-only AI** ([README](../../README.md), [docs/workflows/ai-governed-intake.md](../workflows/ai-governed-intake.md))—not LLM-owned approvals or regulatory transitions.

**Category label (RFP consistency):** **IMS-style EHS console** — integrated management system breadth for incidents, CAPA, permits, training, and audit evidence in one Postgres schema. **Not** a full **EHSQ suite replacement** (occupational health clinic depth, agency e-filing, no-code workflow design)—see [portco-module-value-assessment.md](portco-module-value-assessment.md) and §12 below.

**Product names:** **Autonomous EHS** (repo and diligence), **EHS Console** (signed-in UI and [user manual](../workflows/user-manual-ehs-console.md)).

**Supporting line:** *Find work, connect incidents to corrective actions, and retain ownership of records.* People remain accountable for approvals, investigation closure, and effectiveness verification.

**Open source evergreen:** Apache 2.0, migrations in-repo, and published governance ([`docs/engineering/GOVERNANCE.md`](../engineering/GOVERNANCE.md), [`open-source-tco.md`](open-source-tco.md)) support **tenant-owned longevity** and forkability—distinct from per-seat SaaS lock-in, without implying zero ops or a commercial support SLA unless your org contracts for one separately.

---

## 2. Implementation methodology (for enterprise pilots)

| Phase | Activities |
|-------|------------|
| **Discover** | Map sites, existing OSHA/ISO evidence stores, current incident/CAPA flow, roles (EHS, ops, HR). |
| **Configure** | Orgs, sites (`establishment`), RBAC roles, retention policy (with counsel on jurisdictional rules). |
| **Integrate** | Start from [`integration`](../../src/server/trpc/routers/integration.ts) event patterns; plan LMS/HRIS/ERP connectors per tenant. **Diligence appendix:** [procurement-integrations-appendix.md](procurement-integrations-appendix.md) (HRIS limits, Context Sync vs MCP). |
| **Verify** | User acceptance on incidents → CAPA → audit evidence chain; run parallel reporting vs legacy tools until cutover. Deeper staging checklist: [qa/staging-uat-desk-to-field.md](../qa/staging-uat-desk-to-field.md); transactional audit expectations (`writeAuditLog`): [qa/mutation-auditability-matrix.md](../qa/mutation-auditability-matrix.md). |
| **Operate** | Monitor `audit_log`, retention runs, cron health; periodic access reviews. |

---

## 3. Onboarding & customer success (lightweight)

- **Orientation:** [Public read-only walkthrough](../engineering/github-pages-demo.md) with synthetic examples; this does not validate authentication or operational workflows.
- **Technical onboarding:** [Local full-app demo](../../README.md#run-the-application-locally) (`demo:up`) or [self-hosted deployment](../runbooks/self-host-quickstart.md), with runtime health and protected-route acceptance.
- **Org onboarding:** First admin signup + `db:seed` linking; document RBAC role intent in internal runbooks (avoid exposing permission keys to end users—see [ehs-technical-writer](../../.cursor/skills/ehs-technical-writer-enablement/SKILL.md)).

---

## 4. Enterprise deployment path

- **Full application:** Tenant-operated Next.js application with authentication, RBAC, and PostgreSQL. Use the [Docker/GHCR package and self-host guide](../runbooks/self-host-quickstart.md), `deploy/k8s/`, and Terraform starters as appropriate; cron jobs call secured `/api/cron/*` routes.
- **Optional provider hosting:** Operators may choose managed infrastructure, including Vercel, with their own database and credentials. The repository does not supply a managed SaaS service or support SLA.
- **Public walkthrough:** [GitHub Pages](../engineering/github-pages-demo.md) serves only static synthetic records; it is separate from the full application and its deployment verification.

**SSO:** Optional **OIDC** via Better Auth Generic OAuth when `OIDC_*` env vars are set ([OIDC configuration and JIT rules](../runbooks/OIDC_JIT_PROVISIONING.md)). **Default:** new users require org membership (admin invite or seed)—no automatic tenant provisioning. **Optional:** JIT provisioning when `OIDC_JIT_ENABLED=true` and related env vars are set—review with IdP owners and counsel before production ([OIDC_JIT_PROVISIONING.md](../runbooks/OIDC_JIT_PROVISIONING.md)). **SCIM** Users/Groups (MVP) ships for PortCo identity—see [hris-portco-integration-playbook.md](../roadmap/hris-portco-integration-playbook.md).

### Customer-facing integrations vs internal Cursor tooling

**Procurement and RFP diligence** should distinguish what the **tenant** receives from what **engineering** uses to build and operate the product.

| Scope | Examples in this repo | Diligence framing |
|-------|----------------------|-------------------|
| **Customer / tenant integrations** | SSO (OIDC pilot), [`integration`](../../src/server/trpc/routers/integration.ts) patterns, inbound envelopes and webhooks, HRIS/sync services, exports and audit evidence chains | Part of **solution fit**, security review, and DPIA / BAA discussions as applicable |
| **Internal engineering tooling only** | Cursor **MCP servers** (Vercel, Neon, clouds, Slack), IDE “tool connections,” [`@cursor/sdk`](https://cursor.com/docs) automation for internal bots | **Vendor toolchain** for contributors—**not** something you list as a customer integration unless you explicitly resell or embed it (this repo does **not**) |

**Operational note:** Application verification and container publication use **GitHub Actions**; controlled promotion supports **EKS** and optional **Vercel** per [docs/engineering/REPO_SETUP.md](../engineering/REPO_SETUP.md). Cursor connections are **optional ergonomics** around those systems; they must not become a shadow path for production secrets or approvals. See **[cursor-tool-connections-deployment.md](../engineering/cursor-tool-connections-deployment.md)**.

### Staging acceptance / QA artifacts

QA dossiers retain historical navigation names and evidence. Use the [current user manual](../workflows/user-manual-ehs-console.md) for corporate work areas and exercise the deployed application for fresh acceptance; the static walkthrough is not operational UAT.

- **Business-facing staging / UAT checklist:** [staging-uat-desk-to-field.md](../qa/staging-uat-desk-to-field.md) — desk-to-field acceptance for pilots and releases.
- **Mutation auditability inventory:** [mutation-auditability-matrix.md](../qa/mutation-auditability-matrix.md) — which IMS mutations write `audit_log` (spot-check for procurement evidence; coverage is intentionally partial per [docs/regulatory/COMPLIANCE.md](../regulatory/COMPLIANCE.md)).
<!-- claim-lint:ignore-start reason="Buyer-clarity clause enumerates disclaimers (R-005 negation)" -->
- **Buyer clarity:** UAT scope should not imply the app is an **agency system of record** or filing-ready regulator submission path unless counsel and the customer define that outside the product—see disclaimers in [docs/regulatory/COMPLIANCE.md](../regulatory/COMPLIANCE.md) (product positioning table and residual risks).
<!-- claim-lint:ignore-end -->

---

## 5. Governance model

- **System of record:** PostgreSQL + migrations ([ehs-ims-conventions](../../.cursor/rules/ehs-ims-conventions.mdc)).
- **Segregation of duties:** RBAC + sensitive incident reads ([docs/regulatory/COMPLIANCE.md](../regulatory/COMPLIANCE.md)).
- **Legal hold / retention:** `data_retention_policy`, cron, audit trail—counsel validates timelines.

---

## 6. ROI worksheet (fill with customer data)

| Metric | Before | After (pilot target) | Notes |
|--------|--------|----------------------|--------|
| Incident closeout time (median days) | | | Pull from `incident` dates; verify definition with customer. |
| CAPA cycle time | | | `corrective_action` status history + due dates. |
| Contractor onboarding days | | | **Wedge** metric—once contractor module milestones exist. |
| Audit preparation hours / year | | | Internal audit programme + evidence attachments. |
| Repeat findings rate | | | Link findings to CAPA effectiveness reviews. |

Use this table in **oneFacility pilots** (PDF pilot case study standard).

---

## 7. Pilot case study template (proof beats positioning)

1. **Scope:** One site or one workflow (e.g. incident → CAPA → closure evidence).
2. **Baseline:** Process map + time study + baseline KPIs (above table).
3. **Intervention:** Dates live on Autonomous EHS; training for roles; integrations cutover plan.
4. **Results:** Measured deltas + qualitative adoption (supervisor quotes).
5. **Artifacts:** Redacted screenshots, anonymized metrics—align with privacy policy.

Filled template: [case-studies/pilot-template.md](../case-studies/pilot-template.md). Store approved narratives under `docs/case-studies/`.

---

## 8. Economic moat (investor Q&A)

Honest **strong answers** aligned to this repo:

| Moat angle | Why it fits |
|------------|-------------|
| **Embedded operational data** | Incident/CAPA/training/audit graph in one Postgres schema—switching cost once workflows run here. |
| **Defensible evidence chain** | `audit_log` + retention + RBAC—hard to replicate with ad hoc spreadsheets + chatbots. |
| **Workflow + AI boundary** | Deterministic transitions + validated LLM outputs reduce “thin wrapper” risk. |
| **Compliance depth** | OSHA injury/illness sidecar + retention services **shipped**; **Plumbing chemical inventory UI** with HCS 2024 / EPCRA 2027 hazard classes (programme-of-record, not EPA submission); **Heat NEP Appendix I** and **ISO 14001:2026 transition** programme aids **shipped**—see [module-maturity.md](../module-maturity.md), [regulatory/](../regulatory/), [docs/regulatory/COMPLIANCE.md](../regulatory/COMPLIANCE.md). |

Avoid claiming **contractor network effects** until network features exist.

---

## 9. Initial wedge: contractor compliance (PDF §5)

**Strategic focus:** High-friction contractor onboarding, training proof, insurance/permit tracking, renewals.

**Current codebase:** `external_party` + credentials + HRIS contractor sync (`hris_contractor_sync`) + renewal queue on `/dashboard/contractors`. **Roadmap:** visitor kiosks, native VMS OAuth.

---

## 10. Repository presentation checklist (PDF)

| Item | Location / action |
|------|-------------------|
| Strong README | [README.md](../../README.md) — positioning + links |
| Architecture diagrams | [architecture-map.md](../engineering/architecture-map.md) |
| Workflow examples | [workflow-depth.md](../workflows/workflow-depth.md) |
| Deployment | README + [devops-sre](../../.cursor/skills/devops-sre/SKILL.md) + optional [cursor-tool-connections-deployment](../engineering/cursor-tool-connections-deployment.md) (Cursor MCP scope) |
| Product screenshots | [Asset inventory](../assets/README.md); verify capture date and scope before using as current UI evidence |
| Use case documentation | [user-manual-ehs-console.md](../workflows/user-manual-ehs-console.md) |
| Case studies | [Synthetic narratives and pilot template](../case-studies/); no customer outcome claim |
| OSS / TCO snapshot | [`open-source-tco.md`](open-source-tco.md) |
| OSS governance & evergreen intent | [`docs/engineering/GOVERNANCE.md`](../engineering/GOVERNANCE.md) |
| Self-host reference deployment | [`self-host-quickstart.md`](../runbooks/self-host-quickstart.md) |
| Integration inbound contract | [`integration-inbound-contract.md`](../integrations/integration-inbound-contract.md) |

## 11. Security diligence pointers

For **SAST / appsec** reviews, point auditors to [SECURITY.md](../../.github/SECURITY.md), [devsecops-sast skill](../../.cursor/skills/devsecops-sast-audit/SKILL.md), and high-risk paths: [`proxy.ts`](../../src/proxy.ts), auth, tRPC context, cron auth, RAG ingest URLs, `safeAppRelativePath` for redirects.

---

## 12. RFP / diligence risk register (honest gaps)

**Coupling rule (ADR-S-001).** Any tier change in
[`module-maturity.md`](../module-maturity.md) requires an update to this
section in the same change; `scripts/module-maturity-check.mjs` enforces the
coupling when a PR base ref is present. This register catalogues residual
gaps behind the tier map, framed as buyer-facing negations of the R-005
banned claims.

<!-- claim-lint:ignore-start reason="§12 gap register enumerates R-005 prohibitions in negation form; only the ADR-S-001 lint should scan positive claim surfaces." -->
Use this in **enterprise questionnaires** so buyers do not assume filing-ready agency exports or suite breadth that is not yet shipped.

| Risk / question | Current state | Buyer-facing statement |
|-----------------|---------------|-------------------------|
| **OSHA agency-formatted electronic filing** | **`compliance.regulatoryOsha.agencyExportPlaceholder` only** — not submission-ready ([`docs/roadmap/ROADMAP.md`](../roadmap/ROADMAP.md) barriers, [`oshaAgencyExportScaffold.ts`](../../src/lib/regulatory/oshaAgencyExportScaffold.ts)). | Program data and internal injury/illness exports may be available; **direct agency submission formats** require counsel review and additional product work. |
| **Full DSAR automation** | Intake / policy surfaces exist; end-to-end export/erasure needs **counsel process** ([`docs/roadmap/ROADMAP.md`](../roadmap/ROADMAP.md)). | Privacy tooling is **governance-aligned**, not a one-click “erase everything” guarantee. |
| **Turnkey HRIS / Workday connector** | **iPaaS playbooks ship** ([`docs/runbooks/`](../runbooks/)); named vendor OAuth modules remain roadmap. Plan Workato/Boomi middleware + SCIM for PortCo pilots. Budget worksheet: [procurement-portco-integration-budget.md](procurement-portco-integration-budget.md). |
| **Customer MCP server** | **Context Sync REST** ships; native MCP server **does not** ([adr/0001-mcp-context-sync-strategy.md](../adr/0001-mcp-context-sync-strategy.md)). | Agent read access is **governed REST**, not MCP-branded; Cursor MCP is **internal dev tooling only**. |
| **Occupational health clinic depth** | Not targeted at Cority-class medical surveillance in v1. | Occupational health programs may need a **specialist module** or partner system. |
| **Environmental regulatory permits vs PTW** | **Permits to work** (`/dashboard/permits`) are **field authorization** (PTW). **Environmental permits** (`/dashboard/environmental-permits`) are a **regulatory register** (metadata, renewals, conditions)—**not** agency filing-ready by default (see [docs/regulatory/COMPLIANCE.md](../regulatory/COMPLIANCE.md)). | Buyers should map **Cority/Enablon-style** permit tracking to the environmental permit module + obligations/monitoring; **do not** conflate with PTW. |
| **Risk assessment / JSA roster** | Task- and site-based assessments with optional step rows; **not** a complete replacement for bowtie/LOPA tooling. | Position as **governed IMS register** with audit trail; depth vs Velocity/Intelex is **customer validation** in pilot. |
| **Heat NEP / federal heat standard** | **Appendix I program aid shipped** ([`docs/regulatory/heat-nep-cpl-03-00-024.md`](../regulatory/heat-nep-cpl-03-00-024.md)); Cal/OSHA heat rule engine and final federal heat standard **not** claimed. | Programme self-audit for inspection readiness; **not** a compliance determination. |
| **EPCRA Tier II / Tier2 Submit** | **Plumbing chemicals UI + 2027 hazard catalog shipped**; Tier2 Submit / EPA e-filing **not** claimed ([`docs/regulatory/epcra-hazard-categories-2027.md`](../regulatory/epcra-hazard-categories-2027.md)). | Internal programme inventory toward RY2027; customers submit to agencies. |
| **ISO 14001:2026 certification / CB transition** | **Context / aspect / MOC Clause 6.3 fields shipped** as transition aids ([`docs/regulatory/iso-14001-2026-transition.md`](../regulatory/iso-14001-2026-transition.md)); **not** a certification body. | Supports transition programme evidence; CB audits remain external (~2029 window). |
<!-- claim-lint:ignore-end -->

Track resolution in [`docs/evaluation/barrier-resolution-playbook.md`](barrier-resolution-playbook.md) when owners are assigned. Marketing / GTM claims that reference any Plumbing or Gated row above must first satisfy [`docs/lifecycle/promotion-packet.md`](../lifecycle/promotion-packet.md) (six artifacts + counsel exception where required).
