-- Executed volume per minute and price. bid = sold into the bid, ask = bought at the offer.
CREATE TABLE flow(contract_id TEXT NOT NULL, ts INTEGER NOT NULL, price REAL NOT NULL, bid REAL NOT NULL, ask REAL NOT NULL, PRIMARY KEY(contract_id, ts, price)) WITHOUT ROWID;
-- method: side = reported by the source, quote = from bid and ask, tick = estimated from price changes, bar = one total per candle, no footprint.
CREATE TABLE flow_coverage(id TEXT PRIMARY KEY, contract_id TEXT NOT NULL, from_ts INTEGER NOT NULL, to_ts INTEGER NOT NULL, method TEXT NOT NULL, source TEXT NOT NULL, prints INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX ix_flow_cov ON flow_coverage(contract_id, from_ts);
INSERT OR IGNORE INTO strategies(id,name,color,created_at) VALUES('s_ema9flag','9 EMA Flag','#4FB3E8',0);
