# Architecture

Tauri 2 (Rust) hosts the window, SQLite, files, Keychain and native network access. The interface is React with strict TypeScript.

```
src/core   Calculations without side effects: money, time, trades, metrics, rules, replay slices, exits, insights, importers, formulas
src/lib    Services: database bridge, store, journal (import, candles, queue), exports, shortcuts, sound
src/ui     Components: kit, table, charts, drawing tools, editor
src/pages  One file per page
src-tauri  Native commands
dev, tests Development bridge, synthetic data, tests. Not part of the app.
```

## Rules

- Money, prices and quantities are integers in millionths. Products use BigInt. Times are Unix milliseconds in UTC, session logic uses `America/New_York`.
- The futures trading day changes at 18:00 New York.
- Every write is one transaction. User edits record the changed columns, which powers undo and redo.
- Regrouping keeps a trade's identity and notes when its first fill is unchanged. Merged, split and hand-entered trades are locked against regrouping.

## Network

Native clients include `massive_get` (fixed host `api.massive.com`, only when requests are enabled), `openai` (fixed host `api.openai.com`, paths `models` and `responses`, only when enabled) and `ollama` (127.0.0.1 only, only with a model name set). The main interface restricts network connections with a content security policy. Requests are listed in Data Center without the key.

`google.rs` signs in with the user's own OAuth desktop client (system browser, PKCE, loopback address) and reads and writes only the `appDataFolder` of Google Drive. The refresh token lies in the system key store. What is uploaded is the same encrypted mailbox that iCloud and Netlify use.

### Visits

The only connection the window opens itself. `src/lib/visit.ts` connects two copies of MOG with a WebRTC data channel (STUN at Cloudflare and Google, no TURN). The code of twelve characters gives an AES key and the name of a box at ntfy.sh. Two short notes, sealed with that key, pass through the box by way of the Rust commands `visit_post` and `visit_poll`. Everything after that goes directly from computer to computer. The host sends a small board built in `src/core/visit.ts`, never the journal, and nothing runs before somebody opens the door.

### Live TV

Entering 3D mode with network enabled starts two independent players. Each native broadcast call checks a fixed YouTube handle for an embeddable live video. The floor retries unavailable channels and reconnects on visibility changes. A short-lived loopback listener on a random port serves only the static public/broadcast.html player. Its HTTP origin supplies the iframe referrer on WebKit. YouTube runs in this separate frame. It receives the public video ID and playback controls. No journal content is passed. The main view accepts status messages from the expected frame and origin only. The player is removed when the floor unmounts or network is disabled.

## Custom formulas

A small parser evaluates numbers, fields and a fixed list of functions. No user text is ever executed as code.

## Read-only connector

`mog --mcp` (`src-tauri/src/mcp.rs`) speaks MCP over stdio. It opens the database read-only, starts no window, and refuses every tool unless the setting `mcp` is on. `downloads_list` and `downloads_read` only accept files named `Performance*.csv`.
