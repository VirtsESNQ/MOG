# Database

`mog.sqlite` in the data folder, WAL mode, foreign keys on. The version is in `PRAGMA user_version`. Migrations are in `migrations/`, run in a transaction, and a copy of the database is made first.

| Group | Tables |
| --- | --- |
| Accounts | accounts, account_transactions |
| Trades | instruments, contracts, executions, trades, trade_executions, order_adjustments |
| Imports | imports, import_rows (cannot be changed or deleted), import_mappings |
| Candles | candles, market_data_coverage, data_queue, network_log, sessions, market_holidays, settlements, price_levels |
| Review | labels, strategies, strategy_versions, custom_fields, context_snapshots, attachments, drawings, journal_entries |
| Practice | missed_trades, sim_trades |
| Rules | trading_rules, rule_checks, goals, economic_events |
| App | settings, saved_items, audit_events |

- `*_u` columns are integers in millionths.
- `executions.dedupe_key` is unique among rows that are not deleted. It uses the broker's fill ID, or account, contract, time, side, quantity, price and position in the file.
- The first `context_snapshots` row of a trade stays as captured. Recalculations are added beside it.
- `settlements` is empty: official settlement prices are not downloaded. Pivots use the last trade of the prior session.

## Migration 003

`flow` holds bought and sold volume per contract, minute and price. `flow_coverage` records span, source and method (side, quote, tick, bar). The strategy “9 EMA Flag” is added. Existing data is not changed.

## Migration 004

`market_gamma` holds one row per day: gamma exposure and dark pool index of the S&P 500 at the close.

## Migration 005

`options_levels` and `options_flow` hold one JSON row per day (shape in `src/core/options.ts`). `book` (order book per trade) and `data_spend` stay on the device.

`market_gamma` is keyed by `symbol` and `day`. `NDX` is calculated by MOG, `SPX` holds the earlier rows.
