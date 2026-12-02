import { useMemo } from 'react';
import { useFiscalData } from './useFiscalData';
import { FiscalComparison } from './FiscalComparison';
import { SeriesChart } from '@/core/components/SeriesChart';
import { formatNumber } from '@/core/format';
import { Section } from '@/core/components/PageHead';
import { gccLines } from '@/core/groups';
import { ByEntity } from './ByEntity';
import { CATEGORIES, GovSpending } from './GovSpending';
import { SpendingGrowthHeat, SpendingNature } from './SpendingInsights';

const om = (code: string, label: string, color?: string) => ({ indicator: `ncsi.${code}`, entity: 'OMN', label, color });

/** الإنفاق: أين تُنفق الحكومة؟ كيف يتغيّر كل وجه؟ ما الملزم وما المرن؟ ثم الدعم. */
export default function FiscalSpendingTab({ year }: { year: string }) {
  const { m } = useFiscalData(['mof.exp_civil', 'mof.exp_total', 'mof.exp_investment', 'mof.exp_contributions']);
  const civilTotals = useMemo(() => new Map([...m['mof.exp_civil']].map(([year, billions]) => [year, billions * 1000])), [m]);
  const total = m['mof.exp_total'].get(year);
  const previous = m['mof.exp_total'].get(String(Number(year) - 1));
  const comparison = total != null && previous != null && previous > 0 ? (total / previous - 1) * 100 : undefined;
  const metrics = [
    { label: 'إجمالي الإنفاق', value: total, color: 'var(--series-2)' },
    { label: 'الاستثمار والتنمية', value: m['mof.exp_investment'].get(year), color: 'var(--series-3)' },
    { label: 'المساهمات والدعم', value: m['mof.exp_contributions'].get(year), color: 'var(--series-4)' },
  ];
  return (
    <section id="spending" className="fiscal-spending" aria-labelledby="fiscal-spending-title">
      <header className="fiscal-dashboard__hero">
        <div><p>الحساب الختامي · {year}</p><h2 id="fiscal-spending-title">الإنفاق العام</h2></div>
        <nav className="fiscal-spending__links" aria-label="أقسام الإنفاق">
          <a href="#uses">أوجه الصرف</a><a href="#spending-entities">حسب الجهة</a><a href="#spending-support">الدعم والمساهمات</a>
        </nav>
      </header>
      <div className="fiscal-dashboard__metrics">
        {metrics.map(({ label, value, color }, index) => <div className="fiscal-dashboard__metric" key={label} style={{ borderBlockStartColor: color }}>
          <span>{label}</span>
          <div><strong><bdi>{value == null ? '—' : formatNumber(value)}</bdi></strong> <small>مليار ر.ع</small></div>
          <span>{index === 0
            ? comparison == null ? 'المقارنة السنوية غير متاحة' : <><bdi>{comparison > 0 ? '+' : ''}{formatNumber(comparison, 1)}%</bdi> عن {Number(year) - 1}</>
            : total && value != null ? <><bdi>{formatNumber(100 * value / total, 1)}%</bdi> من إجمالي الإنفاق</> : 'الحصة غير متاحة'}</span>
        </div>)}
      </div>
      <Section id="uses" title="أين تُنفق الحكومة؟" lead="استعرض بنود السنة المرجعية أو قارن أوجه الصرف ونموها عبر السنوات.">
        <GovSpending year={year} />
        <FiscalComparison year={year} title="مقارنة أوجه الإنفاق بين سنتين" categories={CATEGORIES} />
        <SpendingGrowthHeat year={year} />
        <SpendingNature year={year} />
      </Section>
      <Section id="spending-entities" title="المصروفات حسب الجهة" lead="أي الوزارات والجهات تستهلك أكبر حصة من الإنفاق؟ الجاري للوزارات المدنية والإنمائي، من جداول الحساب الختامي لوزارة المالية.">
        <ByEntity year={year} treemap publishedTotals={civilTotals} indicator="mof.unit_exp_current" title="المصروفات الجارية للوزارات المدنية حسب الجهة" subtitle="وزارة المالية" note="تفصيل الجدول 4 يشمل الوزارات والوحدات الحكومية وبنودًا مثل المساهمات في التأمين الاجتماعي. يعرض الرسم السنوات التي اجتازت فحص المطابقة بفارق لا يتجاوز 1.5% عن إجمالي الجدول 1." />
        <ByEntity year={year} treemap indicator="mof.unit_exp_dev" title="المصروفات الإنمائية حسب الجهة" subtitle="وزارة المالية" note="المصروفات الإنمائية للوزارات المدنية والوحدات الحكومية والهيئات العامة (الجدول 5)، للسنوات التي تطابق إجمالي الاستثمار المنشور بفارق ≤ 1.5%." />
      </Section>
      <Section id="spending-support" title="الدعم والمساهمات" lead="بيانات دعم الوقود والكهرباء والغذاء من المركز الوطني للإحصاء والمعلومات.">
        <SeriesChart wide highlightedPeriod={year} title="الدعم والمساهمات" subtitle="مليون ريال عُماني" kind="stacked" last={20} lines={[om('SUPPORT_FUEL', 'دعم الوقود', 'var(--series-2)'), om('SUPPORT_ELECTRICITY', 'دعم الكهرباء', 'var(--series-4)'), om('SUPPORT_FOOD', 'دعم الغذاء', 'var(--series-3)')]} from="2002" />
      </Section>
      <Section id="fossil" title="دعم الوقود الأحفوري" lead="الدعم الصريح هو الفرق بين تكلفة الوقود وسعر بيعه؛ والضمني يضيف التكاليف البيئية والصحية غير المُسعَّرة (تقديرات صندوق النقد).">
        <SeriesChart wide highlightedPeriod={year} title="الدعم الصريح للوقود الأحفوري" subtitle="% من الناتج" lines={gccLines('imf.ffs_explicit')} from="2010" />
        <SeriesChart wide highlightedPeriod={year} title="الدعم الضمني للوقود الأحفوري" subtitle="% من الناتج" lines={gccLines('imf.ffs_implicit')} from="2010" />
      </Section>
    </section>
  );
}
