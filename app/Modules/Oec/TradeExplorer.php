<?php

namespace App\Modules\Oec;

use App\Modules\Comtrade\HsChapters;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * مستكشف التجارة الثنائية من قاعدة BACI (CEPII) عبر واجهة OEC Tesseract العامة: مصفوفة كاملة (شريك × فصل HS2) لسنة وسابقتها
 * تُبنى في عامل الطابور (الوحيد المتصل بالإنترنت) وتُصفّى في المتصفح فورًا، مع سلسلة زمنية وتفصيل HS4. القيم بالدولار الأمريكي.
 */
final class TradeExplorer
{
    private const BASE = 'https://api-v2.oec.world/tesseract/';

    private const CUBE = 'trade_i_baci_a_92';

    /** @var array<int, string> */
    public const SECTIONS = [
        1 => 'منتجات حيوانية', 2 => 'منتجات نباتية', 3 => 'دهون وزيوت', 4 => 'أغذية ومشروبات وتبغ', 5 => 'منتجات معدنية ووقود',
        6 => 'منتجات كيميائية', 7 => 'لدائن ومطاط', 8 => 'جلود وفراء', 9 => 'خشب ومصنوعاته', 10 => 'ورق ولب',
        11 => 'منسوجات', 12 => 'أحذية وأغطية رأس', 13 => 'حجر وزجاج وخزف', 14 => 'معادن ثمينة وأحجار كريمة', 15 => 'معادن أساسية',
        16 => 'آلات وأجهزة كهربائية', 17 => 'معدات نقل', 18 => 'أدوات بصرية وطبية', 19 => 'أسلحة وذخائر', 20 => 'مصنوعات متنوعة',
        21 => 'تحف وأعمال فنية', 22 => 'سلع غير مصنفة',
    ];

    /** @var array<string, string> */
    public const CONTINENTS = [
        'as' => 'آسيا', 'eu' => 'أوروبا', 'af' => 'أفريقيا', 'na' => 'أمريكا الشمالية', 'sa' => 'أمريكا الجنوبية', 'oc' => 'أوقيانوسيا',
    ];

    /**
     * @return array{latest_year: int, first_year: int, countries: list<array{id: string, iso: string, name: string, continent: string}>, continents: array<string, string>, sections: array<int, string>}
     */
    public function meta(): array
    {
        $response = Http::timeout(60)->retry(2, 2000)
            ->get(self::BASE.'members', ['cube' => self::CUBE, 'level' => 'Exporter Country', 'locale' => 'en'])->throw()->json();
        $names = $this->arabicNames();
        $countries = [];
        foreach ($response['members'] ?? [] as $member) {
            if (isset($member['key'], $member['caption']) && preg_match('/^[a-z]{5}$/', (string) $member['key'])) {
                $countries[] = $this->country((string) $member['key'], (string) $member['caption'], $names);
            }
        }
        if ($countries === []) {
            throw new RuntimeException('OEC: قائمة الدول فارغة.');
        }
        usort($countries, fn (array $a, array $b): int => [preg_match('/^[\x20-\x7E]+$/', $a['name']), $a['name']] <=> [preg_match('/^[\x20-\x7E]+$/', $b['name']), $b['name']]);

        return [
            'latest_year' => $this->latestYear(),
            'first_year' => 1996,
            'countries' => $countries,
            'continents' => self::CONTINENTS,
            'sections' => self::SECTIONS,
        ];
    }

    /**
     * @return array{year: int, flow: string, partners: list<array{id: string, iso: string, name: string, continent: string}>, products: list<array{id: string, code: string, section: int, name: string, name_en: string}>, cells: list<array{0: string, 1: string, 2: float, 3: float}>}
     */
    public function matrix(string $reporter, int $year, string $flow): array
    {
        [$side, $other] = $this->sides($flow);
        $records = $this->records([
            'drilldowns' => "Year,HS2,{$other}", 'measures' => 'Trade Value', $side => $reporter, 'Year' => ($year - 1).','.$year,
        ]);

        $names = $this->arabicNames();
        $partners = $products = $cells = [];
        foreach ($records as $record) {
            $partner = (string) ($record["{$other} ID"] ?? '');
            $product = (int) ($record['HS2 ID'] ?? 0);
            $value = $record['Trade Value'] ?? null;
            if (! preg_match('/^[a-z]{5}$/', $partner) || $product < 100 || ! is_numeric($value) || (float) $value <= 0) {
                continue;
            }

            $partners[$partner] ??= $this->country($partner, (string) ($record[$other] ?? ''), $names);
            if (! isset($products[$product])) {
                $code = str_pad((string) ($product % 100), 2, '0', STR_PAD_LEFT);
                $products[$product] = [
                    'id' => (string) $product, 'code' => $code, 'section' => intdiv($product, 100),
                    'name' => HsChapters::AR[$code] ?? (string) ($record['HS2'] ?? $code), 'name_en' => (string) ($record['HS2'] ?? ''),
                ];
            }
            $key = "{$partner}|{$product}";
            $cells[$key] ??= [$partner, (string) $product, 0.0, 0.0];
            $cells[$key][(int) $record['Year'] === $year ? 2 : 3] += round((float) $value);
        }

        return [
            'year' => $year,
            'flow' => $flow,
            'partners' => array_values($partners),
            'products' => array_values($products),
            'cells' => array_values($cells),
        ];
    }

