# syntax=docker/dockerfile:1

# =============================================================================
# Autonomous EHS — production Next.js image (Node 22, standalone output)
# =============================================================================
# Immutable build: same Dockerfile + same git ref should yield the same layers when
# build args are fixed. Never bake secrets; pass env at `docker run` / K8s Secret.
#
# Why multi-stage?
#   - "deps"   — cache npm install when package.json / lockfile change rarely.
#   - "builder" — full compile; this layer is discarded except for copied artifacts.
#   - "runner" — tiny runtime: only standalone server + static assets + public/.
#
# Prerequisites:
#   - next.config.ts sets output: "standalone" when VERCEL is unset (see Next.js
#     deploying docs). Vercel Git deploys skip standalone so Fluid can trace NFT files.
#
# Build (from repo root):
#   docker build -t ehs-web:local .
#
# Run locally after supplying the runtime variables via your secrets manager.
# Set DATABASE_USE_PG=1 for a standard PostgreSQL connection. Omit it for Neon.
#   docker run --rm -p 127.0.0.1:3000:3000 \
#     -e DATABASE_URL -e DATABASE_USE_PG -e BETTER_AUTH_SECRET \
#     -e UPSTASH_REDIS_REST_URL -e UPSTASH_REDIS_REST_TOKEN \
#     -e BETTER_AUTH_URL="http://localhost:3000" \
#     -e NEXT_PUBLIC_APP_URL="http://localhost:3000" \
#     ehs-web:local
#
# Junior mental model → Kubernetes mapping:
#   COPY / WORKDIR   → container filesystem
#   EXPOSE 3000      → Service targetPort / containerPort
#   CMD              → Deployment pod command (override only if you know why)
#   env at runtime   → ConfigMap + Secret (never commit raw Secret YAML with data)
# =============================================================================

FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS base
WORKDIR /app
# Disable Next telemetry in CI/images unless org policy wants it.
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
COPY scripts/release-npm/package.json ./scripts/release-npm/
RUN npm ci --ignore-scripts --no-audit --no-fund

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# `next build` imports server code that loads `src/lib/env.ts`. Real secrets are not
# available (and must not be baked into layers). Match local/CI test ergonomics:
# see `skipValidation` in src/lib/env.ts when SKIP_ENV_VALIDATION is set.
# Runtime pods must still inject DATABASE_URL, BETTER_AUTH_*, NEXT_PUBLIC_APP_URL, etc.
ENV SKIP_ENV_VALIDATION=1
# Full Next production build; emits .next/standalone for the runner stage.
RUN npm run build

# Match the build's musl runtime. Only the Node executable is needed from the toolchain.
FROM alpine:3.25.0@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc AS runner
RUN apk add --no-cache libstdc++=15.2.0-r9 libgcc=15.2.0-r9
COPY --from=base /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV PORT=3000
# Listen on all interfaces inside the container so port mapping works from the host / ingress.
ENV HOSTNAME=0.0.0.0

# Run as non-root: limits blast radius if the Node process is compromised.
RUN addgroup -S -g 1001 nodejs \
  && adduser -S -D -H -u 1001 -G nodejs nextjs

# Next standalone layout: server.js at WORKDIR root; static files under .next/static.
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
# Only the Next.js cache needs to be writable by the server.
RUN mkdir -p .next/cache && chown -R nextjs:nodejs .next/cache

USER 1001:1001
EXPOSE 3000

CMD ["node", "server.js"]
