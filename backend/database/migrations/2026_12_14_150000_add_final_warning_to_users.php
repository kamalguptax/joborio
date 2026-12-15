<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "Last warning" before an admin disables a creator / publisher account.
 * The warning (mail + in-app notification) is recorded here so the disable step can
 * check that it was sent, and so admins can see when and why it went out.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (! Schema::hasColumn('users', 'final_warning_sent_at')) {
                $table->timestamp('final_warning_sent_at')->nullable();
            }
            if (! Schema::hasColumn('users', 'final_warning_reason')) {
                $table->string('final_warning_reason', 500)->nullable();
            }
            if (! Schema::hasColumn('users', 'final_warning_by')) {
                $table->unsignedBigInteger('final_warning_by')->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            foreach (['final_warning_sent_at', 'final_warning_reason', 'final_warning_by'] as $col) {
                if (Schema::hasColumn('users', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
