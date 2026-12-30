#!/bin/sh
# Builds release/MOG-iPhone.app. With "install" it also goes onto the connected iPhone.
set -e; cd "$(dirname "$0")/.."; export PATH="$HOME/.cargo/bin:$PATH" DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer IPHONEOS_DEPLOYMENT_TARGET=16.0
npm run build; (cd src-tauri && cargo build --release --lib --target aarch64-apple-ios --features custom-protocol)
mkdir -p src-tauri/ios/lib release; cp src-tauri/target/aarch64-apple-ios/release/libmog_lib.a src-tauri/ios/lib/
(cd src-tauri/ios && xcodegen generate --quiet)
xcodebuild -quiet -project src-tauri/ios/MOG.xcodeproj -scheme MOG -configuration Release -destination "${DEST:-generic/platform=iOS}" -derivedDataPath src-tauri/target/xcode -allowProvisioningUpdates ${REGISTER:+-allowProvisioningDeviceRegistration} build
rm -rf release/MOG-iPhone.app; ditto src-tauri/target/xcode/Build/Products/Release-iphoneos/MOG.app release/MOG-iPhone.app
[ "$1" != install ] || xcrun devicectl device install app --device "$PHONE" release/MOG-iPhone.app
