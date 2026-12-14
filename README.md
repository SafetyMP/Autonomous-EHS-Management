# Autonomous EHS Management

A self-hosted Next.js and TypeScript application for recording incidents, assigning corrective actions and reviewing evidence across shifts. Better Auth identifies the user. Organization-scoped tRPC procedures enforce permissions and store records in PostgreSQL through Drizzle. People decide whether to verify a repair. Optional AI can draft wording.

**[Try the shift handoff business demo](https://safetymp.github.io/Autonomous-EHS-Management/)** · The separate [Pages simulation](demo/) uses fictional records in browser memory. Compare missed calls, repeat requests and pilot costs without signing in or changing application data.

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

## Test and contribute

- Run `npm run verify` for ESLint, TypeScript and Vitest. [Database and browser tests](docs/qa/README.md) need additional setup.
- For [Pages](docs/engineering/github-pages-demo.md), install Chromium with `npx playwright install chromium` and run `npm run test:pages`.
- Read the [architecture](docs/engineering/architecture-map.md), [contributor guide](.github/CONTRIBUTING.md) and [repository rules](AGENTS.md).

Check [module maturity](docs/module-maturity.md) and [reporting limits](docs/regulatory/COMPLIANCE.md) before deployment. The application makes no certification or agency filing determination.

[Documentation](docs/README.md) · [Self-hosting](docs/runbooks/self-host-quickstart.md) · [Releases](https://github.com/SafetyMP/Autonomous-EHS-Management/releases) · [Container](https://github.com/SafetyMP/Autonomous-EHS-Management/pkgs/container/autonomous-ehs-management%2Fehs-web) · [Support](.github/SUPPORT.md) · [Security](.github/SECURITY.md) · [Apache 2.0](LICENSE)
