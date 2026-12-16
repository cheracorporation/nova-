#!/usr/bin/env bash
# Usage: DATABASE_URL=postgres://... ./run.sh   (use an EMPTY throwaway database)
set -euo pipefail
cd "$(dirname "$0")"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q \
  -f stubs.sql -f ../migrations/0001_schema.sql -f ../migrations/0002_storage_realtime.sql -f ../migrations/0003_assistant.sql -f ../migrations/0004_notifications.sql -f ../migrations/0005_discovery_stats.sql -f permissions.sql
