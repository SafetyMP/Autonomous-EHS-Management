# Autonomous EHS documentation

[Project overview](../README.md) · [Public walkthrough](https://safetymp.github.io/Autonomous-EHS-Management/) · [Local installation](../README.md#run-the-demo) · [Support](../SUPPORT.md)

## Choose a starting point

| Task | Start with | Then check |
| --- | --- | --- |
| Investigate an incident and assign a corrective action | [Console manual](user-manual-ehs-console.md) | [Approval workflow](approval-workflow.md) |
| Evaluate the software | [Demo scope](github-pages-demo.md) | [Module maturity](module-maturity.md) and [pilot planning](#plan-a-pilot) |
| Install the application | [Self-hosting guide](self-host-quickstart.md) | [Database upgrades](postgres-upgrade.md) and [runbooks](runbooks/README.md) |
| Review data handling | [Compliance](../COMPLIANCE.md) | [Data subject requests](DSAR_PROCESS.md) and [retention inventory](qa/retention-class-inventory.md) |
| Contribute a change | [Contributor guide](../CONTRIBUTING.md) | [Codebase layout](codebase-layout.md) and [tests](qa/README.md) |

## Understand the application

- [Architecture](architecture-map.md) describes the database, integrations and record lifecycle. [Workflow depth](workflow-depth.md) covers transitions and audit history.
- [Workflow and retention checks](../formal/README.md) explains the Lean models, generated tables and database tests.
- [AI intake](ai-governed-intake.md) describes proposal review. [Field outbox](offline-field-outbox.md) explains offline capture and retries.
- [Corporate navigation](adr/ADR-UX-008-corporate-navigation.md) records the decision behind the current console. Use the [accessibility test plan](qa/a11y-test-plan.md) to review it.

## Operate and integrate

| Area | Guides |
| --- | --- |
| Infrastructure | [Job queue](JOB_QUEUE.md) · [Terraform state](terraform-remote-state.md) · [Cron monitoring](runbooks/cron-metrics-observability.md) |
| Identity | [OIDC provisioning](OIDC_JIT_PROVISIONING.md) · [HR integration playbook](roadmap/hris-portco-integration-playbook.md) |
| Data exchange | [Inbound contract](integration-inbound-contract.md) · [Field mapping](integration-connector-mapping.md) · [Outbound webhooks](operational-webhooks.md) · [Context Sync](runbooks/context-sync-provenance.md) |
| Regulatory scope | [Reporting limits](regulatory-posture-boundary.md) · [Dated program guides](regulatory/) |
| Security | [Private reporting](../SECURITY.md) · [Threat model](../specs/threat-model.yaml) · [Audit logs](runbooks/audit-log-governance.md) |

## Plan a pilot

1. Choose a workflow from the [pilot workbook](procurement-readiness.md). Compare the [module assessment](evaluation/portco-module-value-assessment.md) with the [pilot scope](qa/portco-tier1-pilot-scope.md) and [synthetic cases](case-studies/).
2. Check [integration coverage](procurement-integrations-appendix.md), [deferred connectors](roadmap/portco-deferred-connectors.md) and [adoption blockers](barrier-resolution-playbook.md).
3. Estimate [integration costs](evaluation/procurement-portco-integration-budget.md) and [self-hosting costs](evaluation/open-source-tco.md) with your own inputs. Pricing examples and the [market snapshot](competitive-intelligence-market-viability.md) are historical.

## Maintain the project

- [Governance](../GOVERNANCE.md) · [Code of conduct](../CODE_OF_CONDUCT.md) · [Roadmap](../ROADMAP.md) · [Engineering plans](roadmap/README.md)
- [Repository setup](../REPO_SETUP.md) · [GitHub and demo metadata](repository-discovery.md) · [Development tools and deployment](cursor-tool-connections-deployment.md)
- [Repository rules](../AGENTS.md) · [Implementation context](../CONTEXT.md) · [Factory history](factory-overlay.md)

The [decision records](adr/) and [QA dossiers](qa/) describe their recorded revisions. The [Calm Focus dossier](qa/calm-focus-final-dossier.md) and [earlier navigation map](qa/ia-task-mode-map.md) predate the corporate overview. Use the console manual for current labels.

Update this index and the relevant README links when adding or retiring a guide. Keep community files at the repository root.
