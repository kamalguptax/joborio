<?php

use App\Http\Controllers\Api\V1\Public\JobrapidoSyndicationController;
use App\Http\Controllers\TrackingRedirectController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json(['service' => 'Upclift API', 'docs' => '/api/v1/health']);
});

Route::get('/r/{token}', TrackingRedirectController::class)->name('tracking.redirect');

/** Browser page: full XML feed dump for inspection */
Route::get('/syndication/jobs', [JobrapidoSyndicationController::class, 'inspect'])
    ->name('syndication.jobs.inspect');
