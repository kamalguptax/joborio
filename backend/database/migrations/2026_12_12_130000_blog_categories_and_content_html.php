<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('blog_categories')) {
            Schema::create('blog_categories', function (Blueprint $table) {
                $table->id();
                $table->string('name', 80)->unique();
                $table->string('slug', 100)->unique();
                $table->unsignedInteger('sort_order')->default(0);
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        if (Schema::hasTable('blog_posts') && ! Schema::hasColumn('blog_posts', 'content_html')) {
            Schema::table('blog_posts', function (Blueprint $table) {
                $table->longText('content_html')->nullable()->after('body');
            });
        }

        $defaults = ['Creators', 'Brands', 'Earnings', 'Guides', 'Platform'];
        foreach ($defaults as $i => $name) {
            $exists = DB::table('blog_categories')->where('name', $name)->exists();
            if ($exists) {
                continue;
            }
            DB::table('blog_categories')->insert([
                'name' => $name,
                'slug' => Str::slug($name),
                'sort_order' => $i + 1,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        if (Schema::hasTable('blog_posts')) {
            $used = DB::table('blog_posts')
                ->select('category')
                ->whereNotNull('category')
                ->where('category', '!=', '')
                ->distinct()
                ->pluck('category');
            $order = (int) DB::table('blog_categories')->max('sort_order');
            foreach ($used as $name) {
                $name = trim((string) $name);
                if ($name === '') {
                    continue;
                }
                if (DB::table('blog_categories')->where('name', $name)->exists()) {
                    continue;
                }
                $order++;
                DB::table('blog_categories')->insert([
                    'name' => $name,
                    'slug' => Str::slug($name) ?: 'category-'.$order,
                    'sort_order' => $order,
                    'is_active' => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('blog_posts') && Schema::hasColumn('blog_posts', 'content_html')) {
            Schema::table('blog_posts', function (Blueprint $table) {
                $table->dropColumn('content_html');
            });
        }
        Schema::dropIfExists('blog_categories');
    }
};
