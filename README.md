# Autonomous EHS Management

A self-hosted environmental, health and safety console for teams that investigate incidents and follow corrective actions across shifts.

Give one person responsibility for following a repair across shift changes. The work order records what maintenance installed. Operators report what they saw. A human reviewer needs both accounts and a named person to resolve disagreements before judging whether the fix worked.

[SafetyMP · Why two signatures can leave a repair in doubt](https://github.com/SafetyMP/SafetyMP/blob/main/docs/lessons/ehs.md) follows a conveyor repair from an idle line to a loaded run. Compare the same cases in EHS and your tracker. Count missing accounts, repeat requests and unresolved questions alongside staff time.

[Run the shift desk](https://safetymp.github.io/Autonomous-EHS-Management/) · [Compare workloads as a manager](https://safetymp.github.io/Autonomous-EHS-Management/#/dispatch?benchmark=yes) · [Documentation](docs/README.md)

[![Synthetic exercise showing the shift coordinator comparing the two crews’ accounts before making the first handoff](demo/assets/ehs-workspace-preview.jpg)](https://safetymp.github.io/Autonomous-EHS-Management/)

## Decide whether it fits

- **Shift leads** can compare three handoffs with a simple checklist. Each choice shows who would get an extra request and what would go unassigned. Check whether Val answered the disputed entry, then see if Alex can review again. Use **Technical** to test a stale draft against the latest shift record. The [browser exercise](docs/github-pages-demo.md) uses fixed, fictional records. It sends nothing.
- **Operations leaders** can [test pilot costs](https://safetymp.github.io/Autonomous-EHS-Management/#/dispatch?pilot=yes) using their own assumptions. If a shared tracker already separates revisions and unresolved concerns, compare handling time and operating cost before switching.
- **Reviewers** can [work with saved records](docs/shift-evidence.md) in the full application. PostgreSQL retains the condition behind each observation. A change during verification stops a stale save. People decide what to close. Optional AI can suggest wording.

Check [module maturity](docs/module-maturity.md) and [reporting limits](docs/regulatory/COMPLIANCE.md) before a pilot. The application makes no certification or agency filing determination.

## Run the demo

For the full local application, use Node.js 22, npm 10.9.2 and Docker with Compose.

```sh
git clone https://github.com/SafetyMP/Autonomous-EHS-Management.git
cd Autonomous-EHS-Management
npm ci
cp .env.demo.example .env.local
```

In `.env.local`, set a unique `BETTER_AUTH_SECRET` of at least 32 characters and change `DEMO_ADMIN_PASSWORD`. Keep `DATABASE_USE_PG=1` and the database at `127.0.0.1:5433`. Read the [upgrade guide](docs/runbooks/postgres-upgrade.md) before reusing an existing database.

```sh
npm run demo:up
npm run dev
```

[Sign in locally](http://localhost:3000/sign-in) with **Try demo admin**. To stop, press Ctrl+C and run `docker compose -f docker-compose.demo.yml stop`. Keep demo mode off in production.

[Self-hosting](docs/self-host-quickstart.md) · [Releases](https://github.com/SafetyMP/Autonomous-EHS-Management/releases) · [Container](https://github.com/SafetyMP/Autonomous-EHS-Management/pkgs/container/autonomous-ehs-management%2Fehs-web)

## Contribute

Read the [contributor guide](.github/CONTRIBUTING.md) and [repository rules](AGENTS.md). Run `npm run verify` for lint, types and tests. For the separate static demo, install Chromium with `npx playwright install chromium` and run `npx playwright test --config playwright.demo.config.ts`.

[Support](.github/SUPPORT.md) · [Report a vulnerability](SECURITY.md) · [Apache 2.0](LICENSE) · [SafetyMP portfolio](https://github.com/SafetyMP/SafetyMP)
