<?php

namespace Tests\Feature;

use App\Modules\Oec\Jobs\TradeExplorerJob;
use App\Modules\Oec\TradeExplorer;
use App\Modules\Oec\TradeTariffs;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Tests\DatabaseTestCase;

class TradeExplorerTest extends DatabaseTestCase
{
    private const MATRIX = ['reporter' => 'asomn', 'year' => 2024, 'flow' => 'X'];

    public function test_first_request_dispatches_one_worker_job_and_reports_pending(): void
    {
        Queue::fake([TradeExplorerJob::class]);

        $this->getJson('/api/v1/trade-explorer/matrix?reporter=asomn&year=2024&flow=X')->assertStatus(202)->assertExactJson(['status' => 'pending']);
        $this->getJson('/api/v1/trade-explorer/matrix?reporter=asomn&year=2024&flow=X')->assertStatus(202);

        Queue::assertPushedTimes(TradeExplorerJob::class, 1);
        Queue::assertPushedOn('intel', TradeExplorerJob::class, fn (TradeExplorerJob $job) => $job->kind === 'matrix' && $job->params === self::MATRIX);
    }

    public function test_prepared_result_is_served_from_cache(): void
    {
        Cache::put(TradeExplorerJob::resultKey('matrix', self::MATRIX), ['year' => 2024, 'cells' => [['aschn', '527', 10.0, 8.0]]], 60);

        $this->getJson('/api/v1/trade-explorer/matrix?reporter=asomn&year=2024&flow=X')
            ->assertOk()->assertJsonPath('cells.0', ['aschn', '527', 10, 8]);
    }

    public function test_recent_worker_failure_returns_502_instead_of_polling_forever(): void
    {
        Queue::fake([TradeExplorerJob::class]);
        Cache::put(TradeExplorerJob::errorKey('matrix', self::MATRIX), true, 60);

        $this->getJson('/api/v1/trade-explorer/matrix?reporter=asomn&year=2024&flow=X')
            ->assertStatus(502)->assertJsonPath('message', 'تعذّر جلب البيانات من OEC الآن؛ حاول بعد دقائق.');
        Queue::assertNothingPushed();
    }

    public function test_reporter_must_be_an_oec_country_id(): void
    {
        $this->getJson('/api/v1/trade-explorer/matrix?reporter=OMN&year=2024&flow=X')->assertUnprocessable()->assertJsonValidationErrors('reporter');
    }

    public function test_job_builds_matrix_with_previous_year_and_arabic_names(): void
    {
        DB::table('core.entities')->insert(['code' => 'CHN', 'type' => 'country', 'name_en' => 'China', 'name_ar' => 'الصين']);
        Http::preventStrayRequests();
        Http::fake(['api-v2.oec.world/tesseract/data.jsonrecords*' => Http::response(['data' => [
            ['Year' => 2024, 'HS2 ID' => 527, 'HS2' => 'Mineral Fuels', 'Importer Country ID' => 'aschn', 'Importer Country' => 'China', 'Trade Value' => 900.4],
            ['Year' => 2023, 'HS2 ID' => 527, 'HS2' => 'Mineral Fuels', 'Importer Country ID' => 'aschn', 'Importer Country' => 'China', 'Trade Value' => 700],
            ['Year' => 2024, 'HS2 ID' => 1603, 'HS2' => 'Machines', 'Importer Country ID' => 'asind', 'Importer Country' => 'India', 'Trade Value' => 50],
            ['Year' => 2024, 'HS2 ID' => 527, 'HS2' => 'Mineral Fuels', 'Importer Country ID' => 'xxwld', 'Importer Country' => 'World', 'Trade Value' => 0],
        ]])]);

        (new TradeExplorerJob('matrix', self::MATRIX))->handle(new TradeExplorer, app(TradeTariffs::class));

        $result = Cache::get(TradeExplorerJob::resultKey('matrix', self::MATRIX));
        $this->assertSame([['aschn', '527', 900.0, 700.0], ['asind', '1603', 50.0, 0.0]], $result['cells']);
        $this->assertSame(['id' => 'aschn', 'iso' => 'CHN', 'name' => 'الصين', 'continent' => 'as'], $result['partners'][0]);
        $this->assertSame('India', $result['partners'][1]['name']);
        $this->assertSame(['id' => '527', 'code' => '27', 'section' => 5, 'name' => 'وقود معدني وزيوت (نفط وغاز)', 'name_en' => 'Mineral Fuels'], $result['products'][0]);
        Http::assertSent(fn ($request) => $request['Exporter Country'] === 'asomn' && $request['Year'] === '2023,2024' && $request['drilldowns'] === 'Year,HS2,Importer Country');
    }

    public function test_job_failure_is_recorded_so_the_api_stops_polling(): void
    {
        Http::preventStrayRequests();
        Http::fake(['api-v2.oec.world/tesseract/data.jsonrecords*' => Http::response('down', 503)]);

        (new TradeExplorerJob('matrix', self::MATRIX))->handle(new TradeExplorer, app(TradeTariffs::class));

        $this->assertTrue(Cache::has(TradeExplorerJob::errorKey('matrix', self::MATRIX)));
        $this->assertFalse(Cache::has(TradeExplorerJob::resultKey('matrix', self::MATRIX)));
    }
}
