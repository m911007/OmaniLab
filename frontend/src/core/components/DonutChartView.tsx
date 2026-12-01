import { useId, useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { formatNumber } from '../format';
import type { SeriesItem } from '../hooks';
import { Empty } from './States';

export function DonutChartView({ series, unit, label }: { series: SeriesItem[]; unit?: string | null; label: string }) {
  const sliderId = useId();
  const [selectedYear, setSelectedYear] = useState<string>();
  const years = useMemo(() => {
    const data = series.map((item) => new Map(item.points));
    return [...(data[0]?.keys() ?? [])].filter((year) =>
      data.every((values) => (values.get(year) ?? -1) >= 0) &&
      data.some((values) => (values.get(year) ?? 0) > 0),
    ).sort();
  }, [series]);
  if (years.length === 0) return <Empty />;

  const yearIndex = selectedYear && years.includes(selectedYear) ? years.indexOf(selectedYear) : years.length - 1;
  const year = years[yearIndex];
  const slices = series.map(({ id, label, color, points }) => ({
    id, label, color, value: points.find(([period]) => period === year)![1],
  }));
  const total = slices.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="annual-donut">
      <div className="annual-donut__body">
        <div className="annual-donut__figure">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={slices} dataKey="value" nameKey="label" innerRadius="75%" outerRadius="98%" startAngle={90} endAngle={-270} paddingAngle={2} stroke="none" isAnimationActive={false}>
                {slices.map((slice) => <Cell key={slice.id} fill={slice.color} />)}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="annual-donut__total">
            <span>مجموع البنود</span>
            <strong dir="ltr">{formatNumber(total)}</strong>
            <span>{unit}</span>
          </div>
        </div>
        <ul className="annual-donut__legend" aria-label={`${label} في ${year}${unit ? `، ${unit}` : ''}`}>
          {slices.map((slice) => (
            <li key={slice.id}>
              <span className="annual-donut__swatch" style={{ backgroundColor: slice.color }} aria-hidden="true" />
              <span>{slice.label}</span>
              <span className="num" dir="ltr">{formatNumber(slice.value)}</span>
              <strong className="num" dir="ltr">{formatNumber(slice.value * 100 / total, 1)}%</strong>
            </li>
          ))}
        </ul>
      </div>
      {years.length > 1 && (
        <div className="annual-donut__timeline">
          <div className="annual-donut__year">
            <label htmlFor={sliderId}>السنة</label>
            <output htmlFor={sliderId} className="num">{year}</output>
          </div>
          <input id={sliderId} type="range" dir="ltr" min={0} max={years.length - 1} value={yearIndex} aria-valuetext={year} onChange={(event) => setSelectedYear(years[Number(event.target.value)])} />
          <div className="annual-donut__bounds num" dir="ltr" aria-hidden="true"><span>{years[0]}</span><span>{years.at(-1)}</span></div>
        </div>
      )}
    </div>
  );
}
