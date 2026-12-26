#!/bin/sh
set -e

if [ "${AUTO_DB_PUSH:-true}" = "true" ]; then
  echo "[cb-crm] Syncing Prisma schema with MySQL..."
  node /app/prisma-cli/node_modules/prisma/build/index.js db push --schema=/app/prisma/schema.prisma --skip-generate
fi

if [ "${AUTO_DB_SEED:-true}" = "true" ]; then
  echo "[cb-crm] Running idempotent baseline seed..."
  node ./scripts/seed.mjs
fi

echo "[cb-crm] Starting Peaceful Paws CRM fullstack server on ${HOSTNAME:-0.0.0.0}:${PORT:-3000}..."
exec node server.js
