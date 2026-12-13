# Autonomous EHS Management

[![CI](https://github.com/SafetyMP/Autonomous-EHS-Management/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/SafetyMP/Autonomous-EHS-Management/actions/workflows/ci.yml)
[![Pages demo](https://github.com/SafetyMP/Autonomous-EHS-Management/actions/workflows/pages-demo.yml/badge.svg?branch=main)](https://github.com/SafetyMP/Autonomous-EHS-Management/actions/workflows/pages-demo.yml)
[![License: Apache-2.0](docs/assets/badges/license-apache-2.0.svg)](LICENSE)

**Do both crews need to check again?** After a near miss, North plant fitted a guard on a conveyor. Both shifts saw it in place while the belt was idle. The safety reviewer now needs to know what happens as cartons pass. As shift coordinator, [compare the two conditions](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=revision) and decide what evidence to request before the next handoff.

Autonomous EHS helps safety teams spot gaps before they close a repair and avoid sending crews back for observations already on file. The self-hosted application stores each observation with its original condition in PostgreSQL and carries open concerns forward. Authorized people decide when to close work. Optional AI can suggest wording.

**[Check for changes before verification](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=refresh)** · [Try the walkthrough](https://safetymp.github.io/Autonomous-EHS-Management/) · [Run locally](#run-the-demo) · [Documentation](docs/README.md) · [Releases](https://github.com/SafetyMP/Autonomous-EHS-Management/releases) · [Container](https://github.com/SafetyMP/Autonomous-EHS-Management/pkgs/container/autonomous-ehs-management%2Fehs-web)

## Public walkthrough and full application

| Goal | Start here | What to expect |
| --- | --- | --- |
| Evaluate the workflow | [Open the shift handoff](https://safetymp.github.io/Autonomous-EHS-Management/) | Read-only synthetic records in a static browser demo. No sign-in or database. |
| Try a real status change | [Run the demo](#run-the-demo) | Local application with authentication, a seeded database and permission checks. |
| Deploy the full application | [Self-hosting guide](docs/self-host-quickstart.md) | Configure your database, identity, backups and workers. Pin a published container SHA or digest. |

What if the night shift challenges a record after the reviewer has read it? [Recheck the packet](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=refresh). As the shift lead, try Alex’s 21:30 draft after a concern arrives, then try it again with no new entries. In the application, the reviewer can keep writing while the team adds observations. If the shift file has changed when the reviewer saves, verification stops and the draft stays open for review.

In the conveyor case, add both shifts’ observations from a loaded run, surface a conflicting earlier note and see why the reviewer still needs follow-up. [Run this with saved records](docs/shift-evidence.md).

In the [dock walkthrough](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=round), collect observations from different shifts at River Distribution. Then open [Maya’s conveyor case](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=packet) and decide whether the observations show that a repair worked. Drafting a handoff leaves the action’s status unchanged.

The [Pages workflow](.github/workflows/pages-demo.yml) publishes only [`demo/`](demo/). See [walkthrough scope and pilot assumptions](docs/github-pages-demo.md) and the [interactive technical guide](https://safetymp.github.io/Autonomous-EHS-Management/#/technical).

## Run the demo

This starts the **full application locally** with a seeded PostgreSQL database. To explore without installing anything, use the [static public walkthrough](https://safetymp.github.io/Autonomous-EHS-Management/).

You need **Node.js 22**, **npm 10.9.2**, and **Docker with Compose**. The exact toolchain is recorded in [package.json](package.json) and [.nvmrc](.nvmrc).

```bash
git clone https://github.com/SafetyMP/Autonomous-EHS-Management.git
cd Autonomous-EHS-Management
npm ci
cp .env.demo.example .env.local
```

Before starting, edit `.env.local` to set a unique `BETTER_AUTH_SECRET` of at least 32 characters and change `DEMO_ADMIN_PASSWORD`. Keep the supplied local database URL on **127.0.0.1:5433** and `DATABASE_USE_PG=1`.

**Upgrading a local database?** Read the [PostgreSQL migration guide](docs/postgres-upgrade.md) before starting the new image. Existing Debian volumes require a logical restore.

```bash
npm run demo:up
npm run dev
```

`demo:up` starts PostgreSQL, applies migrations, and seeds the example organization. Open [http://localhost:3000/sign-in](http://localhost:3000/sign-in) and choose **Try demo admin**, or use the demo credentials you set. [The health endpoint](http://localhost:3000/api/health) should return HTTP 200 with `{"ok":true,"database":"up"}`.

Stop the app with Ctrl+C, then stop the database while keeping its data.

```bash
docker compose -f docker-compose.demo.yml stop
```

If another PostgreSQL instance is on port 5432, an error such as `role "ehs" does not exist` may mean the URL points to that instance. Use the demo port **5433**. Do not enable `DEMO_MODE` in production. For production configuration, migrations, backups, and optional services, use the [self-hosting guide](docs/self-host-quickstart.md).

## Incident and CAPA workflow

![Corporate EHS overview showing work that needs attention, site context, and links to incidents and corrective actions.](docs/qa/corporate-redesign/overview.jpg)

*Full application running locally with synthetic data, captured during corporate redesign verification.*

Open an incident, follow the linked action to its owner and due date, and inspect the approved plan. When an authorized reviewer verifies a completed action, the application saves the reviewer’s notes, status transition and audit event together. See the [console manual](docs/user-manual-ehs-console.md) and [approval rules](docs/approval-workflow.md).

Check [module maturity](docs/module-maturity.md) before choosing a pilot. The application provides no compliance certification or official agency filing. Operators remain responsible for their records and [compliance obligations](COMPLIANCE.md).

## TRIR

Total recordable incident rate uses `(recordable count × 200,000) / hours worked`.

- A complete grid of 12 months, each with hours, supplies the denominator.
- A partial grid warns and uses the saved annual `total_hours_worked` when available.
- With neither a complete grid nor an annual total, the rate is not computed.

See the [user manual](docs/user-manual-ehs-console.md) for incidence-rate reporting and its limits.

## Trace a handover into the implementation

| Question | Source | Check |
| --- | --- | --- |
| Which observations apply now? | [Revision checks](demo/revision-review.mjs) and [saved events](src/server/trpc/routers/shiftReview.ts) | [Compare with a tracker](tests/unit/revision-review.test.ts) |
| What did the next shift receive? | [Dock round model](demo/field-round.js) | [Replay the evening handoff](https://safetymp.github.io/Autonomous-EHS-Management/#/technical?handoff=advanced&trial=evening&phase=record) |
| Can this action advance? | [Transition rules](src/lib/workflow/capaTransitions.ts) | [Transition tests](tests/unit/workflow/capaTransitions.test.ts) |
| Which verification was saved? | [CAPA mutation](src/server/trpc/routers/capa.ts) and [schema](src/server/db/schema.ts) | [Concurrent requests](tests/integration/trpc/capa-verification.test.ts) |

## Lean verification

The [workflow and retention guide](formal/README.md) maps each model to its implementation and explains how to reproduce the checks. The model covers permitted transitions. Reviewers assess whether the evidence supports a decision.

## Before a change

Read the [contributor guide](CONTRIBUTING.md) and [repository rules](AGENTS.md). Run `npm run verify` for lint, types and tests. The [verification script](scripts/verify.sh) also installs dependencies and checks the audit matrix and threat model. The static demo has [separate Playwright tests](playwright.demo.config.ts).

[Documentation](docs/README.md) · [Support](SUPPORT.md) · [Private vulnerability reporting](SECURITY.md) · [Roadmap](ROADMAP.md) · [Governance](GOVERNANCE.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Apache 2.0](LICENSE) · [SafetyMP portfolio](https://github.com/SafetyMP/SafetyMP)
