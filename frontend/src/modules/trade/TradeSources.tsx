import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ResponsiveContainer, Tooltip, Treemap } from 'recharts';
import type { TreemapNode } from 'recharts/types/util/types';
import { ApiError, api } from '@/core/api';
import { Empty, ErrorState, Loading } from '@/core/components/States';
import { Segmented } from '@/core/components/Segmented';
import './international-trade.css';

type View = 'partners' | 'products';
type Flow = 'X' | 'M';
type Source = 'comtrade' | 'oec' | 'manafeth';
const sources = {
  comtrade: 'UN Comtrade',
  oec: 'مرصد التعقيد الاقتصادي (OEC)',
  manafeth: 'منافذ',
};
const sourceNotes = {
  comtrade: 'يعرض المشروع البيانات المحفوظة عند تعذّر الجلب المباشر. اختر بندًا لطلب بيانات التجارة التفصيلية.',
  oec: 'مخطط السلع من OEC بتصنيف HS4. مخطط الوجهات من منافذ لعُمان ومن WITS لبقية دول الخليج، حسب توفر السنة.',
  manafeth: 'مخطط الشركاء من منافذ بالريال العُماني، ومخطط السلع من UN Comtrade بالدولار الأمريكي.',
};
type Row = { id: string; name: string; region: string | null; value: number };
type Result = { rows: Row[]; limited: boolean; source?: string };

const names = new Intl.DisplayNames(['ar'], { type: 'region', fallback: 'none' });
const countries = [
  ['512', 'OM', 'OMN'], ['682', 'SA', 'SAU'], ['784', 'AE', 'ARE'], ['634', 'QA', 'QAT'], ['414', 'KW', 'KWT'],
  ['048', 'BH', 'BHR'], ['156', 'CN', 'CHN'], ['356', 'IN', 'IND'], ['842', 'US', 'USA'], ['276', 'DE', 'DEU'],
  ['392', 'JP', 'JPN'], ['410', 'KR', 'KOR'], ['710', 'ZA', 'ZAF'], ['826', 'GB', 'GBR'], ['250', 'FR', 'FRA'],
  ['586', 'PK', 'PAK'], ['818', 'EG', 'EGY'], ['400', 'JO', 'JOR'], ['792', 'TR', 'TUR'], ['076', 'BR', 'BRA'],
  ['124', 'CA', 'CAN'], ['036', 'AU', 'AUS'], ['360', 'ID', 'IDN'], ['458', 'MY', 'MYS'], ['702', 'SG', 'SGP'],
] as const;
const years = Array.from({ length: new Date().getFullYear() - 2000 }, (_, index) => new Date().getFullYear() - 1 - index);
const currencies = Object.fromEntries(['USD', 'OMR'].map((currency) => [currency, new Intl.NumberFormat('ar-OM', {
  style: 'currency', currency, notation: 'compact', maximumFractionDigits: 2,
})]));
const percent = new Intl.NumberFormat('ar-OM', { style: 'percent', maximumFractionDigits: 1 });
const palettes = {
  partners: ['#176657', '#275a82', '#38694b', '#327179', '#4e5e91', '#526c35'],
  products: ['#87511e', '#74528e', '#166862', '#984c46', '#586f31', '#356484'],
};
const label = (row: Row) => (row.region && names.of(row.region)) || row.name;
const options: { value: Flow; label: string }[] = [{ value: 'X', label: 'الصادرات' }, { value: 'M', label: 'الواردات' }];

type Filters = { reporter: number; year: number; flow: Flow; view: View; product?: string; partner?: string; level?: 4 };

type StoredResult = { count: number; sum: number; items: { entity: { code: string; name_ar: string | null; name_en: string }; value: number }[] };

