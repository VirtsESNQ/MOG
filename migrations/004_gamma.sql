-- Gamma exposure of S&P 500 options at the close of each day.
CREATE TABLE market_gamma(day TEXT PRIMARY KEY, gex REAL NOT NULL, dix REAL, price REAL, source TEXT NOT NULL, updated_at INTEGER NOT NULL);
