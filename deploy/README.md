# Deployment files

Run these commands from the repository root. [Local application setup](../README.md#run-the-application-locally) includes credentials and installation steps.

| Environment | Configuration | Start |
| --- | --- | --- |
| Next.js development | Copy [the local database template](env/.env.demo.example) to `.env.local`. The [general reference](env/.env.example) lists optional settings. | `npm run demo:up` and then `npm run dev` |
| Docker application and database | Copy [the Compose template](env/.env.docker.example) to `.env.docker`, replace secrets and configure rate limiting. | `docker compose --env-file .env.docker up --build` uses the [default Compose file](../docker-compose.yml). |
| CI and automated tests | [Synthetic settings](env/.env.ci) are loaded by the CI workflow and tests. | `npm run verify` |
| Hosted application | [Kubernetes manifests](k8s/) and optional [Terraform configuration](terraform/) | Follow the [self-hosting guide](../docs/runbooks/self-host-quickstart.md). |

Keep real credentials out of the tracked templates. The development database uses the [demo Compose file](docker-compose.demo.yml) and [PostgreSQL build](pgvector/) on port 5433. Use `docker compose --project-directory . -f deploy/docker-compose.demo.yml` for direct commands. The project directory keeps the original repository-relative build context and volume names. Consult the [database upgrade guide](../docs/runbooks/postgres-upgrade.md) before reusing a database.

Run `npm run db:generate`, `npm run db:push` or `npm run db:studio` to load the [Drizzle configuration](../drizzle/drizzle.config.ts). Use `npm run db:migrate` to apply committed migrations.
