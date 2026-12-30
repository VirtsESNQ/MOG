#!/bin/sh
# Builds release/MOG.app and release/MOG.dmg
set -e; cd "$(dirname "$0")/.."; export PATH="$HOME/.cargo/bin:$PATH"
npx tauri build --bundles app; rm -rf release/MOG.app release/MOG.dmg .testenv/dmg; mkdir -p release .testenv/dmg
ditto src-tauri/target/release/bundle/macos/MOG.app release/MOG.app
# With the profile from scripts/icloud.sh the app may use iCloud. Without it everything else works.
M=src-tauri/macos; if [ -f $M/MOG.provisionprofile ]; then cp $M/MOG.provisionprofile release/MOG.app/Contents/embedded.provisionprofile; codesign --force --options runtime --entitlements $M/MOG.entitlements --sign "Apple Development" release/MOG.app; fi
 ditto release/MOG.app .testenv/dmg/MOG.app; ln -s /Applications .testenv/dmg/Applications
hdiutil create -volname MOG -srcfolder .testenv/dmg -ov -format UDZO release/MOG.dmg; rm -rf .testenv/dmg; codesign --verify --deep --strict release/MOG.app && echo signature ok
