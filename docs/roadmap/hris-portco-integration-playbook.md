# PortCo HRIS integration playbook

**Status:** Phase 1 identity **shipped**. Phase 2 iPaaS playbooks + fixtures **shipped** (`docs/runbooks/`, `tests/fixtures/integration/`). Phase 3 reconciliation, LMS→`training_record`, HRIS contractor sync **shipped**; native Workday OAuth remains optional roadmap.  
**Addresses:** CTO feedback on Workday/HRIS integrations for private-equity portfolio company (PortCo) adoption.  
**Related:** [procurement-integrations-appendix.md](../evaluation/procurement-integrations-appendix.md), [integration-connector-mapping.md](../integrations/integration-connector-mapping.md), [OIDC_JIT_PROVISIONING.md](../runbooks/OIDC_JIT_PROVISIONING.md), [JOB_QUEUE.md](../runbooks/JOB_QUEUE.md).

---

## 1. Executive summary

Autonomous EHS ships **PortCo integration plumbing** today: inbound webhook with v2 HRIS envelopes, SCIM Users/Groups (MVP), multi-org OIDC JIT claim rules, LMS→`training_record`, roster reconciliation, HRIS contractor sync, and the `/dashboard/integrations` operator UI.

It does **not** ship productized Workday, ADP, or BambooHR OAuth connectors — vendor transforms remain in customer iPaaS or SI middleware per [procurement-integrations-appendix.md](../evaluation/procurement-integrations-appendix.md).

**Phases 1–3 are shipped.** This playbook documents architecture, runbooks, and pilot operations:

1. **Phase 1** — PortCo-ready identity (SCIM, multi-org OIDC JIT, extended HRIS envelope).
2. **Phase 2** — Named connector packages via **iPaaS-first** recipes (Workday, ADP, BambooHR).
3. **Phase 3** — Reconciliation, LMS depth, contractor lifecycle.

---

## 2. Current state (baseline)

| Component | Location | Behavior |
|-----------|----------|----------|
| Inbound webhook | [`src/app/api/integration/inbound/route.ts`](../../src/app/api/integration/inbound/route.ts) | Bearer secret; Zod-validated envelopes (`hris_membership_sync`, `training_completion`, `hris_contractor_sync`, `roster_snapshot`) |
| HRIS envelope v2 | [`src/lib/integration/inboundEnvelope.ts`](../../src/lib/integration/inboundEnvelope.ts) | Joiner/mover/leaver fields: `externalWorkerId`, department, manager, `employmentStatus`, etc. |
| HRIS apply | [`src/server/services/hrisMembershipSyncIngest.ts`](../../src/server/services/hrisMembershipSyncIngest.ts) | Provisions joiners (user + membership); updates site/profile; `terminated` → `deprovisioned` + session revoke |
| SCIM 2.0 | [`src/app/api/scim/v2/`](../../src/app/api/scim/v2/) | Users CRUD; Groups GET/PATCH (members); group→role mapping in admin UI |
| OIDC JIT | [`src/server/services/oidcJitProvisioning.ts`](../../src/server/services/oidcJitProvisioning.ts) | DB claim rules per org + role; env fallback; fail-closed when no rule matches |
| Async processing | [`docs/runbooks/JOB_QUEUE.md`](../runbooks/JOB_QUEUE.md) | HRIS membership: `202` + pg-boss when `PG_BOSS_ENABLED=true`; other kinds inline |
| Roster reconcile | [`src/server/services/rosterReconciliation.ts`](../../src/server/services/rosterReconciliation.ts) | Snapshot ingest + drift detection; optional nightly cron (`/api/cron/integration-roster-reconcile`) |
| Operator UI | [`/dashboard/integrations`](../../src/app/dashboard/integrations/page.tsx) | Events, connector presets, SCIM/OIDC panel, roster drift, webhooks, export |

