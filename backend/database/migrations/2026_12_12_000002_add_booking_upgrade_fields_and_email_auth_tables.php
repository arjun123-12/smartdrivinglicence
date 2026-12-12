<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('bookings')) {
            Schema::table('bookings', function (Blueprint $table) {
                if (!Schema::hasColumn('bookings', 'customer_package_id')) {
                    $table->unsignedBigInteger('customer_package_id')->nullable()->after('package_id')->index();
                }
                if (!Schema::hasColumn('bookings', 'lesson_duration_minutes')) {
                    $table->unsignedSmallInteger('lesson_duration_minutes')->nullable()->after('end_time');
                }
                if (!Schema::hasColumn('bookings', 'package_credits_used_minutes')) {
                    $table->unsignedSmallInteger('package_credits_used_minutes')->default(0)->after('lesson_duration_minutes');
                }
                if (!Schema::hasColumn('bookings', 'booking_payment_type')) {
                    $table->string('booking_payment_type', 32)->default('stripe')->after('payment_status')->index();
                }
                if (!Schema::hasColumn('bookings', 'pickup_suburb')) {
                    $table->string('pickup_suburb', 120)->nullable()->after('pickup_address');
                }
                if (!Schema::hasColumn('bookings', 'pickup_postcode')) {
                    $table->string('pickup_postcode', 16)->nullable()->after('pickup_suburb');
                }
                if (!Schema::hasColumn('bookings', 'pickup_latitude')) {
                    $table->decimal('pickup_latitude', 10, 7)->nullable()->after('pickup_postcode');
                }
                if (!Schema::hasColumn('bookings', 'pickup_longitude')) {
                    $table->decimal('pickup_longitude', 10, 7)->nullable()->after('pickup_latitude');
                }
                if (!Schema::hasColumn('bookings', 'was_newly_registered')) {
                    $table->boolean('was_newly_registered')->default(false)->after('notes');
                }
            });
        }

        if (!Schema::hasTable('customer_setup_tokens')) {
            Schema::create('customer_setup_tokens', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('user_id')->index();
                $table->string('token_hash', 64)->unique();
                $table->string('purpose', 32)->default('account_setup')->index();
                $table->timestamp('expires_at')->index();
                $table->timestamp('used_at')->nullable();
                $table->string('created_ip', 45)->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('email_logs')) {
            Schema::create('email_logs', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('booking_id')->nullable()->index();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->string('recipient_email', 255)->index();
                $table->string('recipient_role', 32)->default('customer');
                $table->string('template_key', 64)->index();
                $table->string('idempotency_key', 140)->unique();
                $table->string('subject', 255);
                $table->string('status', 32)->default('pending')->index();
                $table->unsignedSmallInteger('attempts')->default(0);
                $table->text('error_message')->nullable();
                $table->timestamp('sent_at')->nullable();
                $table->json('payload')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('email_logs');
        Schema::dropIfExists('customer_setup_tokens');

        if (Schema::hasTable('bookings')) {
            $cols = [
                'was_newly_registered',
                'pickup_longitude',
                'pickup_latitude',
                'pickup_postcode',
                'pickup_suburb',
                'booking_payment_type',
                'package_credits_used_minutes',
                'lesson_duration_minutes',
                'customer_package_id',
            ];
            $existing = array_values(array_filter($cols, fn ($c) => Schema::hasColumn('bookings', $c)));
            if (count($existing) > 0) {
                Schema::table('bookings', function (Blueprint $table) use ($existing) {
                    $table->dropColumn($existing);
                });
            }
        }
    }
};
