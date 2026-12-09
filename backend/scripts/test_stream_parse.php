<?php

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$feed = new App\Models\SyndicationFeed([
    'id' => 1,
    'name' => 'Vigyapanam',
    'slug' => 'vigyapanam-in',
    'feed_url' => 'https://feeds.whatjobs.com/vigyapanam/vigyapanam_en_IN.xml.gz',
    'job_xpath' => '//job',
    'country_code' => 'IN',
    'use_sample_when_empty' => false,
]);

$svc = app(App\Services\Syndication\JobrapidoFeedService::class);
$ref = new ReflectionClass($svc);
$m = $ref->getMethod('parseJobsFromXmlFile');
$m->setAccessible(true);

$path = getenv('TEMP').DIRECTORY_SEPARATOR.'wj-feed.xml';
if (! is_file($path)) {
    fwrite(STDERR, "Missing {$path}\n");
    exit(1);
}

echo 'file='.$path.' size='.filesize($path).PHP_EOL;
$t = microtime(true);
$parsed = $m->invoke($svc, $path, $feed);
echo 'jobs='.count($parsed['jobs'])
    .' publisher='.($parsed['publisher'] ?? '')
    .' build='.($parsed['lastbuilddate'] ?? '')
    .' sec='.round(microtime(true) - $t, 2)
    .' peak_mb='.round(memory_get_peak_usage(true) / 1048576, 1)
    .PHP_EOL;

if (! empty($parsed['jobs'][0])) {
    echo json_encode($parsed['jobs'][0], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE).PHP_EOL;
}
