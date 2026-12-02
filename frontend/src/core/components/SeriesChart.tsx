import { SeriesTreemap, TREEMAP_VIEW } from './SeriesTreemap';
import { useMemo, useState, type ReactNode } from 'react';
import { useCrosscheckDetail, useCrosschecks, useEntities, useLines, type LineSpec, type SeriesItem } from '../hooks';
import { entityName, formatPeriod, formatValue, yearOf } from '../format';
import type { Explanation } from '../explain';
import { resolveExplanation } from '../resolveExplanation';
import { ChartCard, type ViewOption } from './ChartCard';
import { ColumnChartView } from './ColumnChartView';
import { CompositionPie, categoriesOf } from './CompositionPie';
import { RankView } from './RankView';
import { modesFor, type Mode } from '../chartModes';
import { OilToggle } from './OilToggle';
import { BARS_ICON, LINES_ICON, PIE_ICON, RANK_ICON, STACK_ICON } from './Segmented';
import { useOilOverlay } from '../oilOverlay';
import { DonutChartView } from './DonutChartView';
import { LineChartView } from './LineChartView';
import { Empty, ErrorState, Loading } from './States';
import { DONUT_ICON, Segmented } from './Segmented';
import { SourcesPanel } from './SourcesPanel';

interface Props {
  title: string;
  subtitle?: string;
  lines: readonly LineSpec[];
  kind?: 'line' | 'columns' | 'stacked';
  allowRangeBand?: boolean;
  donutLabel?: string;
  treemapPeriod?: string;
  highlightedPeriod?: string;
  from?: string;
  to?: string;
  /** توقعات IMF: الخط المتقطع يبدأ من سنة إصدار WEO */
  imfForecast?: boolean;
  /** أول سنة تُعدّ توقعًا لمصدر غير IMF (مثل التوقعات السكانية) */
  forecastFromYear?: number;
  note?: string;
  callout?: string;
  height?: number;
  /** آخر N فترة للأعمدة */
  last?: number;
  /** شرح الرسم لغير المتخصصين (يظهر بزر بدل الرسم) */
  explain?: Explanation;
  /** الكيان الأساسي الذي يبدأ به الرسم (الافتراضي عُمان)؛ ملف دولة أخرى يمرّر رمزها فيبدأ بها وتُضاف عُمان في المقارنة. */
  primary?: string;
  /** يرسم سعر النفط خطًا متقطعًا على محور ثانوي (للمؤشرات الحسّاسة لأسعار النفط) */
  oil?: boolean;
  /** مفاتيح نطاق زمني (آخر شهر/سنة…) بدل from الثابت؛ تُحسب البداية من آخر تاريخ */
  ranges?: readonly RangeOption[];
  /** نطاق ابتدائي من ranges (القيمة) */
  defaultRange?: string;
  /** يمتد على عرض الشبكة كلها */
  wide?: boolean;
  /** عناصر تحكم إضافية في رأس البطاقة (مثل مبدّل المؤشرات) */
  extraActions?: ReactNode;
}

export interface RangeOption {
  value: string;
  label: string;
  /** عدد الأشهر الأخيرة، أو 0 للتاريخ كله */
  months: number;
}

