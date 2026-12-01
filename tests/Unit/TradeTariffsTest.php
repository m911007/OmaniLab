<?php

namespace Tests\Unit;

use App\Modules\Oec\TradeTariffs;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class TradeTariffsTest extends TestCase
{
    public function test_it_retains_reported_bilateral_zero_and_rejects_world_or_wrong_year(): void
    {
        config(['cache.default' => 'array']);
        Http::fake([
            'comtradeapi.un.org/*' => Http::response(['results' => [
                ['PartnerCode' => 512, 'PartnerCodeIsoAlpha3' => 'OMN'],
                ['PartnerCode' => 840, 'PartnerCodeIsoAlpha3' => 'USA'],
                ['PartnerCode' => 156, 'PartnerCodeIsoAlpha3' => 'CHN'],
                ['PartnerCode' => 0, 'PartnerCodeIsoAlpha3' => 'WLD'],
            ]]),
            'https://wits.worldbank.org/*' => Http::response(<<<'XML'
                <DataSet xmlns="urn:example">
                  <Series REPORTER="512" PARTNER="840" PRODUCTCODE="270900" DATATYPE="Reported">
                    <Obs TIME_PERIOD="2024" OBS_VALUE_MEASURE="SimpleAverage" OBS_VALUE="0" TARIFFTYPE="PREF" NOMENCODE="H6" NBR_NA_LINES="0"/>
                  </Series>
                  <Series REPORTER="512" PARTNER="000" PRODUCTCODE="270900" DATATYPE="Reported" MEASURE_DIM="SimpleAverage">
                    <Obs TIME_PERIOD="2024" OBS_VALUE="5" TARIFFTYPE="MFN" NOMENCODE="H6" NBR_NA_LINES="0"/>
                  </Series>
                  <Series REPORTER="512" PARTNER="156" PRODUCTCODE="270900" DATATYPE="Reported" MEASURE_DIM="SimpleAverage">
                    <Obs TIME_PERIOD="2023" OBS_VALUE="7" TARIFFTYPE="MFN" NOMENCODE="H6" NBR_NA_LINES="0"/>
                  </Series>
                </DataSet>
                XML),
        ]);

        $result = app(TradeTariffs::class)->rates('asomn', 2024, '270900');

        self::assertSame(['rates' => [
            'USA' => ['rate' => 0.0, 'type' => 'PREF', 'nomenclature' => 'H6', 'specific_lines' => 0],
        ]], $result);
    }
}
