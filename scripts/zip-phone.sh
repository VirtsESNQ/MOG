#!/bin/sh
# Builds release/mog-iphone.zip: unzip it and drag the folder into Netlify. Contains the app only, no journal and no key.
set -e; cd "$(dirname "$0")/.."
npx tsc --noEmit; npx vite build --config web/vite.config.ts
D=release/mog-iphone; rm -rf "$D" "$D.zip"; mkdir -p "$D/netlify/functions"; cp -R web/dist/. "$D/"
npx rolldown web/netlify/functions/sync.mts --format esm --platform node --file "$D/netlify/functions/sync.mjs"
printf '[build]\n  command = "npm run build"\n  publish = "."\n[functions]\n  directory = "netlify/functions"\n' > "$D/netlify.toml"
printf '{ "name": "mog-iphone", "private": true, "scripts": { "build": "echo ready" } }\n' > "$D/package.json"
(cd release && zip -qrX mog-iphone.zip mog-iphone)
