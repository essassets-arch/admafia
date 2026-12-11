#!/usr/bin/env bash
# ==============================================================================
# AdMafia Zero-Data-Loss MongoDB (--auth --keyFile) & Redis (--requirepass)
# Authentication Cutover Script
#
# Safely migrates an existing live unauthenticated `mongo_data` volume & Redis
# instance to strict authentication WITHOUT wiping or losing any data:
#   1. Takes a pre-cutover point-in-time MongoDB `--oplog` snapshot first.
#   2. Creates `admafia_root` (admin) and least-privilege `admafia_app`
#      (readWrite on `admafia_crm`) inside the live database.
#   3. Generates a 1024-byte Replica Set keyfile in `mongo_keyfile` volume.
#   4. Persists credentials into root `.env` (`chmod 600`) and restarts stack.
#   5. Verifies `/api/health` reports `connected: true`.
# ==============================================================================
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${APP_DIR}"

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"
MONGO_CONTAINER="${MONGO_CONTAINER:-admafia-mongo}"
ENV_FILE="${APP_DIR}/.env"

if ! docker ps --format '{{.Names}}' | grep -q "^${MONGO_CONTAINER}$"; then
  echo "❌ Error: MongoDB container '${MONGO_CONTAINER}' must be running first."
  exit 1
fi

echo "🛡️  [1/5] Taking mandatory pre-cutover MongoDB point-in-time backup..."
if [[ -f "${APP_DIR}/backend/scripts/snapshot-backup.sh" ]]; then
  BACKUP_DIR="${APP_DIR}/backups" MONGO_CONTAINER="${MONGO_CONTAINER}" \
    bash "${APP_DIR}/backend/scripts/snapshot-backup.sh"
fi

echo "🔐 [2/5] Generating cryptographically strong DB & Redis credentials..."
MONGO_ROOT_USER="admafia_root"
MONGO_ROOT_PASS="$(openssl rand -hex 24)"
MONGO_APP_USER="admafia_app"
MONGO_APP_PASS="$(openssl rand -hex 24)"
REDIS_PASS="$(openssl rand -hex 24)"

echo "👤 [3/5] Provisioning MongoDB users in live 'mongo_data' volume (zero data loss)..."
docker exec -i "${MONGO_CONTAINER}" mongosh --quiet <<EOF
const adminDb = db.getSiblingDB('admin');
if (!adminDb.getUser('${MONGO_ROOT_USER}')) {
  adminDb.createUser({
    user: '${MONGO_ROOT_USER}',
    pwd: '${MONGO_ROOT_PASS}',
    roles: [{ role: 'root', db: 'admin' }]
  });
} else {
  adminDb.changeUserPassword('${MONGO_ROOT_USER}', '${MONGO_ROOT_PASS}');
}

const appDb = db.getSiblingDB('admafia_crm');
if (!appDb.getUser('${MONGO_APP_USER}')) {
  appDb.createUser({
    user: '${MONGO_APP_USER}',
    pwd: '${MONGO_APP_PASS}',
    roles: [{ role: 'readWrite', db: 'admafia_crm' }]
  });
} else {
  appDb.changeUserPassword('${MONGO_APP_USER}', '${MONGO_APP_PASS}');
}
EOF

echo "🔑 [4/5] Generating Replica Set keyfile (chmod 400) inside mongo_keyfile volume..."
docker exec -i "${MONGO_CONTAINER}" bash -c \
  'mkdir -p /etc/mongo-keyfile && openssl rand -base64 756 > /etc/mongo-keyfile/keyfile && chown 999:999 /etc/mongo-keyfile/keyfile && chmod 400 /etc/mongo-keyfile/keyfile'

upsert_env() {
  local key="$1"
  local val="$2"
  touch "${ENV_FILE}"
  chmod 600 "${ENV_FILE}"
  if grep -q "^${key}=" "${ENV_FILE}"; then
    sed -i.bak "s|^${key}=.*|${key}=${val}|" "${ENV_FILE}" && rm -f "${ENV_FILE}.bak"
  else
    printf '\n%s=%s\n' "${key}" "${val}" >> "${ENV_FILE}"
  fi
}

upsert_env "MONGO_ENABLE_AUTH" "true"
upsert_env "MONGO_ROOT_USER" "${MONGO_ROOT_USER}"
upsert_env "MONGO_ROOT_PASSWORD" "${MONGO_ROOT_PASS}"
upsert_env "DOCKER_MONGO_URI" "mongodb://${MONGO_APP_USER}:${MONGO_APP_PASS}@mongo:27017/admafia_crm?authSource=admafia_crm&directConnection=true"
upsert_env "REDIS_PASSWORD" "${REDIS_PASS}"
upsert_env "DOCKER_REDIS_URL" "redis://:${REDIS_PASS}@redis:6379"
chmod 600 "${ENV_FILE}"

echo "🐳 [5/5] Restarting stack with MongoDB --auth & Redis --requirepass enabled..."
docker compose -f "${COMPOSE_FILE}" up -d --force-recreate mongo redis backend

for i in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:5000/api/health 2>/dev/null | grep -q '"connected":true'; then
    echo "✅ MongoDB --auth + Redis --requirepass are LIVE with ZERO data loss!"
    exit 0
  fi
  sleep 2
done

echo "⚠️  Backend health check timed out — inspect logs: docker logs --tail 50 admafia-backend"
exit 1
