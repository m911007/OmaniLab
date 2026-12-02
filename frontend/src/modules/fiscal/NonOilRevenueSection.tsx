import { Section } from '@/core/components/PageHead';
import { SeriesChart } from '@/core/components/SeriesChart';

const om = (code: string, label: string, color?: string) => ({ indicator: `ncsi.${code}`, entity: 'OMN', label, color });

export function NonOilRevenueSection({ year }: { year: string }) {
  return (
      <Section id="non-oil" title="الإيرادات غير النفطية بالتفصيل" lead="الضرائب والرسوم والخدمات وعوائد الاستثمار: بنودها كما تنشرها بيانات المالية العامة (مليون ريال عُماني).">
        <SeriesChart wide highlightedPeriod={year} treemapPeriod={year} title="مكوّنات الإيرادات غير النفطية" kind="stacked" last={22} lines={[om('PF_TAXES', 'ضرائب', 'var(--series-1)'), om('PF_INVESTMENT', 'استثمارات', 'var(--series-3)'), om('PF_FEES', 'رسوم', 'var(--series-2)'), om('PF_SERVICES', 'خدمات', 'var(--series-5)'), om('PF_MISC', 'متنوعة', 'var(--series-4)'), om('PF_CAPITAL', 'رأسمالية', 'var(--series-7)')]} from="2003" />
        <SeriesChart wide highlightedPeriod={year} kind="stacked" last={22} treemapPeriod={year} title="ضريبة دخل الشركات والجمارك" lines={[om('PF_CORPORATE_TAX', 'ضريبة دخل الشركات'), om('PF_CUSTOMS', 'الرسوم الجمركية'), om('PF_LOCAL_GOODS_TAX', 'ضرائب السلع والخدمات المحلية'), om('PF_PROPERTY_TAX', 'ضرائب الملكية')]} from="2003" />
        <SeriesChart wide highlightedPeriod={year} title="أرباح الاستثمارات الحكومية" subtitle="توزيعات الأرباح — مليون ريال عُماني" kind="columns" last={22} lines={[om('PF_DIVIDENDS', 'أرباح وتوزيعات')]} from="2003" />
        <SeriesChart wide highlightedPeriod={year} kind="stacked" last={22} title="رسوم الهجرة واستقدام العمالة والغرامات" lines={[om('PF_IMMIGRATION_FEES', 'رسوم الهجرة والجوازات'), om('PF_WORK_PERMITS', 'استقدام العمالة'), om('PF_FINES', 'غرامات وتعويضات')]} from="2003" />
        <SeriesChart wide highlightedPeriod={year} title="إيرادات المطارات والاتصالات والتعدين" lines={[om('PF_AIRPORTS', 'المطارات'), om('PF_TELECOM', 'مرافق الاتصالات'), om('PF_MINING', 'التعدين')]} from="2003" />
      </Section>
  );
}
