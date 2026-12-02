import { OilFiscalSensitivity } from '@/modules/commodities/OilFiscalSensitivity';
import { NonOilRevenueSection } from './NonOilRevenueSection';
import { useState } from 'react';
import { PeriodSlider } from '@/core/components/PeriodSlider';
import { useFiscalData } from './useFiscalData';
import { Section } from '@/core/components/PageHead';
import { BreakevenChart } from './BreakevenChart';
import { BudgetActual } from './BudgetActual';
import { BudgetVsActual } from './BudgetVsActual';
import FiscalSpendingTab from './FiscalSpendingTab';
import FiscalDashboard, { DASHBOARD_KEYS } from './FiscalDashboard';

/** الصورة العامة: هل الوضع المالي صحي؟ الخلاصة ثم من الإيراد إلى الرصيد ثم الرصيد وسعر التعادل ثم الالتزام بالميزانية. */
export default function FiscalOverviewTab() {
  const data = useFiscalData(DASHBOARD_KEYS);
  const [picked, setPicked] = useState('');
  const years = [...data.m['mof.rev_total'].keys()].filter((year) =>
    data.m['mof.exp_total'].has(year) && data.m['mof.balance'].has(year),
  ).sort();
  const year = years.includes(picked) ? picked : years[years.length - 1] ?? '';
  return (
    <>
      {year && <section className="fiscal-dashboard__timeline fiscal-dashboard__timeline--sticky" aria-label="السنة المرجعية للمخططات">
        <label className="fiscal-entity__year">السنة المرجعية
          <select value={year} onChange={(event) => setPicked(event.target.value)}>
            {[...years].reverse().map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <PeriodSlider periods={years} current={year} onChange={setPicked} />
      </section>}
      <div id="bridge"><FiscalDashboard data={data} years={years} year={year} onYearChange={setPicked} /></div>
      {year && <NonOilRevenueSection year={year} />}
      <details className="fiscal-dashboard__history">
        <summary>الميزانية عبر السنوات مع سعر النفط</summary>
        <BudgetActual year={year || undefined} />
      </details>
      <Section id="breakeven" title="هل يكفي سعر النفط؟" lead="قارن متوسط سعر النفط الفعلي بسعر التعادل المقدّر وفق إيرادات النفط والرصيد المالي.">
        <BreakevenChart year={year || undefined} />
      </Section>
      <Section id="execution" title="هل التزمت الحكومة بميزانيتها؟" lead="الميزانية المعتمدة تُقر قبل السنة، والحساب الختامي يبيّن ما تحقق فعلًا.">
        <BudgetVsActual year={year || undefined} />
      </Section>
      <Section id="oil-revenue" title="الإيرادات وأسعار النفط">
        <OilFiscalSensitivity wide title="الإيرادات وسعر النفط" indicator="mof.rev_total" yLabel="إجمالي الإيرادات (مليار ر.ع)"
          responseUnit="مليار ريال عُماني" highlightedYear={year} />
      </Section>
      {year && <FiscalSpendingTab year={year} />}
    </>
  );
}