/** مخطط معرَّف بالتكوين: يجلب خطوطه ويرسمها مع مصدرها وحداثتها وجدولها البديل. هكذا تُضاف الرسوم دون كود رسم جديد. */
export function SeriesChart({ title, subtitle, lines, kind = 'line', allowRangeBand, donutLabel, treemapPeriod, highlightedPeriod, from, to, imfForecast, forecastFromYear, note, callout, height, last, explain, primary: primaryCode = 'OMN', oil: showOil = false, ranges, defaultRange, wide, extraActions }: Props) {
  const [oilOn, setOilOn] = useState(true);
  const oilOverlay = useOilOverlay(showOil && oilOn);
  const [pieAt, setPieAt] = useState<string | null>(null);
  const [rangeKey, setRangeKey] = useState<string>(defaultRange ?? ranges?.[0]?.value ?? '');
  const rangeFrom = useMemo(() => {
    const r = ranges?.find((x) => x.value === rangeKey);
    if (!r) return from;
    if (r.months === 0) return undefined;
    const d = new Date();
    d.setMonth(d.getMonth() - r.months);
    return d.toISOString().slice(0, 7);
  }, [ranges, rangeKey, from]);
  const range = useMemo(() => ({ from: rangeFrom, to }), [rangeFrom, to]);
  const omanLines = useMemo(() => lines.filter((l) => l.entity === primaryCode), [lines, primaryCode]);
  // الرسم الذي فيه عُمان ودول أخرى يبدأ بعُمان وحدها، ويتيح «مقارنة» بالدول (الجاهزة وما يضيفه القارئ) و«جدول».
  const comparable = omanLines.length > 0 && lines.some((l) => l.entity !== primaryCode);
  const [view, setView] = useState<string>(comparable ? 'oman' : 'chart');
  const [extra, setExtra] = useState<string[]>([]);
  // مصادر بديلة للمؤشر نفسه (إن نشره أكثر من مصدر): تُقارَن وتُعرض، ويبدّل القارئ بينها.
  const baseIndicator = lines[0].indicator;
  const singleIndicator = lines.every((l) => l.indicator === baseIndicator);
  const soloEntity = singleIndicator && new Set(lines.map((l) => l.entity)).size === 1 ? lines[0].entity : null;
  const xEntity = comparable ? primaryCode : soloEntity;
  const xcheck = useCrosschecks(xEntity ?? 'OMN');
  const group = xEntity ? xcheck.data?.find((g) => g.indicators.includes(baseIndicator)) : undefined;
  const [panelOpen, setPanelOpen] = useState(false);
  const [alt, setAlt] = useState<string | null>(null);
  const detailQuery = useCrosscheckDetail(baseIndicator, xEntity ?? 'OMN', !!group && (panelOpen || alt !== null));

  const compareLines = useMemo<LineSpec[]>(() => [...lines, ...extra.filter((c) => !lines.some((l) => l.entity === c)).map((entity) => ({ indicator: lines[0].indicator, entity }))], [lines, extra]);
  const activeLines = !comparable ? lines : view === 'oman' ? omanLines : compareLines;
  const primary = useLines(activeLines, range);
  const altSource = alt && alt !== baseIndicator && view !== 'compare' && view !== 'rank' && view !== 'table' ? detailQuery.data?.sources.find((x) => x.indicator === alt) : undefined;
  const { indicators } = primary;
  const series = useMemo<SeriesItem[]>(() => {
    if (!altSource) return primary.series;
    const from0 = rangeFrom ?? '0000';
    return [{ id: altSource.indicator, label: primary.series[0]?.label ?? 'عُمان', color: primary.series[0]?.color ?? 'var(--series-1)', points: altSource.points.filter((p) => p[0] >= from0 && (!to || p[0] <= to)) }];
  }, [altSource, primary.series, rangeFrom, to]);
  const datasets = altSource ? [altSource.dataset] : primary.datasets;
  // الجدول يحمل كل الخطوط، لذا يُجلب ما يلزمه عند فتحه.
  const tableSource = useLines(comparable && view === 'table' ? compareLines : [], range);
  const tableSeries = comparable ? (view === 'table' ? tableSource.series : series) : series;

  const unit = indicators[0]?.unit ?? null;
  const forecastFrom = useMemo(() => {
    if (forecastFromYear) return forecastFromYear;
    if (!imfForecast) return undefined;
    const imf = datasets.find((d) => d.key === 'imf.weo' || d.key === 'imf.fiscal_monitor');
    const m = imf?.freshness.source_version?.match(/(\d{4})\)?\s*$/);
    return m ? Number(m[1]) : undefined;
  }, [imfForecast, forecastFromYear, datasets]);

  const table = useMemo(() => {
    if (tableSeries.length === 0) return undefined;
    const periods = [...new Set(tableSeries.flatMap((s) => s.points.map((p) => p[0])))].sort().reverse();
    return {
      columns: ['الفترة', ...tableSeries.map((s) => s.label)],
      rows: periods.map((p) => [formatPeriod(p), ...tableSeries.map((s) => { const v = s.points.find((x) => x[0] === p)?.[1]; return v === undefined ? '—' : formatValue(v, unit); })]),
    };
  }, [tableSeries, unit]);

  // أوضاع العرض: الأساسي بحسب نوع الرسم، وما يناسب بياناته من بدائل (أعمدة للكميات السنوية، خطوط/دائري للمكدّس…)؛ ما لا يناسب لا يُعرض.
  const modes = useMemo<Mode[]>(() => (comparable ? [] : modesFor(kind, series, unit)), [comparable, kind, series, unit]);
  const hasAlt = modes.length > 2;
  const primaryMode: Mode = kind === 'stacked' ? 'stack' : kind === 'columns' ? 'bars' : 'lines';
  const mode: Mode = view === 'chart' || !modes.includes(view as Mode) ? primaryMode : (view as Mode);
  const MODE_OPTION: Record<string, ViewOption> = {
    lines: { value: 'lines', label: 'خطوط', icon: LINES_ICON },
    bars: { value: 'bars', label: 'أعمدة', icon: BARS_ICON },
    stack: { value: 'stack', label: 'مكدّس مع الإجمالي', icon: STACK_ICON },
    pie: { value: 'pie', label: 'دائري حسب الفترة', icon: PIE_ICON },
  };
  const modeViews: ViewOption[] | undefined = hasAlt
    ? modes.map((m) => (m === 'table' ? { value: 'table', label: 'جدول' } : m === primaryMode ? { ...MODE_OPTION[m], value: 'chart' } : MODE_OPTION[m]))
    : undefined;

  const fullSubtitle = [subtitle, unit].filter(Boolean).join(' — ');
  // شرح مكتوب للرسم نفسه إن وُجد، وإلا يُولَّد من شرح مؤشراته (وعائلتها)، وإلا شرح عام من بيانات المؤشر.
  const explanation = useMemo<Explanation | null>(
    () => explain ?? resolveExplanation({ indicators, labels: series.map((x) => x.label), multi: comparable && view === 'compare', hasForecast: forecastFrom !== undefined }),
    [explain, indicators, series, comparable, view, forecastFrom],
  );
  const primaryLabel = omanLines[0]?.label ?? (primaryCode === 'OMN' ? 'عُمان' : primaryCode);
  const views: ViewOption[] | undefined = comparable
    ? [
        { value: 'oman', label: primaryLabel },
        { value: 'compare', label: 'مقارنة مع دول أخرى' },
        { value: 'rank', label: 'ترتيب بآخر قيمة', icon: RANK_ICON },
        { value: 'table', label: 'جدول' },
      ]
    : donutLabel || treemapPeriod
      ? (() => {
          const base = modeViews ?? [{ value: 'chart', label: 'مخطط' }, { value: 'table', label: 'جدول' }];
          const extras: ViewOption[] = [];
          if (donutLabel) extras.push({ value: 'donut', label: donutLabel, icon: DONUT_ICON });
          if (treemapPeriod) extras.push(TREEMAP_VIEW);
          const at = base.findIndex((option) => option.value === 'table');
          return at < 0 ? [...base, ...extras] : [...base.slice(0, at), ...extras, ...base.slice(at)];
        })()
      : modeViews;

  return (
    <ChartCard
      title={title}
      subtitle={fullSubtitle}
      datasets={datasets}
      table={table}
      note={note}
      callout={callout}
      explain={explanation ?? undefined}
      wide={wide}
      actions={ranges || extraActions || showOil ? (<>{showOil ? <OilToggle on={oilOn} onChange={setOilOn} /> : null}{extraActions}{ranges ? <Segmented label="النطاق الزمني" value={rangeKey} onChange={setRangeKey} options={ranges.map((r) => ({ value: r.value, label: r.label }))} /> : null}</>) : undefined}
      views={views}
      defaultView={comparable ? 'oman' : 'chart'}
      onViewChange={setView}
      extra={(v) => (comparable && (v === 'compare' || v === 'rank') ? <AddCountries lines={lines} extra={extra} onChange={setExtra} /> : null)}
    >
      {(chartView) => (
        <>
          {primary.isLoading ? (
            <Loading height={height ?? 280} />
          ) : primary.error ? (
            <ErrorState error={primary.error} />
          ) : series.length === 0 || (chartView === 'donut' && series.length !== activeLines.length) ? (
            <Empty />
          ) : chartView === 'treemap' && treemapPeriod ? (
            <SeriesTreemap key={treemapPeriod} series={series} period={treemapPeriod} unit={unit} />
          ) : chartView === 'donut' ? (
            <DonutChartView series={series} unit={unit} label={donutLabel ?? title} />
          ) : comparable && view === 'rank' ? (
            <RankView series={series} unit={unit} highlight={primaryCode} />
          ) : !comparable && mode === 'pie' ? (
            highlightedPeriod && !series.some((item) => item.points.some(([period, value]) => period === highlightedPeriod && value > 0)) ? (
              <Empty>لا تتوفر بيانات لهذا العرض في {highlightedPeriod}.</Empty>
            ) : <CompositionPie series={series} categories={categoriesOf(series)} unit={unit} period={highlightedPeriod ?? pieAt} onPeriod={setPieAt} showPeriodControl={!highlightedPeriod} />
          ) : (comparable ? kind === 'line' : mode === 'lines') ? (
            <LineChartView highlightedPeriod={highlightedPeriod} series={series} unit={unit} forecastFrom={forecastFrom} height={height} oil={oilOverlay} allowRangeBand={allowRangeBand} />
          ) : (
            <ColumnChartView highlightedPeriod={highlightedPeriod} series={series} unit={unit} forecastFrom={forecastFrom} stacked={kind === 'stacked' && (comparable || mode === 'stack')} height={height} last={last} oil={oilOverlay} totalLabel={!comparable && mode === 'stack' ? 'الإجمالي' : undefined} signColors={kind === 'columns' && series.length === 1 && series[0].points.some((p) => p[1] < 0) && series[0].points.some((p) => p[1] > 0)} />
          )}
          {group && (
            <SourcesPanel
              group={group}
              detail={detailQuery.data}
              loading={detailQuery.isLoading}
              open={panelOpen}
              onToggle={() => setPanelOpen((o) => !o)}
              shown={alt ?? baseIndicator}
              onPick={(i) => setAlt(i === baseIndicator ? null : i)}
              canSwitch={view !== 'compare'}
            />
          )}
        </>
      )}
    </ChartCard>
  );
}

