<?php

namespace App\Http\Controllers\Api\V1;

use App\Modules\Oec\Jobs\TradeExplorerJob;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * مستكشف التجارة الثنائية (BACI عبر OEC). الواجهة معزولة عن الإنترنت: أول طلب يردّ 202 «قيد الإعداد» ويرسل مهمة لعامل «intel»،
 * ثم تعيد الواجهة السؤال حتى تجهز النتيجة في Redis.
 */
final class TradeExplorerController
{
    private const COUNTRY = 'regex:/^[a-z]{5}$/';

    public function meta(): JsonResponse
    {
        return $this->respond('meta', []);
    }

    public function matrix(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'reporter' => ['required', self::COUNTRY],
            'year' => ['required', 'integer', 'between:1996,'.date('Y')],
            'flow' => ['required', 'in:X,M'],
        ]);

        return $this->respond('matrix', ['reporter' => $filters['reporter'], 'year' => (int) $filters['year'], 'flow' => $filters['flow']]);
    }

    public function trend(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'reporter' => ['required', self::COUNTRY],
            'flow' => ['required', 'in:X,M'],
            'partner' => ['nullable', self::COUNTRY],
            'product' => ['nullable', 'integer', 'between:100,2299'],
        ]);

        return $this->respond('trend', [
            'reporter' => $filters['reporter'], 'flow' => $filters['flow'],
            'partner' => $filters['partner'] ?? null, 'product' => isset($filters['product']) ? (int) $filters['product'] : null,
        ]);
    }

    public function lines(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'reporter' => ['required', self::COUNTRY],
            'year' => ['required', 'integer', 'between:1996,'.date('Y')],
            'flow' => ['required', 'in:X,M'],
            'product' => ['required', 'integer', 'between:100,2299'],
            'partner' => ['nullable', self::COUNTRY],
        ]);

        return $this->respond('lines', [
            'reporter' => $filters['reporter'], 'year' => (int) $filters['year'], 'flow' => $filters['flow'],
            'product' => (int) $filters['product'], 'partner' => $filters['partner'] ?? null,
        ]);
    }

    public function tariffs(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'reporter' => ['required', self::COUNTRY],
            'year' => ['required', 'integer', 'between:1996,'.date('Y')],
            'hs6' => ['required', 'regex:/^\d{6}$/'],
        ]);

        return $this->respond('tariffs', [
            'reporter' => $filters['reporter'], 'year' => (int) $filters['year'], 'hs6' => $filters['hs6'],
        ]);
    }

    /** @param  array<string, string|int|null>  $params */
    private function respond(string $kind, array $params): JsonResponse
    {
        $hit = Cache::get(TradeExplorerJob::resultKey($kind, $params));
        if (is_array($hit)) {
            return response()->json($hit);
        }
        if (Cache::has(TradeExplorerJob::errorKey($kind, $params))) {
            return response()->json(['message' => ($kind === 'tariffs' ? 'تعذّر الاتصال بمصدر التعرفة WITS.' : 'تعذّر جلب البيانات من OEC الآن؛ حاول بعد دقائق.')], 502);
        }
        if (Cache::add(TradeExplorerJob::pendingKey($kind, $params), 1, 240)) {
            TradeExplorerJob::dispatch($kind, $params);
        }

        return response()->json(['status' => 'pending'], 202);
    }
}
