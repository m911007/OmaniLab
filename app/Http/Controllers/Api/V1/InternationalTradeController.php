<?php

namespace App\Http\Controllers\Api\V1;

use App\Core\Support\ApiKeys;
use App\Modules\Comtrade\HsChapters;
use Illuminate\Http\Client\HttpClientException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

final class InternationalTradeController
{
    public function availability(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'source' => ['required', 'in:oec,manafeth'],
            'entity' => ['required', 'regex:/^[A-Z]{3}$/'],
            'flow' => ['required', 'in:X,M'],
        ]);

        if ($filters['source'] === 'oec') {
            $periods = DB::table('core.relations as r')
                ->join('core.indicators as i', 'i.id', '=', 'r.indicator_id')
                ->join('core.entities as e', 'e.id', '=', 'r.source_entity_id')
                ->where('i.key', 'oec.hs4_exports')->where('e.code', $filters['entity'])
                ->distinct()->orderByDesc('r.period')->pluck('r.period');
        } else {
            $indicator = $filters['flow'] === 'X' ? 'manafeth.EXPORTS_TO' : 'manafeth.IMPORTS_FROM';
            $periods = DB::table('core.observations as o')
                ->join('core.indicators as i', 'i.id', '=', 'o.indicator_id')
                ->where('i.key', $indicator)->distinct()->orderByDesc('o.period')->pluck('o.period');
        }

        return response()->json([
            'years' => $periods->filter(fn ($period) => preg_match('/^\d{4}$/', (string) $period))
                ->map(fn ($period) => (int) $period)->values(),
        ]);
    }

    public function __invoke(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'reporter' => ['required', 'integer', 'between:1,999'],
            'year' => ['required', 'integer', 'between:2000,'.date('Y')],
            'flow' => ['required', 'in:X,M'],
            'view' => ['required', 'in:partners,products'],
            'partner' => ['nullable', 'integer', 'between:1,999', 'prohibited_if:view,partners'],
            'product' => ['nullable', 'regex:/^(?:\d{2}|\d{4})$/', 'prohibited_if:view,products'],
            'level' => ['nullable', 'in:2,4', 'prohibited_if:view,partners'],
        ]);

        $partners = $filters['view'] === 'partners';
        $params = [
            'reporterCode' => $filters['reporter'],
            'period' => $filters['year'],
            'flowCode' => $filters['flow'],
            'cmdCode' => $partners ? ($filters['product'] ?? 'TOTAL') : ('AG'.($filters['level'] ?? '2')),
            'partner2Code' => 0,
            'customsCode' => 'C00',
            'motCode' => 0,
            'maxRecords' => 500,
        ];
        if (! $partners) {
            $params['partnerCode'] = $filters['partner'] ?? 0;
        }

        $key = 'international-trade:'.hash('sha256', http_build_query($params));
        $data = Cache::remember($key, now()->addHours(6), function () use ($params, $partners): array {
            try {
                $records = Http::withHeaders(ApiKeys::comtradeHeaders())->timeout(18)
                    ->get(ApiKeys::comtradeUrl('https://comtradeapi.un.org/public/v1/preview/C/A/HS'), $params)
                    ->throw()->json('data');
            } catch (HttpClientException $error) {
                report($error);
                abort(502, 'تعذّر الاتصال بقاعدة UN Comtrade.');
            }

            abort_unless(is_array($records), 502, 'لم تصل بيانات قابلة للقراءة من UN Comtrade.');
            $rows = [];
            foreach ($records as $record) {
                $value = $record['primaryValue'] ?? null;
                if (! is_numeric($value) || (float) $value <= 0) {
                    continue;
                }

                if ($partners) {
                    $id = (string) ($record['partnerCode'] ?? '');
                    if ((int) $id <= 0 || ! preg_match('/^[A-Z]{3}$/', $record['partnerISO'] ?? '') || $record['partnerISO'] === 'WLD') {
                        continue;
                    }
                    $region = str_pad($id, 3, '0', STR_PAD_LEFT);
                    $name = $record['partnerDesc'] ?? $id;
                } else {
                    $id = (string) ($record['cmdCode'] ?? '');
                    if (! preg_match($params['cmdCode'] === 'AG4' ? '/^\d{4}$/' : '/^\d{2}$/', $id)) {
                        continue;
                    }
                    $region = null;
                    $name = HsChapters::AR[$id] ?? $record['cmdDesc'] ?? $id;
                }
                $rows[$id] = ['id' => $id, 'name' => $name, 'region' => $region, 'value' => (float) $value];
            }

            return ['rows' => array_values($rows), 'limited' => count($records) >= 500];
        });

        return response()->json($data);
    }
}
