<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('programs') && ! Schema::hasColumn('programs', 'launch_notified_at')) {
            Schema::table('programs', function (Blueprint $table) {
                // Set once, when creators/publishers were told this campaign went live.
                $table->timestamp('launch_notified_at')->nullable();
            });

            // Campaigns that already launched before this feature must not be announced again.
            \Illuminate\Support\Facades\DB::table('programs')
                ->whereNotIn('status', ['draft', 'pending_review'])
                ->update(['launch_notified_at' => now()]);
        }

        if (Schema::hasTable('user_notifications')) {
            Schema::table('user_notifications', function (Blueprint $table) {
                $table->index(['user_id', 'read_at', 'id'], 'user_notifications_feed_idx');
                $table->index('read_at', 'user_notifications_read_at_idx');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('user_notifications')) {
            Schema::table('user_notifications', function (Blueprint $table) {
                $table->dropIndex('user_notifications_feed_idx');
                $table->dropIndex('user_notifications_read_at_idx');
            });
        }

        if (Schema::hasTable('programs') && Schema::hasColumn('programs', 'launch_notified_at')) {
            Schema::table('programs', function (Blueprint $table) {
                $table->dropColumn('launch_notified_at');
            });
        }
    }
};
