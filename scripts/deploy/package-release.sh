#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."
if [[ "$(node -p 'process.versions.node.split(".")[0]')" != 24 ]]; then
  echo "Release packaging requires Node.js 24.x to match production." >&2
  exit 1
fi
if [[ ! -f .next/standalone/server.js || ! -d .next/static ]]; then
  echo "Missing standalone build. Run npm run build first." >&2
  exit 1
fi

mkdir -p .deploy
STAGING="$(mktemp -d .deploy/staging.XXXXXXXX)"
GIT_SHA="$(git rev-parse HEAD)"
RELEASE_ID="$(date -u +%Y%m%d%H%M%S)-${GIT_SHA:0:12}-${STAGING##*.}"
ARCHIVE=".deploy/acc-crm-v3-${RELEASE_ID}.tar.gz"
trap 'rm -rf -- "$STAGING"; rm -f -- "$ARCHIVE.tmp"' EXIT

mkdir -p "$STAGING/.next" "$STAGING/src/db" "$STAGING/scripts/db" "$STAGING/scripts/auth"
cp -a .next/standalone/. "$STAGING/"
cp -a .next/static "$STAGING/.next/"
cp -a public "$STAGING/"
cp -a src/db/migrations "$STAGING/src/db/"
cp scripts/db/migrate.mjs "$STAGING/scripts/db/"
npx --yes esbuild@0.28.2 scripts/auth/bootstrap-admin.mjs \
  --bundle --platform=node --target=node24 --format=esm --external:pg \
  --outfile="$STAGING/scripts/auth/prepare-release.mjs"

# Next standalone can copy local environment files into its output.
rm -f -- "$STAGING"/.env "$STAGING"/.env.*
(
  cd "$STAGING"
  node --input-type=module <<'NODE'
import { fileURLToPath } from "node:url";

if (!fileURLToPath(import.meta.resolve("pg")).startsWith(process.cwd() + "/node_modules/")) {
  throw new Error("The standalone release is missing its PostgreSQL driver.");
}
await import("pg");
NODE
  node --check scripts/auth/prepare-release.mjs
)

cat > "$STAGING/RELEASE_METADATA" <<EOF
release_id=${RELEASE_ID}
git_sha=${GIT_SHA}
built_at_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)
node_version=$(node --version)
EOF

tar -C "$STAGING" -czf "$ARCHIVE.tmp" .
mv "$ARCHIVE.tmp" "$ARCHIVE"
echo "Release packaged: $ARCHIVE"
echo "Deploy with: npm run deploy:release -- $ARCHIVE"
