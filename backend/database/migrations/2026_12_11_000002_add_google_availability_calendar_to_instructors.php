<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('instructors', function (Blueprint $table) {
            if (!Schema::hasColumn('instructors', 'google_availability_mode')) {
                $table->string('google_availability_mode', 32)->default('weekly_hours')->after('google_connection_status');
            }
            if (!Schema::hasColumn('instructors', 'google_availability_calendar_id')) {
                $table->string('google_availability_calendar_id', 255)->nullable()->after('google_availability_mode');
            }
            if (!Schema::hasColumn('instructors', 'google_availability_calendar_name')) {
                $table->string('google_availability_calendar_name', 255)->nullable()->after('google_availability_calendar_id');
            }
            if (!Schema::hasColumn('instructors', 'google_busy_cache')) {
                $table->json('google_busy_cache')->nullable()->after('google_calendar_list_cache');
            }
            if (!Schema::hasColumn('instructors', 'google_availability_cache')) {
                $table->json('google_availability_cache')->nullable()->after('google_busy_cache');
            }
        });
    }

    public function down(): void
    {
        Schema::table('instructors', function (Blueprint $table) {
            $cols = [
                'google_availability_mode',
                'google_availability_calendar_id',
                'google_availability_calendar_name',
                'google_busy_cache',
                'google_availability_cache',
            ];
            foreach ($cols as $col) {
                if (Schema::hasColumn('instructors', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
