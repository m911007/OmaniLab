import { ResponsiveContainer, Treemap } from 'recharts';
import type { TreemapNode } from 'recharts/types/util/types';
import { useMemo, useState } from 'react';
import { TREEMAP_VIEW } from '@/core/components/SeriesTreemap';
import { ChartCard, type ViewOption } from '@/core/components/ChartCard';
import { CompositionPie, categoriesOf } from '@/core/components/CompositionPie';
import { LineChartView } from '@/core/components/LineChartView';
import { PeriodSlider } from '@/core/components/PeriodSlider';
import { Empty, ErrorState, Loading } from '@/core/components/States';
import { entityName, formatNumber } from '@/core/format';
import './fiscal-dashboard.css';
import { useEntities, useLines, type LineSpec, type SeriesItem } from '@/core/hooks';

const UNIT = 'مليون ريال عُماني';
const TOP = 10;
const PALETTE = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--series-6)', 'var(--series-7)', 'var(--series-8)', 'var(--series-other)', 'var(--text-muted)'];
const VIEWS: ViewOption[] = [
  { value: 'rank', label: 'ترتيب الجهات' },
  { value: 'pie', label: 'دائري حسب السنة' },
  { value: 'lines', label: 'مسار أكبر الجهات' },
  { value: 'table', label: 'جدول' },
];

export interface Ranked {
  code: string;
  label: string;
  value: number;
}

