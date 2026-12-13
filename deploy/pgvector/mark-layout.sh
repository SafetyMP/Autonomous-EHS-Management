#!/bin/sh
set -eu
# The upstream entrypoint runs this as postgres on first initialization only.
printf '%s\n' 'ehs-pg16-alpine-v1' > "$PGDATA/.ehs-layout"
