# Autonomous EHS documentation

[Local setup](../README.md#run-the-application-locally) · [Deployment files](../deploy/) · [Engineering](engineering/README.md) · [Console workflows](workflows/README.md) · [Operations](runbooks/README.md) · [Testing](qa/README.md) · [Support](../.github/SUPPORT.md)

## Start with the application

| Task | Start with | Then check |
| --- | --- | --- |
| Contribute a change | [Contributor guide](../.github/CONTRIBUTING.md) | [Codebase layout](engineering/codebase-layout.md) and [architecture](engineering/architecture-map.md) |
| Install the application | [Self-hosting guide](runbooks/self-host-quickstart.md) | [Database upgrades](runbooks/postgres-upgrade.md) |
| Investigate an incident and assign a corrective action | [Console manual](workflows/user-manual-ehs-console.md) | [Approval workflow](workflows/approval-workflow.md) and [shift evidence](workflows/shift-evidence.md) |
| Review data handling | [Compliance](regulatory/COMPLIANCE.md) | [Data subject requests](regulatory/DSAR_PROCESS.md) and [retention inventory](qa/retention-class-inventory.md) |
| Assess a deployment | [Module maturity](module-maturity.md) | [Reporting limits](regulatory/regulatory-posture-boundary.md) and [pilot planning](#plan-a-pilot) |

## Understand the application

- [Architecture](engineering/architecture-map.md) describes the database, integrations and record lifecycle. [Workflow depth](workflows/workflow-depth.md) covers transitions and audit history.
- [Workflow and retention checks](../formal/README.md) explains the Lean models, generated tables and database tests.
- [AI intake](workflows/ai-governed-intake.md) describes proposal review. [Field outbox](workflows/offline-field-outbox.md) explains offline capture and retries.
- [Corporate navigation](adr/ADR-UX-008-corporate-navigation.md) records the decision behind the current console. Use the [accessibility test plan](qa/a11y-test-plan.md) to review it.

## Operate and integrate

| Area | Guides |
| --- | --- |
| Infrastructure | [Job queue](runbooks/JOB_QUEUE.md) · [Terraform state](runbooks/terraform-remote-state.md) · [Cron monitoring](runbooks/cron-metrics-observability.md) |
| Identity | [OIDC provisioning](runbooks/OIDC_JIT_PROVISIONING.md) · [HR integration playbook](roadmap/hris-portco-integration-playbook.md) |
| Data exchange | [Inbound contract](integrations/integration-inbound-contract.md) · [Field mapping](integrations/integration-connector-mapping.md) · [Outbound webhooks](integrations/operational-webhooks.md) · [Context Sync](runbooks/context-sync-provenance.md) |
| Regulatory scope | [Reporting limits](regulatory/regulatory-posture-boundary.md) · [Dated program guides](regulatory/) |
| Security | [Private reporting](../.github/SECURITY.md) · [Threat model](../specs/threat-model.yaml) · [Audit logs](runbooks/audit-log-governance.md) |

## Plan a pilot

The [public shift exercise](https://safetymp.github.io/Autonomous-EHS-Management/) runs on fictional records. Read [SafetyMP’s case for following a repair beyond two signatures](https://github.com/SafetyMP/SafetyMP/blob/main/docs/lessons/ehs.md) and the [simulation guide](engineering/github-pages-demo.md). The [workload comparison](https://safetymp.github.io/Autonomous-EHS-Management/#/dispatch?benchmark=yes) and [cost worksheet](https://safetymp.github.io/Autonomous-EHS-Management/#/dispatch?pilot=yes) illustrate the assumptions to measure locally.

1. Choose a workflow from the [pilot workbook](evaluation/procurement-readiness.md). Compare the [module assessment](evaluation/portco-module-value-assessment.md) with the [pilot scope](qa/portco-tier1-pilot-scope.md) and [synthetic cases](case-studies/).
2. Check [integration coverage](evaluation/procurement-integrations-appendix.md), [deferred connectors](roadmap/portco-deferred-connectors.md) and [adoption blockers](evaluation/barrier-resolution-playbook.md).
3. Estimate [integration costs](evaluation/procurement-portco-integration-budget.md) and [self-hosting costs](evaluation/open-source-tco.md) with your own inputs. Pricing examples and the [market snapshot](history/competitive-intelligence-market-viability.md) are historical.

## Maintain the project

- [Governance](engineering/GOVERNANCE.md) · [Code of conduct](../.github/CODE_OF_CONDUCT.md) · [Roadmap](roadmap/ROADMAP.md) · [Engineering plans](roadmap/README.md)
- [Repository setup](engineering/REPO_SETUP.md) · [GitHub and demo metadata](engineering/repository-discovery.md) · [Development tools and deployment](engineering/cursor-tool-connections-deployment.md)
- [Repository rules](../AGENTS.md) · [Implementation context](engineering/CONTEXT.md) · [Historical changelog](history/CHANGELOG.md) · [Factory history](history/factory-overlay.md)

The [decision records](adr/) and [QA dossiers](qa/) describe their recorded revisions. The [Calm Focus dossier](qa/calm-focus-final-dossier.md) and [earlier navigation map](qa/ia-task-mode-map.md) predate the corporate overview. Use the console manual for current labels.

Update this index and the relevant README links when adding or retiring a guide. Community guides live in [GitHub resources](../.github/). Private reporting instructions remain in [SECURITY.md](../.github/SECURITY.md).
