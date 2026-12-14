#!/bin/sh
set -eu

# Do not let the Alpine entrypoint change ownership of a previous Debian cluster.
case "${1:-}" in
    postgres|-*)
        if [ -d "$PGDATA" ]; then
            entries=$(ls -A "$PGDATA")
            if [ -n "$entries" ] && ! grep -qx 'ehs-pg16-alpine-v1' "$PGDATA/.ehs-layout" 2>/dev/null; then
                echo 'Existing data requires a logical migration. See docs/runbooks/postgres-upgrade.md.' >&2
                exit 1
            fi
        fi
        ;;
esac
exec /usr/local/bin/docker-entrypoint.sh "$@"
