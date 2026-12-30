#!/bin/sh
# Builds the iPhone web app and publishes it to your own Netlify account. Uploads the app only, never the journal.
# Every publish uses 15 of the 300 free credits per month.
set -e
cd "$(dirname "$0")/.."
ROOT="$PWD"
command -v npx >/dev/null || { echo "Node.js is missing."; exit 1; }
npx tsc --noEmit
npx vite build --config web/vite.config.ts
NTL="npx --yes netlify-cli@27.33.0"
cd web
$NTL login
# The name is kept, so publishing again updates the same site.
[ -f site-name ] || echo "mog-$(openssl rand -hex 5)" > site-name
NAME="$(cat site-name)"
$NTL deploy --prod --no-build --dir "$ROOT/web/dist" --functions "$ROOT/web/netlify/functions" --site-name "$NAME"
echo
echo "Done. Enter this address in MOG under Data Center, Web version:"
echo "$NAME.netlify.app"
