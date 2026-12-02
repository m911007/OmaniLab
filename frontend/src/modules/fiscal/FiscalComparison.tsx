import { useState } from 'react';
import { ChartCard } from '@/core/components/ChartCard';
import { Loading, ErrorState, Empty } from '@/core/components/States';
import { Segmented } from '@/core/components/Segmented';
import { formatNumber } from '@/core/format';
import { useFiscalData, type FiscalKey } from './useFiscalData';
import './fiscal-dashboard.css';

type Category = { key: FiscalKey; label: string; color: string };

export function FiscalComparison({ title, categories, year: sharedYear }: { title: string; year?: string; categories: readonly Category[] }) {
  const { m, datasets, isLoading, error } = useFiscalData(categories.map(({ key }) => key));
  const [picked, setPicked] = useState('');
  const [baseline, setBaseline] = useState('');
  const [mode, setMode] = useState('values');
  const years = [...new Set(categories.flatMap(({ key }) => [...m[key].keys()]))].sort().reverse();
  const year = sharedYear ?? (years.includes(picked) ? picked : years[0]);
  const earlier = years.filter((item) => item < year);
  const prior = earlier.includes(baseline) ? baseline : earlier[0];
  const rows = categories.map((category) => {
    const value = m[category.key].get(year);
    const previous = m[category.key].get(prior);
    const change = value == null || previous == null ? undefined : value - previous;
    return { ...category, value, previous, change };
  });
  const max = Math.max(0.001, ...rows.map((row) => Math.abs(row.value ?? 0)), ...rows.map((row) => Math.abs(row.previous ?? 0)));
  const maxChange = Math.max(0.001, ...rows.map((row) => Math.abs(row.change ?? 0)));
  const amount = (value?: number) => value == null ? '—' : formatNumber(value, 3);
  const delta = (value?: number) => value != null && value > 0 ? `+${amount(value)}` : amount(value);

  const paired = mode === 'change' || rows.some((row) => (row.value ?? 0) < 0 || (row.previous ?? 0) < 0);

  if (isLoading) return <Loading height={300} />;
  if (error) return <ErrorState error={error} />;
  if (!year) return <Empty />;

  return <ChartCard wide title={title} subtitle="مليار ريال عُماني · الحساب الختامي" datasets={datasets}
    table={{ columns: ['البند', year, prior ?? 'سنة المقارنة', 'الفرق'], rows: rows.map((row) => [row.label, amount(row.value), amount(row.previous), delta(row.change)]) }}>
    <div className="fiscal-compare__controls">
      {!sharedYear && <label>السنة <select value={year} onChange={(event) => setPicked(event.target.value)}>
        {years.map((item) => <option key={item}>{item}</option>)}
      </select></label>}
      <label>المقارنة مع <select value={prior ?? ''} disabled={!prior} onChange={(event) => setBaseline(event.target.value)}>
        {prior ? earlier.map((item) => <option key={item}>{item}</option>) : <option value="">—</option>}
      </select></label>
      <Segmented label="طريقة المقارنة" value={mode} onChange={setMode} options={[{ value: 'values', label: 'القيم' }, { value: 'change', label: 'الفرق' }]} />
    </div>
    <div className="fiscal-compare__legend">{mode === 'values' ? `${year} · ${prior ? `الشريط الخافت لسنة ${prior}` : 'لا توجد سنة سابقة للمقارنة'}` : 'الفرق = قيمة السنة المختارة − قيمة سنة المقارنة'}</div>
    <ul className="fiscal-compare__rows">
      {rows.map((row) => {
        const value = mode === 'values' ? row.value : row.change;
        const scale = mode === 'values' ? max : maxChange;
        const width = (amount?: number) => `${(paired ? 50 : 100) * Math.abs(amount ?? 0) / scale}%`;
        return <li key={row.key}>
          <strong>{row.label}</strong>
          <bdi>{mode === 'values' ? amount(value) : delta(value)}</bdi>
          <div className={`fiscal-compare__track${paired ? ' is-diverging' : ''}`} aria-hidden="true">
            <span data-negative={(value ?? 0) < 0} style={{ inlineSize: width(value), background: row.color }} />
            {mode === 'values' && prior && <span className="fiscal-compare__previous" data-negative={(row.previous ?? 0) < 0} style={{ inlineSize: width(row.previous), background: row.color }} />}
          </div>
          <small>{mode === 'values' ? <>{prior ?? 'سنة المقارنة'} <bdi>{amount(row.previous)}</bdi></> : value == null ? 'الفرق غير متاح' : value === 0 ? 'دون تغيّر' : value > 0 ? 'زيادة' : 'انخفاض'}</small>
        </li>;
      })}
    </ul>
  </ChartCard>;
}