**Remaining gaps (optional):** native Workday OAuth, IdP-driven SCIM Group create (groups pre-seeded in UI today), roster auto-remediation, runtime connector-mapping transforms.

---

## 3. Target architecture

```mermaid
flowchart TB
  subgraph hris [Incumbent HRIS]
    WD[Workday]
    ADP[ADP]
    BHR[BambooHR]
  end

  subgraph ipaas [Customer iPaaS optional]
    WT[Workato / Boomi / Mule]
  end

  subgraph idp [Corporate IdP]
    Okta[Okta / Entra / Ping]
  end

  subgraph ehs [Autonomous EHS]
    SCIM["SCIM 2.0 /api/scim/v2\n(Phase 1)"]
    Inbound["POST /api/integration/inbound"]
    OIDC[Better Auth OIDC]
    Mem[(membership + site + profile)]
    Events[(integration_event)]
  end

  WD --> WT
  ADP --> WT
  BHR --> WT
  WT --> Inbound
  WD --> Okta
  Okta --> OIDC
  Okta --> SCIM
  Inbound --> Events
  Events --> Mem
  SCIM --> Mem
  OIDC --> Mem
```

**Principle:** Preserve the **canonical inbound envelope** pattern — vendor-specific transforms live in iPaaS or a thin connector worker, not in core app code, until native OAuth connectors (Phase 3 optional) justify maintenance.

---

## 4. Phase 1 — PortCo-ready identity (shipped)

### 4.1 SCIM 2.0 provisioning

**New surface:** `POST/PATCH/DELETE /api/scim/v2/Users`, `Groups` (or subset: Users + Group membership).

| Requirement | Design choice |
|-------------|---------------|
| Auth | Bearer token per org (`SCIM_BEARER_TOKEN` or rotatable secret in org settings table) |
| User create | Create `auth_user` + `membership` + default role template |
| User update | Email change policy per counsel; update display name / external id |
| Deactivate | Set membership inactive flag (new column) or revoke sessions — **counsel + IAM review** |
| Group → org + role | Map IdP group id to `(organizationId, roleSlug)` via `scim_group_mapping` table |
| Audit | Every SCIM mutation → `audit_log` |

**Schema migrations (Drizzle):**

- `membership.externalId` (HRIS worker id)
- `membership.status` enum: `active`, `suspended`, `deprovisioned`
- `membership.department`, `membership.jobTitle`, `membership.managerUserId` (nullable FK)
- `scim_group_mapping` (org id, idp group id, role slug)

**Permissions:** SCIM operations use service identity — not end-user RBAC.

**Non-goals in v1 SCIM:** PATCH complex nested enterprise extensions; bi-directional sync back to HRIS.

### 4.2 Multi-org OIDC JIT (design)

Extend [`oidcJitProvisioning.ts`](../../src/server/services/oidcJitProvisioning.ts):

| Today | Target |
|-------|--------|
| Single `OIDC_JIT_DEFAULT_ORG_ID` | IdP **group / claim → org + role** mapping table |
| Default role slug | Per-mapping role template |
| All IdP users → one org | PE portfolio: `legal_entity_id` claim → org UUID |

**Env / config:**

- `oidc_jit_claim_mapping` JSON or DB table: `{ "claim": "groups", "rules": [{ "match": "EHS-Plant-A", "organizationId": "...", "roleSlug": "supervisor" }] }`
- Fallback: deny JIT if no rule matches (fail closed for enterprise)

**Operational checklist:** Extend [OIDC_JIT_PROVISIONING.md](../runbooks/OIDC_JIT_PROVISIONING.md) with multi-org section when implemented.

### 4.3 Extended `hris_membership_sync` envelope (design)

Proposed v2 fields (backward compatible — all optional except existing required fields):

```typescript
{
  kind: "hris_membership_sync",
  organizationId: string,
  workerEmail: string,
  siteId?: string | null,
  externalWorkerId?: string | null,
  department?: string | null,
  jobTitle?: string | null,
  managerEmail?: string | null,
  costCenter?: string | null,
  employmentStatus?: "active" | "terminated" | "leave",
  idempotencyKey?: string
}
```

