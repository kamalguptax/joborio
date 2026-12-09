<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The admin dashboard (and several admin pages) filter / group these growing tables by
 * created_at, event_type, state and status. None of those columns had an index, so every
 * dashboard load did full table scans. Each index is skipped if the table/column is missing
 * or an index on the same columns already exists, so this is safe to run on any environment.
 */
return new class extends Migration
{
    /** @var array<string, array<string, list<string>>> table => [index name => columns] */
    private array $indexes = [
        'attribution_events' => [
            'attr_events_created_at_idx' => ['created_at'],
            'attr_events_type_created_idx' => ['event_type', 'created_at'],
            'attr_events_counted_idx' => ['is_counted'],
        ],
        'earning_ledgers' => [
            'earning_ledgers_created_at_idx' => ['created_at'],
            'earning_ledgers_state_created_idx' => ['state', 'created_at'],
        ],
        'fraud_reviews' => [
            'fraud_reviews_status_idx' => ['status'],
        ],
        'ppr_registrations' => [
            'ppr_registrations_created_at_idx' => ['created_at'],
        ],
        'ppa_applications' => [
            'ppa_applications_created_at_idx' => ['created_at'],
        ],
    ];

    public function up(): void
    {
        foreach ($this->indexes as $table => $defs) {
            if (! Schema::hasTable($table)) {
                continue;
            }
            foreach ($defs as $name => $columns) {
                if (! Schema::hasColumns($table, $columns) || Schema::hasIndex($table, $columns)) {
                    continue;
                }
                Schema::table($table, function (Blueprint $t) use ($columns, $name) {
                    $t->index($columns, $name);
                });
            }
        }
    }

    public function down(): void
    {
        foreach ($this->indexes as $table => $defs) {
            if (! Schema::hasTable($table)) {
                continue;
            }
            foreach (array_keys($defs) as $name) {
                if (Schema::hasIndex($table, $name)) {
                    Schema::table($table, function (Blueprint $t) use ($name) {
                        $t->dropIndex($name);
                    });
                }
            }
        }
    }
};
