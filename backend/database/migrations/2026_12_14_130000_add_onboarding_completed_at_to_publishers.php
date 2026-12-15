<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A publisher shows up in the admin approval queue only after onboarding is completed.
 * Existing publishers are treated as already onboarded so nobody disappears from the queue.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('publishers', function (Blueprint $table) {
            $table->timestamp('onboarding_completed_at')->nullable()->after('email_verified_at');
        });

        DB::table('publishers')->whereNull('onboarding_completed_at')->update([
            'onboarding_completed_at' => DB::raw('COALESCE(created_at, NOW())'),
        ]);
    }

    public function down(): void
    {
        Schema::table('publishers', function (Blueprint $table) {
            $table->dropColumn('onboarding_completed_at');
        });
    }
};
