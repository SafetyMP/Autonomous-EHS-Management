# Upgrade the local PostgreSQL service

**Keep the old data volume separate.** Compose now builds PostgreSQL 16 with pgvector 1.0.0 on Alpine. Fresh installations can use the usual demo or Compose instructions with a current Docker BuildKit and Compose v2. The first build downloads the pinned base images, Go modules, Alpine build packages and pgvector source. A managed PostgreSQL service outside these Compose stacks needs no image change.

## Why a fresh volume matters

The previous Debian and new Alpine images both ran PostgreSQL 16.16 in a migration rehearsal. The database owner changed from UID/GID 999 to 70. Although both reported `en_US.utf8`, musl sorted mixed-case and accented text differently from glibc. For example, `upper('ß')` returned `ẞ` on the target and `ß` on the source. The target lacked explicit `en_US.utf8` and `C.utf8` collations. Review [collation dependencies](https://www.postgresql.org/docs/16/collation.html), case conversions, unique indexes and pagination before switching.

A logical restore rebuilds the indexes using the destination's comparison rules. The startup guard refuses a nonempty data directory without the new layout marker before the upstream entrypoint can change ownership. Never add the marker to old data, copy an old data directory into the new volume or delete the original volume during migration.

## Back up the source

The commands below cover the single local demo database. For the full stack, use `docker-compose.yml` with your private `--env-file .env.docker` and the volume key `ehs_compose_pg`. The dev container uses `.devcontainer/docker-compose.yml` and `ehs_devcontainer_pg`. Keep its automatic migration and demo seed disabled during restoration. Use the same Compose project name, configuration and Docker context as the original deployment.

1. Rehearse the restore first. Inventory roles, extensions, databases, collations, grants, tablespaces, database settings and the exact source volume and image. Retain the old image and configuration for rollback. Back up each database and protect the backups as sensitive data. A [database archive](https://www.postgresql.org/docs/16/app-pgdump.html) does not include cluster-wide roles or tablespaces.
2. Stop all writers, including local clients and background jobs. Keep the previous database running under its original configuration. The commands below assume an older checkout with the Compose file in the repository root. If the file is under `deploy/`, substitute `docker compose --project-directory . -f deploy/docker-compose.demo.yml` for the Compose prefix. From that checkout, use a private directory on protected storage outside the repository. Run each command only after the preceding one succeeds.

```sh
umask 077
backup_dir=$(mktemp -d "$HOME/ehs-migration.XXXXXXXX")
backup="$backup_dir/ehs.dump"
docker compose -f docker-compose.demo.yml exec -T postgres pg_dump -Fc -U ehs -d ehs > "$backup"
docker compose -f docker-compose.demo.yml exec -T postgres pg_restore --list < "$backup" > "$backup_dir/contents.txt"
```

3. Inspect the archive inventory and verify the backup by restoring into an isolated test database. Save the path to the backup directory. Stop the old service with `docker compose -f docker-compose.demo.yml stop postgres`. Keep the volume and backup intact.

## Restore into a separate volume

Use the updated checkout. Set an unused, unique physical volume name in a persistent private override file. The example assumes the name below is available. Choose another if it already exists. Verify the rendered volume mapping before startup and keep the same override on **every** future launch.

```sh
override="$backup_dir/alpine.compose.yml"
cat > "$override" <<'YAML'
volumes:
  ehs_demo_pg_data:
    name: ehs_demo_pg16_alpine_v1
YAML

ehs_compose() {
  docker compose --project-directory . -f deploy/docker-compose.demo.yml -f "$override" "$@"
}
ehs_compose config --volumes
ehs_compose config | grep -F 'name: ehs_demo_pg16_alpine_v1'
docker volume ls --format '{{.Name}}'
```

Only proceed if the selected name is absent from the volume list. Start just PostgreSQL. Leave all clients, migrations and seeds stopped. If the source has additional roles or tablespaces, prepare them and resolve any incompatible objects before restoring. Only restore trusted archives.

```sh
ehs_compose up -d --build --wait postgres
ehs_compose exec -T postgres pg_restore --single-transaction --exit-on-error -U ehs -d ehs < "$backup"
ehs_compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U ehs -d ehs -c 'ANALYZE'
ehs_compose exec -T postgres psql -X -U ehs -d ehs -c '\dx'
```

[Restore](https://www.postgresql.org/docs/16/app-pgrestore.html) into the initialized, empty `ehs` database. Preserve ownership and grants. If any step fails, stop and investigate before allowing traffic.

## Validate and switch

Compare source and destination row counts, content, sequence values, owners, grants, extensions, index validity, text queries, vector search results and the Drizzle migration ledger. If the application needs the previous ordering or casing, retain a compatible database provider. Confirm `DATABASE_URL` points to the restored database and `DATABASE_USE_PG=1` before running any required `npm run db:migrate`. Resume clients only after validation. Use the saved override for subsequent starts and stops. Avoid `npm run demo:up` for restored data because it selects only the original Compose file and seeds demo records.

To roll back before new writes, stop the new service and restart the previous image with its original configuration and volume. Once the destination has accepted writes, freeze and reconcile both datasets before rollback.

## Updating the image

Review both PostgreSQL digest references in [the Dockerfile](../../deploy/pgvector/Dockerfile) together so the extension uses matching server headers. Verify the pgvector release archive checksum, Alpine build package versions, Go image and locked gosu dependencies on updates. Rebuild and rerun PostgreSQL readiness, migrations, vector regression tests and a restore rehearsal before adopting the updated image.
