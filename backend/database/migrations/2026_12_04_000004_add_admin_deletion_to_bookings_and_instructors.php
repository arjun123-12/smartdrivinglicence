<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const TABLES = ['bookings', 'instructors', 'users', 'payments', 'locations', 'service_types', 'lesson_packages', 'faqs', 'testimonials'];

    public function up(): void
    {
        foreach (self::TABLES as $name) {
            if (!Schema::hasColumn($name, 'admin_deleted_at')) {
                Schema::table($name, function (Blueprint $table) {
                    $table->timestamp('admin_deleted_at')->nullable()->index();
                });
            }
        }
    }

    public function down(): void
    {
        foreach (self::TABLES as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->dropIndex(['admin_deleted_at']);
                $table->dropColumn('admin_deleted_at');
            });
        }
    }
};