/** الجهات مرتبطة بقيمها في سنة، من الأكبر إلى الأصغر؛ القيم غير الموجبة تُهمل. */
export function rankByYear(series: { id: string; label: string; points: [string, number][] }[], year: string): Ranked[] {
  return series
    .map((s) => ({ code: s.id, label: s.label, value: s.points.find((p) => p[0] === year)?.[1] ?? 0 }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);
}

/** أكبر الجهات في سنة والباقي مجمَّعًا «جهات أخرى»، بألوان ثابتة بحسب الترتيب. */
export function topWithOthers(ranked: Ranked[], n = TOP): { code: string; label: string; value: number; color: string }[] {
  const head = ranked.slice(0, n).map((r, i) => ({ ...r, color: PALETTE[i % PALETTE.length] }));
  const rest = ranked.slice(n).reduce((a, r) => a + r.value, 0);
  return rest > 0 ? [...head, { code: 'others', label: 'جهات أخرى', value: rest, color: 'var(--text-muted)' }] : head;
}

/** الإيرادات أو المصروفات حسب الجهة الحكومية (الحساب الختامي): ترتيب بسنة تختارها، أو حصص دائرية، أو مسار أكبر الجهات. */
export function ByEntity({ indicator, title, subtitle, note, publishedTotals, year: sharedYear, treemap = false }: { indicator: string; title: string; subtitle: string; note: string; publishedTotals?: ReadonlyMap<string, number>; year?: string; treemap?: boolean }) {
  const ents = useEntities('other', indicator);
  const specs = useMemo<LineSpec[]>(() => (ents.data ?? []).map((e) => ({ indicator, entity: e.code, label: entityName(e) })), [ents.data, indicator]);
  const { isLoading, error, series, datasets } = useLines(specs);
  const years = useMemo(() => [...new Set(series.flatMap((s) => s.points.map((p) => p[0])))].sort(), [series]);
  const [picked, setPicked] = useState<string | null>(null);
  const year = sharedYear ?? (picked && years.includes(picked) ? picked : years[years.length - 1]);

  const ranked = useMemo(() => (year ? rankByYear(series, year) : []), [series, year]);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<string>();
  const normalize = (value: string) => value.normalize('NFKD').replace(/\p{M}/gu, '').trim();
  const query = normalize(search);
  const matches = ranked.filter((row) => normalize(row.label).includes(query));
  const shown = expanded || query ? matches : matches.slice(0, TOP);
  const selectedEntity = ranked.find((row) => row.code === selected);
  const selectedSeries = series.find((item) => item.id === selectedEntity?.code);
  const total = ranked.reduce((a, r) => a + r.value, 0);
  const publishedTotal = publishedTotals?.get(year);
  const difference = publishedTotal == null ? undefined : publishedTotal - total;
  const coverageNote = publishedTotal != null && difference != null && ranked.length > 0 && Math.abs(difference) >= 0.05
    ? `سنة ${year}: مجموع البنود المتاحة ${formatNumber(total, 1)} مليون ر.ع، والإجمالي المنشور في الجدول 1 هو ${formatNumber(publishedTotal, 1)} مليون ر.ع. فرق المطابقة ${formatNumber(difference, 1)} مليون ر.ع. تُحسب الحصص من مجموع البنود المتاحة.`
    : undefined;
  const pieSeries = useMemo<SeriesItem[]>(() => {
    const out: SeriesItem[] = [];
    for (const y of years) {
      for (const r of topWithOthers(rankByYear(series, y))) {
        const id = `${r.code.split('|').at(-1)}|x`;
        let s = out.find((x) => x.id === id);
        if (!s) {
          s = { id, label: r.label, color: r.color, points: [] };
          out.push(s);
        }
        s.points.push([y, r.value]);
      }
    }
    return out;
  }, [series, years]);
  const lineSeries = useMemo(() => {
    const top = ranked.slice(0, 6).map((r) => r.code);
    return series.filter((s) => top.includes(s.id)).map((s, i) => ({ ...s, color: PALETTE[i % PALETTE.length] }));
  }, [series, ranked]);
  const table = ranked.length ? { columns: ['الجهة', `${UNIT} (${year})`, 'الحصة من البنود المتاحة (%)'], rows: ranked.map((r) => [r.label, formatNumber(r.value, 1), formatNumber((r.value / total) * 100, 1)]) } : undefined;
  const mapRows = ranked.map((row, index) => ({ ...row, color: PALETTE[index % PALETTE.length] }));
  const choose = (code: string) => setSelected((current) => current === code ? undefined : code);
  const trend = selectedEntity && selectedSeries && <section className="fiscal-entity__trend" aria-label={`المسار السنوي · ${selectedEntity.label}`}>
    <h4>المسار السنوي · {selectedEntity.label}</h4>
    <LineChartView series={[{ ...selectedSeries, color: PALETTE[ranked.indexOf(selectedEntity) % PALETTE.length] }]} unit={UNIT} height={235} />
  </section>;
  const loadError = error ?? ents.error;

  return (
    <ChartCard wide title={title} subtitle={`${subtitle} · ${UNIT}${year ? ` · ${year}` : ''}`}
      actions={!sharedYear && year && <label className="fiscal-entity__year">السنة<select value={year} onChange={(event) => setPicked(event.target.value)}>
        {[...years].reverse().map((option) => <option key={option}>{option}</option>)}
      </select></label>} datasets={datasets} table={table} views={treemap ? [VIEWS[0], TREEMAP_VIEW, ...VIEWS.slice(1)] : VIEWS} defaultView="rank" note={note} callout={coverageNote}>
      {(view) => isLoading || ents.isLoading ? <Loading height={320} /> : loadError ? <ErrorState error={loadError} /> : !year || !years.includes(year) ? <Empty>لا تتوفر بيانات حسب الجهة لهذه السنة.</Empty> : view === 'pie' ? (
        <CompositionPie series={pieSeries} categories={categoriesOf(pieSeries)} unit={UNIT} period={year} onPeriod={setPicked} showPeriodControl={!sharedYear} />
      ) : view === 'treemap' ? (
        <div className="fiscal-entity">
          {!ranked.length ? <Empty /> : <>
            <div className="fiscal-entity__map" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <Treemap data={mapRows} dataKey="value" isAnimationActive={false}
                  onClick={(node) => { if (node.depth === 1 && mapRows[node.index]) choose(mapRows[node.index].code); }}
                  content={((node: TreemapNode) => {
                    const row = mapRows[node.index];
                    if (node.depth !== 1 || !row) return <g />;
                    const { x, y, width, height } = node;
                    return <svg x={x} y={y} width={width} height={height} overflow="hidden" style={{ cursor: 'pointer' }}>
                      <rect width={width} height={height} fill={row.color} fillOpacity={selectedEntity?.code === row.code ? 1 : .78} stroke={selectedEntity?.code === row.code ? 'var(--accent)' : 'var(--surface-1)'} strokeWidth={2} />
                      {width > 75 && height > 38 && <text x={width - 10} y={22} direction="rtl" fill="var(--page)" fontSize={14} fontWeight={700}>{row.label}</text>}
                      {width > 65 && height > 56 && <text x={10} y={height - 10} fill="var(--page)" fontSize={13}>{formatNumber(row.value / total * 100, 1)}%</text>}
                    </svg>;
                  }) as unknown as React.ReactElement} />
              </ResponsiveContainer>
            </div>
            <label className="fiscal-entity__year">تفاصيل الجهة
              <select value={selectedEntity?.code ?? ''} onChange={(event) => setSelected(event.target.value || undefined)}>
                <option value="">اختر جهة</option>
                {ranked.map((row) => <option key={row.code} value={row.code}>{row.label}</option>)}
              </select>
            </label>
            {selectedEntity && <p role="status">{selectedEntity.label} · <bdi>{formatNumber(selectedEntity.value, 1)}</bdi> مليون ر.ع · <bdi>{formatNumber(selectedEntity.value / total * 100, 1)}%</bdi></p>}
            {trend}
          </>}
        </div>
      ) : view === 'lines' ? (
        <><p className="source-note">المسار السنوي لأكبر ستة بنود في {year}.</p><LineChartView series={lineSeries} unit={UNIT} height={320} /></>
      ) : (
        <>
          {!sharedYear && <PeriodSlider periods={years} current={year} onChange={setPicked} />}
          <div className="fiscal-entity">
            <div className="fiscal-entity__summary">
              <div><span>مجموع البنود المتاحة</span><strong><bdi>{formatNumber(total, 1)}</bdi> <small>مليون ر.ع</small></strong></div>
              <div><span>عدد البنود ذات القيم الموجبة</span><strong><bdi>{formatNumber(ranked.length, 0)}</bdi></strong></div>
              {ranked[0] && <div><span>أكبر بند</span><strong className="fiscal-entity__leader">{ranked[0].label}</strong><small>{formatNumber(100 * ranked[0].value / total, 1)}% من مجموع البنود</small></div>}
            </div>
            <div className="fiscal-entity__tools">
              <label>البحث عن جهة<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="اسم الجهة الحكومية" /></label>
              <span role="status">{shown.length} من {ranked.length} جهة</span>
              {!query && ranked.length > TOP && <button type="button" className="btn" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>{expanded ? 'عرض أكبر الجهات' : 'عرض جميع الجهات'}</button>}
            </div>
            {shown.length ? <ol className="fiscal-entity__rank" aria-label={title}>
              {shown.map((row) => {
                const rank = ranked.indexOf(row);
                const share = 100 * row.value / total;
                return <li key={row.code}>
                  <button type="button" aria-pressed={selectedEntity?.code === row.code} onClick={() => choose(row.code)}>
                    <span className="fiscal-entity__position">{rank + 1}</span>
                    <strong>{row.label}</strong>
                    <bdi className="fiscal-entity__value">{formatNumber(row.value, 1)} <small>مليون ر.ع</small></bdi>
                    <bdi className="fiscal-entity__share">{formatNumber(share, 1)}%</bdi>
                    <span className="fiscal-entity__track" aria-hidden="true"><span style={{ inlineSize: `${share}%`, background: PALETTE[rank % PALETTE.length] }} /></span>
                  </button>
                </li>;
              })}
            </ol> : <Empty>لا توجد جهات مطابقة لهذا الاختيار.</Empty>}
            {trend}
          </div>
        </>
      )}
    </ChartCard>
  );
}
