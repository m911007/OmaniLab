import { useMemo, useState } from 'react';
import { Area, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, Treemap, XAxis, YAxis } from 'recharts';
import type { TreemapNode } from 'recharts/types/util/types';
import { compact } from '@/core/format';
import { groupColor, growth, type Item } from './model';
import type { Line as HsLine } from './useExplorer';

export const usd = (value: number) => (value < 0 ? `-$${compact(-value)}` : `$${compact(value)}`);
const percentFormat = new Intl.NumberFormat('ar-OM-u-nu-latn', { style: 'percent', maximumFractionDigits: 1 });
export const percent = (value: number) => percentFormat.format(value);
type Dimension = 'partners' | 'products';

export function Change({ value, previous }: { value: number; previous: number }) {
  const change = growth(value, previous);
  if (change == null) return <span className="tx-change tx-change--new">جديد</span>;
  const direction = change > 0.0005 ? 'up' : change < -0.0005 ? 'down' : 'flat';
  return <span className={`tx-change tx-change--${direction}`} dir="ltr">
    {direction === 'up' ? '▲' : direction === 'down' ? '▼' : '•'} {percentFormat.format(Math.abs(change))}
  </span>;
}

/** أعمدة أفقية مرتّبة: لون كل عمود من قارته أو قسمه، مع الحصة والتغير السنوي؛ النقر يصفّي بقية الصفحة. */
export function RankedBars({ items, dimension, active, onSelect, limit = 12 }: {
  items: Item[]; dimension: Dimension; active?: string; onSelect: (item: Item) => void; limit?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const activeIndex = items.findIndex((item) => item.id === active);
  const visible = expanded ? items : items.slice(0, limit);
  if (!expanded && activeIndex >= limit) visible.push(items[activeIndex]);
  const max = items[0]?.value || 1;

  return <div className="tx-bars">
    <div className="tx-bars__head tx-bars__line" aria-hidden="true">
      <span className="tx-bars__name">{dimension === 'partners' ? 'الشريك التجاري' : 'مجموعة السلع'}</span>
      <span className="tx-bars__value">القيمة</span><span className="tx-bars__share">الحصة</span><span className="tx-bars__change">سنويًا</span>
    </div>
    <ol>
      {visible.map((item) => <li key={item.id}>
        <button type="button" aria-pressed={item.id === active} onClick={() => onSelect(item)} className={`tx-bars__line${active && item.id !== active ? ' is-dim' : ''}`}>
          <span className="tx-bars__rank num">{items.indexOf(item) + 1}</span>
          <span className="tx-bars__name">{item.code && dimension === 'products' && <bdi className="tx-code">{item.code}</bdi>}{item.name}</span>
          <span className="tx-bars__track" aria-hidden="true"><span style={{ inlineSize: `${Math.max(1.5, (item.value / max) * 100)}%`, background: groupColor(dimension, item.group) }} /></span>
          <bdi className="tx-bars__value num">{usd(item.value)}</bdi>
          <bdi className="tx-bars__share num" dir="ltr">{percent(item.share)}</bdi>
          <span className="tx-bars__change"><Change value={item.value} previous={item.previous} /></span>
        </button>
      </li>)}
    </ol>
    {items.length > limit && <button type="button" className="tx-link" onClick={() => setExpanded((value) => !value)}>
      {expanded ? 'عرض الأكبر فقط' : `عرض الكل (${items.length})`}
    </button>}
  </div>;
}

export function TradeTreemap({ items, dimension, active, onSelect }: {
  items: Item[]; dimension: Dimension; active?: string; onSelect: (item: Item) => void;
}) {
  const data = useMemo(() => items.filter((item) => item.value > 0).map((item) => ({ ...item, fill: groupColor(dimension, item.group) })), [items, dimension]);
  function tile(node: TreemapNode) {
    const item = data[node.index];
    if (node.depth !== 1 || !item) return <g />;
    const { x, y, width, height } = node;
    const size = Math.max(10, Math.min(17, Math.floor(width / 8)));
    const room = Math.floor(((width - 14) / size) * 1.6);
    const name = item.name.length > room ? `${item.name.slice(0, Math.max(1, room - 1))}…` : item.name;
    return <g opacity={active && item.id !== active ? 0.45 : 1} style={{ cursor: 'pointer' }}>
      <rect x={x} y={y} width={width} height={height} fill={item.fill} stroke={item.id === active ? '#f7d680' : 'var(--surface-1)'} strokeWidth={item.id === active ? 3 : 1.5} />
      {width > 46 && height > 26 && <text x={x + width - 7} y={y + size + 4} textAnchor="start" direction="rtl" fill="#fff" fontSize={size} fontWeight={600}>{name}</text>}
      {width > 110 && height > 56 && <text x={x + width - 8} y={y + height - 10} textAnchor="end" fill="#fff" fontSize={size - 1}>{usd(item.value)}</text>}
      {width > 163 && height > 56 && <text x={x + 8} y={y + height - 10} fill="#fff" fillOpacity={0.9} fontSize={size - 1}>{percent(item.share)}</text>}
    </g>;
  }

  return <div className="tx-treemap" aria-hidden="true">
    <ResponsiveContainer width="100%" height="100%">
      <Treemap data={data} dataKey="value" isAnimationActive={false} content={tile as unknown as React.ReactElement}
        onClick={(node) => { if (node.depth === 1 && data[node.index]) onSelect(data[node.index]); }}>
        <Tooltip content={({ payload }) => {
          const item = payload?.[0]?.payload as (Item & { fill: string }) | undefined;
          return item ? <div className="tx-tooltip"><strong>{item.name}</strong><span>{usd(item.value)} · {percent(item.share)}</span><Change value={item.value} previous={item.previous} /></div> : null;
        }} />
      </Treemap>
    </ResponsiveContainer>
  </div>;
}

/** شريط تركيب 100% (القارات أو أقسام السلع) بمقاطع قابلة للنقر وتسميات تحته. */
const donutColors = ['#32c5ae', '#6597f8', '#f0a24b', '#ae94f8', '#ea789e', '#65bf77', '#46b5dc', '#e0c45e'];

export function TradeDonut({ items, active, onSelect }: {
  items: Item[]; active?: string; onSelect: (item: Item) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const positive = items.filter((item) => item.value > 0);
  const visible = expanded ? positive : positive.filter((item, index) => index < 7 || item.id === active);
  const total = positive.reduce((sum, item) => sum + item.value, 0);
  const remainder = total - visible.reduce((sum, item) => sum + item.value, 0);
  const slices = visible.map((item) => ({ name: item.name, value: item.value, item }));
  const data = remainder > 0 ? [...slices, { name: 'البقية', value: remainder, item: null }] : slices;
  const selected = positive.find((item) => item.id === active);
  const colors = new Map(positive.map((item, index) => [item.id, donutColors[index % donutColors.length]]));
  const color = (item: Item | null) => item ? colors.get(item.id) : 'var(--text-muted)';

  return <div className="tx-donut">
    <div className="tx-donut__figure" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="76%" outerRadius="94%" paddingAngle={0} rootTabIndex={-1} cornerRadius={3}
            stroke="var(--surface-1)" strokeWidth={1.5} isAnimationActive={false}
            onClick={(_, index) => {
              const slice = data[index];
              if (slice.item) onSelect(slice.item); else setExpanded(true);
            }}>
            {data.map(({ name, item }) => <Cell key={item?.id ?? name} fill={color(item)} fillOpacity={active && item?.id !== active ? .55 : 1} cursor="pointer" />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="tx-donut__center"><span>{selected?.name ?? 'إجمالي القيمة'}</span><bdi>{usd(selected?.value ?? total)}</bdi>{selected && <span>{percent(selected.value / total)} من الإجمالي</span>}</div>
    </div>
    <ul className="tx-donut__legend">
      {data.map(({ name, value, item }) => <li key={item?.id ?? name}>
        <button type="button" aria-pressed={item ? active === item.id : undefined} onClick={() => item ? onSelect(item) : setExpanded(true)}>
          <i style={{ background: color(item) }} aria-hidden="true" /><span>{name}</span><bdi>{percent(value / total)}</bdi>
        </button>
      </li>)}
    </ul>
    {expanded && positive.length > 7 && <button type="button" className="tx-link" onClick={() => setExpanded(false)}>عرض أكبر البنود</button>}
  </div>;
}

export function CompositionStrip({ items, dimension, active, onSelect, label }: {
  items: Item[]; dimension: Dimension; active?: string; onSelect: (item: Item) => void; label: string;
}) {
  const shown = items.filter((item) => item.share > 0);
  return <div className="tx-strip" role="group" aria-label={label}>
    <div className="tx-strip__label">{label}</div>
    <div className="tx-strip__bar">
      {shown.map((item) => <button key={item.id} type="button" title={`${item.name}: ${usd(item.value)} (${percent(item.share)})`} aria-label={item.name}
        aria-pressed={item.id === active} onClick={() => onSelect(item)} className={active && item.id !== active ? 'is-dim' : undefined}
        style={{ flexGrow: item.share, background: groupColor(dimension, item.group) }} />)}
    </div>
    <div className="tx-strip__legend">
      {shown.filter((item, index) => index < 6 || item.id === active).map((item) => <button key={item.id} type="button" aria-pressed={item.id === active} onClick={() => onSelect(item)}>
        <i aria-hidden="true" style={{ background: groupColor(dimension, item.group) }} /><span>{item.name}</span> <bdi className="num">{percent(item.share)}</bdi>
      </button>)}
    </div>
  </div>;
}

/** السلسلة الزمنية للصادرات والواردات وفق التصفية؛ النقر على سنة يغيّرها في الصفحة كلها. */
export function TrendChart({ exports, imports, year, onYear }: {
  exports: [number, number][]; imports: [number, number][]; year: number; onYear: (year: number) => void;
}) {
  const data = useMemo(() => {
    const byYear = new Map<number, { year: number; exports?: number; imports?: number; balance?: number }>();
    for (const [period, value] of exports) byYear.set(period, { ...byYear.get(period), year: period, exports: value });
    for (const [period, value] of imports) byYear.set(period, { ...byYear.get(period), year: period, imports: value });
    return [...byYear.values()].sort((a, b) => a.year - b.year)
      .map((row) => ({ ...row, balance: (row.exports ?? 0) - (row.imports ?? 0) }));
  }, [exports, imports]);

  return <div className="tx-trend">
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 10, right: 8, left: 8, bottom: 0 }}
        onClick={(state) => { const picked = Number(state?.activeLabel); if (picked) onYear(picked); }}>
        <defs>
          <linearGradient id="tx-exports" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--series-1)" stopOpacity={0.35} /><stop offset="100%" stopColor="var(--series-1)" stopOpacity={0} /></linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="year" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} reversed />
        <YAxis orientation="right" width={64} tickFormatter={(value: number) => compact(value, 0)} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
        <Tooltip cursor={{ stroke: 'var(--text-muted)' }} content={({ payload, label }) => payload?.length ? <div className="tx-tooltip">
          <strong className="num">{label}</strong>
          {payload.map((entry) => <span key={String(entry.dataKey)} style={{ color: entry.color }}>
            {entry.dataKey === 'exports' ? 'الصادرات' : entry.dataKey === 'imports' ? 'الواردات' : 'الميزان'}: {usd(Number(entry.value))}
          </span>)}
        </div> : null} />
        <ReferenceLine x={year} stroke="var(--accent)" strokeDasharray="4 3" />
        <Area type="monotone" dataKey="exports" stroke="var(--series-1)" strokeWidth={2.5} fill="url(#tx-exports)" dot={false} activeDot={{ r: 5 }} />
        <Line type="monotone" dataKey="imports" stroke="var(--series-2)" strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} />
        <Line type="monotone" dataKey="balance" stroke="var(--text-muted)" strokeWidth={1.5} strokeDasharray="5 4" dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  </div>;
}

