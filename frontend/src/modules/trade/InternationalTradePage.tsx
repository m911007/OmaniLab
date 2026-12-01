import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Segmented, TABLE_ICON } from '@/core/components/Segmented';
import { Empty, ErrorState, Loading } from '@/core/components/States';
import { formatNumber } from '@/core/format';
import { Change, CompositionStrip, LinesList, RankedBars, TradeDonut, TradeTreemap, TrendChart, percent, usd } from './explorer/charts';
import { aggregate, growth, hhi, type Aggregate, type Filters, type Flow, type Item } from './explorer/model';
import { useLines, useMatrix, useMeta, useTariffs, useTrend } from './explorer/useExplorer';
import './international-trade.css';

const BARS_ICON = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M21 5H6M21 12H10M21 19H3" /></svg>;
const TREEMAP_ICON = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 3h18v18H3zM12 3v18M12 12h9M3 14h9" /></svg>;
type Dimension = 'partners' | 'products';
const DONUT_ICON = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><path d="M12 3v5" /></svg>;
type Layout = 'bars' | 'treemap' | 'donut';
const flowLabel = { X: 'الصادرات', M: 'الواردات' } as const;

function readFilters(params: URLSearchParams): Filters {
  const section = Number(params.get('section'));
  return {
    partner: params.get('partner') ?? undefined,
    product: params.get('product') ?? undefined,
    continent: params.get('continent') ?? undefined,
    section: section > 0 ? section : undefined,
  };
}

