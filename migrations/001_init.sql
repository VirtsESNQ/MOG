-- Money and prices are INTEGER micros (value * 1,000,000). Timestamps are INTEGER unix milliseconds, UTC.
CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE accounts(id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'personal', broker TEXT, external_id TEXT, currency TEXT NOT NULL DEFAULT 'USD', starting_balance_u INTEGER NOT NULL DEFAULT 0, rules TEXT NOT NULL DEFAULT '{}', archived INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE account_transactions(id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), ts INTEGER NOT NULL, kind TEXT NOT NULL, amount_u INTEGER NOT NULL, note TEXT);
CREATE TABLE instruments(id TEXT PRIMARY KEY, name TEXT NOT NULL, asset_class TEXT NOT NULL, tick_size_u INTEGER NOT NULL, point_value_u INTEGER NOT NULL, currency TEXT NOT NULL DEFAULT 'USD', exchange TEXT, commission_u INTEGER NOT NULL DEFAULT 0, builtin INTEGER NOT NULL DEFAULT 0);
CREATE TABLE contracts(id TEXT PRIMARY KEY, instrument_id TEXT NOT NULL REFERENCES instruments(id), month INTEGER, year INTEGER, first_trade_date TEXT, last_trade_date TEXT, provider_symbols TEXT NOT NULL DEFAULT '{}');
CREATE TABLE strategies(id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT, body TEXT NOT NULL DEFAULT '{}', version INTEGER NOT NULL DEFAULT 1, archived INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE strategy_versions(id TEXT PRIMARY KEY, strategy_id TEXT NOT NULL REFERENCES strategies(id), version INTEGER NOT NULL, body TEXT NOT NULL, note TEXT, created_at INTEGER NOT NULL);
CREATE TABLE labels(id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, color TEXT, archived INTEGER NOT NULL DEFAULT 0, UNIQUE(kind,name));
CREATE TABLE trades(id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), instrument_id TEXT NOT NULL REFERENCES instruments(id), contract_id TEXT NOT NULL REFERENCES contracts(id),
 source TEXT NOT NULL, status TEXT NOT NULL, direction INTEGER NOT NULL, trading_date TEXT NOT NULL, entry_ts INTEGER NOT NULL, exit_ts INTEGER, qty_u INTEGER NOT NULL, max_qty_u INTEGER NOT NULL,
 avg_entry_u INTEGER NOT NULL, avg_exit_u INTEGER, gross_u INTEGER NOT NULL DEFAULT 0, commission_u INTEGER NOT NULL DEFAULT 0, fees_u INTEGER NOT NULL DEFAULT 0, net_u INTEGER NOT NULL DEFAULT 0,
 stop_u INTEGER, target_u INTEGER, planned_entry_u INTEGER, planned_exit_u INTEGER, risk_u INTEGER, risk_source TEXT,
 mae_u INTEGER, mfe_u INTEGER, mae_ts INTEGER, mfe_ts INTEGER, excursion_quality TEXT,
 strategy_id TEXT REFERENCES strategies(id), setup TEXT, market_condition TEXT, bias TEXT, entry_reason TEXT, exit_reason TEXT, invalidation TEXT, plan_followed INTEGER,
 confidence INTEGER, focus INTEGER, patience INTEGER, stress INTEGER, ratings TEXT NOT NULL DEFAULT '{}', tags TEXT NOT NULL DEFAULT '[]', mistakes TEXT NOT NULL DEFAULT '[]', confluences TEXT NOT NULL DEFAULT '[]',
 emo_before TEXT NOT NULL DEFAULT '[]', emo_during TEXT NOT NULL DEFAULT '[]', emo_after TEXT NOT NULL DEFAULT '[]', custom TEXT NOT NULL DEFAULT '{}', notes TEXT, lessons TEXT, reviewed INTEGER NOT NULL DEFAULT 0, playbook TEXT, locked INTEGER NOT NULL DEFAULT 0,
 deleted_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX ix_trades_date ON trades(trading_date); CREATE INDEX ix_trades_acct ON trades(account_id, contract_id, entry_ts); CREATE INDEX ix_trades_strat ON trades(strategy_id);
CREATE TABLE imports(id TEXT PRIMARY KEY, filename TEXT NOT NULL, sha256 TEXT NOT NULL, adapter TEXT NOT NULL, mapping TEXT NOT NULL, stored_path TEXT, rows_total INTEGER NOT NULL, rows_new INTEGER NOT NULL, rows_duplicate INTEGER NOT NULL, rows_error INTEGER NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE import_rows(id TEXT PRIMARY KEY, import_id TEXT NOT NULL REFERENCES imports(id), line INTEGER NOT NULL, raw TEXT NOT NULL, error TEXT);
CREATE INDEX ix_import_rows ON import_rows(import_id);
CREATE TRIGGER import_rows_immutable BEFORE UPDATE ON import_rows BEGIN SELECT RAISE(ABORT,'raw import history is immutable'); END;
CREATE TABLE import_mappings(id TEXT PRIMARY KEY, name TEXT NOT NULL, header_sig TEXT, mapping TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE executions(id TEXT PRIMARY KEY, dedupe_key TEXT NOT NULL, account_id TEXT NOT NULL REFERENCES accounts(id), instrument_id TEXT NOT NULL REFERENCES instruments(id), contract_id TEXT NOT NULL REFERENCES contracts(id),
 ts INTEGER NOT NULL, side INTEGER NOT NULL, qty_u INTEGER NOT NULL, price_u INTEGER NOT NULL, commission_u INTEGER NOT NULL DEFAULT 0, fees_u INTEGER NOT NULL DEFAULT 0, broker_id TEXT, import_id TEXT REFERENCES imports(id), source TEXT NOT NULL, raw_ts TEXT, raw_tz TEXT, seq INTEGER NOT NULL DEFAULT 0, deleted_at INTEGER);
CREATE UNIQUE INDEX ux_exec_dedupe ON executions(dedupe_key) WHERE deleted_at IS NULL; CREATE INDEX ix_exec_pos ON executions(account_id, contract_id, ts);
CREATE TABLE trade_executions(id TEXT PRIMARY KEY, trade_id TEXT NOT NULL REFERENCES trades(id), execution_id TEXT NOT NULL REFERENCES executions(id), qty_u INTEGER NOT NULL);
CREATE INDEX ix_te_trade ON trade_executions(trade_id); CREATE INDEX ix_te_exec ON trade_executions(execution_id);
CREATE TABLE order_adjustments(id TEXT PRIMARY KEY, trade_id TEXT NOT NULL REFERENCES trades(id), ts INTEGER NOT NULL, kind TEXT NOT NULL, price_u INTEGER NOT NULL, source TEXT NOT NULL DEFAULT 'manual');
CREATE INDEX ix_adj ON order_adjustments(trade_id);
CREATE TABLE candles(contract_id TEXT NOT NULL, ts INTEGER NOT NULL, o REAL NOT NULL, h REAL NOT NULL, l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL, src INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(contract_id, ts)) WITHOUT ROWID;
CREATE TABLE market_data_coverage(id TEXT PRIMARY KEY, contract_id TEXT NOT NULL, day TEXT NOT NULL, source TEXT NOT NULL, bars INTEGER NOT NULL, status TEXT NOT NULL, note TEXT, updated_at INTEGER NOT NULL, UNIQUE(contract_id, day));
CREATE TABLE settlements(id TEXT PRIMARY KEY, contract_id TEXT NOT NULL, day TEXT NOT NULL, price REAL NOT NULL, source TEXT NOT NULL);
CREATE TABLE data_queue(id TEXT PRIMARY KEY, contract_id TEXT NOT NULL, day_from TEXT NOT NULL, day_to TEXT NOT NULL, status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL, error TEXT, created_at INTEGER NOT NULL);
CREATE TABLE network_log(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, url TEXT NOT NULL, status INTEGER, bytes INTEGER, error TEXT);
CREATE TABLE sessions(id TEXT PRIMARY KEY, name TEXT NOT NULL, tz TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL);
CREATE TABLE market_holidays(id TEXT PRIMARY KEY, day TEXT NOT NULL UNIQUE, name TEXT NOT NULL, early_close TEXT);
CREATE TABLE drawings(id TEXT PRIMARY KEY, scope TEXT NOT NULL, scope_id TEXT NOT NULL, tool TEXT NOT NULL, points TEXT NOT NULL, style TEXT NOT NULL DEFAULT '{}', text TEXT, locked INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX ix_draw ON drawings(scope, scope_id);
CREATE TABLE saved_items(id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX ix_saved ON saved_items(kind);
CREATE TABLE custom_fields(id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, options TEXT NOT NULL DEFAULT '{}', condition TEXT, position INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0);
CREATE TABLE journal_entries(id TEXT PRIMARY KEY, period TEXT NOT NULL, day TEXT NOT NULL, pre TEXT NOT NULL DEFAULT '{}', post TEXT NOT NULL DEFAULT '{}', body TEXT, body_text TEXT, updated_at INTEGER NOT NULL, UNIQUE(period, day));
CREATE TABLE attachments(id TEXT PRIMARY KEY, owner_kind TEXT NOT NULL, owner_id TEXT NOT NULL, category TEXT, path TEXT NOT NULL, thumb_path TEXT, name TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL, annotations TEXT, tags TEXT NOT NULL DEFAULT '[]', folder TEXT, created_at INTEGER NOT NULL, deleted_at INTEGER);
CREATE INDEX ix_att ON attachments(owner_kind, owner_id);
CREATE TABLE context_snapshots(id TEXT PRIMARY KEY, trade_id TEXT NOT NULL REFERENCES trades(id), version INTEGER NOT NULL, computed_at INTEGER NOT NULL, as_of_ts INTEGER NOT NULL, source TEXT, quality TEXT NOT NULL, missing TEXT, settings TEXT NOT NULL, data TEXT NOT NULL, original INTEGER NOT NULL DEFAULT 1);
CREATE INDEX ix_ctx ON context_snapshots(trade_id, computed_at);
CREATE TABLE missed_trades(id TEXT PRIMARY KEY, kind TEXT NOT NULL, instrument_id TEXT NOT NULL, contract_id TEXT NOT NULL, ts INTEGER NOT NULL, direction INTEGER NOT NULL, entry_u INTEGER NOT NULL, stop_u INTEGER, target_u INTEGER, strategy_id TEXT, reason TEXT, notes TEXT, outcome TEXT, created_at INTEGER NOT NULL, deleted_at INTEGER);
CREATE TABLE sim_trades(id TEXT PRIMARY KEY, origin_trade_id TEXT, contract_id TEXT NOT NULL, instrument_id TEXT NOT NULL, direction INTEGER NOT NULL, qty INTEGER NOT NULL, entry_ts INTEGER NOT NULL, entry REAL NOT NULL, exit_ts INTEGER, exit REAL, stop REAL, target REAL, pnl_u INTEGER, r REAL, ambiguous INTEGER NOT NULL DEFAULT 0, note TEXT, created_at INTEGER NOT NULL);
CREATE TABLE economic_events(id TEXT PRIMARY KEY, ts INTEGER NOT NULL, name TEXT NOT NULL, importance INTEGER NOT NULL DEFAULT 2, country TEXT, currency TEXT, category TEXT, forecast TEXT, previous TEXT, actual TEXT, source TEXT NOT NULL);
CREATE INDEX ix_events ON economic_events(ts);
CREATE TABLE trading_rules(id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, params TEXT NOT NULL DEFAULT '{}', active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
CREATE TABLE rule_checks(id TEXT PRIMARY KEY, rule_id TEXT NOT NULL REFERENCES trading_rules(id), day TEXT NOT NULL, passed INTEGER NOT NULL, note TEXT, UNIQUE(rule_id, day));
CREATE TABLE goals(id TEXT PRIMARY KEY, name TEXT NOT NULL, metric TEXT NOT NULL, target REAL NOT NULL, period TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'process', active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
CREATE TABLE price_levels(id TEXT PRIMARY KEY, instrument_id TEXT NOT NULL, kind TEXT NOT NULL, label TEXT NOT NULL, price REAL NOT NULL, from_ts INTEGER NOT NULL, to_ts INTEGER);
CREATE TABLE audit_events(id TEXT PRIMARY KEY, ts INTEGER NOT NULL, label TEXT NOT NULL, changes TEXT NOT NULL, undone INTEGER NOT NULL DEFAULT 0);
CREATE INDEX ix_audit ON audit_events(ts);
