<?php

$checks = [
    'category=Engineering',
    'category=Technology',
    'category=Sales',
    'category=INT',
    'search=Engineering',
    'search=Technology',
    'search=Sales',
    'search=Accounting',
];

foreach ($checks as $q) {
    $url = 'https://api.joborio.com/api/v1/syndication/vigyapanam/jobs?page=1&per_page=1&'.$q;
    $raw = @file_get_contents($url);
    $j = json_decode((string) $raw, true);
    echo $q
        .' total='.($j['meta']['total'] ?? 'err')
        .' in_feed='.($j['meta']['total_in_feed'] ?? '?')
        .PHP_EOL;
}

$sample = json_decode((string) @file_get_contents(
    'https://api.joborio.com/api/v1/syndication/vigyapanam/jobs?page=1&per_page=8'
), true);
foreach (($sample['data']['jobs'] ?? []) as $job) {
    echo 'cat='.($job['category'] ?? '').' | '.substr((string) ($job['title'] ?? ''), 0, 50).PHP_EOL;
}
