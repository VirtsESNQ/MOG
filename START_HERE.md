# Make MOG your own on Windows

MOG is a private trading journal with a walkable 3D trading floor. This is the source code of the Mac version 1.39.1. There is no journal, no account and no API key in here. You start empty.

**It has never been built or run on Windows.** The interface, statistics, charts and 3D floor are web code and should mostly carry over. The native part (Rust) needs the changes below before it compiles.

## The easy way
1. Unzip this somewhere simple, for example `C:\dev\MOG`.
2. Open the folder in a coding AI that can work on your files (Codex, Claude Code, Cursor).
3. Send it this:

> Read START_HERE.md and README.md. Get the browser preview running first. Then port MOG to Windows as listed in START_HERE.md, run all tests, and build an installer. Test only with the invented fixture data. Tell me honestly what does not work.

## You need
- Node.js 24
- Rust (rustup, MSVC toolchain)
- Visual Studio Build Tools with "Desktop development with C++"
- WebView2, already there on Windows 11

## See it first, without Rust
```
npm ci
mkdir .testenv
node dev/fixtures.ts
npm run dev
```
Open http://localhost:5199/?env=fixtures. All trades there are invented.

## What to change for Windows
1. **Keys.** `security-framework` in `src-tauri/Cargo.toml` is Apple only and used in `lib.rs`, `icloud.rs` and `orders.rs`. Put get, set and delete behind one small module and use Windows Credential Manager there, for example with the `keyring` crate. Never write keys into a file or the database.
2. **Folders.** `lib.rs` reads `HOME` and stops without it, and uses `Library/Application Support/MOG`. Use `%APPDATA%\MOG`. `downloads()` and `cloud.rs` read `HOME` as well.
3. **iCloud.** `icloud.rs` talks to CloudKit, which is Apple only. Hide it. `cloud.rs` looks for cloud folders in Mac locations, so add OneDrive, Google Drive and Dropbox paths or let the user pick a folder.
4. **Opening files.** `show()` in `lib.rs` uses `/usr/bin/open`. Use `explorer` on Windows.
5. **File dialog.** `tauri-plugin-dialog` is only a dependency and only registered on macOS. Do both for Windows too, and check `src-tauri/capabilities`.
6. **File names and paths.** Look for hard-coded `/`, and for characters Windows does not allow, such as `:`.
7. **Window.** `titleBarStyle: Overlay` is a Mac setting. Check that the top bar does not leave room for Mac buttons.
8. **Installer.** In `src-tauri/tauri.conf.json` set the bundle target to `nsis`, add `icons/icon.ico`, choose your own `identifier`, then run `npx tauri build`.
9. **Shortcuts and texts.** Show Ctrl instead of ⌘, and replace Mac, Finder and Keychain in the texts.
10. **WebView2 is Chromium, the Mac uses WebKit.** Check mouse capture in the 3D floor, video export of Wrapped, sound and the live broadcasts.

`scripts/` holds the Mac and iPhone build scripts. The iPhone project is not included.

Checks: `npx tsc --noEmit`, `npx vitest run`, and `cargo test --lib` in `src-tauri`.

## Keep these
- Everything stays on your computer. Market data requests send only instruments, dates and keys.
- MOG never places orders.
- Updates must never delete or replace the journal.

## Make it yours
Colours and themes are in Settings. For more, start in `src/app.css`, `src/ui/`, `src/pages/` and `src/floor/`.

## Sound
- The opening bell is "NYSEBell.wav" by tahur1976, Freesound 380490, CC0.
- The three finished songs are not included, because their export licence covers private use only. Wrapped plays its built-in music instead. The notes are in `assets/songs`. To use your own, put `baller.m4a`, `red.m4a` and `steady.m4a` into `src/art/songs`; `src/film/songs.ts` says how long the parts are.
