<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Our own copy of every XML job we have seen, so the site keeps working
        // (and keeps showing recent jobs) when the remote feed rate-limits us.
        Schema::create('syndicated_jobs', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('syndication_feed_id')->nullable()->index();
            $table->string('reference_id', 191)->unique();
            $table->longText('payload'); // the mapped job array, JSON
            $table->timestamp('expires_at')->nullable()->index(); // from the job's own expiry date, if any
            $table->timestamp('first_seen_at')->nullable();
            $table->timestamp('last_seen_at')->index(); // refreshed on every successful feed fetch
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('syndicated_jobs');
    }
};
