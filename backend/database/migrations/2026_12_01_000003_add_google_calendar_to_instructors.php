<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('instructors', fn (Blueprint $table) => $table->text('google_calendar_refresh_token')->nullable());
    }

    public function down(): void
    {
        Schema::table('instructors', fn (Blueprint $table) => $table->dropColumn('google_calendar_refresh_token'));
    }
};
