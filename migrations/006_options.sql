-- Gamma of Nasdaq-100 options by strike after each session, as JSON. See src/core/options.ts.
CREATE TABLE options_levels(id TEXT PRIMARY KEY, symbol TEXT NOT NULL, day TEXT NOT NULL, price REAL NOT NULL, vol REAL NOT NULL, data TEXT NOT NULL, source TEXT NOT NULL, updated_at INTEGER NOT NULL);
-- Traded QQQ options of one day in five-minute steps, as JSON.
CREATE TABLE options_flow(id TEXT PRIMARY KEY, symbol TEXT NOT NULL, day TEXT NOT NULL, data TEXT NOT NULL, source TEXT NOT NULL, updated_at INTEGER NOT NULL);
-- Resting orders around one trade: ten prices on each side, a sample every few seconds. Stays on this device.
CREATE TABLE book(trade_id TEXT PRIMARY KEY, contract_id TEXT NOT NULL, data TEXT NOT NULL, source TEXT NOT NULL, updated_at INTEGER NOT NULL);
-- What data requests used up from the free credit. Stays on this device.
CREATE TABLE data_spend(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, provider TEXT NOT NULL, item TEXT NOT NULL, usd REAL NOT NULL);