/** إضافة دول إلى المقارنة (فوق الدول الجاهزة): قائمة بحث واحدة وشرائح للإزالة. */
function AddCountries({ lines, extra, onChange }: { lines: readonly LineSpec[]; extra: string[]; onChange: (codes: string[]) => void }) {
  const { data: countries } = useEntities('country', lines[0].indicator);
  const taken = new Set([...lines.map((l) => l.entity), ...extra]);
  const name = (code: string) => countries?.find((c) => c.code === code);
  return (
    <div className="add-countries">
      <label className="field">
        أضف دولة
        <select value="" aria-label="إضافة دولة إلى المقارنة" onChange={(e) => e.target.value && onChange([...extra, e.target.value].slice(0, 6))} disabled={extra.length >= 6}>
          <option value="">اختر…</option>
          {(countries ?? [])
            .filter((c) => !taken.has(c.code))
            .sort((a, b) => entityName(a).localeCompare(entityName(b), 'ar'))
            .map((c) => (
              <option key={c.code} value={c.code}>
                {entityName(c)}
              </option>
            ))}
        </select>
      </label>
      {extra.map((code) => (
        <button key={code} className="chip neutral" onClick={() => onChange(extra.filter((c) => c !== code))} aria-label={`إزالة ${code}`}>
          {name(code) ? entityName(name(code)!) : code} ✕
        </button>
      ))}
    </div>
  );
}

export { entityName, yearOf };
