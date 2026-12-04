#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
if [[ $# != 1 || ! -f "$1" ]]; then
  echo "Usage: npm run deploy:release -- .deploy/acc-crm-v3-<release>.tar.gz" >&2
  exit 1
fi
ARCHIVE="$1"
ARCHIVE_NAME="${ARCHIVE##*/}"
if [[ ! "$ARCHIVE_NAME" =~ ^acc-crm-v3-([0-9]{14}-[a-f0-9]+-[a-zA-Z0-9]+)\.tar\.gz$ ]]; then
  echo "Expected an ACC CRM V3 archive created by npm run deploy:package." >&2
  exit 1
fi
RELEASE_ID="${BASH_REMATCH[1]}"

# Node reads the same dotenv syntax as the app without executing shell code.
if [[ -f "$ROOT_DIR/.env.local" ]]; then
  while IFS= read -r -d '' key && IFS= read -r -d '' value; do
    printf -v "$key" '%s' "$value"
  done < <(node --env-file="$ROOT_DIR/.env.local" --input-type=module <<'NODE'
for (const key of [
  "DEPLOY_HOST", "DEPLOY_USER", "DEPLOY_PORT", "APP_ROOT", "SERVICE_NAME",
  "HEALTH_URL", "ENV_FILE", "SITE_CONFIG_FILE", "BACKUP_DIR", "BACKUP_KEEP", "DEPLOY_SKIP_DB",
]) {
  if (process.env[key] !== undefined) process.stdout.write(key + "\0" + process.env[key] + "\0");
}
NODE
)
fi

DEPLOY_PORT="${DEPLOY_PORT:-22}"
if [[ ! "${DEPLOY_HOST:-}" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ||
      ! "${DEPLOY_USER:-}" =~ ^[a-zA-Z_][a-zA-Z0-9_-]*$ ]]; then
  echo "Set DEPLOY_HOST and DEPLOY_USER in .env.local or the shell environment." >&2
  exit 1
fi
if [[ ! "$DEPLOY_PORT" =~ ^[1-9][0-9]{0,4}$ ]] || (( DEPLOY_PORT > 65535 )); then
  echo "DEPLOY_PORT must be a valid TCP port between 1 and 65535." >&2
  exit 1
fi

APP_ROOT="${APP_ROOT:-/var/www/acc-crm-v3}"
SERVICE_NAME="${SERVICE_NAME:-acc-crm-v3}"
ENV_FILE="${ENV_FILE:-/etc/${SERVICE_NAME}/${SERVICE_NAME}.env}"
SITE_CONFIG_FILE="${SITE_CONFIG_FILE:-/etc/${SERVICE_NAME}/site.conf}"
BACKUP_DIR="${BACKUP_DIR:-${APP_ROOT}/backups}"
BACKUP_KEEP="${BACKUP_KEEP:-10}"
DEPLOY_SKIP_DB="${DEPLOY_SKIP_DB:-0}"
if [[ "$DEPLOY_SKIP_DB" != 0 && "$DEPLOY_SKIP_DB" != 1 ]]; then
  echo "DEPLOY_SKIP_DB must be 0 or 1." >&2
  exit 1
fi
if [[ ! "$SERVICE_NAME" =~ ^[a-zA-Z0-9][a-zA-Z0-9_-]*$ ||
      ! "$BACKUP_KEEP" =~ ^[1-9][0-9]{0,8}$ ]]; then
  echo "Invalid SERVICE_NAME or BACKUP_KEEP." >&2
  exit 1
fi

TARGET="${DEPLOY_USER}@${DEPLOY_HOST}"
SSH=(ssh -p "$DEPLOY_PORT" "$TARGET")
REMOTE_ARCHIVE="$("${SSH[@]}" 'mktemp /tmp/next-release.XXXXXXXX')"
if [[ ! "$REMOTE_ARCHIVE" =~ ^/tmp/next-release\.[a-zA-Z0-9]{8}$ ]]; then
  echo "Could not allocate a remote archive path." >&2
  exit 1
fi
trap '"${SSH[@]}" rm -f -- "$REMOTE_ARCHIVE" || true' EXIT

echo "Uploading $ARCHIVE_NAME..."
rsync -az --inplace --progress -e "ssh -p $DEPLOY_PORT" -- "$ARCHIVE" "${TARGET}:${REMOTE_ARCHIVE}"

# SSH joins arguments into a shell command. Quote each one for the remote shell.
printf -v REMOTE_ARGS ' %q' "$APP_ROOT" "$REMOTE_ARCHIVE" "$APP_ROOT/releases/$RELEASE_ID" \
  "$SERVICE_NAME" "${HEALTH_URL:-__AUTO__}" "$ENV_FILE" "$SITE_CONFIG_FILE" \
  "$BACKUP_DIR" "$BACKUP_KEEP" "$RELEASE_ID" "$DEPLOY_SKIP_DB"

echo "Installing release $RELEASE_ID..."
"${SSH[@]}" "bash -s --$REMOTE_ARGS" < "$ROOT_DIR/scripts/deploy/install-release-remote.sh"
