#!/bin/sh
# Builds release/MOG Test.app: the test version of the interface as its own app, on invented data, beside the real MOG.
set -e; cd "$(dirname "$0")/.."; export PATH="$HOME/.cargo/bin:$PATH"; T=.testenv/trial; mkdir -p $T release
rm -f $T/mog.sqlite; node -e "
const {DatabaseSync}=require('node:sqlite');new DatabaseSync('.testenv/merge/mog.sqlite',{readOnly:true}).exec(\"VACUUM INTO '$T/mog.sqlite'\");
const d=new DatabaseSync('$T/mog.sqlite');d.exec(\"PRAGMA user_version=5; DELETE FROM settings WHERE key LIKE 'phone%' OR key IN ('network','watchDownloads','openai','lastBackup','full'); DELETE FROM audit_events\");d.close()"
npx vite build --config dev/trial.vite.ts --logLevel warn
npx tauri build --bundles app --features trial --config '{"productName":"MOG Test","identifier":"com.mog.trial","build":{"frontendDist":"../.testenv/trial/dist","beforeBuildCommand":""},"app":{"windows":[{"label":"main","title":"MOG Test","width":1440,"height":900,"minWidth":1080,"minHeight":680,"titleBarStyle":"Overlay","hiddenTitle":true,"backgroundColor":"#0B0D10","dragDropEnabled":false,"backgroundThrottling":"disabled"}]}}'
rm -rf "release/MOG Test.app" "release/MOG Test.dmg" $T/dmg; mkdir -p $T/dmg; ditto "src-tauri/target/release/bundle/macos/MOG Test.app" "release/MOG Test.app"; ditto "release/MOG Test.app" "$T/dmg/MOG Test.app"; ln -s /Applications $T/dmg/Applications
hdiutil create -quiet -volname "MOG Test" -srcfolder $T/dmg -ov -format UDZO "release/MOG Test.dmg"; rm -rf $T/dmg; codesign --verify --deep --strict "release/MOG Test.app" && echo signature ok