    /** @return array{points: list<array{0: int, 1: float}>} */
    public function trend(string $reporter, string $flow, ?string $partner, ?int $product): array
    {
        [$side, $other] = $this->sides($flow);
        $params = ['drilldowns' => 'Year', 'measures' => 'Trade Value', $side => $reporter, 'Year' => implode(',', range(2005, (int) date('Y')))];
        if ($partner) {
            $params[$other] = $partner;
        }
        if ($product) {
            $params['HS2'] = $product;
        }

        $points = [];
        foreach ($this->records($params) as $record) {
            if (isset($record['Year'], $record['Trade Value'])) {
                $points[] = [(int) $record['Year'], round((float) $record['Trade Value'])];
            }
        }
        usort($points, fn (array $a, array $b): int => $a[0] <=> $b[0]);

        return ['points' => $points];
    }

    /** @return array{rows: list<array{code: string, name: string, value: float, tons: ?float}>} */
    public function lines(string $reporter, int $year, string $flow, int $product, ?string $partner): array
    {
        [$side, $other] = $this->sides($flow);
        $params = ['drilldowns' => 'HS4', 'measures' => 'Trade Value,Quantity', $side => $reporter, 'Year' => $year, 'HS2' => $product];
        if ($partner) {
            $params[$other] = $partner;
        }

        $rows = [];
        foreach ($this->records($params) as $record) {
            $value = $record['Trade Value'] ?? null;
            if (! isset($record['HS4 ID']) || ! is_numeric($value) || (float) $value <= 0) {
                continue;
            }
            $quantity = $record['Quantity'] ?? null;
            $rows[] = [
                'code' => str_pad((string) ((int) $record['HS4 ID'] % 10000), 4, '0', STR_PAD_LEFT),
                'name' => (string) ($record['HS4'] ?? ''),
                'value' => round((float) $value),
                'tons' => is_numeric($quantity) && (float) $quantity > 0 ? round((float) $quantity, 1) : null,
            ];
        }
        usort($rows, fn (array $a, array $b): int => $b['value'] <=> $a['value']);

        return ['rows' => $rows];
    }

    private function latestYear(): int
    {
        foreach (range((int) date('Y') - 1, (int) date('Y') - 5) as $year) {
            if ($this->records(['drilldowns' => 'Year', 'measures' => 'Trade Value', 'Exporter Country' => 'asomn', 'Year' => $year, 'limit' => 1]) !== []) {
                return $year;
            }
        }

        return (int) date('Y') - 3;
    }

    /**
     * @param  array<string, string|int>  $params
     * @return list<array<string, mixed>>
     */
    private function records(array $params): array
    {
        $data = Http::timeout(150)->retry(2, 3000)
            ->get(self::BASE.'data.jsonrecords', ['cube' => self::CUBE, 'locale' => 'en', 'limit' => 60000] + $params)->throw()->json('data');
        if (! is_array($data)) {
            throw new RuntimeException('OEC: تغيّر شكل الاستجابة.');
        }

        return $data;
    }

    /** @return array{0: string, 1: string} بُعد الدولة المبلّغة والبُعد المقابل */
    private function sides(string $flow): array
    {
        return $flow === 'X' ? ['Exporter Country', 'Importer Country'] : ['Importer Country', 'Exporter Country'];
    }

    /**
     * @param  array<string, string>  $names
     * @return array{id: string, iso: string, name: string, continent: string}
     */
    private function country(string $id, string $english, array $names): array
    {
        $iso = strtoupper(substr($id, 2));

        return ['id' => $id, 'iso' => $iso, 'name' => $names[$iso] ?? ($english !== '' ? $english : $iso), 'continent' => substr($id, 0, 2)];
    }

    /** @return array<string, string> ISO3 => الاسم العربي */
    private function arabicNames(): array
    {
        return DB::table('core.entities')->where('type', 'country')->whereNotNull('name_ar')->pluck('name_ar', 'code')->all();
    }
}
