# Autonomous EHS Management

A self-hosted Next.js and TypeScript application for recording incidents, assigning corrective actions and reviewing evidence across shifts. Better Auth identifies the user. Organization-scoped tRPC procedures enforce permissions and store records in PostgreSQL through Drizzle. People decide whether to verify a repair. Optional AI can draft wording.

**[Try the shift handoff business demo](https://safetymp.github.io/Autonomous-EHS-Management/)** · The separate [Pages simulation](demo/) uses fictional records in browser memory. Compare missed calls, repeat requests and pilot costs without signing in or changing application data.

[Quick start](#run-the-application-locally) · [Field workflow](#follow-a-field-record) · [Shift review](#try-shift-evidence-review) · [Architecture](#request-path) · [Dashboard](#dashboard-workflows) · [Setup and services](#services-and-operations) · [Tests](#test-and-contribute)

## Trace a corrective action

| Layer | Start here |
| --- | --- |
| Interface | [Dashboard](src/app/dashboard/) and [corrective action register](src/app/dashboard/capa/page.tsx) |
| API | [Router registry](src/server/trpc/root.ts), [incident intake](src/server/trpc/routers/incident.ts) and [corrective actions](src/server/trpc/routers/capa.ts) |
| State | [Transition rules](src/lib/workflow/capaTransitions.ts), [shift history](src/server/trpc/routers/shiftReview.ts) and [database schema](src/server/db/schema.ts) |
| Tests | [Verification and audit writes](tests/integration/trpc/capa-verification.test.ts) and [PostgreSQL integration](tests/integration/trpc/capa-postgres.test.ts) |

During verification, the server locks the action before reading its shift history. The app and the simulation share the [entry count check](demo/revision-review.mjs). A stale count stops the write. A matching count establishes freshness only. [Shift records are optional](docs/workflows/shift-evidence.md).

## Run the application locally

Use Node.js 22, npm 10.9.2 and Docker with Compose.

```sh
git clone https://github.com/SafetyMP/Autonomous-EHS-Management.git
cd Autonomous-EHS-Management
npm ci
cp deploy/env/.env.demo.example .env.local
```

In `.env.local`, set a unique `BETTER_AUTH_SECRET` of at least 32 characters and change `DEMO_ADMIN_PASSWORD`. Keep `DATABASE_USE_PG=1` and the local database at `127.0.0.1:5433`. Read the [upgrade guide](docs/runbooks/postgres-upgrade.md) before reusing a database.

```sh
npm run demo:up
npm run dev
```

`demo:up` starts PostgreSQL, migrates it and seeds local accounts. Choose **Try demo admin** at [local sign-in](http://localhost:3000/sign-in). Stop the server with Ctrl+C, then run `docker compose --project-directory . -f deploy/docker-compose.demo.yml stop`. Disable demo mode in production.

### Follow a field record

**Without a database**, open **Technical → Try the field workspace** in the business demo. Choose **Report incident**, start the investigation and switch the proposed deadline from eight days to seven. The same action now appears in Maya’s field queue. Change the owner, progress the work and compare a current observer with an independent reviewer. The controls use example permissions and records in browser memory.

**In the signed-in app**, choose an organization and use **Find a workspace** in the sidebar or mobile menu. Search by task, such as “shift evidence” or “credential expiry”. **Workspace guide → Start a field record** shows only the creation shortcuts available to this account. **Clear filters** restores the server-selected menu. A desk or field home preference changes the landing view. The server still controls menu and operation permissions.

1. Use **Report incident** with `incident:create`. Open the new record with `incident:read`. The incident starts open. With `incident:update`, start the investigation and record causes. Sensitive fields require `incident:read_sensitive`. Closing later requires both a root cause summary and a closure justification of at least 20 characters each.
2. In [Linked corrective actions](src/components/dashboard/incident-linked-capa-section.tsx), use `capa:create` to add a planned action. Its detail page links back to the incident. For an initial owner, deadline or plan approval chain, use the **Corrective actions** register and choose the incident as the source. Standalone actions need at least 20 characters explaining their purpose.
3. Check the owner’s **Tasks & reviews**. The [personal queue](src/server/services/tasks/actionQueueQuery.ts) selects assigned actions pending approval, planned or in progress. The [field strip](src/components/dashboard/dashboard-action-queue-field-strip.tsx) shows up to three pending approvals and overdue actions or actions due within seven days. An undated action can appear on the desk and be absent from the field strip.
4. With `capa:update`, progress a planned action through **Start work** and completion. A pending plan requires approval first. A completed action leaves the pending queue. Its shift review, effectiveness verification and the source incident’s closure are separate decisions.

<details>
<summary><strong>Other field records</strong> · Observations, inspections, permits and offline retry</summary>

| Start | Follow the work |
| --- | --- |
| **Log observation** | Set a member and follow-up date in the [observation detail](src/app/dashboard/observations/%5BobservationId%5D/page.tsx). Linking an existing action requires `safety_observation:update` and `capa:read`. The open observation becomes acknowledged. A closed observation stays closed. |
| **Start inspection** | The [inspection](src/server/trpc/routers/inspection.ts) starts scheduled. Assign a lead, start it and then complete it. Cancellation is available before completion. The status mutation needs `inspection:update`. |
| **New permit** | Create a draft with a valid time window. Use `work_permit:update` to submit to named approvers. The assigned reviewer uses **Approvals** with `work_permit:approve`. Direct status changes cannot activate the permit. The environmental register has a separate workflow. |
| **Offline retry** | Set `NEXT_PUBLIC_FIELD_OUTBOX=1` before building. The [IndexedDB queue](src/lib/offline/fieldOutbox.ts) covers selected creates, inspection status and permit submissions. Reconnect and inspect [replay results](src/components/field-outbox-global-sync.tsx). A queued item still needs server validation. Resolve permission, conflict or input errors before retrying. |

</details>

### Try Shift evidence review

Open **Actions & approvals → Corrective actions (CAPA)** and select a **completed** action awaiting verification. A fresh [demo seed](scripts/seed-demo.ts) includes “JHA and tooling kit for high-torque valve work”. Open [Shift evidence review](src/components/dashboard/shift-review-panel.tsx) on the action details page. Verified actions show a read-only history.

Use separate accounts in the same organization. The server records each signed-in user’s identity, so even a demo administrator with every [permission](src/lib/rbac.ts) cannot perform every role alone.

| Step | Required permissions | Identity and evidence checks |
| --- | --- | --- |
| Read the packet | `capa:read` | Open the same action in each account. |
| Issue a condition or add an observation | `capa:read` + `capa:update` | The issuer can raise a concern. Someone else must supply supporting observations. |
| Resolve a concern | `capa:read` + `capa:approve` | A person other than the reporter records the resolution against the observation ID. |
| Record the packet review | `capa:read` + `capa:approve` | The reviewer must be outside the current observer list. Both shifts must support the current condition and all concerns must be resolved. |

**Verify effectiveness** is a separate decision. The form reads the packet with `capa:read`. The [status change](src/server/trpc/routers/capa.ts) requires `capa:update` and verification notes of at least 20 characters after trimming. A packet and its review are optional for this transition. If entries exist, acknowledge the current entry number in the form. A stale save requires [checking the new entries](docs/workflows/shift-evidence.md) before trying again.

## Request path

1. The [App Router](src/app/) hosts sign-in and the authenticated [dashboard shell](src/components/dashboard-chrome.tsx). The [navigation filter](src/lib/dashboard-nav-filter.ts) uses a server-provided layout. A visible link alone grants no access.
2. [React Query and tRPC](src/trpc/) call the [router registry](src/server/trpc/root.ts). [Better Auth](src/server/auth.ts) supplies the session. [Request context](src/server/trpc/context.ts), [protected procedures](src/server/trpc/init.ts) and [role permissions](src/lib/rbac.ts) control scoped operations.
3. [Domain services](src/server/services/) implement workflow checks, automation and audit writes. [Drizzle](src/server/db/) persists records in PostgreSQL. [REST handlers](src/app/api/) cover identity provisioning, inbound events, Context Sync, jobs and health.
4. [Pages](demo/) is a separate static client. **Technical → Explore 33 modules and services** maps the application, previews two menus and calculates a sample rate. The [workspace example](demo/workspace.mjs) uses compiled app rules for search, launches, queue priority and transitions. Run `node scripts/pages-workspace.mjs` after changing those [browser-safe inputs](scripts/pages-workspace.mjs). The [parity tests](tests/unit/pages-workspace.test.ts) check the generated file and example results. The application and Pages have separate deployment paths.

## Dashboard workflows

The [Workspace guide](src/components/dashboard-grouped-nav.tsx) filters the [visible menu by maturity](src/lib/dashboard/workspace-guide.ts) and reuses the [field launcher's permission checks](src/lib/dashboard/field-intake.ts) for intake shortcuts. See the [navigation tests](tests/unit/dashboard/workspace-guide.test.ts).

To reproduce the demo’s rate calculation, open **Reports & evidence → Incidence rates**. Select the establishment and year, save annual hours and choose **Compute and save snapshot** with an authorized test account. Compare two recordable cases over 200,000 hours (rate 2) with 400,000 (rate 1). A complete twelve-month grid replaces annual hours. A partial grid keeps the annual total and reports a warning. Zero hours yields no rate. The example fixes the case count. The server derives it from [recordable data](src/server/services/complianceRecordableDrivers.ts).

Expand a work area for its entry points and tests. [Core](docs/module-maturity.md) means a full workflow or register. **Connected** features link into other workflows. **Plumbing** marks a limited implementation. A navigation or catalog check covers only that part of a feature. See the [user manual](docs/workflows/user-manual-ehs-console.md) for screen-by-screen instructions.

<details>
<summary><strong>Overview</strong> · Desk and field navigation</summary>

| Feature · scope | What to inspect | Implementation | Test scope |
| --- | --- | --- | --- |
| **Overview** · Core | A desk queue highlights pending approvals and overdue work. Field users get a shorter launcher. | [Page](src/app/dashboard/page.tsx) · [analytics.ts](src/server/trpc/routers/analytics.ts) · [organization.ts](src/server/trpc/routers/organization.ts) · [dashboard-nav-filter.ts](src/lib/dashboard-nav-filter.ts) | [Queue totals](tests/integration/trpc/analytics-command-center.test.ts) |

</details>

<details>
<summary><strong>Actions &amp; approvals</strong> · Tasks &amp; reviews, Corrective actions (CAPA), Approvals</summary>

| Feature · scope | What to inspect | Implementation | Test scope |
| --- | --- | --- | --- |
| **Tasks & reviews** · Core | One queue collects assignments, approval steps, renewals and upcoming reviews. | [Page](src/app/dashboard/tasks/page.tsx) · [tasks.ts](src/server/trpc/routers/tasks.ts) | [Queue filters](tests/integration/trpc/tasks-action-queue.test.ts) |
| **Corrective actions (CAPA)** · Core | Assign a corrective action from a finding or incident. Completion and verification are separate decisions. | [Page](src/app/dashboard/capa/page.tsx) · [capa.ts](src/server/trpc/routers/capa.ts) · [shiftReview.ts](src/server/trpc/routers/shiftReview.ts) · [capaTransitions.ts](src/lib/workflow/capaTransitions.ts) | [Verification writes](tests/integration/trpc/capa-verification.test.ts) |
| **Approvals** · Core | Approval steps control decisions for corrective actions, work permits and environmental permits. | [Page](src/app/dashboard/approvals/page.tsx) · [approval.ts](src/server/trpc/routers/approval.ts) · [approvalEscalation.ts](src/server/services/approvalEscalation.ts) | [Step decisions](tests/integration/trpc/approval-router.test.ts) |

</details>

<details>
<summary><strong>Incidents &amp; observations</strong> · Incidents, Observations</summary>

| Feature · scope | What to inspect | Implementation | Test scope |
| --- | --- | --- | --- |
| **Incidents** · Core | Capture a report, investigate causes with five whys or a fishbone diagram, then trace actions back to it. | [Page](src/app/dashboard/incidents/page.tsx) · [incident.ts](src/server/trpc/routers/incident.ts) | [Incident rules](tests/integration/trpc/incident-router.test.ts) |
| **Observations** · Core | Record a concern, assign follow-up and link a corrective action. Overdue follow-ups can escalate. | [Page](src/app/dashboard/observations/page.tsx) · [observation.ts](src/server/trpc/routers/observation.ts) · [observationFollowUpEscalation.ts](src/server/services/observationFollowUpEscalation.ts) | [Follow-up records](tests/integration/trpc/observation-router.test.ts) |

</details>

<details>
<summary><strong>Audits &amp; inspections</strong> · Internal audits, Inspections, Assurance, Management review</summary>

| Feature · scope | What to inspect | Implementation | Test scope |
| --- | --- | --- | --- |
| **Internal audits** · Connected | Plan an audit, record findings and follow linked actions. The audit trail separately records system events. | [Page](src/app/dashboard/audits/page.tsx) · [internalAudit.ts](src/server/trpc/routers/internalAudit.ts) | [List query](tests/integration/trpc/list-queries-router.test.ts) |
| **Inspections** · Core | Track inspections from scheduling through work in progress, completion or cancellation. | [Page](src/app/dashboard/inspections/page.tsx) · [inspection.ts](src/server/trpc/routers/inspection.ts) | [Transitions](tests/integration/trpc/inspection-router.test.ts) |
| **Assurance** · Connected | Review external audits and certificates alongside internal assurance work. | [Page](src/app/dashboard/assurance/page.tsx) · [program.ts](src/server/trpc/routers/program.ts) | [Navigation only](tests/unit/dashboard/cohesion.test.ts) |
| **Management review** · Connected | Record meeting inputs, decisions, follow-up actions and the next review. | [Page](src/app/dashboard/management-review/page.tsx) · [managementReview.ts](src/server/trpc/routers/managementReview.ts) | [Related queue](tests/integration/trpc/tasks-action-queue.test.ts) |

</details>

<details>
<summary><strong>Programs &amp; risks</strong> · Program overview, Planning, Risk assessments, Work permits (PTW), Environment, Environmental permits, Chemical inventory, Heat program aid, Training, Contractors, Emergency preparedness, Management of change</summary>

| Feature · scope | What to inspect | Implementation | Test scope |
| --- | --- | --- | --- |
| **Program overview** · Connected | Review program scope, measures and external parties from one index. | [Page](src/app/dashboard/program/page.tsx) · [program.ts](src/server/trpc/routers/program.ts) | [Navigation only](tests/unit/dashboard/cohesion.test.ts) |
| **Planning** · Connected | Connect hazards and risks to objectives, performance indicators and operational controls. | [Page](src/app/dashboard/planning/page.tsx) · [index.ts](src/server/trpc/routers/planning/index.ts) · [planning](src/server/trpc/routers/planning/) | [Hazard list](tests/integration/trpc/list-queries-router.test.ts) |
| **Risk assessments** · Connected | Record task steps and compare inherent and residual risk ratings. | [Page](src/app/dashboard/risk-assessments/page.tsx) · [riskRouter.ts](src/server/trpc/routers/planning/riskRouter.ts) | [Risk inputs](tests/integration/trpc/environmental-permit-and-risk-router.test.ts) |
| **Work permits (PTW)** · Connected | Route a work permit for approval and track its active period. Environmental permits have their own register. | [Page](src/app/dashboard/permits/page.tsx) · [permit.ts](src/server/trpc/routers/permit.ts) | [Permit workflow](tests/integration/trpc/permit-router.test.ts) |
| **Environment** · Connected | Track aspects, obligations, monitoring results and supporting documents. | [Page](src/app/dashboard/environment/page.tsx) · [aspect.ts](src/server/trpc/routers/aspect.ts) · [obligation.ts](src/server/trpc/routers/obligation.ts) · [environmentalMonitoring.ts](src/server/trpc/routers/environmentalMonitoring.ts) | [Obligation update](tests/integration/trpc/mutation-routers.test.ts) |
| **Environmental permits** · Connected | Keep permit conditions, renewal dates and withdrawal history in a program register. Agency filing stays external. | [Page](src/app/dashboard/environmental-permits/page.tsx) · [environmentalRegulatoryPermit.ts](src/server/trpc/routers/environmentalRegulatoryPermit.ts) | [Register rules](tests/integration/trpc/environmental-permit-and-risk-router.test.ts) |
| **Chemical inventory** · Plumbing | Store chemical inventory, safety data sheet references and hazard classifications. No agency submission. | [Page](src/app/dashboard/chemicals/page.tsx) · [chemicalInventoryRouter.ts](src/server/trpc/routers/chemicalInventoryRouter.ts) | [Catalog only](tests/unit/lib/regulatory/july2026Catalogs.test.ts) |
| **Heat program aid** · Connected | Keep a program checklist and condition log. This aid cannot determine compliance. | [Page](src/app/dashboard/heat-program/page.tsx) · [heatProgramRouter.ts](src/server/trpc/routers/heatProgramRouter.ts) | [Catalog only](tests/unit/lib/regulatory/july2026Catalogs.test.ts) |
| **Training** · Connected | Track training completions and renewal dates. An external learning system can supply records. | [Page](src/app/dashboard/training/page.tsx) · [training.ts](src/server/trpc/routers/training.ts) · [trainingCompletionIngest.ts](src/server/services/trainingCompletionIngest.ts) | [Ingest audit](tests/integration/services/training-completion-ingest-audit.test.ts) |
| **Contractors** · Connected | Connect external parties to credentials, expiration dates and a renewal queue. | [Page](src/app/dashboard/contractors/page.tsx) · [externalParty.ts](src/server/trpc/routers/externalParty.ts) | [Credential rules](tests/integration/trpc/external-party-router.test.ts) |
| **Emergency preparedness** · Connected | Record program scenarios and drills with follow-up references. | [Page](src/app/dashboard/emergency/page.tsx) · [program.ts](src/server/trpc/routers/program.ts) · [emergency.ts](src/server/trpc/routers/emergency.ts) | [Navigation only](tests/unit/dashboard/cohesion.test.ts) |
| **Management of change** · Connected | Document a proposed change, its planning fields and linked records. | [Page](src/app/dashboard/moc/page.tsx) · [program.ts](src/server/trpc/routers/program.ts) | [Navigation only](tests/unit/dashboard/cohesion.test.ts) |

</details>

<details>
<summary><strong>Reports &amp; evidence</strong> · Metrics, Incidence rates, Documents, Audit trail, Knowledge library, Retention</summary>

| Feature · scope | What to inspect | Implementation | Test scope |
| --- | --- | --- | --- |
| **Metrics** · Connected | Review leading indicators, overdue work and observation follow-up times. | [Page](src/app/dashboard/analytics/page.tsx) · [analytics.ts](src/server/trpc/routers/analytics.ts) · [analytics](src/server/services/analytics/) | [Indicator math](tests/integration/trpc/analytics-leading-indicators.test.ts) |
| **Incidence rates** · Connected | Compare recordable counts against hours worked by establishment and year. No agency filing. | [Page](src/app/dashboard/analytics/incidence-rates/page.tsx) · [establishmentRouter.ts](src/server/trpc/routers/establishmentRouter.ts) · [complianceMetricsRouter.ts](src/server/trpc/routers/complianceMetricsRouter.ts) · [complianceMetricTrir.ts](src/server/services/complianceMetricTrir.ts) | [Rate and hours](tests/unit/server/services/complianceMetricTrir.test.ts) |
| **Documents** · Core | Track document metadata through its lifecycle. Retirement blocks further edits. | [Page](src/app/dashboard/documents/page.tsx) · [document.ts](src/server/trpc/routers/document.ts) | [PostgreSQL writes](tests/integration/trpc/document-postgres.test.ts) |
| **Audit trail** · Core | Review recorded changes by actor and entity. Audit coverage varies by mutation. | [Page](src/app/dashboard/audit-trail/page.tsx) · [auditTrailRouter.ts](src/server/trpc/routers/auditTrailRouter.ts) · [mutation-auditability-matrix.md](docs/qa/mutation-auditability-matrix.md) | [Scoped reads](tests/integration/trpc/audit-trail-router.test.ts) |
| **Knowledge library** · Connected | Ingest policy excerpts, search chunks and optionally backfill vectors. Redaction defaults on. | [Page](src/app/dashboard/rag/page.tsx) · [rag.ts](src/server/trpc/routers/rag.ts) · [ragSearch.ts](src/server/services/ragSearch.ts) | [Backfill case](tests/integration/trpc/mutation-routers.test.ts) |
| **Retention** · Connected | Manage class-specific policies for scheduled retention work. | [Page](src/app/dashboard/retention/page.tsx) · [dataRetentionRouter.ts](src/server/trpc/routers/dataRetentionRouter.ts) · [dataRetention.ts](src/server/services/dataRetention.ts) | [PostgreSQL retention](tests/integration/trpc/retention-postgres.test.ts) |

</details>

<details>
<summary><strong>Administration</strong> · Import, Integrations, Privacy requests, Organization context (ISO 4), Workflow catalog</summary>

| Feature · scope | What to inspect | Implementation | Test scope |
| --- | --- | --- | --- |
| **Import** · Plumbing | A limited CSV importer accepts hazards and aspects. | [Page](src/app/dashboard/import/page.tsx) · [importData.ts](src/server/trpc/routers/importData.ts) | [Audit structure only](tests/integration/trpc/audit-matrix-greps.test.ts) |
| **Integrations** · Connected | Manage mappings, inspect failed events and compare roster drift. | [Page](src/app/dashboard/integrations/page.tsx) · [integration.ts](src/server/trpc/routers/integration.ts) | [Event handling](tests/integration/trpc/integration-router.test.ts) |
| **Privacy requests** · Plumbing | Record a request and track its status. Fulfillment, erasure and export remain manual. | [Page](src/app/dashboard/privacy-requests/page.tsx) · [dsarRouter.ts](src/server/trpc/routers/dsarRouter.ts) · [DSAR_PROCESS.md](docs/regulatory/DSAR_PROCESS.md) | [Tier check only](tests/unit/lifecycle/module-maturity.test.ts) |
| **Organization context (ISO 4)** · Connected | Record scope, issues and interested parties. Context Sync is a separate API. | [Page](src/app/dashboard/context/page.tsx) · [context.ts](src/server/trpc/routers/context.ts) | [Navigation only](tests/unit/dashboard/cohesion.test.ts) |
| **Workflow catalog** · Connected | Inspect encoded lifecycle rules for registered workflows. | [Page](src/app/dashboard/workflow-catalog/page.tsx) · [workflowCatalogRouter.ts](src/server/trpc/routers/workflowCatalogRouter.ts) · [workflow](src/lib/workflow/) | [Catalog consistency](tests/unit/workflow/catalog.test.ts) |

</details>

## Services and operations

Start with the [environment examples](deploy/env/) and [deployment guide](deploy/README.md). A local `GET /api/health` returns `database: "up"` after a successful database query or HTTP 503 on failure. If reads work and writes fail, check the active organization and permissions. With `DEMO_MODE=true`, `DEMO_READ_ONLY=true` blocks protected mutations. Disable demo mode in production and configure separate credentials and Upstash rate limiting.

<details>
<summary><strong>Operator checklist</strong> · Sign-in, connectors, jobs, optional models and evidence</summary>

| Surface | Configure and verify |
| --- | --- |
| Identity | Configure `OIDC_DISCOVERY_URL`, client ID and secret, then `NEXT_PUBLIC_ENTERPRISE_SSO=1` for the sign-in control. With JIT enabled, inspect claim rules under **Integrations → Multi-org OIDC JIT rules**. SCIM uses a separate organization token. Review [group mapping](src/components/dashboard/portco-identity-panel.tsx) before provisioning. |
| Connector ingress | Start with `npm run portco:pilot-verify`. Expect four checked samples and no requests. An authorized staging run with `-- --live` sends data and needs `PORTCO_PILOT_BASE_URL` and `INTEGRATION_INBOUND_SECRET`. Compare **Recent events**, **Failed events**, connector mappings and [Roster drift](src/components/dashboard/integrations-platform-panel.tsx) before replay. Confirm training completions in **Training**. |
| Context and delivery | The organization administrator controls Context Sync separately from ISO organization context. Check actor grants and version provenance via the [REST handlers](src/app/api/contextsync/). Outbound operational webhooks have separate organization destinations and event subscriptions. |
| Scheduling | Configure `CRON_SECRET` for the scheduled routes. Inspect **Integrations → Scheduled job health**. Durable queueing requires `PG_BOSS_ENABLED=true` and a separate worker connected to the same database. `JOB_QUEUE_ENABLED=true` alone provides development logging only. |
| Drafts and evidence | For governed proposals, configure the [AI gateway](src/lib/ai/gateway.ts), ingest approved excerpts into **Knowledge library** with `rag:ingest`, then review cited text with the required read and AI permissions. `NEXT_PUBLIC_LOCAL_INTAKE_SLM=1` reserves local routing and supplies no model. The evidence upload stub returns HTTP 501. Use references to material stored elsewhere. |

</details>

<details>
<summary><strong>Access &amp; intake services</strong> · Sessions &amp; organizations, Request limits, Offline field outbox, Worker consultation, Evidence references, Assisted intake, Injury and illness records</summary>

| Feature · scope | What to inspect | Implementation | Test scope |
| --- | --- | --- | --- |
| **Sessions & organizations** · Application | Better Auth resolves identity. Protected procedures check membership, permissions and organization scope. | [auth.ts](src/server/auth.ts) · [context.ts](src/server/trpc/context.ts) · [init.ts](src/server/trpc/init.ts) · [organization.ts](src/server/trpc/routers/organization.ts) · [rbac.ts](src/lib/rbac.ts) · [assertOrgScoped.ts](src/server/trpc/assertOrgScoped.ts) | [Role checks](tests/unit/rbac-permissions.test.ts) |
| **Request limits** · Production configuration | The request proxy and rate limit settings protect application entry points. | [proxy.ts](src/proxy.ts) · [env.ts](src/lib/env.ts) | [Configuration](tests/unit/lib/env-invariant-rate-limit.test.ts) |
| **Offline field outbox** · Optional client | A browser queue holds selected field operations in IndexedDB for retry. Photos stay outside this queue. | [fieldOutbox.ts](src/lib/offline/fieldOutbox.ts) · [mutationIdempotency.ts](src/server/services/mutationIdempotency.ts) | [Retry classes](tests/unit/lib/offline/outboxErrorKind.test.ts) |
| **Worker consultation** · API | Record worker input and connect it to an incident or objective. | [consultation.ts](src/server/trpc/routers/consultation.ts) | [Audit structure only](tests/integration/trpc/audit-matrix-greps.test.ts) |
| **Evidence references** · API + upload stub | The API stores metadata and URI references. The upload stub returns HTTP 501. | [ehsEvidence.ts](src/server/trpc/routers/ehsEvidence.ts) · [route.ts](src/app/api/evidence-upload-stub/route.ts) | [Scoped reads](tests/integration/trpc/read-scoped-routers.test.ts) |
| **Assisted intake** · Optional model | Suggest text for incidents, observations, inspections, permits, actions and aspects. People decide what to save. | [aiAssistant.ts](src/server/trpc/routers/aiAssistant.ts) · [aiDrafts.ts](src/server/trpc/routers/aiDrafts.ts) · [gateway.ts](src/lib/ai/gateway.ts) · [localIntakeSlm.ts](src/lib/ai/localIntakeSlm.ts) | [Draft requests](tests/integration/trpc/ai-assistant-router.test.ts) |
| **Injury and illness records** · API + filing scaffold | Keep regulated fields separate from incident reports. The sample agency layout is incomplete. | [complianceRouter.ts](src/server/trpc/routers/complianceRouter.ts) · [regulatoryOshaRouter.ts](src/server/trpc/routers/regulatoryOshaRouter.ts) | [Sample layout](tests/unit/regulatory/oshaAgencyExportScaffold.test.ts) |

</details>

<details>
<summary><strong>Integrations &amp; identity</strong> · OIDC and SCIM, Context Sync, Inbound HR and training, Connector pilot, Operational webhooks</summary>

| Feature · scope | What to inspect | Implementation | Test scope |
| --- | --- | --- | --- |
| **OIDC and SCIM** · Configured identity provider | Provision identities at sign-in and synchronize users and groups through SCIM. | [portcoIdentity.ts](src/server/trpc/routers/portcoIdentity.ts) · [oidcJitProvisioning.ts](src/server/services/oidcJitProvisioning.ts) · [v2](src/app/api/scim/v2/) | [Identity settings](tests/integration/trpc/portco-identity-router.test.ts) |
| **Context Sync** · Scoped REST + tRPC | Read artifacts, history, diffs and provenance under actor grants. The shipped interface is REST. A customer MCP server is absent. | [contextSyncProtocol.ts](src/server/trpc/routers/contextSyncProtocol.ts) · [contextsync](src/app/api/contextsync/) · [contextSync](src/server/services/contextSync/) | [Scoped artifacts](tests/integration/trpc/context-sync-protocol-router.test.ts) |
| **Inbound HR and training** · Configured integration | Accept roster snapshots, HR membership changes, contractor records and learning completions. | [route.ts](src/app/api/integration/inbound/route.ts) · [integrationInboundDispatch.ts](src/server/services/integrationInboundDispatch.ts) · [rosterReconciliation.ts](src/server/services/rosterReconciliation.ts) | [Dispatch cases](tests/unit/services/integrationInboundDispatch.test.ts) |
| **Connector pilot** · Local fixtures | Check sample Workday, ADP, BambooHR and contractor payloads. Native Workday OAuth remains unshipped. | [portco-pilot-verify.ts](scripts/portco-pilot-verify.ts) · [connectorPresets.ts](src/lib/integration/connectorPresets.ts) | [Fixture validation](tests/unit/lib/integration/portcoFixtures.test.ts) |
| **Operational webhooks** · Configured delivery | Route outgoing events to configured destinations with a signed payload. | [operationalWebhookDispatch.ts](src/server/services/operationalWebhookDispatch.ts) | [Mock delivery](tests/unit/server/services/operationalWebhookDispatch.test.ts) |

</details>

<details>
<summary><strong>Storage, jobs &amp; delivery</strong> · PostgreSQL &amp; migrations, Health &amp; scheduled work, Background jobs, Build &amp; deploy, Tests &amp; release gates, Workflow models</summary>

| Feature · scope | What to inspect | Implementation | Test scope |
| --- | --- | --- | --- |
| **PostgreSQL & migrations** · Local database | Drizzle stores application data in PostgreSQL. Migration and demo seed scripts prepare a local instance. | [schema.ts](src/server/db/schema.ts) · [drizzle](drizzle/) · [migrate.ts](scripts/migrate.ts) · [seed-demo.ts](scripts/seed-demo.ts) | [Database checks](tests/integration/trpc/capa-postgres.test.ts) |
| **Health & scheduled work** · Server routes | Health checks database reachability. Scheduled routes handle reminders, retention, metrics and roster reconciliation. | [route.ts](src/app/api/health/route.ts) · [cron](src/app/api/cron/) · [vercel.json](vercel.json) | [Cron authorization](tests/e2e/smoke/cron-auth.spec.ts) |
| **Background jobs** · Optional worker | A pg-boss worker handles retries, retention batches, HR ingestion and reconciliation. | [job-worker.ts](scripts/job-worker.ts) · [jobs](src/server/jobs/) | [Queue selection](tests/unit/jobs/queue.test.ts) |
| **Build & deploy** · Operator setup | The container runs standalone Next.js. Vercel uses a different output mode. Deployment examples need site configuration. | [Dockerfile](Dockerfile) · [nextOutputMode.ts](src/lib/nextOutputMode.ts) · [README.md](deploy/README.md) | [Output mode](tests/unit/lib/next-output-mode.test.ts) |
| **Tests & release gates** · Developer tools | CI separates dependency checks, unit tests and authenticated browser smoke from the static demo. | [ci.yml](.github/workflows/ci.yml) · [package.json](package.json) · [threat-model.yaml](specs/threat-model.yaml) · [README.md](docs/qa/README.md) | [Audit structure](tests/integration/trpc/audit-matrix-greps.test.ts) |
| **Workflow models** · Local Lean checks | Small models cover actions, approvals, documents, incidents, shift reviews and retention. | [README.md](formal/README.md) · [formal](formal/) | [Action rules](tests/unit/workflow/capaTransitions.test.ts) |

</details>

| Local task | Command and scope |
| --- | --- |
| Schema | Use `npm run db:generate` to propose migrations, review the SQL, then apply with `npm run db:migrate` against the intended local database. `npm run db:studio` opens Drizzle Studio. |
| Connector fixtures | `npm run portco:pilot-verify` checks samples locally. Live mode requires a configured inbound endpoint. |
| Background work | Start `npm run job:worker` only with pg-boss configured and `PG_BOSS_ENABLED=true`. Keep it separate from the web server. |
| Production build | `npm run build` builds the app. See [self-hosting](docs/runbooks/self-host-quickstart.md) for the standalone container, database and health checks. |
| Static demo | `python3 -m http.server 4173 --bind 127.0.0.1` from the repo root serves [the walkthrough](http://127.0.0.1:4173/demo/). No database required. |

## Test and contribute

- Run `npm run verify` for ESLint, TypeScript and Vitest. [Database and browser tests](docs/qa/README.md) need additional setup.
- Use `npm run test:unit -- tests/unit/application-scope.test.ts tests/unit/pages-workspace.test.ts` for the map, workflow and README checks. For database-backed verification, use a disposable database as described in [QA](docs/qa/README.md).
- Run `npm run test:e2e:smoke` against the seeded app with test credentials. Run `npm run test:e2e:a11y` for accessibility. Authenticated smoke cases may skip without credentials.
- With Lean available, `npm run verify:lean` checks selected models. Run `lean -DwarningAsError=true --run formal/Retention.lean` separately.
- For [Pages](docs/engineering/github-pages-demo.md), install Chromium with `npx playwright install chromium` and run `npm run test:pages`.
- Read the [architecture](docs/engineering/architecture-map.md), [contributor guide](.github/CONTRIBUTING.md) and [repository rules](AGENTS.md).

Check [module maturity](docs/module-maturity.md) and [reporting limits](docs/regulatory/COMPLIANCE.md) before deployment. The application makes no certification or agency filing determination.

[Documentation](docs/README.md) · [Self-hosting](docs/runbooks/self-host-quickstart.md) · [Releases](https://github.com/SafetyMP/Autonomous-EHS-Management/releases) · [Container](https://github.com/SafetyMP/Autonomous-EHS-Management/pkgs/container/autonomous-ehs-management%2Fehs-web) · [Support](.github/SUPPORT.md) · [Security](.github/SECURITY.md) · [Apache 2.0](LICENSE)
