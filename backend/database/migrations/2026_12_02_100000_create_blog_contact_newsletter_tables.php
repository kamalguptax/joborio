<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('blog_posts')) {
            Schema::create('blog_posts', function (Blueprint $table) {
                $table->id();
                $table->string('slug', 190)->unique();
                $table->string('title');
                $table->string('excerpt', 500);
                $table->string('category', 40)->default('Platform');
                $table->date('published_on');
                $table->string('author_name', 120)->default('Upclift Editorial');
                $table->string('author_role', 120)->default('Product & community team');
                $table->string('image', 500)->nullable();
                $table->json('tags')->nullable();
                $table->json('body');
                $table->boolean('featured')->default(false);
                $table->boolean('is_published')->default(true);
                $table->timestamps();

                $table->index(['is_published', 'published_on']);
                $table->index('category');
            });
        }

        if (! Schema::hasTable('newsletter_subscribers')) {
            Schema::create('newsletter_subscribers', function (Blueprint $table) {
                $table->id();
                $table->string('email', 190)->unique();
                $table->string('source', 40)->default('website');
                $table->string('page_url', 500)->nullable();
                $table->string('ip_address', 64)->nullable();
                $table->string('user_agent', 255)->nullable();
                $table->timestamp('unsubscribed_at')->nullable();
                $table->timestamps();

                $table->index('created_at');
            });
        }

        if (! Schema::hasTable('contact_submissions')) {
            Schema::create('contact_submissions', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
                $table->string('name', 120);
                $table->string('email', 190);
                $table->string('phone', 40)->nullable();
                $table->string('user_type', 40);
                $table->string('subject', 80);
                $table->text('message');
                $table->string('attachment_path', 500)->nullable();
                $table->string('attachment_name', 255)->nullable();
                $table->string('page_url', 500)->nullable();
                $table->string('ip_address', 64)->nullable();
                $table->string('user_agent', 255)->nullable();
                $table->string('status', 24)->default('new');
                $table->timestamps();

                $table->index(['status', 'created_at']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('contact_submissions');
        Schema::dropIfExists('newsletter_subscribers');
        Schema::dropIfExists('blog_posts');
    }
};
