-- Gamma per underlying: QQQ (Nasdaq-100) next to SPX (S&P 500).
CREATE TABLE gamma_new(symbol TEXT NOT NULL, day TEXT NOT NULL, gex REAL NOT NULL, dix REAL, price REAL, source TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(symbol, day));
INSERT INTO gamma_new SELECT 'SPX', day, gex, dix, price, source, updated_at FROM market_gamma;
DROP TABLE market_gamma;
ALTER TABLE gamma_new RENAME TO market_gamma;
