export type Bar = { t: number; o: number; h: number; l: number; c: number; v: number }; // t = unix ms, bar start
export type Instrument = { id: string; name: string; asset_class: string; tick_size_u: number; point_value_u: number; currency: string; exchange: string | null; commission_u: number; builtin: number };
export type Exec = { id: string; dedupe_key: string; account_id: string; instrument_id: string; contract_id: string; ts: number; side: 1 | -1; qty_u: number; price_u: number; commission_u: number; fees_u: number; broker_id: string | null; import_id: string | null; source: string; raw_ts: string | null; raw_tz: string | null; seq: number; deleted_at: number | null };
export type TradeCore = { direction: 1 | -1; status: 'open' | 'closed'; entry_ts: number; exit_ts: number | null; qty_u: number; max_qty_u: number; avg_entry_u: number; avg_exit_u: number | null; gross_u: number; commission_u: number; fees_u: number; net_u: number };
export type Json = Record<string, any>;
export type Trade = TradeCore & {
  id: string; account_id: string; instrument_id: string; contract_id: string; source: string; trading_date: string;
  stop_u: number | null; target_u: number | null; planned_entry_u: number | null; planned_exit_u: number | null; risk_u: number | null; risk_source: string | null;
  mae_u: number | null; mfe_u: number | null; mae_ts: number | null; mfe_ts: number | null; excursion_quality: string | null;
  strategy_id: string | null; setup: string | null; market_condition: string | null; bias: string | null; entry_reason: string | null; exit_reason: string | null; invalidation: string | null; plan_followed: number | null;
  confidence: number | null; focus: number | null; patience: number | null; stress: number | null;
  ratings: Json; tags: string[]; mistakes: string[]; confluences: string[]; emo_before: string[]; emo_during: string[]; emo_after: string[]; custom: Json;
  notes: string | null; lessons: string | null; reviewed: number; playbook: string | null; locked: number; deleted_at: number | null; created_at: number; updated_at: number;
  // derived in memory
  r: number | null; ctx: Json; seq: number; prev: 'win' | 'loss' | 'be' | 'none'; prevDay: 'win' | 'loss' | 'be' | 'none'; streak: number; dayNetBefore: number; weekNetBefore: number; ddBefore: number; sincePrev: number | null; pv: number; score: number | null;
};
export const JSON_COLS = ['ratings', 'tags', 'mistakes', 'confluences', 'emo_before', 'emo_during', 'emo_after', 'custom'] as const;