export default function InternationalTradePage() {
  const [params, setParams] = useSearchParams();
  const reporter = params.get('reporter') ?? 'asomn';
  const flow: Flow = params.get('flow') === 'M' ? 'M' : 'X';
  const filters = readFilters(params);
  const update = (changes: Record<string, string | number | undefined>) => setParams((current) => {
    const next = new URLSearchParams(current);
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined || value === '') next.delete(key); else next.set(key, String(value));
    }
    return next;
  }, { replace: true });

  const meta = useMeta();
  const latest = meta.data?.latest_year;
  const requestedYear = Number(params.get('year'));
  const year = latest ? (requestedYear >= (meta.data!.first_year) && requestedYear <= latest ? requestedYear : latest) : undefined;
  const exportsMatrix = useMatrix(reporter, year, 'X');
  const importsMatrix = useMatrix(reporter, year, 'M');
  const primary = flow === 'X' ? exportsMatrix : importsMatrix;

  const reporterName = meta.data?.countries.find((country) => country.id === reporter)?.name ?? 'عُمان';
  const exportsAgg = useMemo(() => exportsMatrix.data && aggregate(exportsMatrix.data, filters, meta.data), [exportsMatrix.data, params, meta.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const importsAgg = useMemo(() => importsMatrix.data && aggregate(importsMatrix.data, filters, meta.data), [importsMatrix.data, params, meta.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const agg = flow === 'X' ? exportsAgg : importsAgg;
  const partnerName = filters.partner && (exportsMatrix.data ?? importsMatrix.data)?.partners.find((p) => p.id === filters.partner)?.name;
  const productName = filters.product && (exportsMatrix.data ?? importsMatrix.data)?.products.find((p) => p.id === filters.product)?.name;

  const toggle = (key: keyof Filters, value: string | number) => update({ [key]: filters[key] === value ? undefined : value });
  const hasFilters = Object.values(filters).some((value) => value !== undefined);
  const clearAll = () => update({ partner: undefined, product: undefined, continent: undefined, section: undefined });

  return <div className="international-trade tx">
    <header className="international-trade__hero tx-hero">
      <p className="tx-eyebrow">مستكشف تجارة السلع</p>
      <h1>التجارة الدولية</h1>
      <p>اختر دولةً شريكة لعرض السلع المتبادلة معها، أو اختر سلعةً لعرض وجهات تصديرها ومصادر استيرادها.</p>
    </header>

    <div className="tx-toolbar">
      <CountryPicker countries={meta.data?.countries ?? []} value={reporter} name={reporterName}
        onSelect={(country) => update({ reporter: country, partner: undefined, continent: undefined })} />
      <label>السنة
        <select value={year ?? ''} disabled={!meta.data} onChange={(event) => update({ year: event.target.value })}>
          {meta.data && Array.from({ length: meta.data.latest_year - meta.data.first_year + 1 }, (_, index) => meta.data!.latest_year - index)
            .map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
      <Segmented label="اتجاه التجارة" value={flow} options={[{ value: 'X', label: 'الصادرات' }, { value: 'M', label: 'الواردات' }]} onChange={(value) => update({ flow: value })} />
      {hasFilters && <div className="tx-chips" aria-label="التصفية الحالية">
        {partnerName && <button type="button" onClick={() => update({ partner: undefined })}>الشريك: {partnerName} <span aria-hidden="true">×</span></button>}
        {productName && <button type="button" onClick={() => update({ product: undefined })}>السلعة: {productName} <span aria-hidden="true">×</span></button>}
        {filters.continent && <button type="button" onClick={() => update({ continent: undefined })}>القارة: {meta.data?.continents[filters.continent] ?? filters.continent} <span aria-hidden="true">×</span></button>}
        {filters.section && <button type="button" onClick={() => update({ section: undefined })}>القسم: {meta.data?.sections[filters.section]} <span aria-hidden="true">×</span></button>}
        <button type="button" className="tx-chips__reset" onClick={clearAll}>إزالة جميع المرشحات</button>
      </div>}
    </div>

    {meta.error ? <ErrorState error={meta.error} onRetry={() => void meta.refetch()} />
      : primary.error ? <ErrorState error={primary.error} onRetry={() => void primary.refetch()} />
      : meta.loading || primary.loading || !agg || !year ? <div className="tx-preparing"><Loading height={260} /><p>جارٍ تحميل بيانات {reporterName} التجارية…</p></div>
      : <>
        <Summary flow={flow} year={year} reporterName={reporterName} partnerName={partnerName || undefined} productName={productName || undefined}
          agg={agg} exportsAgg={exportsAgg} importsAgg={importsAgg} />

        <div className="tx-grid">
          <Panel dimension="partners" title={flow === 'X' ? 'وجهات التصدير' : 'مصادر الاستيراد'}
            subtitle={productName ? `في «${productName}»` : filters.section ? `في قسم «${meta.data?.sections[filters.section]}»` : 'كل السلع'}
            items={agg.partners} groups={agg.continents} activeItem={filters.partner} activeGroup={filters.continent}
            onItem={(item) => toggle('partner', item.id)} onGroup={(item) => toggle('continent', item.id)} />
          <Panel dimension="products" title={flow === 'X' ? 'السلع المُصدّرة' : 'السلع المستوردة'}
            subtitle={partnerName ? `${flow === 'X' ? 'إلى' : 'من'} ${partnerName}` : filters.continent ? `${flow === 'X' ? 'إلى' : 'من'} ${meta.data?.continents[filters.continent]}` : 'كل الشركاء'}
            items={agg.products} groups={agg.sections} activeItem={filters.product} activeGroup={filters.section ? String(filters.section) : undefined}
            onItem={(item) => toggle('product', item.id)} onGroup={(item) => toggle('section', Number(item.id))} />
        </div>

        <TwoWay filters={filters} exportsAgg={exportsAgg} importsAgg={importsAgg} partnerName={partnerName || undefined} productName={productName || undefined}
          onSelect={(dimension, item) => toggle(dimension === 'partners' ? 'partner' : 'product', item.id)} />

        <TrendSection reporter={reporter} filters={filters} year={year} onYear={(picked) => update({ year: picked })}
          scope={[partnerName, productName].filter(Boolean).join(' · ') || `إجمالي تجارة ${reporterName}`} />

        {filters.product && <LinesSection reporter={reporter} year={year} flow={flow} product={filters.product} partner={filters.partner}
          title={`بنود «${productName}» بالتفصيل (HS4)${partnerName ? ` · ${flow === 'X' ? 'إلى' : 'من'} ${partnerName}` : ''}`} />}

        <DetailTable reporter={reporter} exportsAgg={exportsAgg} importsAgg={importsAgg} flow={flow} year={year}
          onSelect={(dimension, item) => toggle(dimension === 'partners' ? 'partner' : 'product', item.id)} active={filters} />
      </>}

    <footer className="tx-footnote">
      المصدر: <a href="http://www.cepii.fr/CEPII/en/bdd_modele/presentation.asp?id=37" target="_blank" rel="noreferrer">BACI · CEPII</a> عبر <a href="https://oec.world/" target="_blank" rel="noreferrer">OEC</a>.
      تُبنى BACI من تقارير UN Comtrade بعد مطابقة إعلانات المصدّر والمستورد، فتسدّ فجوات الدول التي لا تبلّغ. القيم بالدولار الأمريكي (FOB) بتصنيف HS 1992؛ قد تختلف عن الإحصاءات الوطنية (منافذ) بسبب التقييم وإعادة التصدير والسنة المرجعية.
    </footer>

  </div>;
}

function normalizeCountry(value: string) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').replace(/ـ/g, '').toLowerCase().trim();
}

function CountryPicker({ countries, value, name, onSelect }: {
  countries: { id: string; name: string }[]; value: string; name: string; onSelect: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const disclosure = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const query = normalizeCountry(search);
  const matches = countries.filter((country) => normalizeCountry(country.name).includes(query) || country.id.toLowerCase().includes(query));
  const close = () => {
    if (disclosure.current) disclosure.current.open = false;
    trigger.current?.focus();
  };

  return <div className="tx-country">
    <span>الدولة</span>
    <details ref={disclosure} onToggle={(event) => {
      if (event.currentTarget.open) input.current?.focus();
      else setSearch('');
    }} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
    }} onKeyDown={(event) => {
      if (event.key === 'Escape' && event.currentTarget.open) {
        event.preventDefault();
        close();
      }
    }}>
      <summary ref={trigger} aria-label={`اختيار الدولة، ${name}`}>{name}</summary>
      <div className="tx-country__menu">
        <input ref={input} type="search" aria-label="البحث عن دولة" placeholder="ابحث بالاسم أو الرمز" value={search}
          onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => {
            if (event.key === 'Enter' && matches.length === 1) {
              onSelect(matches[0].id);
              close();
            }
          }} />
        {matches.length ? <ul>{matches.map((country) => <li key={country.id}>
          <button type="button" aria-pressed={country.id === value} onClick={() => { onSelect(country.id); close(); }}>
            {country.name}<bdi>{country.id.slice(-3).toUpperCase()}</bdi>
          </button>
        </li>)}</ul> : <p role="status">{countries.length ? 'لا توجد دول مطابقة.' : 'لم تُحمّل قائمة الدول بعد.'}</p>}
      </div>
    </details>
  </div>;
}

function Summary({ flow, year, reporterName, partnerName, productName, agg, exportsAgg, importsAgg }: {
  flow: Flow; year: number; reporterName: string; partnerName?: string; productName?: string;
  agg: Aggregate; exportsAgg?: Aggregate; importsAgg?: Aggregate;
}) {
  const exports = exportsAgg?.total ?? 0;
  const imports = importsAgg?.total ?? 0;
  const balance = exports - imports;
  const change = growth(agg.total, agg.previous);
  const [topPartner] = agg.partners;
  const [topProduct] = agg.products;
  const concentration = hhi(partnerName ? agg.products : agg.partners);
  const verb = flow === 'X' ? 'صادرات' : 'واردات';
  const preposition = flow === 'X' ? 'إلى' : 'من';
  const insight = `${verb} ${reporterName}${productName ? ` من «${productName}»` : ''}${partnerName ? ` ${preposition} ${partnerName}` : ''} في ${year}: ${usd(agg.total)}`
    + (change == null ? '' : Math.abs(change) < 0.0005 ? `، دون تغيّر يُذكر عن ${year - 1}` : `، ${change > 0 ? 'بارتفاع' : 'بانخفاض'} ${percent(Math.abs(change))} عن ${year - 1}`)
    + (!partnerName && topPartner ? `. أكبر ${flow === 'X' ? 'وجهة' : 'مصدر'}: ${topPartner.name} (${percent(topPartner.share)})` : '')
    + (!productName && topProduct ? `. أكبر مجموعة سلعية: ${topProduct.name} (${percent(topProduct.share)})` : '') + '.';

  return <section className="tx-summary" aria-live="polite">
    <p className="tx-insight">{insight}</p>
    <div className="tx-kpis">
      <Kpi label="قيمة الصادرات" value={usd(exports)} hint={exportsAgg && <Change value={exports} previous={exportsAgg.previous} />} kind="export" active={flow === 'X'} />
      <Kpi label="قيمة الواردات" value={usd(imports)} hint={importsAgg && <Change value={imports} previous={importsAgg.previous} />} kind="import" active={flow === 'M'} />
      <Kpi kind="balance" label="الميزان التجاري" value={usd(balance)} hint={<span className={balance >= 0 ? 'tx-good' : 'tx-bad'}>{balance === 0 ? 'متعادل' : balance > 0 ? 'فائض' : 'عجز'}</span>} />
      <Kpi label={partnerName ? 'مجموعات السلع المتبادلة' : `عدد ${flow === 'X' ? 'الوجهات' : 'المصادر'}`} value={String(partnerName ? agg.products.filter((i) => i.value > 0).length : agg.partners.filter((i) => i.value > 0).length)}
        hint={<span>{partnerName ? 'فصل جمركي (HS2)' : 'دولة وإقليم'}</span>} />
      <Kpi label="تركّز التجارة (HHI)" value={formatNumber(concentration, 0)}
        hint={<span className={concentration > 2500 ? 'tx-bad' : concentration > 1500 ? 'tx-warn' : 'tx-good'}>{concentration > 2500 ? 'مرتفع' : concentration > 1500 ? 'متوسط' : 'متنوّع'}</span>} />
    </div>
  </section>;
}

const metricSymbols = { export: '↗', import: '↙', balance: '±' };

function Kpi({ label, value, hint, kind, active }: {
  label: string; value: string; hint?: React.ReactNode; kind?: keyof typeof metricSymbols; active?: boolean;
}) {
  return <div className={`tx-kpi${kind ? ` tx-kpi--${kind}` : ''}${active ? ' tx-kpi--active' : ''}`}>
    <div className="tx-kpi__label">
      <span>{label}</span>
      {kind && <span className="tx-kpi__symbol" aria-hidden="true">{metricSymbols[kind]}</span>}
    </div>
    <bdi className="tx-kpi__value num">{value}</bdi>
    {hint && <div className="tx-kpi__hint">{hint}</div>}
  </div>;
}

function Panel({ dimension, title, subtitle, items, groups, activeItem, activeGroup, onItem, onGroup }: {
  dimension: Dimension; title: string; subtitle: string; items: Item[]; groups: Item[];
  activeItem?: string; activeGroup?: string; onItem: (item: Item) => void; onGroup: (item: Item) => void;
}) {
  const [layout, setLayout] = useState<Layout>(dimension === 'products' ? 'treemap' : 'bars');
  const selected = items.find((item) => item.id === activeItem);
  return <section className="tx-panel">
    <header className="tx-panel__head">
      <div><h2>{title}</h2><p>{subtitle}</p></div>
      <Segmented label="شكل العرض" value={layout} onChange={setLayout} options={[
        { value: 'bars', label: 'أشرطة مرتّبة', icon: BARS_ICON }, { value: 'treemap', label: 'مخطط المساحات', icon: TREEMAP_ICON }, { value: 'donut', label: 'مخطط حلقي', icon: DONUT_ICON },
      ]} />
    </header>
    <CompositionStrip items={groups} dimension={dimension} active={activeGroup} onSelect={onGroup} label={dimension === 'partners' ? 'التوزيع حسب القارة' : 'التوزيع حسب مجموعة السلع'} />
    {items.length === 0 ? <Empty>لا توجد تجارة مسجّلة لهذا الاختيار.</Empty>
      : layout === 'bars' ? <RankedBars items={items} dimension={dimension} active={activeItem} onSelect={onItem} />
      : layout === 'donut' ? <TradeDonut items={items} active={activeItem} onSelect={onItem} />
      : <TradeTreemap items={items} dimension={dimension} active={activeItem} onSelect={onItem} />}
    {selected && layout !== 'donut' && <p className="tx-selected" role="status"><strong>{selected.name}</strong> · {usd(selected.value)} · {percent(selected.share)} · <Change value={selected.value} previous={selected.previous} /></p>}
  </section>;
}

/** الجواب المباشر عن «ماذا صدّرنا وماذا استوردنا» للدولة أو السلعة المختارة: عمودان متقابلان للاتجاهين. */
function TwoWay({ filters, exportsAgg, importsAgg, partnerName, productName, onSelect }: {
  filters: Filters; exportsAgg?: Aggregate; importsAgg?: Aggregate; partnerName?: string; productName?: string;
  onSelect: (dimension: Dimension, item: Item) => void;
}) {
  const dimension: Dimension = filters.partner ? 'products' : 'partners';
  if (filters.partner && filters.product) return null;
  const subject = partnerName ?? productName;
  const title = filters.partner ? `ماذا صُدِّر إلى ${partnerName} وماذا استُورد منها؟` : productName ? `إلى أين يُصدَّر «${productName}» ومن أين يُستورد؟` : 'أكبر الشركاء في الاتجاهين';
  const columns = [
    { key: 'X', label: subject ? 'الصادرات' : 'وجهات التصدير', agg: exportsAgg },
    { key: 'M', label: subject ? 'الواردات' : 'مصادر الاستيراد', agg: importsAgg },
  ];
  return <section className="tx-panel tx-twoway">
    <header className="tx-panel__head"><div><h2>{title}</h2><p>{filters.partner ? 'أكبر الفصول في كل اتجاه — اضغط على فصل لتفصيله' : 'أكبر الدول في كل اتجاه — اضغط على دولة لترى سلعها'}</p></div></header>
    <div className="tx-twoway__cols">
      {columns.map(({ key, label, agg }) => {
        const list = (dimension === 'products' ? agg?.products : agg?.partners)?.filter((item) => item.value > 0).slice(0, 8) ?? [];
        return <div key={key} className={`tx-twoway__col tx-twoway__col--${key}`}>
          <h3>{label} <bdi className="num">{usd(agg?.total ?? 0)}</bdi></h3>
          {list.length ? <RankedBars items={list} dimension={dimension} onSelect={(item) => onSelect(dimension, item)} limit={8} /> : <Empty>لا توجد تجارة في هذا الاتجاه.</Empty>}
        </div>;
      })}
    </div>
  </section>;
}

function TrendSection({ reporter, filters, year, onYear, scope }: { reporter: string; filters: Filters; year: number; onYear: (year: number) => void; scope: string }) {
  const exports = useTrend(reporter, 'X', filters.partner, filters.product);
  const imports = useTrend(reporter, 'M', filters.partner, filters.product);
  return <section className="tx-panel">
    <header className="tx-panel__head"><div><h2>التجارة عبر السنوات</h2><p>{scope} · اضغط على أي سنة لعرضها</p></div>
      <div className="tx-legend"><span><i style={{ background: 'var(--series-1)' }} />الصادرات</span><span><i style={{ background: 'var(--series-2)' }} />الواردات</span><span><i className="is-dashed" />الميزان</span></div>
    </header>
    {exports.error ? <ErrorState error={exports.error} onRetry={() => void exports.refetch()} />
      : exports.loading || imports.loading ? <Loading height={300} />
      : <TrendChart exports={exports.data?.points ?? []} imports={imports.data?.points ?? []} year={year} onYear={onYear} />}
  </section>;
}

function LinesSection({ reporter, year, flow, product, partner, title }: { reporter: string; year: number; flow: Flow; product: string; partner?: string; title: string }) {
  const lines = useLines(reporter, year, flow, product, partner);
  return <section className="tx-panel">
    <header className="tx-panel__head"><div><h2>{title}</h2><p>{flowLabel[flow]} {year} · الكمية بالطن ومتوسط القيمة لكل طن</p></div></header>
    {lines.error ? <ErrorState error={lines.error} onRetry={() => void lines.refetch()} />
      : lines.loading ? <Loading height={220} />
      : lines.data?.rows.length ? <LinesList key={`${reporter}-${year}-${flow}-${product}-${partner ?? ''}`} rows={lines.data.rows} /> : <Empty>لا تتوفر بنود تفصيلية لهذا الاختيار.</Empty>}
  </section>;
}

type SortKey = 'name' | 'exports' | 'imports' | 'balance' | 'change';

function DetailTable({ reporter, exportsAgg, importsAgg, flow, year, onSelect, active }: {
  reporter: string; exportsAgg?: Aggregate; importsAgg?: Aggregate; flow: Flow; year: number; active: Filters;
  onSelect: (dimension: Dimension, item: Item) => void;
}) {
  const [dimension, setDimension] = useState<Dimension>('partners');
  const [tariffCode, setTariffCode] = useState('');
  const [requestedTariff, setRequestedTariff] = useState<string>();
  const showTariffs = flow === 'M' && dimension === 'partners';
  const tariffs = useTariffs(reporter, year, showTariffs ? requestedTariff : undefined);
  const rates = tariffs.data?.rates;
  const tariffFor = (id: string) => rates && !Array.isArray(rates) ? rates[id.slice(-3).toUpperCase()] : undefined;
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: flow === 'X' ? 'exports' : 'imports', desc: true });
  const rows = useMemo(() => {
    const merged = new Map<string, { item: Item; exports: number; imports: number; change: number | null }>();
    for (const item of exportsAgg?.[dimension] ?? []) merged.set(item.id, { item, exports: item.value, imports: 0, change: null });
    for (const item of importsAgg?.[dimension] ?? []) {
      const row = merged.get(item.id) ?? { item, exports: 0, imports: 0, change: null };
      row.imports = item.value;
      merged.set(item.id, row);
    }
    const primary = new Map((flow === 'X' ? exportsAgg : importsAgg)?.[dimension].map((item) => [item.id, item]));
    const query = search.trim().toLowerCase();
    return [...merged.values()]
      .map((row) => ({ ...row, balance: row.exports - row.imports, change: primary.get(row.item.id) ? growth(primary.get(row.item.id)!.value, primary.get(row.item.id)!.previous) : null }))
      .filter((row) => !query || row.item.name.toLowerCase().includes(query) || row.item.code?.toLowerCase().includes(query))
      .sort((a, b) => {
        const direction = sort.desc ? -1 : 1;
        if (sort.key === 'name') return direction * a.item.name.localeCompare(b.item.name, 'ar');
        const first = a[sort.key];
        const second = b[sort.key];
        if (first == null) return second == null ? 0 : 1;
        if (second == null) return -1;
        return direction * (first - second);
      });
  }, [exportsAgg, importsAgg, dimension, search, sort, flow]);

  const header = (key: SortKey, label: string) => <th scope="col" aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : undefined}>
    <button type="button" onClick={() => setSort((current) => ({ key, desc: current.key === key ? !current.desc : key !== 'name' }))}>{label}{sort.key === key ? (sort.desc ? ' ↓' : ' ↑') : ''}</button>
  </th>;

  const download = () => {
    const lines = [['name', 'code', 'exports_usd', 'imports_usd', 'balance_usd', 'change'].join(',')]
      .concat(rows.map((row) => [`"${row.item.name.replace(/"/g, '""')}"`, row.item.code ?? '', row.exports, row.imports, row.balance, row.change ?? ''].join(',')));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
    link.download = `trade-${dimension}-${year}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return <section className="tx-panel">
    <header className="tx-panel__head">
      <div><h2>الجدول التفصيلي</h2><p>{year} · التغير محسوب لـ{flowLabel[flow]} مقارنة بـ{year - 1}</p></div>
      <div className="tx-table-tools">
        <Segmented label="البُعد" value={dimension} onChange={setDimension} options={[{ value: 'partners', label: 'الدول' }, { value: 'products', label: 'السلع' }]} />
        <input type="search" placeholder="ابحث بالاسم أو الرمز" aria-label="بحث في الجدول" value={search} onChange={(event) => setSearch(event.target.value)} />
        <button type="button" className="btn" onClick={download} disabled={!rows.length} aria-label="تنزيل CSV" title="تنزيل CSV">{TABLE_ICON} CSV</button>
      </div>
    </header>
    {showTariffs && <div className="tx-tariff">
      <form className="tx-table-tools" onSubmit={(event) => {
        event.preventDefault();
        if (/^\d{6}$/.test(tariffCode)) setRequestedTariff(tariffCode);
      }}>
        <label>رمز السلعة (HS6) <input type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
          value={tariffCode} placeholder="مثال 270900" onChange={(event) => {
            setTariffCode(event.target.value.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15)));
            setRequestedTariff(undefined);
          }} /></label>
        <button className="btn" type="submit" disabled={!/^\d{6}$/.test(tariffCode)}>عرض التعرفة</button>
      </form>
      <p className="tx-footnote">متوسط التعرفة المبلّغ عنها للبند المحدد حسب بلد المنشأ في {year}، من <a href="https://wits.worldbank.org/witsapiintro.aspx" target="_blank" rel="noreferrer">WITS / UNCTAD TRAINS</a>. تصنيف البند يظهر مع النسبة. قيم التجارة في الأعمدة الأخرى تتبع مرشحات الصفحة.</p>
      {tariffs.loading && <p role="status">جارٍ جلب بيانات التعرفة…</p>}
      {tariffs.error && <ErrorState error={tariffs.error} onRetry={() => void tariffs.refetch()} />}
    </div>}
    <div className="tx-table-count" role="status">{Math.min(rows.length, 300)} من {rows.length} نتيجة</div>
    <div className="tx-scroll">
      <table className="tx-table tx-table--detail">
        <thead><tr><th scope="col">الترتيب</th>{header('name', dimension === 'partners' ? 'الدولة' : 'الفصل')}{header('exports', 'الصادرات')}{header('imports', 'الواردات')}{header('balance', 'الميزان')}{header('change', 'التغير السنوي')}{showTariffs && <th scope="col">التعرفة الجمركية{requestedTariff && <small>HS6 <bdi>{requestedTariff}</bdi></small>}</th>}</tr></thead>
        <tbody>{rows.slice(0, 300).map((row, index) => {
          const selected = dimension === 'partners' ? active.partner === row.item.id : active.product === row.item.id;
          const tariff = showTariffs ? tariffFor(row.item.id) : undefined;
          return <tr key={row.item.id} className={selected ? 'is-selected' : undefined}>
            <td><bdi className="num">{index + 1}</bdi></td>
            <td><button type="button" className="tx-link" aria-pressed={selected} onClick={() => onSelect(dimension, row.item)}>{dimension === 'products' && <bdi className="tx-code">{row.item.code}</bdi>}{row.item.name}</button></td>
            <td><bdi className="num">{row.exports ? usd(row.exports) : '—'}</bdi></td>
            <td><bdi className="num">{row.imports ? usd(row.imports) : '—'}</bdi></td>
            <td><bdi className={`num ${row.balance >= 0 ? 'tx-good' : 'tx-bad'}`}>{usd(row.balance)}</bdi></td>
            <td>{row.change == null ? '—' : <Change value={1 + row.change} previous={1} />}</td>
            {showTariffs && <td className="tx-tariff-cell">{tariff ? <>
              <bdi className="num">{formatNumber(tariff.rate, 4)}%</bdi>
              <small>{tariff.type === 'PREF' ? 'تفضيلية' : 'الدولة الأولى بالرعاية'} · <bdi>{tariff.nomenclature}</bdi></small>
              {tariff.specific_lines > 0 && <small>{tariff.specific_lines} خطوط خارج المتوسط</small>}
            </> : requestedTariff && !tariffs.loading ? 'غير متاح' : '—'}</td>}
          </tr>;
        })}</tbody>
      </table>
      {rows.length === 0 && <Empty>لا نتائج مطابقة.</Empty>}
    </div>
  </section>;
}