async function loadTrade(source: Source, filters: Filters, signal: AbortSignal, storedOnly = false): Promise<Result> {
  const isPartners = filters.view === 'partners';
  const reporter = countries.find(([code]) => Number(code) === filters.reporter);
  if (!reporter) return { rows: [], limited: false };

  if (source === 'comtrade' && !storedOnly) {
    try {
      const live = await api<Result>('international-trade', filters, signal);
      if (live.rows.length || filters.partner || filters.product) return live;
    } catch (error) {
      if (!(error instanceof ApiError) || ![429, 502, 503, 504].includes(error.status) || filters.partner || filters.product) throw error;
    }
  }

  const exports = filters.flow === 'X';
  const indicator = source === 'oec' ? 'oec.hs4_exports'
    : source === 'manafeth' ? (exports ? 'manafeth.EXPORTS_TO' : 'manafeth.IMPORTS_FROM')
    : isPartners ? (exports ? 'wits.EXPORTS_TO' : 'wits.IMPORTS_FROM')
    : (exports ? 'comtrade.hs_exports' : 'comtrade.hs_imports');
  const result = source === 'manafeth'
    ? await api<StoredResult>('rankings', { indicator, period: filters.year, limit: 300, type: 'any' }, signal)
    : await api<StoredResult>('relations', { indicator, entity: reporter[2], period: filters.year, limit: 200 }, signal);

  const scale = source === 'comtrade' && isPartners ? 1000 : 1;
  const rows = result.items.filter(({ value }) => value > 0).map(({ entity, value }) => {
    const country = isPartners ? countries.find((entry) => entry[2] === entity.code) : undefined;
    return {
      id: isPartners ? (country?.[0] ?? entity.code) : entity.code.slice(2),
      name: entity.name_ar || entity.name_en || entity.code,
      region: country?.[1] ?? null,
      value: value * scale,
    };
  });
  const remainder = result.sum * scale - rows.reduce((sum, row) => sum + row.value, 0);
  const omitted = result.count > result.items.length;
  if (omitted && remainder > 0) {
    rows.push({ id: 'remaining', name: isPartners ? 'بقية الشركاء' : 'بقية السلع', region: null, value: remainder });
  }

  return {
    source: source === 'comtrade'
      ? (isPartners ? 'WITS · بيانات محفوظة' : 'UN Comtrade · بيانات محفوظة')
      : sources[source],
    limited: omitted && !(remainder > 0),
    rows,
  };
}

function TradeMap({ view, title, context, rows, active, source, currency, select }: {
  view: View; title: string; context?: string; rows: Row[]; active?: string; source?: string; currency: Intl.NumberFormat; select?: (row: Row) => void;
}) {
  const [focusedId, setFocusedId] = useState<string>();
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  const focused = sorted.find((row) => row.id === (active ?? focusedId));
  const choose = (row: Row) => {
    if (select && /^\d+$/.test(row.id)) select(row);
    else setFocusedId((current) => current === row.id ? undefined : row.id);
  };
  const total = sorted.reduce((sum, row) => sum + row.value, 0);
  const data = sorted.map((row, index) => ({ ...row, name: label(row), fill: palettes[view][index % palettes[view].length] }));
  function tile(node: TreemapNode) {
    const row = data[node.index];
    if (node.depth !== 1 || !row) return <g />;
    const { x, y, width, height } = node;
    const fontSize = Math.max(10, Math.min(19, Math.floor(width / 9)));
    const count = Math.floor((width - 16) / fontSize * 1.4);
    const title = row.name.length > count ? row.name.slice(0, count - 1) + '…' : row.name;
    return <g opacity={focused && row.id !== focused.id ? 0.5 : 1} style={{ cursor: 'pointer' }}>
      <rect x={x} y={y} width={width} height={height} fill={row.fill} stroke={focused?.id === row.id ? '#f7d680' : 'var(--surface-1)'} strokeWidth={focused?.id === row.id ? 3 : 2} />
      {width > 53 && height > 32 && <text x={x + width - 8} y={y + fontSize + 5} textAnchor="start" direction="rtl" fill="white" fontSize={fontSize}>{title}</text>}
      {width > 75 && height > 61 && <text x={x + 9} y={y + height - 10} fill="white" fontSize={fontSize}>{currency.format(row.value)}</text>}
    </g>;
  }

  return <section className="international-trade__panel">
    <header className="tx-source-chart-head">
      <h2>{title}</h2>
      {source && <span>{source}</span>}
    </header>
    {context && <p className="international-trade__selection">{context}</p>}
    {data.length ? <>
      <p className="international-trade__total"><bdi>{currency.format(total)}</bdi> <span>مجموع القيم المعروضة · {currency.resolvedOptions().currency === 'OMR' ? 'ريال عُماني' : 'دولار أمريكي'}</span></p>
      <div className="international-trade__plot" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <Treemap data={data} dataKey="value" isAnimationActive={false} content={tile as unknown as React.ReactElement}
            onClick={(node) => { if (node.depth === 1 && sorted[node.index]) choose(sorted[node.index]); }}>
            <Tooltip formatter={(value: number) => [`${currency.format(value)} · ${percent.format(value / total)}`, 'القيمة والحصة']} />
          </Treemap>
        </ResponsiveContainer>
      </div>
      {focused && <p className="international-trade__selection" role="status">
        <strong>{label(focused)}</strong> · <bdi>{currency.format(focused.value)} · {percent.format(focused.value / total)}</bdi>
      </p>}
      <details><summary>عرض القيم والحصص حسب البند</summary><ul>
        {sorted.map((row) => <li key={row.id}><button type="button" aria-pressed={focused?.id === row.id} onClick={() => choose(row)}>
          <span>{label(row)}</span><bdi>{currency.format(row.value)} · {percent.format(row.value / total)}</bdi>
        </button></li>)}
      </ul></details>
    </> : <Empty />}
  </section>;
}

