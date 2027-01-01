# MOG on Windows

MOG is a private trading journal with a walkable 3D trading floor. There is no journal, no account and no API key in this project. You start empty, and your journal stays on your computer in `%APPDATA%\MOG`.

## Just use it
Open [Actions](https://github.com/VirtsESNQ/MOG/actions), click the newest green run and download “MOG-Windows-Installer” (you need to be signed in to GitHub). The installer is not signed, so Windows asks before it runs: More info, Run anyway.

## Build it
You need:
- Node.js 24 and Git
- Rust (rustup, MSVC toolchain)
- Visual Studio Build Tools with “Desktop development with C++”
- WebView2, already there on Windows 11

```
npm ci
npx tauri build
```
The installer is then in `src-tauri\target\release\bundle\nsis`.

See it without Rust, on invented trades:
```
npm ci
node dev/fixtures.ts
npm run dev
```
Open http://localhost:5199/?env=fixtures.

## Work on it
[CLAUDE.md](CLAUDE.md) says how we work together. Claude Code reads it by itself.

## Different on Windows
- iCloud sign-in is only for Apple devices. Google Drive, OneDrive and iCloud for Windows work as a place for copies.
- Keys are in the Windows Credential Manager.
- Shortcuts use Ctrl instead of ⌘.
- The tests and the build run on Windows for every change. How it looks and feels there has to be checked by a person on Windows, above all: mouse capture in the 3D floor, video export of Wrapped, sound and the live broadcasts.

## Sound
- The opening bell is "NYSEBell.wav" by tahur1976, Freesound 380490, CC0.
- The three finished songs are not included, because their export licence covers private use only. Wrapped plays its built-in music instead. The notes are in `assets/songs`. To use your own, put `baller.m4a`, `red.m4a` and `steady.m4a` into `src/art/songs`; `src/film/songs.ts` says how long the parts are.
