# MOG: how we work on it together

MOG is a local-first trading journal (Tauri 2, Rust, strict TypeScript, React, SQLite). Two people build it, one on a Mac and one on Windows, both with Claude Code. Read `README.md` for what it does and `docs/ARCHITECTURE.md` for how it is built.

## Before you change anything
1. `git switch main && git pull`
2. New branch: `feat/<what>` or `fix/<what>`. Never work on `main` directly.
3. `gh pr list` to see what the other person has open. If both would change the same page, say so and agree first.

## When it works
1. Run the checks below.
2. Commit, push the branch, open a pull request that says what changed and what was not tested.
3. Merge only when the checks on GitHub are green for Mac and Windows. Keep pull requests small, so they rarely collide.
4. On a conflict, keep what both wanted. Never drop the other person's work to make a conflict go away. Never force-push `main`.

## Checks
```
npx tsc --noEmit
npx vitest run
cd src-tauri && cargo test --lib
```
See it in the browser without Rust, on invented trades:
```
npm ci
node dev/fixtures.ts
npm run dev
```
Then open http://localhost:5199/?env=fixtures. `?env=windows` or any name ending in `windows` shows the Windows wording.

## Rules that always hold
- **No private data in this repository.** It is public. No journals, backups, screenshots, broker files, account names or API keys. Test only with the invented fixtures.
- **The journal is sacred.** Updates never delete or replace it. Schema changes are new files in `migrations/`, existing ones are never edited. Prefer the table `saved_items` (kind + JSON) over a new table.
- **Nothing leaves the computer on its own.** Network calls go through a Rust command with fixed addresses and are written to `network_log`. Market data requests carry only instrument, dates and key. Sync and visits are off until someone turns them on, and encrypted. One exception to the Rust rule: a visit on the 3D floor connects the two windows directly (WebRTC), and ntfy.sh only ever sees sealed notes.
- **Keys** only in the system store, through `src-tauri/src/keys.rs`.
- **MOG never places orders.**
- **Both systems keep working.** No Mac-only or Windows-only code without `#[cfg(...)]` and an answer for the other side. In texts use `here()`, `filer()`, `keyBox()` from `src/lib/store.ts` and `pretty()` for shortcuts.
- Every write goes through `mutate` or `edit`, so it is saved at once and can be undone.

## Look and words
- The app speaks plain, short English.
- All times are New York time. “All accounts” is the default everywhere.
- Same gap between all boxes (`--gap`), slightly rounded, colours only from the variables in `src/app.css`. Losses are fully red.
- Very visual: clicking instead of typing. No generic AI look.
- A large redesign is shown to the other person first.

## Releases
The version is in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`; change all three together. The Windows installer hangs on every green run under Actions, “MOG-Windows-Installer”. The Mac app is built with `sh scripts/package.sh`.
