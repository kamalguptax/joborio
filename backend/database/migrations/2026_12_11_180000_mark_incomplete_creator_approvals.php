<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Incomplete creator drafts must not sit in the admin approval queue.
 * Only creators with a finished profile stay (or become) pending.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('creators') || ! Schema::hasColumn('creators', 'approval_status')) {
            return;
        }

        // Never finished onboarding → incomplete (leave approved/rejected alone).
        DB::table('creators')
            ->whereNull('onboarding_completed_at')
            ->whereNotIn('approval_status', ['approved', 'rejected'])
            ->update(['approval_status' => 'incomplete']);

        // Onboarded but missing bio or socials → incomplete.
        $rows = DB::table('creators')
            ->whereNotNull('onboarding_completed_at')
            ->whereNotIn('approval_status', ['approved', 'rejected'])
            ->get(['id', 'bio', 'social_links', 'approval_status']);

        foreach ($rows as $row) {
            $bioOk = trim((string) ($row->bio ?? '')) !== '';
            $links = json_decode((string) ($row->social_links ?? ''), true);
            $hasSocial = false;
            if (is_array($links)) {
                foreach ($links as $value) {
                    if (trim((string) $value) !== '') {
                        $hasSocial = true;
                        break;
                    }
                }
            }
            $nicheCount = (int) DB::table('creator_niche')->where('creator_id', $row->id)->count();
            $ready = $bioOk && $hasSocial && $nicheCount >= 1;
            $next = $ready ? 'pending' : 'incomplete';
            if ((string) $row->approval_status !== $next) {
                DB::table('creators')->where('id', $row->id)->update(['approval_status' => $next]);
            }
        }

        if (Schema::getConnection()->getDriverName() !== 'sqlite') {
            // New drafts default to incomplete instead of pending.
            DB::statement("ALTER TABLE creators MODIFY approval_status VARCHAR(16) NOT NULL DEFAULT 'incomplete'");
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('creators') || ! Schema::hasColumn('creators', 'approval_status')) {
            return;
        }

        DB::table('creators')
            ->where('approval_status', 'incomplete')
            ->update(['approval_status' => 'pending']);

        if (Schema::getConnection()->getDriverName() !== 'sqlite') {
            DB::statement("ALTER TABLE creators MODIFY approval_status VARCHAR(16) NOT NULL DEFAULT 'pending'");
        }
    }
};
