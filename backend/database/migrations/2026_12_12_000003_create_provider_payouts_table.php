<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('provider_payouts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('instructor_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->decimal('amount', 10, 2);
            $table->date('paid_on');
            $table->string('reference', 100)->unique();
            $table->timestamps();
            $table->index(['instructor_id', 'paid_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('provider_payouts');
    }
};