const sourceCoverage: Record<Source, string> = {
  manafeth: 'تجارة عُمان حسب الشريك · ريال عُماني',
  comtrade: 'تجارة السلع حسب فصول HS2 · دولار أمريكي',
  oec: 'صادرات دول الخليج حسب بنود HS4 · دولار أمريكي',
};

export function TradeSources() {
  const [source, setSource] = useState<Source>('comtrade');
  const [reporter, setReporter] = useState('512');
  const [year, setYear] = useState(2023);
  const [flow, setFlow] = useState<Flow>('X');
  const [selection, setSelection] = useState<{ view: View; row: Row } | null>(null);
  const entity = countries.find(([code]) => code === reporter)?.[2] ?? 'OMN';
  const availability = useQuery({
    queryKey: ['international-trade-availability', source, entity, flow],
    queryFn: ({ signal }) => api<{ years: number[] }>('international-trade/availability', { source, entity, flow }, signal),
    enabled: source !== 'comtrade', staleTime: 600_000, retry: false,
  });
  const availableYears = source === 'comtrade' ? years : (availability.data?.years ?? []);
  const selectedYear = availableYears.includes(year) ? year : availableYears[0];
  const filters = { reporter: Number(reporter), year: selectedYear ?? year, flow };
  const partnerParams: Filters = { ...filters, view: 'partners' };
  const productParams: Filters = { ...filters, view: 'products' };
  const detailParams: Filters | null = selection == null ? null : selection.view === 'partners'
    ? { ...productParams, partner: selection.row.id, level: source === 'oec' ? 4 : undefined }
    : { ...partnerParams, product: selection.row.id };
  const detail = useQuery({
    queryKey: ['international-trade-detail', detailParams],
    queryFn: ({ signal }) => detailParams ? api<Result>('international-trade', detailParams, signal) : null,
    enabled: detailParams != null, staleTime: 600_000, retry: false,
  });
  const partnerSource = source === 'oec' ? (reporter === '512' ? 'manafeth' : 'comtrade') : source;
  const productSource = source === 'manafeth' ? 'comtrade' : source;
  const partners = useQuery({
    queryKey: ['international-trade', source, partnerSource, partnerParams],
    queryFn: ({ signal }) => loadTrade(partnerSource, partnerParams, signal, source !== 'comtrade'),
    enabled: selectedYear != null, staleTime: 600_000, retry: false,
  });
  const products = useQuery({
    queryKey: ['international-trade', source, productSource, productParams],
    queryFn: ({ signal }) => loadTrade(productSource, productParams, signal, source !== 'comtrade'),
    enabled: selectedYear != null, staleTime: 600_000, retry: false,
  });

  const visibleCountries = countries.filter((_, index) => source === 'manafeth' ? index === 0 : source === 'oec' ? index < 6 : true);
  const panels = [
    { view: 'partners', title: flow === 'X' ? 'وجهات التصدير' : 'مصادر الاستيراد', query: partners, currency: currencies[partnerSource === 'manafeth' ? 'OMR' : 'USD'] },
    { view: 'products', title: source === 'oec' ? 'السلع المصدّرة · HS4' : 'مجموعات السلع · HS2', query: products, currency: currencies.USD },
  ] as const;

  const chooseSource = (next: Source) => {
    setSource(next);
    setSelection(null);
    if (next === 'manafeth' || (next === 'oec' && !countries.slice(0, 6).some(([code]) => code === reporter))) setReporter('512');
    if (next === 'oec') setFlow('X');
  };

  return <div className="international-trade">
    <header className="international-trade__sources-head">
      <h2>مقارنة المصادر</h2>
    </header>
    <div className="tx-source-picker" role="group" aria-label="مصدر البيانات">
      {(['manafeth', 'comtrade', 'oec'] as const).map((id) => <button key={id} type="button"
        aria-pressed={source === id} aria-label={sources[id]} onClick={() => chooseSource(id)}>
        <strong>{sources[id]}</strong>
        <span>{sourceCoverage[id]}</span>
      </button>)}
    </div>
    <div className="international-trade__controls">
      <label>الدولة المبلّغة<select disabled={source === 'manafeth'} value={reporter} onChange={(event) => { setReporter(event.target.value); setSelection(null); }}>
        {visibleCountries.map(([code, region]) => <option key={code} value={code}>{names.of(region) ?? region}</option>)}
      </select></label>
      <label>السنة<select disabled={!availableYears.length} value={selectedYear ?? ''} onChange={(event) => { setYear(Number(event.target.value)); setSelection(null); }}>
        {!availableYears.length && <option value="">—</option>}
        {availableYears.map((item) => <option key={item} value={item}>{item}</option>)}
      </select></label>
      {source !== 'oec' && <Segmented label="اتجاه التجارة" value={flow} options={options} onChange={(value) => { setFlow(value); setSelection(null); }} />}
    </div>
    <p className="tx-source-note">{sourceNotes[source]}</p>
    {selection && <div className="international-trade__controls" role="status">
      <span>{label(selection.row)}</span>
      {detail.isFetching && <span>جارٍ تحميل التجارة التفصيلية…</span>}
      {detail.isError && <span>تعذّر تحميل التجارة التفصيلية. ما زال المخطط المقابل يعرض بيانات السنة كاملة.</span>}
      {detail.data && !detail.data.rows.length && <span>لا توجد سجلات تفصيلية لهذا الاختيار.</span>}
      <button className="btn" type="button" onClick={() => setSelection(null)}>إزالة التصفية</button>
    </div>}
    {(partners.data?.limited || products.data?.limited || detail.data?.limited) && <p role="status">قد تكون القيم المعروضة جزئية بسبب حد السجلات المتاح.</p>}
    {source !== 'comtrade' && availability.isLoading ? <Loading height={240} />
      : source !== 'comtrade' && availability.error ? <ErrorState error={availability.error} onRetry={() => void availability.refetch()} />
      : selectedYear == null ? <Empty>لا توجد سنوات متاحة لهذا المصدر والاختيار.</Empty>
      : <div className="international-trade__grid">
      {panels.map(({ view, title, query, currency }) => {
        const filtered = detailParams?.view === view ? detail.data : null;
        return <div key={view}>{query.isLoading ? <Loading height={420} /> : query.error ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> :
          <TradeMap key={`${source}-${reporter}-${selectedYear}-${flow}`} title={title} view={view} rows={filtered?.rows ?? query.data?.rows ?? []} source={filtered ? 'UN Comtrade · تجارة تفصيلية' : query.data?.source} currency={filtered ? currencies.USD : currency}
            context={filtered && selection ? label(selection.row) : undefined}
            active={selection?.view === view ? selection.row.id : undefined}
            select={(row) => setSelection((current) => current?.view === view && current.row.id === row.id ? null : { view, row })} />}</div>;
      })}
    </div>}
    <p>{source !== 'comtrade' && 'يعرض المخططان بيانات من مصدرين مستقلين للسنة المختارة. '}النسب من مجموع القيم المعروضة لكل مخطط. {source === 'oec' ? <a href="https://oec.world/en/profile/country/omn">OEC</a> : source === 'comtrade' ? <a href="https://comtrade.un.org/">UN Comtrade</a> : null}</p>
  </div>;
}
