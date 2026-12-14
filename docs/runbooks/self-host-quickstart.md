# Self-host quickstart

Reference deployment for **tenant-owned** Autonomous EHS: Docker image, Kubernetes manifests, scheduled cron HTTP jobs, optional pg-boss worker, and metrics scrape. The Apache 2.0 application remains a complete deployable package; your PostgreSQL service and operational infrastructure stay under your account.

The [GitHub Pages walkthrough](../engineering/github-pages-demo.md) is a separate read-only static demonstration with synthetic examples. It does not host this application, authentication, API routes, or PostgreSQL. Follow this guide for an operational installation.

**Related:** [docs/engineering/GOVERNANCE.md](../engineering/GOVERNANCE.md), [open-source-tco.md](../evaluation/open-source-tco.md), [README local demo](../../README.md#run-the-application-locally), [JOB_QUEUE.md](JOB_QUEUE.md), [runbooks/cron-metrics-observability.md](cron-metrics-observability.md), [docs/engineering/REPO_SETUP.md](../engineering/REPO_SETUP.md).

---

## Prerequisites

For an existing Docker Compose database, follow the [PostgreSQL migration guide](postgres-upgrade.md) before rebuilding.

- **PostgreSQL 15+** with pgvector available and migrations applied (`npm run db:migrate` against your `DATABASE_URL`). Set `DATABASE_USE_PG=1` for standard PostgreSQL. Omit it for Neon serverless.
- **Secrets** satisfying [`src/lib/env.ts`](../../src/lib/env.ts): at minimum `DATABASE_URL`, `BETTER_AUTH_SECRET` (32+ chars), `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`.
- **Rate-limit backend outside development:** configure valid `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. The production image requires these even when running on localhost; the startup guard does not treat localhost as development. Keep the guard enabled.
- **Production:** disable all demo flags (`DEMO_MODE`, `NEXT_PUBLIC_DEMO_MODE`, etc.).

---

## 1. Build the container image

The root [`Dockerfile`](../../Dockerfile) produces a **Next.js standalone** web image (Node 22). Run migrations, seed commands and the optional worker from a separate installation of the matching source revision with npm and development dependencies available.

```bash
docker build -t ehs-web:local .
```

Smoke-run after exporting your real `DATABASE_URL`, `BETTER_AUTH_SECRET`, `UPSTASH_REDIS_REST_URL`, and `UPSTASH_REDIS_REST_TOKEN` into the operator environment through your secret manager. The `-e NAME` arguments pass those values into Docker without embedding credentials in this example:

```bash
docker run --rm -p 127.0.0.1:3000:3000 \
  -e DATABASE_URL \
  -e DATABASE_USE_PG=1 \
  -e BETTER_AUTH_SECRET \
  -e UPSTASH_REDIS_REST_URL \
  -e UPSTASH_REDIS_REST_TOKEN \
  -e BETTER_AUTH_URL="http://localhost:3000" \
  -e NEXT_PUBLIC_APP_URL="http://localhost:3000" \
  ehs-web:local
```

Runtime acceptance requires **HTTP 200** from `GET /api/health` with `{"ok":true,"database":"up"}`, plus an unauthenticated request to `/dashboard` redirecting to sign-in. A successful image build alone does not establish working runtime configuration. A database connectivity failure returns HTTP 503; resolve startup or connection errors before accepting the deployment.

CI publishes **`ghcr.io/safetymp/autonomous-ehs-management/ehs-web`** on pushes to `main`/`master` after the required checks pass and image-relevant paths change (CI job **`publish`** in [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)). Find release notes in [the latest release](https://github.com/SafetyMP/Autonomous-EHS-Management/releases/latest) and available images in [the GHCR package](https://github.com/SafetyMP/Autonomous-EHS-Management/pkgs/container/autonomous-ehs-management%2Fehs-web). Each published image is tagged with its full Git commit SHA; a release tag alone does not establish that a matching image was published. Select an available, verified SHA from the successful publish run:

```bash
docker pull ghcr.io/safetymp/autonomous-ehs-management/ehs-web:YOUR_PUBLISHED_40_CHARACTER_GIT_SHA
```

Use that immutable image reference in place of `ehs-web:local` in the run example or your deployment manifests. Database migrations and environment configuration are still required. The Pages demo artifact is not the application container.

---

## 2. Kubernetes rollout

Base manifests live under [`deploy/k8s/`](../../deploy/k8s/).

| Manifest | Purpose |
|----------|---------|
| [`namespace.yaml`](../../deploy/k8s/namespace.yaml) | Target namespace (e.g. `ehs-prod`) |
| [`deployment.yaml`](../../deploy/k8s/deployment.yaml) | Web `Deployment` (port 3000) |
| [`service.yaml`](../../deploy/k8s/service.yaml) | ClusterIP `ehs-web:3000` |
| [`ingress.yaml`](../../deploy/k8s/ingress.yaml) | TLS ingress (adjust host/TLS for your cluster) |
| [`secret.example.yaml`](../../deploy/k8s/secret.example.yaml) | **Template only** — create `ehs-app-secrets` in-cluster |
| [`kustomization.yaml`](../../deploy/k8s/kustomization.yaml) | Image tag rewrite for promotions |

**Before apply:** create the app secret (never commit real values):

```bash
kubectl -n ehs-prod create secret generic ehs-app-secrets \
  --from-literal=DATABASE_URL='postgresql://...' \
  --from-literal=BETTER_AUTH_SECRET='...' \
  --from-literal=BETTER_AUTH_URL='https://app.example.com' \
  --from-literal=NEXT_PUBLIC_APP_URL='https://app.example.com' \
  --from-literal=UPSTASH_REDIS_REST_URL="${UPSTASH_REDIS_REST_URL}" \
  --from-literal=UPSTASH_REDIS_REST_TOKEN="${UPSTASH_REDIS_REST_TOKEN}" \
  --from-literal=CRON_SECRET='...'
```

Apply (after reviewing namespace and image ref):

```bash
kubectl apply -k deploy/k8s/
```

Run migrations **once** per schema version (Job, CI step, or operator runbook)—the web container does not auto-migrate on boot:

```bash
npm run db:migrate   # with DATABASE_URL pointed at the cluster database
```

Link first admin: `SEED_ADMIN_EMAIL=admin@example.com npm run db:seed`.

---

## 3. Scheduled jobs

On **Kubernetes**, use [`deploy/k8s/cronjob-reminders.yaml`](../../deploy/k8s/cronjob-reminders.yaml), [`deploy/k8s/cronjob-data-retention.yaml`](../../deploy/k8s/cronjob-data-retention.yaml), and [`deploy/k8s/cronjob-integration-roster-reconcile.yaml`](../../deploy/k8s/cronjob-integration-roster-reconcile.yaml).

For an explicitly chosen **Vercel** installation of the full application, [`vercel.json`](../../vercel.json) retains the corresponding HTTP cron configuration. Vercel is no longer the public demo target. GitHub Pages runs none of these jobs.

All three Kubernetes jobs call the web service with:

```http
Authorization: Bearer <CRON_SECRET>
```

| Route | Schedule (UTC, match `vercel.json`) |
|-------|-----------------------------------|
| `GET /api/cron/reminders` | `0 8 * * *` |
| `GET /api/cron/data-retention` | `30 9 * * *` |
| `GET /api/cron/integration-roster-reconcile` | `0 3 * * *` |

**Metrics scrape (not a CronJob):** configure Prometheus or your collector to **`GET /api/cron/metrics`** with the same bearer token. See [cron-metrics-observability.md](cron-metrics-observability.md) and [`prometheus-scrape-cron-metrics.example.yml`](../../deploy/k8s/prometheus-scrape-cron-metrics.example.yml).

---

## 4. Optional pg-boss worker

When **`PG_BOSS_ENABLED=true`** on the web app:

- `POST /api/integration/inbound` with `kind: "hris_membership_sync"` may return **`202 Accepted`** and enqueue async processing.
- `integration.reprocessFailedEvent` queues replay jobs instead of running inline.

Before enabling the queue, start a long-lived worker from the matching source revision. Install dependencies with `npm ci --include=dev` so the [worker script](../../scripts/job-worker.ts) can run with `tsx`. The standalone web image omits npm and the worker source.

```bash
npm run job:worker
```

In Kubernetes, build a separate worker image with that installation and run it as a second `Deployment` with `npm run job:worker`. Configure the same `DATABASE_URL` and any custom `PG_BOSS_SCHEMA` on both deployments. Confirm the worker is listening before setting `PG_BOSS_ENABLED=true` on the web app. See [JOB_QUEUE.md](JOB_QUEUE.md).

**Vercel-only hosting:** keep `PG_BOSS_ENABLED` unset unless you operate a worker elsewhere against the same database.

---

## 5. Verify production posture

| Check | Command / surface |
|-------|-------------------|
| App health | `GET /api/health` → **HTTP 200**, `{"ok":true,"database":"up"}` |
| Auth gate | Unauthenticated `/dashboard` redirects to sign-in; protected content is not served |
| Rate-limit backend | Valid `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` configured; startup guard enabled |
| Cron auth | CronJob or curl with wrong bearer → **401** |
| Demo disabled | No `DEMO_MODE` / `NEXT_PUBLIC_DEMO_MODE` in prod env |
| CI parity | `npm run verify` before promoting image tag |

---

## 6. Integration inbound (HRIS / LMS)

External systems POST to **`POST /api/integration/inbound`** with bearer **`INTEGRATION_INBOUND_SECRET`**. Envelope shapes and versioning: [integration-inbound-contract.md](../integrations/integration-inbound-contract.md).

---

## Terraform / EKS starter

Optional VPC + EKS in [`deploy/terraform/`](../../deploy/terraform/). Promotion and OIDC deploy paths: [docs/engineering/REPO_SETUP.md](../engineering/REPO_SETUP.md), [`.github/workflows/cd-promote-production.yml`](../../.github/workflows/cd-promote-production.yml).
