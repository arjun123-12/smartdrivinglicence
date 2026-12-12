<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('customer_packages')) {
            Schema::create('customer_packages', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('customer_id')->index();
                $table->unsignedBigInteger('package_id')->index();
                $table->unsignedBigInteger('booking_id')->nullable()->index();
                $table->unsignedBigInteger('payment_id')->nullable()->index();
                $table->string('package_name', 255);
                $table->unsignedInteger('purchased_minutes');
                $table->unsignedInteger('reserved_minutes')->default(0);
                $table->unsignedInteger('consumed_minutes')->default(0);
                $table->unsignedInteger('released_minutes')->default(0);
                $table->unsignedSmallInteger('default_lesson_minutes')->default(60);
                $table->boolean('includes_vort')->default(false);
                $table->string('status', 32)->default('pending_payment')->index();
                $table->timestamp('purchased_at')->nullable();
                $table->timestamp('expires_at')->nullable()->index();
                $table->text('notes')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('package_credit_transactions')) {
            Schema::create('package_credit_transactions', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('customer_package_id')->index();
                $table->unsignedBigInteger('booking_id')->nullable()->index();
                $table->unsignedBigInteger('actor_user_id')->nullable()->index();
                $table->string('type', 40)->index();
                $table->integer('minutes_delta')->default(0);
                $table->integer('reserved_delta')->default(0);
                $table->integer('consumed_delta')->default(0);
                $table->integer('released_delta')->default(0);
                $table->unsignedInteger('balance_after_minutes');
                $table->unsignedInteger('reserved_after_minutes');
                $table->unsignedInteger('consumed_after_minutes');
                $table->string('idempotency_key', 140)->nullable()->unique();
                $table->string('reason', 500)->nullable();
                $table->json('metadata')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('package_credit_transactions');
        Schema::dropIfExists('customer_packages');
    }
};
