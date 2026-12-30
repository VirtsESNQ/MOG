import { useEffect, useRef } from 'react';
import * as E from 'echarts/core';
import { BarChart, BoxplotChart, HeatmapChart, LineChart, ScatterChart } from 'echarts/charts';
import { GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { useStore } from '../lib/store.ts';
import { useLatest } from './kit.tsx';
E.use([BarChart, BoxplotChart, HeatmapChart, LineChart, ScatterChart, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, VisualMapComponent, CanvasRenderer]);
export const CAT = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9', '#e66767'];
export const css = (v: string): string => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
export const theme = () => ({ text: css('--text'), text2: css('--text2'), muted: css('--muted'), line: css('--line'), panel: css('--panel'), raise: css('--raise'), profit: css('--profit'), loss: css('--loss'), accent: css('--accent'), hover: css('--hover'), line2: css('--line2'), bg: css('--bg') });
export type Th = ReturnType<typeof theme>;
const still = matchMedia('(prefers-reduced-motion:reduce)');
/** Shared chart shell: recessive axes, tooltip by default, theme-aware, resizes with its container. */
export function Chart({ make, h = 220, onClick, label, reg }: { make: (t: Th) => any; h?: number | string; onClick?: (p: any) => void; label: string; reg?: (c: E.ECharts) => void }) {
  const el = useRef<HTMLDivElement>(null), ch = useRef<E.ECharts | null>(null), cb = useLatest(onClick), key = useStore(s => s.s.theme + s.s.look + s.s.accent + s.s.profit + s.s.loss + s.s.hideMoney + s.rev);
  useEffect(() => { const c = ch.current = E.init(el.current!, undefined, { renderer: 'canvas' }); c.on('click', p => cb.current?.(p)); reg?.(c); const r = new ResizeObserver(() => c.resize()); r.observe(el.current!); return () => { r.disconnect(); c.dispose(); }; }, []);
  useEffect(() => { const t = theme(), o = make(t), ax = (a: any): any => Array.isArray(a) ? a.map(ax) : a && { ...a, axisLine: { show: false, ...a.axisLine }, axisTick: { show: false }, axisLabel: { color: t.muted, fontSize: 11, hideOverlap: true, ...a.axisLabel }, splitLine: { show: a.type === 'value' || !a.type, lineStyle: { color: t.line, width: 1 }, ...a.splitLine }, nameTextStyle: { color: t.muted, fontSize: 11 } }; const legend = (o.series?.length ?? 0) > 1 && o.legend !== false;
    ch.current!.setOption({ animation: !still.matches, animationDuration: 260, animationDurationUpdate: 200, textStyle: { fontFamily: 'var(--sans), -apple-system, sans-serif', color: t.text2 }, ...o, legend: legend ? { type: 'scroll', top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 3, textStyle: { color: t.text2, fontSize: 11 }, pageTextStyle: { color: t.muted }, ...o.legend } : undefined, grid: { left: 4, right: 10, top: legend ? 30 : 10, bottom: 2, containLabel: true, ...o.grid }, xAxis: ax(o.xAxis), yAxis: ax(o.yAxis), tooltip: { trigger: 'axis', confine: true, backgroundColor: t.raise, borderColor: t.line2, borderWidth: 1, padding: [7, 10], textStyle: { color: t.text, fontSize: 12 }, axisPointer: { type: 'line', lineStyle: { color: t.muted, type: 'dashed' } }, ...o.tooltip } }, true); }, [make, key]);
  return <div ref={el} role="img" aria-label={label} style={{ height: h, width: '100%' }} />;
}
export const signed = (t: Th, v: number, o: any = {}): any => ({ value: v, itemStyle: { color: v >= 0 ? t.profit : t.loss, borderRadius: v >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3] }, ...o });
