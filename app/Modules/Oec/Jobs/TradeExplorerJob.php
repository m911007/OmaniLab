<?php

namespace App\Modules\Oec\Jobs;

use App\Modules\Oec\TradeExplorer;
use App\Modules\Oec\TradeTariffs;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Cache;
use Throwable;

/**
 * يجلب بيانات مستكشف التجارة من OEC في عامل الطابور «intel» ويكتبها في Redis ليقرأها الـ API المعزول عن الإنترنت.
 * BACI سنوية فتُحفظ النتيجة أسبوعًا؛ الفشل يُسجَّل بمفتاح خطأ قصير فتتوقف الواجهة عن الاستطلاع.
 */
final class TradeExplorerJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public int $tries = 1;

    public int $timeout = 240;

    /** @param  array<string, string|int|null>  $params */
    public function __construct(public string $kind, public array $params = [])
    {
        $this->onQueue('intel');
    }

    /** @param  array<string, string|int|null>  $params */
    public static function resultKey(string $kind, array $params): string
    {
        return "trade-explorer:v1:{$kind}:".md5(json_encode($params));
    }

    /** @param  array<string, string|int|null>  $params */
    public static function errorKey(string $kind, array $params): string
    {
        return 'trade-explorer:error:'.md5($kind.json_encode($params));
    }

    /** @param  array<string, string|int|null>  $params */
    public static function pendingKey(string $kind, array $params): string
    {
        return 'trade-explorer:pending:'.md5($kind.json_encode($params));
    }

    public function handle(TradeExplorer $explorer, TradeTariffs $tariffs): void
    {
        $params = $this->params;
        try {
            $result = match ($this->kind) {
                'tariffs' => $tariffs->rates((string) $params['reporter'], (int) $params['year'], (string) $params['hs6']),
                'meta' => $explorer->meta(),
                'matrix' => $explorer->matrix((string) $params['reporter'], (int) $params['year'], (string) $params['flow']),
                'trend' => $explorer->trend((string) $params['reporter'], (string) $params['flow'], $params['partner'] ?: null, $params['product'] ? (int) $params['product'] : null),
                'lines' => $explorer->lines((string) $params['reporter'], (int) $params['year'], (string) $params['flow'], (int) $params['product'], $params['partner'] ?: null),
            };
            Cache::put(self::resultKey($this->kind, $params), $result + ['fetched_at' => now()->toIso8601String()], 7 * 86400);
        } catch (Throwable $error) {
            report($error);
            Cache::put(self::errorKey($this->kind, $params), true, 300);
        } finally {
            Cache::forget(self::pendingKey($this->kind, $params));
        }
    }
}
