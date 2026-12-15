<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** What a creator picks while onboarding: city, country and what they want to promote. */
    public function up(): void
    {
        Schema::table('creators', function (Blueprint $table) {
            if (! Schema::hasColumn('creators', 'location')) {
                $table->string('location', 160)->nullable();
            }
            if (! Schema::hasColumn('creators', 'location_country_code')) {
                $table->string('location_country_code', 2)->nullable();
            }
            if (! Schema::hasColumn('creators', 'goals')) {
                $table->json('goals')->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('creators', function (Blueprint $table) {
            foreach (['location', 'location_country_code', 'goals'] as $column) {
                if (Schema::hasColumn('creators', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
