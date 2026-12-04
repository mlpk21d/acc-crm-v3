#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="$1"
REMOTE_ARCHIVE="$2"
REMOTE_RELEASE="$3"
SERVICE_NAME="$4"
HEALTH_URL="$5"
ENV_FILE="$6"
SITE_CONFIG_FILE="$7"
BACKUP_DIR="$8"
BACKUP_KEEP="$9"
RELEASE_ID="${10}"
DEPLOY_SKIP_DB="${11:-0}"
NODE_BIN="${NODE_BIN:-/usr/bin/node}"

if [[ "$REMOTE_RELEASE" != "$APP_ROOT/releases/$RELEASE_ID" ||
      ! "$RELEASE_ID" =~ ^[a-zA-Z0-9_-]+$ ||
      ! "$SERVICE_NAME" =~ ^[a-zA-Z0-9][a-zA-Z0-9_-]*$ ||
      ! "$BACKUP_KEEP" =~ ^[1-9][0-9]{0,8}$ ||
      ( "$DEPLOY_SKIP_DB" != 0 && "$DEPLOY_SKIP_DB" != 1 ) ]]; then
  echo "Invalid release installation arguments." >&2
  exit 1
fi
if [[ ! -x "$NODE_BIN" || "$("$NODE_BIN" -p 'process.versions.node.split(".")[0]')" != 24 ]]; then
  echo "Production runtime requires Node.js 24.x at $NODE_BIN." >&2
  exit 1
fi
if [[ ! -r "$ENV_FILE" ]]; then
  echo "Production environment must be readable by the deployment user: $ENV_FILE" >&2
  exit 1
fi

if [[ "$HEALTH_URL" == __AUTO__ || -z "$HEALTH_URL" ]]; then
  APP_PORT="$(sed -nE 's/^APP_PORT="?([0-9]+)"?$/\1/p' "$SITE_CONFIG_FILE")"
  if [[ ! "$APP_PORT" =~ ^[1-9][0-9]{0,4}$ ]] || (( APP_PORT > 65535 )); then
    echo "Could not determine a valid APP_PORT from $SITE_CONFIG_FILE." >&2
    exit 1
  fi
  HEALTH_URL="http://127.0.0.1:${APP_PORT}/api/health/database"
fi

mkdir -p "$APP_ROOT/releases"
exec 9>"$APP_ROOT/.deploy.lock"
flock -x 9

CURRENT="$APP_ROOT/current"
PREVIOUS=""
if [[ -L "$CURRENT" ]]; then
  PREVIOUS="$(readlink -f "$CURRENT")"
elif [[ -e "$CURRENT" ]]; then
  echo "Expected $CURRENT to be a symbolic link." >&2
  exit 1
fi

# Refuse to overwrite a release, including the one currently running.
mkdir "$REMOTE_RELEASE"
cleanup() {
  local status=$?
  rm -f -- "$REMOTE_ARCHIVE"
  if (( status != 0 )) && [[ "$(readlink -f "$CURRENT" || true)" != "$REMOTE_RELEASE" ]]; then
    rm -rf -- "$REMOTE_RELEASE"
  fi
}
trap cleanup EXIT
tar --no-same-owner -xzf "$REMOTE_ARCHIVE" -C "$REMOTE_RELEASE"
if [[ ! -f "$REMOTE_RELEASE/server.js" ]]; then
  echo "The archive is missing the standalone server." >&2
  exit 1
fi

