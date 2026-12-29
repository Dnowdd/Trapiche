#!/usr/bin/env bash
# Runs the site for the mobile app against a local database, never the one in .env.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PORT:-3100}"
DB_PORT=54330
DB_NAME=trapiche-app-db

if ! docker ps --format "{{.Names}}" | grep -qx "$DB_NAME"; then
  docker start "$DB_NAME" >/dev/null 2>&1 ||
    docker run -d --name "$DB_NAME" -e POSTGRES_PASSWORD=test -e POSTGRES_DB=trapiche \
      -v trapiche-app-db:/var/lib/postgresql/data -p "$DB_PORT:5432" postgres:16-alpine >/dev/null
fi
until docker exec "$DB_NAME" pg_isready -q -U postgres -d trapiche; do sleep 0.5; done

export DATABASE_URL="postgresql://postgres:test@localhost:$DB_PORT/trapiche"
export DIRECT_URL="$DATABASE_URL"
export BETTER_AUTH_URL="http://localhost:$PORT"
export NEXT_PUBLIC_APP_URL="$BETTER_AUTH_URL"
export SKIP_EMAIL_VERIFICATION=true
export RESEND_API_KEY= NEXT_PUBLIC_SENTRY_DSN= UPSTASH_REDIS_REST_URL= UPSTASH_REDIS_REST_TOKEN=
export NEXT_DIST_DIR=.next-local

npx prisma migrate deploy
npx prisma generate
npm run dev -- --port "$PORT"
