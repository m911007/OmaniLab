import { useState } from 'react';
import { ResponsiveContainer, Treemap } from 'recharts';
import type { TreemapNode } from 'recharts/types/util/types';
import type { SeriesItem } from '../hooks';
import { formatNumber } from '../format';
import { Empty } from './States';

export const TREEMAP_VIEW = {
  value: 'treemap', label: 'مخطط المساحات',
  icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 3h18v18H3zM12 3v18M12 12h9M3 14h9" /></svg>,
};

export function SeriesTreemap({ series, period, unit }: { series: SeriesItem[]; period: string; unit?: string | null }) {
  const [selected, setSelected] = useState<string>();
  const rows = series.flatMap(({ id, label, color, points }) => {
    const value = points.find(([year]) => year === period)?.[1];
    return value != null && value > 0 ? [{ id, label, color, value }] : [];
  }).sort((a, b) => b.value - a.value);
  if (!rows.length) return <Empty>لا تتوفر بيانات موجبة لسنة {period}.</Empty>;

  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const share = (value: number) => `${formatNumber(value * 100 / total, 1)}%`;
  const choose = (id: string) => setSelected((current) => current === id ? undefined : id);

  return <div className="fiscal-entity">
    <p className="source-note">{period} · الحصص من مجموع البنود الموجبة المعروضة</p>
    <div className="fiscal-entity__map" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <Treemap data={rows} dataKey="value" isAnimationActive={false}
          onClick={(node) => { if (node.depth === 1 && rows[node.index]) choose(rows[node.index].id); }}
          content={((node: TreemapNode) => {
            const row = rows[node.index];
            if (node.depth !== 1 || !row) return <g />;
            const { x, y, width, height } = node;
            return <svg x={x} y={y} width={width} height={height} overflow="hidden" style={{ cursor: 'pointer' }}>
              <rect width={width} height={height} fill={row.color} opacity={selected && selected !== row.id ? .42 : 1} stroke="var(--surface-1)" strokeWidth={2} />
              {width > 85 && height > 34 && <text x={width - 10} y={23} direction="rtl" fill="white" stroke="#102632" strokeWidth={2} paintOrder="stroke" fontSize={14}>{row.label}</text>}
              {width > 60 && height > 55 && <text x={10} y={height - 10} fill="white" stroke="#102632" strokeWidth={2} paintOrder="stroke" fontSize={13}>{share(row.value)}</text>}
            </svg>;
          }) as unknown as React.ReactElement} />
      </ResponsiveContainer>
    </div>
    <ol className="fiscal-entity__rank" aria-label={unit ?? 'القيمة والحصة'}>
      {rows.map((row, index) => <li key={row.id}><button type="button" aria-pressed={selected === row.id} onClick={() => choose(row.id)}>
        <span className="fiscal-entity__position">{index + 1}</span>
        <strong>{row.label}</strong>
        <bdi className="fiscal-entity__value">{formatNumber(row.value)} <small>{unit}</small></bdi>
        <bdi className="fiscal-entity__share">{share(row.value)}</bdi>
      </button></li>)}
    </ol>
  </div>;
}