prepare_database() (
  if [[ ! -f "$REMOTE_RELEASE/scripts/db/migrate.mjs" ]]; then
    echo "The archive is missing the migration runner." >&2
    exit 1
  fi

  # Use the site file as the source for the database URL.
  DATABASE_URL="$(env -u DATABASE_URL "$NODE_BIN" --env-file="$ENV_FILE" -p 'process.env.DATABASE_URL || ""')"
  if [[ -z "$DATABASE_URL" ]]; then
    echo "DATABASE_URL is required in $ENV_FILE." >&2
    exit 1
  fi
  export DATABASE_URL

  mkdir -p "$BACKUP_DIR"
  BACKUP_FILE="$BACKUP_DIR/$SERVICE_NAME-pre-$RELEASE_ID.dump"
  if [[ ! -s "$BACKUP_FILE" ]]; then
    BACKUP_TMP="$(mktemp "$BACKUP_DIR/.pg-dump.XXXXXXXX")"
    if ! pg_dump --format=custom --file="$BACKUP_TMP" "$DATABASE_URL"; then
      rm -f -- "$BACKUP_TMP"
      echo "Database backup failed. Deployment stopped before migrations." >&2
      exit 1
    fi
    mv -- "$BACKUP_TMP" "$BACKUP_FILE"
  fi
  echo "Pre-release database backup: $BACKUP_FILE"

  mapfile -t BACKUPS < <(
    find "$BACKUP_DIR" -maxdepth 1 -type f -name "$SERVICE_NAME-pre-*.dump" -printf '%f\n' |
      sort -r
  )
  for ((i = BACKUP_KEEP; i < ${#BACKUPS[@]}; i++)); do
    rm -f -- "$BACKUP_DIR/${BACKUPS[$i]}"
  done

  cd "$REMOTE_RELEASE"
  "$NODE_BIN" --env-file="$ENV_FILE" scripts/db/migrate.mjs
  if [[ -f scripts/auth/prepare-release.mjs ]]; then
    "$NODE_BIN" --env-file="$ENV_FILE" scripts/auth/prepare-release.mjs --deploy
  else
    # Older boilerplate archives provide a bootstrap bundle and use the CMS role.
    AUTH_STATE="$("$NODE_BIN" --env-file="$ENV_FILE" --input-type=module <<'NODE'
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
await client.connect();
try {
  const { rows: [state] } = await client.query(
    `SELECT count(*)::int AS users,
            count(*) FILTER (WHERE role = 'administrator')::int AS admins,
            count(*) FILTER (WHERE lower(email) = $1 AND role IS DISTINCT FROM 'administrator')::int AS conflicts
       FROM public."user"`,
    [(process.env.INITIAL_ADMIN_EMAIL ?? "").trim().toLowerCase()],
  );
  if (state.conflicts || (state.users && !state.admins)) {
    throw new Error("Better Auth administrator check failed.");
  }
  process.stdout.write(state.users ? "ready" : "bootstrap");
} finally {
  await client.end();
}
NODE
)"
    if [[ "$AUTH_STATE" == bootstrap ]]; then
      "$NODE_BIN" --env-file="$ENV_FILE" scripts/auth/bootstrap-admin.bundle.mjs
      echo "Remove INITIAL_ADMIN_PASSWORD from $ENV_FILE after verifying sign-in."
    fi
  fi
)

if [[ "$DEPLOY_SKIP_DB" == 1 ]]; then
  echo "App-only release. Skipping PostgreSQL backup, migrations, and administrator bootstrap."
else
  prepare_database
fi

switch_release() {
  ln -sfnT -- "$1" "$APP_ROOT/current.next"
  mv -Tf -- "$APP_ROOT/current.next" "$CURRENT"
}

switch_release "$REMOTE_RELEASE"
if sudo -n systemctl restart "$SERVICE_NAME"; then
  for _ in {1..20}; do
    if [[ "$(curl --silent --max-time 3 --output /dev/null --write-out '%{http_code}' "$HEALTH_URL")" == 200 ]]; then
      echo "Release active: $REMOTE_RELEASE"
      exit 0
    fi
    sleep 1
  done
fi

echo "Release failed to start or pass its health check: $HEALTH_URL" >&2
if [[ -n "$PREVIOUS" && -d "$PREVIOUS" ]]; then
  switch_release "$PREVIOUS"
  sudo -n systemctl restart "$SERVICE_NAME"
  echo "Restored the previous application release." >&2
  if [[ "$DEPLOY_SKIP_DB" == 0 ]]; then
    echo "Database migrations remain applied." >&2
  fi
else
  rm -- "$CURRENT"
  sudo -n systemctl stop "$SERVICE_NAME" || true
fi
exit 1
