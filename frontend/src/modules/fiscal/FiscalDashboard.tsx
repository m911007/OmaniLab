import { ByEntity } from './ByEntity';
import { ColumnChartView } from '@/core/components/ColumnChartView';
import { LineChartView } from '@/core/components/LineChartView';
import { toShares } from './GovSpending';
import { useState } from 'react';
import { Bar, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/core/components/ChartCard';
import { Empty, ErrorState, Loading } from '@/core/components/States';
import type { Dataset } from '@/core/api';
import { useLines, type SeriesItem } from '@/core/hooks';
import { formatNumber } from '@/core/format';
import { FiscalBridge } from './FiscalBridge';
import { useFiscalData, type FiscalKey } from './useFiscalData';
import './fiscal-dashboard.css';

const unit = 'مليار ر.ع.';
const indicators = [
  { indicator: 'mof.rev_total', label: 'الإيرادات', color: 'var(--accent)' },
  { indicator: 'mof.exp_total', label: 'المصروفات', color: 'var(--series-2)' },
  { indicator: 'mof.balance', label: 'رصيد الميزانية', color: 'var(--series-1)' },
  { indicator: 'mof.rev_oil', label: 'النفط', color: 'var(--series-2)' },
  { indicator: 'mof.rev_gas', label: 'الغاز', color: 'var(--series-5)' },
  { indicator: 'mof.rev_other', label: 'الإيرادات غير النفطية', color: 'var(--series-3)' },
] as const satisfies readonly { indicator: FiscalKey; label: string; color: string }[];
export const DASHBOARD_KEYS = indicators.map(({ indicator }) => indicator);

const amount = (value: number | undefined) => value == null ? '—' : formatNumber(value);

export default function FiscalDashboard({ data, years, year, onYearChange }: {
  data: ReturnType<typeof useFiscalData>; years: string[]; year: string; onYearChange: (year: string) => void;
}) {
  const { m, datasets, isLoading, error } = data;
  if (isLoading) return <Loading height={360} />;
  if (error) return <ErrorState error={error} />;

  const values = DASHBOARD_KEYS.map((key) => m[key]);
  const [revenue, spending, balance] = values;
  if (!years.length) return <Empty />;
  const priorYear = String(Number(year) - 1);
  const allRows = years.map((item) => ({
    year: item,
    revenue: (revenue.get(item) ?? 0),
    spending: (spending.get(item) ?? 0),
    balance: (balance.get(item) ?? 0),
  }));
  const revenueMix = indicators.slice(3).flatMap((line, index) => {
    const value = values[index + 3].get(year);
    return value == null ? [] : [{ id: line.indicator, label: line.label, color: line.color, value, previous: values[index + 3].get(priorYear) }];
  });

  const rec = revenue.get(year);
  const exp = spending.get(year);
  const coverage = rec != null && exp != null && exp > 0 ? 100 * rec / exp : undefined;
  const oil = m['mof.rev_oil'].get(year);
  const gas = m['mof.rev_gas'].get(year);
  const hydrocarbon = rec && oil != null && gas != null ? 100 * (oil + gas) / rec : undefined;
  const ratio = (value: number | undefined) => value == null ? '—' : `${formatNumber(value, 1)}%`;
  const selectChartYear = (state: { activeLabel?: string | number } | null) => {
    const picked = String(state?.activeLabel ?? '');
    if (years.includes(picked)) onYearChange(picked);
  };

  return (
    <section className="fiscal-dashboard" aria-labelledby="fiscal-dashboard-title">
      <header className="fiscal-dashboard__hero">
        <div>
          <p>وزارة المالية · الحساب الختامي</p>
          <h2 id="fiscal-dashboard-title">أداء الميزانية العامة</h2>
        </div>
      </header>

      <div className="fiscal-dashboard__metrics">
        {values.slice(0, 3).map((metric, index) => {
          const value = metric.get(year);
          const prior = metric.get(priorYear);
          const change = value == null || prior == null ? undefined : value - prior;
          return (
            <div className="fiscal-dashboard__metric" key={indicators[index].indicator} style={{ borderBlockStartColor: indicators[index].color }}>
              <span>{indicators[index].label}</span>
              <div><strong dir="ltr">{amount(value)}</strong> <small>{unit}</small></div>
              <span>{change == null ? 'المقارنة السنوية غير متاحة' : <><bdi>{change > 0 ? '+' : ''}{amount(change)}</bdi> {unit} عن {priorYear}</>}</span>
            </div>
          );
        })}
        <div className="fiscal-dashboard__metric" style={{ borderBlockStartColor: 'var(--series-4)' }}>
          <span>تغطية الإيرادات للإنفاق</span><strong><bdi>{ratio(coverage)}</bdi></strong><span>الإيرادات ÷ المصروفات</span>
        </div>
        <div className="fiscal-dashboard__metric" style={{ borderBlockStartColor: 'var(--series-5)' }}>
          <span>حصة النفط والغاز</span><strong><bdi>{ratio(hydrocarbon)}</bdi></strong><span>من إجمالي الإيرادات</span>
        </div>
      </div>

      <ChartCard wide title="مسار الإيرادات والمصروفات" subtitle={`${unit} · جميع السنوات المتاحة · اختر سنة من المخطط`} datasets={datasets}
        table={{ columns: ['السنة', 'الإيرادات', 'المصروفات', 'الرصيد'], rows: [...allRows].reverse().map((row) => [row.year, formatNumber(row.revenue), formatNumber(row.spending), formatNumber(row.balance)]) }}>
        <div className="fiscal-dashboard__plot" role="img" aria-label="مخطط الإيرادات والمصروفات السنوية مع خط رصيد الميزانية">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={allRows} onClick={selectChartYear} margin={{ top: 12, right: 8, bottom: 4, left: 2 }}>
              <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="3 5" />
              <XAxis dataKey="year" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis width={40} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(value: number) => formatNumber(value)} contentStyle={{ background: 'var(--surface-1)', border: '1px solid var(--border)', borderRadius: 12 }} />
              <ReferenceLine x={year} stroke="var(--accent)" strokeDasharray="4 4" />
              <ReferenceLine y={0} stroke="var(--text-muted)" />
              <Bar dataKey="revenue" name="الإيرادات" fill="var(--good)" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
              <Bar dataKey="spending" name="المصروفات" fill="var(--critical)" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
              <Line dataKey="balance" name="الرصيد" stroke="var(--series-1)" strokeWidth={3} dot={{ r: 3 }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="fiscal-dashboard__key">
          {indicators.slice(0, 3).map((item, index) => <span key={item.indicator}><i style={{ background: ['var(--good)', 'var(--critical)', item.color][index] }} />{item.label}</span>)}
        </div>
      </ChartCard>

      <div id="revenue-composition">
        <RevenueComposition year={year} rows={revenueMix} datasets={datasets} history={indicators.slice(3).map((line) => ({
          id: line.indicator, label: line.label, color: line.color, points: [...m[line.indicator]].sort(([a], [b]) => a.localeCompare(b)),
        }))} />
      </div>
      <FiscalBridge year={year} />
      <ByEntity year={year} treemap indicator="mof.unit_rev" title="الإيرادات الجارية حسب الجهة" subtitle="وزارة المالية" note="الإيرادات الجارية لوحدات الجهاز الإداري للدولة والأشخاص الاعتبارية العامة (الجدول 2 في الحساب الختامي). تُعرض فقط السنوات التي يطابق مجموع جهاتها إجمالي الإيراد الجاري المنشور بفارق لا يتجاوز 1.5%. لا تشمل إيرادات النفط والغاز." />
    </section>
  );
}

type RevenueSlice = { id: string; label: string; color: string; value: number; previous?: number };
const shareLabel = (value: number, total: number) => total > 0 ? `${formatNumber(value / total * 100, 1)}%` : '—';
function annualChange(value: number, previous?: number) {
  return previous != null && previous > 0 ? (value - previous) / previous * 100 : undefined;
}
const changeLabel = (change?: number) => change == null ? '—' : `${change > 0 ? '+' : ''}${formatNumber(change, 1)}%`;

function RevenueMetrics({ value, previous, total, digits = 2 }: { value: number; previous?: number; total: number; digits?: number }) {
  const change = annualChange(value, previous);
  return <span className="fiscal-revenue-numbers">
    <bdi>{formatNumber(value, digits)}</bdi>
    <bdi>{shareLabel(value, total)}</bdi>
    <bdi className={change == null || change === 0 ? undefined : change > 0 ? 'is-up' : 'is-down'}
      title={change == null ? 'المقارنة السنوية غير متاحة' : undefined}>{changeLabel(change)}</bdi>
  </span>;
}

const revenueHeaders = <span className="fiscal-revenue-numbers"><span>القيمة</span><span>الحصة</span><span>التغيّر السنوي</span></span>;

const nonOilLines = [
  ['PF_TAXES', 'الضرائب', 'var(--series-1)'],
  ['PF_INVESTMENT', 'عوائد الاستثمار', 'var(--series-3)'],
  ['PF_FEES', 'الرسوم', 'var(--series-2)'],
  ['PF_SERVICES', 'إيرادات الخدمات', 'var(--series-5)'],
  ['PF_MISC', 'إيرادات متنوعة', 'var(--series-4)'],
  ['PF_CAPITAL', 'إيرادات رأسمالية', 'var(--series-7)'],
].map(([code, label, color]) => ({ indicator: `ncsi.${code}`, entity: 'OMN', label, color }));

function RevenueComposition({ year, rows, datasets, history }: { year: string; rows: RevenueSlice[]; datasets: Dataset[]; history: SeriesItem[] }) {
  const [details, setDetails] = useState(false);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const other = rows.find(({ id }) => id === 'mof.rev_other');
  const completeYears = new Set(history[0].points.map(([period]) => period).filter((period) =>
    history.every((item) => item.points.some(([itemYear, value]) => itemYear === period && value >= 0)),
  ));
  const shareSeries = toShares(history.map((item) => ({ ...item, points: item.points.filter(([period]) => completeYears.has(period)) })));
  return <ChartCard wide title="توزيع الإيرادات" subtitle={`${year} · ${unit}`} datasets={datasets}
    defaultView="pie" views={[
      { value: 'pie', label: 'التوزيع الحلقي' },
      { value: 'stack', label: 'مصادر الدخل عبر السنوات' },
      { value: 'share', label: 'الحصص عبر السنوات' },
      { value: 'lines', label: 'اتجاه مصادر الدخل' },
      { value: 'table', label: 'جدول السنة المختارة' },
    ]}
    table={rows.length === 3 ? { columns: ['المصدر', 'القيمة', 'الحصة', 'التغيّر السنوي'], rows: rows.map((item) => [item.label, amount(item.value), shareLabel(item.value, total), changeLabel(annualChange(item.value, item.previous))]) } : { columns: ['المصدر', 'القيمة'], rows: rows.map((item) => [item.label, amount(item.value)]) }}>
    {(view) => view === 'stack' ? <ColumnChartView series={history} unit={unit} stacked last={history[0].points.length || 1} highlightedPeriod={year} />
      : view === 'share' ? completeYears.size ? <ColumnChartView series={shareSeries} unit="%" stacked last={completeYears.size} highlightedPeriod={year} /> : <Empty />
      : view === 'lines' ? <LineChartView series={history} unit={unit} highlightedPeriod={year} />
      : rows.length !== 3 || total <= 0 || rows.some(({ value }) => value < 0) ? <Empty /> : <>
      <div className="fiscal-revenue-mix">
        <div className="fiscal-revenue-mix__ring" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={rows} dataKey="value" nameKey="label" innerRadius="72%" outerRadius="96%" cornerRadius={4}
                stroke="var(--surface-1)" strokeWidth={2} isAnimationActive={false} rootTabIndex={-1}
                onClick={(_, index) => { if (rows[index]?.id === other?.id) setDetails((value) => !value); }}>
                {rows.map((row) => <Cell key={row.id} fill={row.color} fillOpacity={details && row.id !== other?.id ? .45 : 1} cursor={row.id === other?.id ? 'pointer' : undefined} />)}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="fiscal-revenue-mix__center"><span>{details ? 'الإيرادات غير النفطية' : 'مجموع المكوّنات'}</span><strong>{amount(details ? other?.value : total)}</strong><small>{unit}</small></div>
        </div>
        <ul className="fiscal-revenue-mix__legend">
          <li className="fiscal-revenue-mix__head"><div><span /><span>المصدر</span>{revenueHeaders}</div></li>
          {rows.map((row) => {
            const content = <><i style={{ background: row.color }} /><span>{row.label}</span><RevenueMetrics value={row.value} previous={row.previous} total={total} /></>;
            return <li key={row.id}>{row.id === other?.id
              ? <button type="button" aria-expanded={details} onClick={() => setDetails((value) => !value)}>{content}<span className="sr-only">{details ? 'إخفاء التفاصيل' : 'عرض التفاصيل'}</span></button>
              : <div>{content}</div>}</li>;
          })}
        </ul>
      </div>
      {details && <NonOilBreakdown year={year} />}
    </>}
  </ChartCard>;
}

function NonOilBreakdown({ year }: { year: string }) {
  const { series, isLoading, error } = useLines(nonOilLines, { from: String(Number(year) - 1), to: year });
  const rows = nonOilLines.flatMap((line) => {
    const points = series.find(({ id }) => id === `${line.indicator}|OMN`)?.points;
    const value = points?.find(([period]) => period === year)?.[1];
    const previous = points?.find(([period]) => period === String(Number(year) - 1))?.[1];
    return value == null ? [] : [{ ...line, value, previous }];
  }).sort((a, b) => b.value - a.value);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  return <section className="fiscal-revenue-breakdown" aria-label="تفاصيل الإيرادات غير النفطية">
    <h4>تفاصيل الإيرادات غير النفطية · {year}</h4>
    <p>المركز الوطني للإحصاء والمعلومات · مليون ريال عُماني. تُعرض البنود المتوفرة للسنة المختارة، وقد يختلف مجموعها عن إجمالي الحساب الختامي.</p>
    {isLoading ? <Loading height={180} /> : error ? <ErrorState error={error} /> : !rows.length ? <Empty>لا يتوفر تفصيل لهذه السنة.</Empty> :
      <ul><li className="fiscal-revenue-mix__head"><span>البند</span>{revenueHeaders}</li>{rows.map((row) => <li key={row.indicator}>
        <span>{row.label}</span><RevenueMetrics value={row.value} previous={row.previous} total={total} />
        <div aria-hidden="true" className="fiscal-revenue-breakdown__track"><i style={{ background: row.color, width: `${Math.max(0, Math.min(100, total > 0 ? row.value / total * 100 : 0))}%` }} /></div>
      </li>)}</ul>}
  </section>;
}
