import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TradeSources } from '@/modules/trade/TradeSources';

afterEach(() => vi.unstubAllGlobals());

it('يعرض بيانات محفوظة عند تعطل Comtrade ويقيد السنوات وفق المصدر المختار', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    if (url.pathname.endsWith('/availability')) {
      return new Response(JSON.stringify({ years: [2024, 2022] }));
    }
    if (url.pathname.endsWith('/international-trade')) {
      return new Response('{}', { status: 502 });
    }
    const indicator = url.searchParams.get('indicator');
    const isOec = indicator === 'oec.hs4_exports';
    const isPartners = indicator === 'wits.EXPORTS_TO' || url.pathname.endsWith('/rankings');
    return new Response(JSON.stringify({
      count: isOec ? 2 : 1, sum: isOec ? 500 : 300,
      items: [{ entity: { code: isPartners ? 'CHN' : 'HS27', name_ar: isPartners ? 'الصين' : 'الوقود', name_en: '' }, value: 300 }],
    }));
  }));
  render(<QueryClientProvider client={new QueryClient()}><TradeSources /></QueryClientProvider>);
  expect(await screen.findByText('WITS · بيانات محفوظة')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /مرصد التعقيد الاقتصادي/ }));
  expect(await screen.findByRole('heading', { name: 'السلع المصدّرة · HS4' })).toBeInTheDocument();
  const year = screen.getByRole('combobox', { name: 'السنة' });
  expect(year).toHaveValue('2024');
  expect(within(year).getAllByRole('option').map((option) => option.textContent)).toEqual(['2024', '2022']);
  expect(screen.getByText('بقية السلع')).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: 'وجهات التصدير' })).toBeInTheDocument();
  expect(screen.getAllByText('منافذ').length).toBeGreaterThan(1);

  fireEvent.click(screen.getByRole('button', { name: 'منافذ' }));
  expect(screen.getByRole('button', { name: 'منافذ' })).toHaveAttribute('aria-pressed', 'true');
  expect(await screen.findByRole('heading', { name: 'مجموعات السلع · HS2' })).toBeInTheDocument();
  expect(screen.getByText('UN Comtrade · بيانات محفوظة')).toBeInTheDocument();

  const country = await screen.findByText('الصين', { selector: 'button span' });
  fireEvent.click(country.closest('button')!);
  expect(await screen.findByText(/تعذّر تحميل التجارة التفصيلية/)).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'مجموعات السلع · HS2' })).toBeInTheDocument();
  expect(screen.getByText('الوقود')).toBeInTheDocument();
});
