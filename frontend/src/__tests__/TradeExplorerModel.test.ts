import { expect, it } from 'vitest';
import { aggregate, hhi, type Matrix } from '@/modules/trade/explorer/model';

const matrix: Matrix = {
  year: 2024, flow: 'X',
  partners: [
    { id: 'aschn', iso: 'CHN', name: 'الصين', continent: 'as' },
    { id: 'asind', iso: 'IND', name: 'الهند', continent: 'as' },
    { id: 'eudeu', iso: 'DEU', name: 'ألمانيا', continent: 'eu' },
  ],
  products: [
    { id: '527', code: '27', section: 5, name: 'وقود', name_en: 'Fuels' },
    { id: '1684', code: '84', section: 16, name: 'آلات', name_en: 'Machines' },
  ],
  cells: [
    ['aschn', '527', 80, 60], ['aschn', '1684', 20, 20],
    ['asind', '527', 30, 40], ['eudeu', '1684', 10, 0],
  ],
};

it('selecting a partner filters the products while keeping its peers in the partners list', () => {
  const result = aggregate(matrix, { partner: 'aschn' });

  expect(result.total).toBe(100);
  expect(result.previous).toBe(80);
  expect(result.products.map((item) => [item.name, item.value, item.share])).toEqual([['وقود', 80, 0.8], ['آلات', 20, 0.2]]);
  expect(result.partners.map((item) => item.id)).toEqual(['aschn', 'asind', 'eudeu']);
});

it('selecting a product filters the partners and the continent breakdown', () => {
  const result = aggregate(matrix, { product: '1684' });

  expect(result.total).toBe(30);
  expect(result.partners.map((item) => [item.id, item.value, item.previous])).toEqual([['aschn', 20, 20], ['eudeu', 10, 0]]);
  expect(result.continents.map((item) => [item.id, item.value])).toEqual([['as', 20], ['eu', 10]]);
  expect(result.products).toHaveLength(2);
});

it('a continent filter narrows partners and products but not the continent strip', () => {
  const result = aggregate(matrix, { continent: 'eu' });

  expect(result.total).toBe(10);
  expect(result.partners.map((item) => item.id)).toEqual(['eudeu']);
  expect(result.products.map((item) => item.id)).toEqual(['1684']);
  expect(result.continents).toHaveLength(2);
});

it('measures concentration with the Herfindahl index', () => {
  expect(hhi(aggregate(matrix, {}).partners)).toBe(5612);
});
