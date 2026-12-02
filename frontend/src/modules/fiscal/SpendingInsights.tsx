import { useMemo, useState } from 'react';
import { ChartCard, type ViewOption } from '@/core/components/ChartCard';
import { CompositionPie, categoriesOf } from '@/core/components/CompositionPie';
import { LineChartView } from '@/core/components/LineChartView';
import { ColumnChartView } from '@/core/components/ColumnChartView';
import { Empty, ErrorState, Loading } from '@/core/components/States';
import { formatNumber } from '@/core/format';
import type { SeriesItem } from '@/core/hooks';
import { CATEGORIES } from './GovSpending';
import { growth, type Yearly } from './metrics';
import { MOF_KEYS, useFiscalData, type FiscalKey } from './useFiscalData';

/** شدة اللون تعبّر عن مقدار التغيّر، واتجاهه يحدّد اللون. */
export function growthTint(value: number): string {
  if (value === 0) return 'var(--surface-2)';
  const intensity = 12 + 27 * Math.min(1, Math.abs(value) / 25);
  const color = value < 0 ? 'var(--series-1)' : 'var(--series-2)';
  return `color-mix(in srgb, ${color} ${intensity}%, var(--surface-1))`;
}

/** جدول حراري لأوجه الصرف: القيمة بالمليار فوق، ونسبة الزيادة أو النقص عن السنة السابقة تحتها. */
export function SpendingGrowthHeat({ year }: { year?: string } = {}) {
  const { isLoading, error, m, datasets } = useFiscalData(MOF_KEYS);
  const rows = useMemo(() => [...CATEGORIES.map((c) => ({ label: c.label, v: m[c.key as FiscalKey], g: growth(m[c.key as FiscalKey]) })), { label: 'إجمالي الإنفاق', v: m['mof.exp_total'], g: growth(m['mof.exp_total']) }], [m]);
  const years = useMemo(() => {
    const available = [...new Set(rows.flatMap((row) => [...row.v.keys()]))].sort();
    if (!available.length) return [];
    const latest = Number(available[available.length - 1]);
    const earliest = Math.max(Number(available[0]), latest - 9);
    return Array.from({ length: latest - earliest + 1 }, (_, index) => String(latest - index));
  }, [rows]);
  const table = years.length ? {
    columns: ['السنة', 'بند الصرف', 'القيمة (مليار ر.ع)', 'التغيّر السنوي (%)'],
    rows: years.flatMap((year) => rows.map((row) => [
      year, row.label,
      row.v.has(year) ? formatNumber(row.v.get(year)!, 3) : '—',
      row.g.has(year) ? formatNumber(row.g.get(year)!, 2) : '—',
    ])),
  } : undefined;
  return (
    <ChartCard wide title="نمو أوجه الصرف سنويًا" subtitle="القيمة (مليار ر.ع) وتحتها التغيّر % عن السنة السابقة — الحساب الختامي، وزارة المالية" datasets={datasets} table={table}
      note="الأزرق انخفاض، والبرتقالي زيادة. تزداد شدة اللون مع مقدار التغيّر حتى 25%. لا يُحسب التغيّر عبر سنة غير منشورة (2021). نسب كبيرة على أرقام صغيرة تعكس أحيانًا تغيّر التصنيف.">
      {() => isLoading ? <Loading height={260} /> : error ? <ErrorState error={error} /> : (
        <div>
          <div className="fiscal-heat-key" aria-label="مفتاح الألوان">
            <span><i style={{ background: growthTint(-25) }} />انخفاض</span>
            <span><i style={{ background: growthTint(0) }} />دون تغيّر</span>
            <span><i style={{ background: growthTint(25) }} />زيادة</span>
            <span>— المقارنة غير متاحة</span>
          </div>
          <div className="heat-scroll">
          <table className="heat-table growth-heat" aria-label="نمو الإنفاق السنوي">
            <thead><tr><th scope="col">بند الصرف</th>{years.map((y) => <th scope="col" key={y} className="num" aria-current={y === year ? 'true' : undefined}>{y}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className={r.label === 'إجمالي الإنفاق' ? 'ga-target' : undefined}>
                  <th scope="row">{r.label}</th>
                  {years.map((y) => {
                    const val = r.v.get(y);
                    const g = r.g.get(y);
                    return (
                      <td key={y} className="plain num" data-missing={val === undefined} data-current={y === year} style={g === undefined ? undefined : { background: growthTint(g) }}>
                        {val === undefined ? '—' : <><strong>{formatNumber(val, 2)}</strong><small>{g === undefined ? '—' : `${g > 0 ? '+' : ''}${formatNumber(g, 1)}%`}</small></>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}
    </ChartCard>
  );
}

const sum = (...ms: Yearly[]): Yearly => new Map([...ms[0]].filter(([y]) => ms.every((x) => x.has(y))).map(([y]) => [y, ms.reduce((a, x) => a + x.get(y)!, 0)]));

const NATURE_VIEWS: ViewOption[] = [
  { value: 'stack', label: 'مكدّس مع الإجمالي' },
  { value: 'lines', label: 'خطوط' },
  { value: 'pie', label: 'دائري حسب السنة' },
  { value: 'table', label: 'جدول' },
];

/** طبيعة الإنفاق: ملزم (دفاع ومدنية وخدمة دين) مقابل استثمار مقابل دعم — مرونة الميزانية عند هبوط الإيراد. مكدّس أو خطوط أو دائري أو جدول. */
export function SpendingNature({ year }: { year?: string } = {}) {
  const { isLoading, error, m, datasets } = useFiscalData(MOF_KEYS);
  const [picked, setPicked] = useState<string | null>(null);
  const series = useMemo<SeriesItem[]>(() => {
    const committed = sum(m['mof.exp_defense'], m['mof.exp_civil'], m['mof.exp_other_current']);
    const mk = (id: string, label: string, color: string, y: Yearly): SeriesItem => ({ id, label, color, points: [...y].sort() as [string, number][] });
    return [mk('committed', 'جارٍ ملزم (دفاع ومدنية ودين)', 'var(--series-1)', committed), mk('invest', 'استثمار وتنمية', 'var(--series-3)', m['mof.exp_investment']), mk('support', 'مساهمات ودعم', 'var(--series-2)', m['mof.exp_contributions'])];
  }, [m]);
  const periods = useMemo(() => [...new Set(series.flatMap((s) => s.points.map((p) => p[0])))].sort().reverse(), [series]);
  const table = periods.length ? { columns: ['السنة', ...series.map((s) => s.label), 'الإجمالي'], rows: periods.map((y) => { const vals = series.map((s) => s.points.find((p) => p[0] === y)?.[1]); return [y, ...vals.map((v) => (v === undefined ? '—' : formatNumber(v, 2))), formatNumber(vals.reduce<number>((a, v) => a + (v ?? 0), 0), 2)]; }) } : undefined;
  return (
    <ChartCard wide title="الإنفاق الملزم مقابل المرن" subtitle="مليار ريال عُماني — مشتق من الحساب الختامي" datasets={datasets} table={table} views={NATURE_VIEWS} defaultView="stack"
      note="الجاري الملزم (الدفاع والوزارات المدنية وخدمة الدين وما شابهها) يصعب خفضه عند هبوط الإيراد؛ الاستثمار والدعم أكثر مرونة. تصنيف تحليلي لا محاسبي.">
      {(view) => isLoading ? <Loading height={300} /> : error ? <ErrorState error={error} /> : view === 'pie' ? (
        year && !periods.includes(year) ? <Empty>لا تتوفر بيانات لهذه السنة.</Empty> : <CompositionPie series={series} categories={categoriesOf(series)} unit="مليار ريال عُماني" period={year ?? picked} onPeriod={setPicked} showPeriodControl={!year} />
      ) : view === 'lines' ? (
        <LineChartView highlightedPeriod={year} series={series} unit="مليار ريال عُماني" height={320} />
      ) : (
        <ColumnChartView highlightedPeriod={year} series={series} unit="مليار ريال عُماني" height={320} stacked last={14} totalLabel="إجمالي الإنفاق" />
      )}
    </ChartCard>
  );
}
