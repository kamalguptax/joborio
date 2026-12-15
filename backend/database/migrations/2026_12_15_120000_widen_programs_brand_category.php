<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('programs', 'brand_category')) {
            Schema::table('programs', function (Blueprint $table) {
                $table->string('brand_category', 255)->nullable()->change();
            });
        }
    }

    public function down(): void
    {
        // Keep the wider column; shrinking could truncate saved categories.
    }
};
