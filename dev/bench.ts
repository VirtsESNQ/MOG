/** Builds .testenv/big with 100,000 synthetic trades by shifting the fixture trades in whole weeks. */
import { rmSync } from 'node:fs';
import { openTest } from './bridge.ts';
rmSync('.testenv/big', { recursive: true, force: true }); const db = openTest('.testenv/big/mog.sqlite'); db.exec("PRAGMA foreign_keys=OFF; ATTACH '.testenv/fixtures/mog.sqlite' AS f");
for (const t of ['accounts', 'instruments', 'contracts', 'strategies', 'labels']) db.exec(`INSERT OR IGNORE INTO ${t} SELECT * FROM f.${t}`);
const cols = db.prepare('PRAGMA table_info(trades)').all().map((c: any) => c.name as string), cc = db.prepare('PRAGMA table_info(context_snapshots)').all().map((c: any) => c.name as string); db.exec('BEGIN');
for (let i = 0; i < 710; i++) { const ms = `-${i}*604800000`, m: Record<string, string> = { id: `id||'-${i}'`, trading_date: `date(trading_date,'-${i * 7} days')` }; for (const c of ['entry_ts', 'exit_ts', 'mae_ts', 'mfe_ts', 'created_at']) m[c] = c + ms; db.exec(`INSERT INTO trades(${cols}) SELECT ${cols.map(c => m[c] ?? c)} FROM f.trades WHERE deleted_at IS NULL`); const k: Record<string, string> = { id: `id||'-${i}'`, trade_id: `trade_id||'-${i}'` }; db.exec(`INSERT INTO context_snapshots(${cc}) SELECT ${cc.map(c => k[c] ?? c)} FROM f.context_snapshots`); }
db.exec('COMMIT'); console.log(db.prepare('SELECT count(*) n, min(trading_date) a, max(trading_date) b FROM trades').get());
