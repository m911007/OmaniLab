import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { LinesList, TradeDonut } from '@/modules/trade/explorer/charts';

it('يمرّر اختيار الرسم الحلقي إلى مرشح التجارة', () => {
  const partner = { id: 'aschn', name: 'الصين', value: 40, previous: 30, share: .4, group: 'as' };
  const onSelect = vi.fn();
  const view = render(<TradeDonut items={[partner]} onSelect={onSelect} />);
  fireEvent.click(screen.getByRole('button', { name: /الصين/ }));
  expect(onSelect).toHaveBeenCalledWith(partner);
  view.rerender(<TradeDonut items={[partner]} active={partner.id} onSelect={onSelect} />);
  expect(screen.getByRole('button', { name: /الصين/ })).toHaveAttribute('aria-pressed', 'true');
});

it('يبحث في بنود التجارة حسب رمز HS4', () => {
  render(<LinesList rows={[
    { code: '2709', name: 'نفط خام', value: 300, tons: 2 },
    { code: '2711', name: 'غاز نفطي', value: 100, tons: null },
  ]} />);
  fireEvent.change(screen.getByRole('searchbox', { name: 'البحث في بنود HS4' }), { target: { value: '2711' } });
  expect(screen.getByText('غاز نفطي')).toBeInTheDocument();
  expect(screen.queryByText('نفط خام')).not.toBeInTheDocument();
});