/** بنود HS4 داخل الفصل المختار مع الكمية ومتوسط قيمة الطن (مؤشر على السعر والجودة). */
export function LinesList({ rows }: { rows: HsLine[] }) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'value' | 'tons' | 'code'>('value');
  const query = search.trim().toLowerCase();
  const visible = rows.filter((row) => row.code.includes(query) || row.name.toLowerCase().includes(query))
    .sort((a, b) => sort === 'code' ? a.code.localeCompare(b.code) : (b[sort] ?? 0) - (a[sort] ?? 0));
  const total = rows.reduce((sum, row) => sum + row.value, 0);

  return <>
    <div className="tx-table-tools tx-detail-tools">
      <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="اسم السلعة أو رمز HS4" aria-label="البحث في بنود HS4" />
      <label>الترتيب <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
        <option value="value">الأعلى قيمة</option><option value="tons">الأكبر كمية</option><option value="code">رمز السلعة</option>
      </select></label>
      <span className="tx-table-count" role="status">{visible.length} من {rows.length} بندًا · <bdi>{usd(total)}</bdi></span>
    </div>
    {visible.length ? <div className="tx-scroll"><table className="tx-table tx-table--lines">
      <thead><tr><th scope="col">رمز HS4</th><th scope="col">السلعة</th><th scope="col">القيمة</th><th scope="col">الحصة من الفصل</th><th scope="col">الكمية (طن)</th><th scope="col">القيمة لكل طن</th></tr></thead>
      <tbody>{visible.map((row) => <tr key={row.code}>
        <td><bdi className="tx-code">{row.code}</bdi></td>
        <td><bdi>{row.name}</bdi><span className="tx-inline-bar" aria-hidden="true" style={{ inlineSize: `${total > 0 ? row.value / total * 100 : 0}%` }} /></td>
        <td className="num"><bdi>{usd(row.value)}</bdi></td>
        <td className="num"><bdi>{total > 0 ? percent(row.value / total) : '—'}</bdi></td>
        <td className="num">{row.tons ? compact(row.tons) : '—'}</td>
        <td className="num"><bdi>{row.tons ? usd(row.value / row.tons) : '—'}</bdi></td>
      </tr>)}</tbody>
    </table></div> : <p role="status">لا توجد بنود مطابقة للبحث.</p>}
  </>;
}
