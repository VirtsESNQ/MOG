# Testing

```bash
npm test
```
```bash
npm run typecheck
```
```bash
cd src-tauri && cargo test
```

| Suite | Covers |
| --- | --- |
| `tests/finance.test.ts` | P&L, partial fills, reversals, R, costs, drawdown, statistics, account rules, position size, importers, time zones and daylight saving |
| `tests/charts.test.ts` | Aggregation, indicators, levels, MAE and MFE, exits, replay without look-ahead |
| `tests/journal.test.ts` | The real services on a fresh database: import, repeated import, overlap, rollback, undo, redo, trash, manual entry, candles, account rules, no outside request, restart |
| `cargo test` | Empty start, migrations, protected raw rows, missing drive, encrypted backup, restore, damaged backup, moving the journal, path safety |

## Checked by hand on 24 December 2026

- All pages and tabs with synthetic data: no crash, no console error. Widths 1100, 1280 and 1920 without overflow. Light theme on three pages (dashboard, trade log, Data Center).
- First start, account, import with a broken row, repeated import, manual trade, undo, redo, PDF, PNG and Excel through the interface.
- Packaged app: empty start, no open connection, watched folders for trades and candles, automatic backup.
- Start time on this Mac (16 GB): 0.7 s with 141 trades, 5.9 s with 100,110 trades and about 860 MB of memory for the native process.
- Main charts and dashboard in WebKit, the engine used by the app.

## Not checked

- OpenAI with a real key, and the connector through OpenAI's tunnel.
- A MacBook Air M4 with 8 GB.
- Notifications, native open and save dialogs, Keychain entry and Ollama by hand.
- VoiceOver.

`node dev/bench.ts` builds the 100,000 trade database.