**Processing rules:**

- `employmentStatus: terminated` → suspend membership (after SCIM/JML policy defined); never hard-delete regulated history.
- `managerEmail` → resolve to `managerUserId` when manager exists in org.
- `externalWorkerId` → store on `membership.externalId`.

Requires Drizzle migration + updated [`hrisMembershipSyncIngest.ts`](../../src/server/services/hrisMembershipSyncIngest.ts) + envelope Zod schema version bump documented in connector mapping `schema_version`.

---

## 5. Phase 2 — Named connector packages (iPaaS-first, shipped)

Each **certified playbook** includes: field mapping table, sample payloads, test fixtures, dashboard preset JSON for `integration_connector_mapping`, and runbook for failures.

### 5.1 Workday

**Typical PortCo path:** Workday → corporate IdP (SSO) + Workato/Boomi → EHS webhook + SCIM via IdP.

| Workday field | EHS target | Notes |
|---------------|------------|-------|
| `Worker_Email` | `workerEmail` | Primary match key |
| `Worker_ID` | `externalWorkerId` | v2 envelope |
| `Location_ID` / cost center | `siteId` | Map via lookup table Workday location → EHS `site.id` |
| `Supervisory_Organization` | `department` | v2 |
| `Job_Profile` | `jobTitle` | v2 |
| `Manager_Email` | `managerEmail` | v2 |
| `Active_Status` | `employmentStatus` | Map terminated / on leave |

**Sample iPaaS → inbound payload:**

```json
{
  "kind": "hris_membership_sync",
  "organizationId": "11111111-1111-1111-1111-111111111111",
  "workerEmail": "alex.worker@portco.example",
  "siteId": "22222222-2222-2222-2222-222222222222",
  "externalWorkerId": "WD-10482",
  "department": "Operations — Plant 3",
  "jobTitle": "Production Supervisor",
  "managerEmail": "sam.manager@portco.example",
  "employmentStatus": "active",
  "idempotencyKey": "workday:WD-10482:2026-05-24"
}
```

**Connector mapping preset** (`connector_key: hris_inbound`, `schema_version: 2`):

```json
{
  "vendor": "workday",
  "notesForOperators": "Map Workday Worker_ID → externalWorkerId; maintain location→siteId CSV in iPaaS",
  "workdayReport": "RPT_EHS_Worker_Site_Sync",
  "trigger": "daily + on effective date change"
}
```

**Workday integration modes:**

| Mode | When to use |
|------|-------------|
| **RAAS / EIB export → iPaaS** | Most PortCos; no OAuth app in EHS |
| **Workday REST (OAuth)** | Phase 3 native connector; high maintenance |

### 5.2 ADP Workforce Now

| ADP field | EHS target |
|-----------|------------|
| `associateOID` | `externalWorkerId` |
| `businessCommunication.emails` | `workerEmail` |
| `workAssignments.homeWorkLocation` | Map to `siteId` |
| `workerStatus.statusCode` | `employmentStatus` |

Trigger: ADP webhook subscription or scheduled ADP API poll in iPaaS → same canonical JSON.

### 5.3 BambooHR

| BambooHR field | EHS target |
|----------------|------------|
| `id` | `externalWorkerId` |
| `workEmail` | `workerEmail` |
| `location` | Map to `siteId` via lookup |
| `department`, `jobTitle` | v2 fields |
| `supervisorEEmail` | `managerEmail` |

Mid-market PortCos often use BambooHR + Okta; SCIM from Okta handles **user create**, BambooHR webhook handles **site/department** updates.

---

## 6. Phase 3 — Reconciliation & LMS depth (shipped)

### 6.1 Nightly roster reconciliation

**Job:** `integration.reconcileRoster` (pg-boss worker + HTTP cron (Kubernetes or optional Vercel) at `/api/cron/integration-roster-reconcile`).

