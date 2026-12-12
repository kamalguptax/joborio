<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employer_content_complaints', function (Blueprint $table) {
            if (! Schema::hasColumn('employer_content_complaints', 'subject_type')) {
                $table->string('subject_type', 32)->default('campaign')->after('program_id');
            }
            if (! Schema::hasColumn('employer_content_complaints', 'listing_id')) {
                $table->foreignId('listing_id')->nullable()->after('program_id')->constrained()->nullOnDelete();
            }
            if (! Schema::hasColumn('employer_content_complaints', 'pricing_model')) {
                $table->string('pricing_model', 16)->nullable()->after('campaign_ref');
            }
            if (! Schema::hasColumn('employer_content_complaints', 'admin_note')) {
                $table->text('admin_note')->nullable()->after('outcome');
            }
        });
    }

    public function down(): void
    {
        Schema::table('employer_content_complaints', function (Blueprint $table) {
            foreach (['admin_note', 'pricing_model', 'subject_type'] as $col) {
                if (Schema::hasColumn('employer_content_complaints', $col)) {
                    $table->dropColumn($col);
                }
            }
            if (Schema::hasColumn('employer_content_complaints', 'listing_id')) {
                $table->dropConstrainedForeignId('listing_id');
            }
        });
    }
};
