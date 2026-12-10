<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Extend instructors, bookings, and create calendar conflicts table
     * without disturbing existing columns or production data.
     */
    public function up(): void
    {
        Schema::table('instructors', function (Blueprint $table) {
            if (!Schema::hasColumn('instructors', 'google_account_email')) {
                $table->string('google_account_email', 255)->nullable()->after('email');
            }
            if (!Schema::hasColumn('instructors', 'google_access_token')) {
                $table->text('google_access_token')->nullable();
            }
            if (!Schema::hasColumn('instructors', 'google_calendar_refresh_token')) {
                $table->text('google_calendar_refresh_token')->nullable();
            }
            if (!Schema::hasColumn('instructors', 'google_token_expires_at')) {
                $table->timestamp('google_token_expires_at')->nullable();
            }
            if (!Schema::hasColumn('instructors', 'google_booking_calendar_id')) {
                $table->string('google_booking_calendar_id', 255)->nullable();
            }
            if (!Schema::hasColumn('instructors', 'google_booking_calendar_name')) {
                $table->string('google_booking_calendar_name', 255)->nullable();
            }
            if (!Schema::hasColumn('instructors', 'google_selected_calendars')) {
                $table->json('google_selected_calendars')->nullable();
            }
            if (!Schema::hasColumn('instructors', 'google_calendar_list_cache')) {
                $table->json('google_calendar_list_cache')->nullable();
            }
            if (!Schema::hasColumn('instructors', 'google_connection_status')) {
                $table->string('google_connection_status', 32)->default('disconnected')->index();
            }
            if (!Schema::hasColumn('instructors', 'google_last_synced_at')) {
                $table->timestamp('google_last_synced_at')->nullable();
            }
            if (!Schema::hasColumn('instructors', 'google_sync_error')) {
                $table->text('google_sync_error')->nullable();
            }
            if (!Schema::hasColumn('instructors', 'google_channel_id')) {
                $table->string('google_channel_id', 120)->nullable();
            }
            if (!Schema::hasColumn('instructors', 'google_channel_resource_id')) {
                $table->string('google_channel_resource_id', 120)->nullable();
            }
            if (!Schema::hasColumn('instructors', 'google_channel_expires_at')) {
                $table->timestamp('google_channel_expires_at')->nullable();
            }
            if (!Schema::hasColumn('instructors', 'travel_buffer_minutes')) {
                $table->unsignedSmallInteger('travel_buffer_minutes')->default(15);
            }
            if (!Schema::hasColumn('instructors', 'min_booking_notice_hours')) {
                $table->unsignedSmallInteger('min_booking_notice_hours')->nullable();
            }
        });

        // Mark any previously connected instructors accurately without resetting data
        DB::table('instructors')
            ->whereNotNull('google_calendar_refresh_token')
            ->where('google_calendar_refresh_token', '!=', '')
            ->where('google_connection_status', 'disconnected')
            ->update(['google_connection_status' => 'connected']);

        Schema::table('bookings', function (Blueprint $table) {
            if (!Schema::hasColumn('bookings', 'google_event_id')) {
                $table->string('google_event_id', 255)->nullable()->index();
            }
            if (!Schema::hasColumn('bookings', 'google_calendar_id')) {
                $table->string('google_calendar_id', 255)->nullable();
            }
            if (!Schema::hasColumn('bookings', 'google_sync_status')) {
                $table->string('google_sync_status', 32)->default('not_required')->index();
            }
            if (!Schema::hasColumn('bookings', 'google_synced_at')) {
                $table->timestamp('google_synced_at')->nullable();
            }
            if (!Schema::hasColumn('bookings', 'google_sync_error')) {
                $table->text('google_sync_error')->nullable();
            }
            if (!Schema::hasColumn('bookings', 'google_sync_attempts')) {
                $table->unsignedSmallInteger('google_sync_attempts')->default(0);
            }
        });

        if (!Schema::hasTable('google_calendar_conflicts')) {
            Schema::create('google_calendar_conflicts', function (Blueprint $table) {
                $table->id();
                $table->foreignId('instructor_id')->constrained('instructors')->cascadeOnDelete();
                $table->foreignId('booking_id')->nullable()->constrained('bookings')->nullOnDelete();
                $table->string('conflict_type', 64)->index();
                $table->string('severity', 24)->default('warning');
                $table->string('title', 255);
                $table->text('details')->nullable();
                $table->timestamp('event_start')->nullable();
                $table->timestamp('event_end')->nullable();
                $table->string('google_event_id', 255)->nullable();
                $table->string('status', 24)->default('open')->index();
                $table->timestamp('detected_at')->nullable();
                $table->timestamp('resolved_at')->nullable();
                $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
                $table->text('resolution_note')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('google_calendar_conflicts');

        Schema::table('bookings', function (Blueprint $table) {
            $cols = [
                'google_event_id',
                'google_calendar_id',
                'google_sync_status',
                'google_synced_at',
                'google_sync_error',
                'google_sync_attempts',
            ];
            foreach ($cols as $col) {
                if (Schema::hasColumn('bookings', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::table('instructors', function (Blueprint $table) {
            $cols = [
                'google_account_email',
                'google_access_token',
                'google_token_expires_at',
                'google_booking_calendar_id',
                'google_booking_calendar_name',
                'google_selected_calendars',
                'google_calendar_list_cache',
                'google_connection_status',
                'google_last_synced_at',
                'google_sync_error',
                'google_channel_id',
                'google_channel_resource_id',
                'google_channel_expires_at',
                'travel_buffer_minutes',
                'min_booking_notice_hours',
            ];
            foreach ($cols as $col) {
                if (Schema::hasColumn('instructors', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