1. iPaaS POSTs `roster_snapshot` to inbound webhook (or operator enqueues reconcile from UI).
2. Diff latest snapshot against active `membership` rows for org.
3. Emit `roster_reconcile_drift` integration events; audit log. **Detect-only** — no auto-remediation.
4. Dashboard widget: roster drift count on `/dashboard/integrations`.

### 6.2 LMS → training records

[`training_completion`](../../src/lib/integration/trainingCompletion.ts) inbound upserts `training_record` when `externalWorkerId` matches membership; always writes `integration_event` + audit log.

### 6.3 Contractor lifecycle

`hris_contractor_sync` inbound upserts [`external_party`](../../src/server/trpc/routers/externalParty.ts) by `externalWorkerId` per [procurement-readiness.md](../evaluation/procurement-readiness.md) §9 wedge.

---

## 7. Security & compliance

- **Secrets:** `INTEGRATION_INBOUND_SECRET` and future SCIM tokens — rotate per org; never log bearer tokens.
- **PII:** HRIS payloads contain work email — align retention with [docs/regulatory/COMPLIANCE.md](../regulatory/COMPLIANCE.md); redact in warehouse exports where applicable.
- **Least privilege:** iPaaS service account scoped to single org UUID.
- **Audit:** All applied HRIS syncs already write `audit_log`; SCIM must match.
- **Counsel review:** Termination handling, contractor vs employee classification, cross-border data transfer for global PortCos.

---

## 8. Pilot checklist (PortCo)

### Discover

- [ ] HRIS vendor (Workday / ADP / BambooHR / other)
- [ ] IdP (Okta, Entra, Ping)
- [ ] Existing iPaaS (Workato, Boomi, none)
- [ ] Legal entities → EHS org mapping
- [ ] Site/location master in EHS vs HRIS

### Configure

- [ ] OIDC SSO + JIT mapping rules **or** SCIM bearer token + group→role mappings
- [ ] EHS sites created with stable ids for location mapping
- [ ] RBAC role templates per PortCo function
- [ ] `INTEGRATION_INBOUND_SECRET` in iPaaS vault

### Integrate

- [ ] iPaaS recipe tested in staging with synthetic workers
- [ ] Idempotency keys verified on replay
- [ ] Failed-event operational webhook to SIEM/Teams

### Verify

- [ ] Joiner: new worker appears in EHS (post SCIM) + correct site after HRIS webhook
- [ ] Mover: site change propagates within SLA
- [ ] Leaver: deprovision policy executed (suspend, not delete)
- [ ] `/dashboard/integrations` shows applied events

### Operate

- [ ] Weekly failed-event review
- [ ] Quarterly location mapping audit
- [ ] Warehouse export for analytics if required

---

## 9. Implementation sequencing

| Order | Deliverable | Depends on |
|-------|-------------|------------|
| 1 | Extended HRIS envelope v2 + membership columns | Drizzle migration |
| 2 | Multi-org OIDC JIT mapping | Auth hook + config table |
| 3 | SCIM Users + group mapping MVP | Service auth + migrations |
| 4 | Workday iPaaS playbook assets (this doc + test fixtures in `tests/fixtures/integration/`) | v2 envelope |
| 5 | Roster reconciliation job | Warehouse or snapshot ingest |
| 6 | LMS → training_record | User matching service |
| 7 | Native Workday OAuth (optional) | Customer demand + maintenance budget |

---

## 10. References

- Inbound route: [`src/app/api/integration/inbound/route.ts`](../../src/app/api/integration/inbound/route.ts)
- Integration router: [`src/server/trpc/routers/integration.ts`](../../src/server/trpc/routers/integration.ts)
- Architecture map §9: [architecture-map.md](../engineering/architecture-map.md)
- Competitive gap analysis: [competitive-intelligence-market-viability.md](../history/competitive-intelligence-market-viability.md)
