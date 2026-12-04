<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('locations')) {
            return;
        }

        Schema::table('locations', function (Blueprint $table) {
            $table->string('city')->nullable();
            $table->string('street_address')->nullable();
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('locations')) {
            return;
        }

        Schema::table('locations', function (Blueprint $table) {
            $table->dropColumn(['city', 'street_address']);
        });
    }
};
