/** نموذج مستكشف التجارة: مصفوفة BACI (شريك × فصل HS2) تُصفّى في المتصفح فتتجاوب المخططات فورًا مع كل اختيار. */

export type Flow = 'X' | 'M';
export type Country = { id: string; iso: string; name: string; continent: string };
export type Product = { id: string; code: string; section: number; name: string; name_en: string };
/** [الشريك، الفصل، قيمة السنة، قيمة السنة السابقة] */
export type Cell = [partner: string, product: string, value: number, previous: number];
export type Matrix = { year: number; flow: Flow; partners: Country[]; products: Product[]; cells: Cell[]; fetched_at?: string };
export type Meta = {
  latest_year: number; first_year: number; countries: Country[];
  continents: Record<string, string>; sections: Record<string, string>;
};
export type Filters = { partner?: string; product?: string; continent?: string; section?: number };
export type Item = { id: string; name: string; value: number; previous: number; share: number; group: string; code?: string };

export type Aggregate = {
  total: number; previous: number;
  partners: Item[]; products: Item[]; continents: Item[]; sections: Item[];
};

export const PALETTE = ['#2563a8', '#b5541c', '#18795a', '#a83a78', '#0f7f93', '#8a6d00', '#6b4fc4', '#b83434', '#4d6b2f', '#5a6470'];
export const CONTINENT_COLORS: Record<string, string> = {
  as: '#2563a8', eu: '#6b4fc4', af: '#b5541c', na: '#18795a', sa: '#a83a78', oc: '#0f7f93', xx: '#5a6470',
};
export const sectionColor = (section: number | string) => PALETTE[(Number(section) - 1) % PALETTE.length];
export const groupColor = (dimension: 'partners' | 'products', group: string) =>
  dimension === 'partners' ? (CONTINENT_COLORS[group] ?? PALETTE[9]) : sectionColor(group);

export const growth = (value: number, previous: number) => (previous > 0 ? value / previous - 1 : null);

/** مؤشر هيرفندال-هيرشمان للتركّز (0–10000): فوق 2500 تركّز مرتفع. */
export const hhi = (items: Item[]) => Math.round(items.reduce((sum, item) => sum + (item.share * 100) ** 2, 0));

type Bucket = { value: number; previous: number };

function rank(buckets: Map<string, Bucket>, describe: (id: string) => { name: string; group: string; code?: string }): Item[] {
  const total = [...buckets.values()].reduce((sum, bucket) => sum + bucket.value, 0);
  return [...buckets.entries()]
    .map(([id, bucket]) => ({ id, ...describe(id), ...bucket, share: total > 0 ? bucket.value / total : 0 }))
    .filter((item) => item.value > 0 || item.previous > 0)
    .sort((a, b) => b.value - a.value);
}

function add(buckets: Map<string, Bucket>, id: string, cell: Cell) {
  const bucket = buckets.get(id) ?? { value: 0, previous: 0 };
  bucket.value += cell[2];
  bucket.previous += cell[3];
  buckets.set(id, bucket);
}

/**
 * يجمّع المصفوفة وفق التصفية: قائمة الشركاء تتبع اختيار السلعة/القسم (والقارة)، وقائمة السلع تتبع اختيار الشريك/القارة (والقسم)،
 * فيبقى البند المختار ظاهرًا بين نظرائه في مخططه بينما يتصفّى المخطط المقابل.
 */
export function aggregate(matrix: Matrix, filters: Filters, meta?: Pick<Meta, 'continents' | 'sections'>): Aggregate {
  const partnerById = new Map(matrix.partners.map((partner) => [partner.id, partner]));
  const productById = new Map(matrix.products.map((product) => [product.id, product]));
  const partners = new Map<string, Bucket>();
  const products = new Map<string, Bucket>();
  const continents = new Map<string, Bucket>();
  const sections = new Map<string, Bucket>();
  let total = 0;
  let previous = 0;

  for (const cell of matrix.cells) {
    const partner = partnerById.get(cell[0]);
    const product = productById.get(cell[1]);
    if (!partner || !product) continue;
    const productSide = (!filters.product || filters.product === product.id) && (!filters.section || filters.section === product.section);
    const partnerSide = (!filters.partner || filters.partner === partner.id) && (!filters.continent || filters.continent === partner.continent);
    const inContinent = !filters.continent || filters.continent === partner.continent;
    const inSection = !filters.section || filters.section === product.section;

    if (productSide) add(continents, partner.continent, cell);
    if (partnerSide) add(sections, String(product.section), cell);
    if (productSide && inContinent) add(partners, partner.id, cell);
    if (partnerSide && inSection) add(products, product.id, cell);
    if (productSide && partnerSide) {
      total += cell[2];
      previous += cell[3];
    }
  }

  return {
    total, previous,
    partners: rank(partners, (id) => ({ name: partnerById.get(id)!.name, group: partnerById.get(id)!.continent, code: partnerById.get(id)!.iso })),
    products: rank(products, (id) => ({ name: productById.get(id)!.name, group: String(productById.get(id)!.section), code: productById.get(id)!.code })),
    continents: rank(continents, (id) => ({ name: meta?.continents[id] ?? 'أخرى', group: id })),
    sections: rank(sections, (id) => ({ name: meta?.sections[id] ?? `القسم ${id}`, group: id })),
  };
}
