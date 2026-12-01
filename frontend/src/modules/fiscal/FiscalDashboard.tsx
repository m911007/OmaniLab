import { useState } from 'react';
import { Bar, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/core/components/ChartCard';
import { DonutChartView } from '@/core/components/DonutChartView';
import { Segmented } from '@/core/components/Segmented';
import { Empty, ErrorState, Loading } from '@/core/components/States';
import { formatNumber } from '@/core/format';
import { useLines } from '@/core/hooks';
import './fiscal-dashboard.css';

const unit = 'مليار ر.ع.';
const indicators = [
  { indicator: 'ncsi.REV_TOTAL', label: 'الإيرادات', color: 'var(--accent)' },
  { indicator: 'ncsi.EXP_TOTAL', label: 'المصروفات', color: 'var(--series-2)' },
  { indicator: 'ncsi.BUDGET_BALANCE', label: 'رصيد الميزانية', color: 'var(--series-1)' },
  { indicator: 'ncsi.REV_OIL', label: 'النفط', color: 'var(--series-2)' },
  { indicator: 'ncsi.REV_GAS', label: 'الغاز', color: 'var(--series-5)' },
  { indicator: 'ncsi.REV_NON_OIL', label: 'الإيرادات غير النفطية', color: 'var(--series-3)' },
].map((line) => ({ ...line, entity: 'OMN' }));

const periods = [
  { value: '5', label: '٥ سنوات' },
  { value: '10', label: '١٠ سنوات' },
  { value: 'all', label: 'كل السنوات' },
];

const amount = (value: number | undefined) => value == null ? '—' : formatNumber(value / 1000);

export default function FiscalDashboard() {
  const [selectedYear, setSelectedYear] = useState('');
  const [period, setPeriod] = useState('10');
  const { series, datasets, isLoading, error } = useLines(indicators, { from: '2003' });
  if (isLoading) return <Loading height={360} />;
  if (error) return <ErrorState error={error} />;

  const values = indicators.map((line) => new Map(series.find((item) => item.id === `${line.indicator}|OMN`)?.points));
  const [revenue, spending, balance] = values;
  const years = [...revenue.keys()].filter((year) => spending.has(year) && balance.has(year)).sort();
  if (!years.length) return <Empty />;
  const year = years.includes(selectedYear) ? selectedYear : years[years.length - 1];
  const priorYear = String(Number(year) - 1);
  const history = years.filter((item) => item <= year);
  const displayed = period === 'all' ? history : history.filter((item) => Number(item) > Number(year) - Number(period));
  const rows = displayed.map((item) => ({
    year: item,
    revenue: (revenue.get(item) ?? 0) / 1000,
    spending: (spending.get(item) ?? 0) / 1000,
    balance: (balance.get(item) ?? 0) / 1000,
  }));
  const revenueMix = indicators.slice(3).flatMap((line, index) => {
    const value = values[index + 3].get(year);
    return value == null ? [] : [{ id: line.indicator, label: line.label, color: line.color, points: [[year, value / 1000] as [string, number]] }];
  });

  return (
    <section className="fiscal-dashboard" aria-labelledby="fiscal-dashboard-title">
      <header className="fiscal-dashboard__hero">
        <div>
          <p>عُمان · بيانات الميزانية الفعلية</p>
          <h2 id="fiscal-dashboard-title">أداء الميزانية</h2>
        </div>
        <label>السنة المرجعية
          <select value={year} onChange={(event) => setSelectedYear(event.target.value)}>
            {[...years].reverse().map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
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
      </div>

      <ChartCard wide title="مسار الإيرادات والمصروفات" subtitle={unit} datasets={datasets}
        actions={<Segmented label="الفترة الزمنية" options={periods} value={period} onChange={setPeriod} />}
        table={{ columns: ['السنة', 'الإيرادات', 'المصروفات', 'الرصيد'], rows: [...rows].reverse().map((row) => [row.year, formatNumber(row.revenue), formatNumber(row.spending), formatNumber(row.balance)]) }}>
        <div className="fiscal-dashboard__plot" role="img" aria-label="مخطط الإيرادات والمصروفات السنوية مع خط رصيد الميزانية">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 12, right: 8, bottom: 4, left: 2 }}>
              <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="3 5" />
              <XAxis dataKey="year" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis width={40} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(value: number) => formatNumber(value)} contentStyle={{ background: 'var(--surface-1)', border: '1px solid var(--border)', borderRadius: 12 }} />
              <ReferenceLine y={0} stroke="var(--text-muted)" />
              <Bar dataKey="revenue" name="الإيرادات" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
              <Bar dataKey="spending" name="المصروفات" fill="var(--series-2)" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
              <Line dataKey="balance" name="الرصيد" stroke="var(--series-1)" strokeWidth={3} dot={{ r: 3 }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="fiscal-dashboard__key">
          {indicators.slice(0, 3).map((item) => <span key={item.indicator}><i style={{ background: item.color }} />{item.label}</span>)}
        </div>
      </ChartCard>

      <div className="fiscal-dashboard__details">
        <ChartCard title="توزيع الإيرادات" subtitle={`${year} · ${unit}`} datasets={datasets}>
          {revenueMix.length === 3 ? <DonutChartView series={revenueMix} label="توزيع الإيرادات" unit={unit} /> : <Empty />}
        </ChartCard>
        <ChartCard title="الفائض والعجز" subtitle={unit} datasets={datasets}>
          <div className="fiscal-dashboard__plot" role="img" aria-label="أعمدة موجبة للفائض وسالبة للعجز">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} margin={{ top: 12, right: 8, bottom: 4, left: 2 }}>
                <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="3 5" />
                <XAxis dataKey="year" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis width={34} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(value: number) => [formatNumber(value), 'الرصيد']} contentStyle={{ background: 'var(--surface-1)', border: '1px solid var(--border)', borderRadius: 12 }} />
                <ReferenceLine y={0} stroke="var(--text-muted)" />
                <Bar dataKey="balance" maxBarSize={28} isAnimationActive={false}>
                  {rows.map((row) => <Cell key={row.year} fill={row.balance < 0 ? 'var(--critical)' : 'var(--good)'} />)}
                </Bar>
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="fiscal-dashboard__key"><span><i style={{ background: 'var(--good)' }} />فائض</span><span><i style={{ background: 'var(--critical)' }} />عجز</span></div>
        </ChartCard>
      </div>
    </section>
  );
}
