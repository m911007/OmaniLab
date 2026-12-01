<?php

namespace App\Modules\Oec;

use App\Modules\MarketIntel\ComtradeClient;
use Illuminate\Support\Facades\Http;
use RuntimeException;

final class TradeTariffs
{
    public function __construct(private ComtradeClient $comtrade) {}

    /**
     * @return array{rates: array<string, array{rate: float, type: string, nomenclature: string, specific_lines: int}>}
     */
    public function rates(string $reporter, int $year, string $hs6): array
    {
        $countries = $this->comtrade->partners();
        $reporterCode = array_search(strtoupper(substr($reporter, -3)), $countries, true);
        if ($reporterCode === false) {
            return ['rates' => []];
        }

        $numericReporter = str_pad((string) $reporterCode, 3, '0', STR_PAD_LEFT);
        $url = "https://wits.worldbank.org/API/V1/SDMX/V21/datasource/TRN/reporter/{$numericReporter}/partner/all/product/{$hs6}/year/{$year}/datatype/reported";
        $response = Http::accept('application/xml')->timeout(28)->get($url);
        if ($response->notFound()) {
            return ['rates' => []];
        }

        $document = simplexml_load_string($response->throw()->body(), options: LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        if ($document === false) {
            throw new RuntimeException('WITS tariff response is not valid XML.');
        }

        $rates = [];
        $ambiguous = [];
        foreach ($document->xpath('//*[local-name()="Series"]/*[local-name()="Obs"]') ?: [] as $observation) {
            [$series] = $observation->xpath('..');
            $dimensions = $series->attributes();
            $values = $observation->attributes();
            $iso = $countries[(int) $dimensions['PARTNER']] ?? null;
            $type = (string) $values['TARIFFTYPE'];
            $code = (string) $values['NOMENCODE'];
            $measure = (string) ($values['OBS_VALUE_MEASURE'] ?? $dimensions['MEASURE_DIM'] ?? '');
            $rate = (string) $values['OBS_VALUE'];
            $specific = (string) $values['NBR_NA_LINES'];
            if (
                $iso === null || (int) $dimensions['PARTNER'] <= 0 || (string) $dimensions['REPORTER'] !== $numericReporter
                || (string) $dimensions['PRODUCTCODE'] !== $hs6 || (string) $values['TIME_PERIOD'] !== (string) $year
                || strcasecmp((string) $dimensions['DATATYPE'], 'reported') !== 0 || $measure !== 'SimpleAverage'
                || ! in_array($type, ['PREF', 'MFN'], true) || ! preg_match('/^H\d$/', $code)
                || ! is_numeric($rate) || ! is_finite((float) $rate) || (float) $rate < 0
                || ! ctype_digit($specific)
                || ! in_array((string) $values['EXCLUDEDFROM'], ['', '000'], true)
            ) {
                continue;
            }

            $entry = ['rate' => (float) $rate, 'type' => $type, 'nomenclature' => $code, 'specific_lines' => (int) $specific];
            if (isset($rates[$iso]) && $rates[$iso] !== $entry) {
                $ambiguous[$iso] = true;
            }
            $rates[$iso] = $entry;
        }

        return ['rates' => array_diff_key($rates, $ambiguous)];
    }
}
