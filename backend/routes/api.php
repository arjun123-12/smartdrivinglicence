<?php

use App\Http\Controllers\Api\V1\Admin\AdminAvailabilityController;
use App\Http\Controllers\Api\V1\Admin\AdminBookingController;
use App\Http\Controllers\Api\V1\Admin\AdminCustomerController;
use App\Http\Controllers\Api\V1\Admin\AdminDashboardController;
use App\Http\Controllers\Api\V1\Admin\AdminEnquiryController;
use App\Http\Controllers\Api\V1\Admin\AdminFaqController;
use App\Http\Controllers\Api\V1\Admin\AdminGoogleCalendarController;
use App\Http\Controllers\Api\V1\Admin\AdminInstructorController;
use App\Http\Controllers\Api\V1\Admin\AdminLocationController;
use App\Http\Controllers\Api\V1\Admin\AdminPackageController;
use App\Http\Controllers\Api\V1\Admin\AdminPaymentController;
use App\Http\Controllers\Api\V1\Admin\AdminServiceController;
use App\Http\Controllers\Api\V1\Admin\AdminSettingController;
use App\Http\Controllers\Api\V1\Admin\AdminTestimonialController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\AvailabilityController;
use App\Http\Controllers\Api\V1\BookingController;
use App\Http\Controllers\Api\V1\CustomerDashboardController;
use App\Http\Controllers\Api\V1\GoogleCalendarController;
use App\Http\Controllers\Api\V1\InstructorAuthController;
use App\Http\Controllers\Api\V1\InstructorController;
use App\Http\Controllers\Api\V1\LocationController;
use App\Http\Controllers\Api\V1\PackageController;
use App\Http\Controllers\Api\V1\PassedWallController;
use App\Http\Controllers\Api\V1\PaymentController;
use App\Http\Controllers\Api\V1\ProviderPortalController;
use App\Http\Controllers\Api\V1\PublicDataController;
use App\Http\Controllers\Api\V1\ServiceTypeController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // Public authentication & customer password setup / booking OTP verification
    Route::post('/auth/login', [AuthController::class, 'login']);
    Route::post('/auth/register', [AuthController::class, 'register']);
    Route::post('/auth/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
    Route::get('/auth/password-setup/verify', [AuthController::class, 'verifyPasswordSetup']);
    Route::post('/auth/password-setup', [AuthController::class, 'completePasswordSetup'])->middleware('throttle:10,1');

    Route::post('/booking-auth/check-email', [AuthController::class, 'checkBookingEmail'])->middleware('throttle:20,1');
    Route::post('/booking-auth/send-otp', [AuthController::class, 'sendBookingVerificationOtp'])->middleware('throttle:5,1');
    Route::post('/booking-auth/verify-otp', [AuthController::class, 'verifyBookingVerificationOtp'])->middleware('throttle:10,1');

    // Instructor & Examiner Signup & Email OTP Login
    Route::post('/instructors/signup', [InstructorAuthController::class, 'signup']);
    Route::post('/instructors/verify-phone', [InstructorAuthController::class, 'verifyPhone']);
    Route::post('/instructors/resend-otp', [InstructorAuthController::class, 'resendOtp'])->middleware('throttle:5,1');
    Route::post('/auth/instructor/send-otp', [InstructorAuthController::class, 'sendLoginOtp'])->middleware('throttle:5,1');
    Route::post('/auth/instructor/verify-otp', [InstructorAuthController::class, 'verifyLoginOtp']);

    // Public catalog & lookup
    Route::get('/services', [ServiceTypeController::class, 'index']);
    Route::get('/services/{idOrSlug}', [ServiceTypeController::class, 'show']);

    Route::get('/locations', [LocationController::class, 'index']);
    Route::get('/locations/search', [LocationController::class, 'search']);

    Route::get('/instructors', [InstructorController::class, 'index']);
    Route::get('/instructors/{id}', [InstructorController::class, 'show']);

    Route::get('/passed-wall', [PassedWallController::class, 'show']);
    Route::get('/catalog/booking-options', [PackageController::class, 'bookingOptions']);
    Route::get('/packages', [PackageController::class, 'index']);
    Route::get('/packages/{idOrSlug}', [PackageController::class, 'show']);
    Route::post('/packages/quiz-recommendation', [PackageController::class, 'quizRecommendation']);

    Route::get('/availability/search', [AvailabilityController::class, 'searchSlots']);
    Route::get('/availability/dates', [AvailabilityController::class, 'availableDates']);
    Route::post('/availability/validate-duration', [AvailabilityController::class, 'validateDuration']);

    // Booking workflow & payments
    Route::post('/bookings/calculate-price', [BookingController::class, 'calculatePrice']);
    Route::post('/bookings', [BookingController::class, 'store']);
    Route::get('/bookings/{reference}', [BookingController::class, 'show']);
    Route::get('/bookings/{reference}/payment-status', [PaymentController::class, 'getBookingPaymentStatus']);

    // Stripe Sandbox Checkout & Webhook
    Route::post('/payments/stripe/checkout-session', [PaymentController::class, 'createStripeCheckoutSession']);
    Route::post('/payments/stripe/resume', [PaymentController::class, 'resumeStripeCheckoutSession']);
    Route::post('/payments/stripe/cancel', [PaymentController::class, 'cancelStripeCheckoutSession']);
    Route::post('/webhooks/stripe', [PaymentController::class, 'stripeWebhook']);

    // Google Calendar OAuth2 callback (public browser redirect identified by expiring single-use state)
    Route::get('/google-calendar/callback', [GoogleCalendarController::class, 'callback']);

    // Legacy simulation endpoints
    Route::post('/payments/process', [PaymentController::class, 'processPayment']);
    Route::post('/payments/webhook', [PaymentController::class, 'webhook']);

    // Public CMS & enquiries & site status
    Route::get('/site/status', [PublicDataController::class, 'siteStatus']);
    Route::get('/faqs', [PublicDataController::class, 'faqs']);
    Route::get('/testimonials', [PublicDataController::class, 'testimonials']);
    Route::post('/contact', [PublicDataController::class, 'submitEnquiry']);
    Route::get('/settings/public', [PublicDataController::class, 'businessSettings']);

    // Authenticated user / customer / instructor routes
    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::put('/auth/profile', [AuthController::class, 'updateProfile']);
        Route::put('/auth/password', [AuthController::class, 'changePassword']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);

        // Google Calendar & Instructor Availability endpoints
        Route::post('/google-calendar/connect', [GoogleCalendarController::class, 'connect'])->middleware('throttle:10,1');
        Route::get('/google-calendar/status', [GoogleCalendarController::class, 'status']);
        Route::get('/google-calendar/calendars', [GoogleCalendarController::class, 'calendars']);
        Route::put('/google-calendar/settings', [GoogleCalendarController::class, 'updateSettings']);
        Route::post('/google-calendar/sync', [GoogleCalendarController::class, 'sync'])->middleware('throttle:10,1');
        Route::post('/google-calendar/disconnect', [GoogleCalendarController::class, 'disconnect']);
        Route::post('/google-calendar/exceptions', [GoogleCalendarController::class, 'storeException']);
        Route::delete('/google-calendar/exceptions/{id}', [GoogleCalendarController::class, 'destroyException']);
        Route::post('/google-calendar/conflicts/{conflictId}/resolve', [GoogleCalendarController::class, 'resolveConflict']);

        // Backward-compatible instructor calendar aliases
        Route::get('/instructors/me/calendar', [GoogleCalendarController::class, 'status']);
        Route::post('/instructors/me/calendar/connect', [GoogleCalendarController::class, 'connect'])->middleware('throttle:10,1');
        Route::post('/instructors/me/calendar/complete', [GoogleCalendarController::class, 'complete'])->middleware('throttle:10,1');
        Route::delete('/instructors/me/calendar', [GoogleCalendarController::class, 'disconnect']);
        Route::get('/instructors/me/application', [InstructorAuthController::class, 'getApplicationStatus']);
        Route::get('/instructors/me/bookings', [ProviderPortalController::class, 'bookings']);
        Route::get('/instructors/me/students', [ProviderPortalController::class, 'students']);
        Route::get('/instructors/me/overview', [ProviderPortalController::class, 'overview']);
        Route::get('/instructors/me/payouts', [ProviderPortalController::class, 'payouts']);
        Route::post('/instructors/me/resubmit', [InstructorAuthController::class, 'resubmitApplication']);
        Route::get('/instructors/{id}/documents/{type}', [InstructorAuthController::class, 'viewDocument']);

        Route::get('/customer/dashboard', [CustomerDashboardController::class, 'index']);
        Route::get('/customer/bookings', [BookingController::class, 'customerBookings']);
        Route::post('/customer/bookings/{id}/cancel', [BookingController::class, 'cancel']);
        Route::post('/bookings/package-credit-checkout', [BookingController::class, 'bookWithPackageCredits']);
    });

    // Admin protected routes
    Route::middleware(['auth:sanctum', 'admin'])->prefix('admin')->group(function () {
        Route::get('/dashboard', [AdminDashboardController::class, 'stats']);

        Route::get('/bookings', [AdminBookingController::class, 'index']);
        Route::post('/bookings/bulk-delete', [AdminBookingController::class, 'destroySelected']);
        Route::get('/bookings/{id}', [AdminBookingController::class, 'show']);
        Route::put('/bookings/{id}/status', [AdminBookingController::class, 'updateStatus']);
        Route::put('/bookings/{id}/location', [AdminBookingController::class, 'updateLocation']);
        Route::post('/bookings/{id}/reschedule', [AdminBookingController::class, 'reschedule']);

        Route::get('/instructors', [AdminInstructorController::class, 'index']);
        Route::post('/instructors', [AdminInstructorController::class, 'store']);
        Route::delete('/instructors/{id}/documents/{type}', [AdminInstructorController::class, 'destroyDocument']);
        Route::get('/instructors/{id}/review', [AdminInstructorController::class, 'reviewApplication']);
        Route::post('/instructors/{id}/approve', [AdminInstructorController::class, 'approveApplication']);
        Route::post('/instructors/{id}/request-changes', [AdminInstructorController::class, 'requestChanges']);
        Route::put('/instructors/{id}', [AdminInstructorController::class, 'update']);
        Route::delete('/instructors/{id}', [AdminInstructorController::class, 'destroy']);
        Route::patch('/instructors/{id}/toggle', [AdminInstructorController::class, 'toggleStatus']);

        Route::get('/passed-wall', [PassedWallController::class, 'edit']);
        Route::post('/passed-wall', [PassedWallController::class, 'update']);
        Route::get('/packages', [AdminPackageController::class, 'index']);
        Route::post('/packages', [AdminPackageController::class, 'store']);
        Route::put('/packages/{id}', [AdminPackageController::class, 'update']);
        Route::delete('/packages/{id}', [AdminPackageController::class, 'destroy']);

        Route::get('/customers', [AdminCustomerController::class, 'index']);
        Route::get('/customers/{id}', [AdminCustomerController::class, 'show']);
        Route::post('/customer-packages/{customerPackageId}/adjust', [AdminCustomerController::class, 'adjustPackageCredits']);
        Route::patch('/customers/{id}/toggle', [AdminCustomerController::class, 'toggleStatus']);
        Route::delete('/customers/{id}', [AdminCustomerController::class, 'destroy']);

        Route::get('/emails', [AdminCustomerController::class, 'emailLogs']);
        Route::post('/emails/{emailLogId}/retry', [AdminCustomerController::class, 'retryEmail']);

        Route::get('/services', [AdminServiceController::class, 'index']);
        Route::post('/services', [AdminServiceController::class, 'store']);
        Route::put('/services/{id}', [AdminServiceController::class, 'update']);
        Route::delete('/services/{id}', [AdminServiceController::class, 'destroy']);

        Route::get('/locations', [AdminLocationController::class, 'index']);
        Route::post('/locations', [AdminLocationController::class, 'store']);
        Route::post('/locations/seed', [AdminLocationController::class, 'seedDefaultLocations']);
        Route::put('/locations/{id}', [AdminLocationController::class, 'update']);
        Route::patch('/locations/{id}/status', [AdminLocationController::class, 'updateStatus']);
        Route::delete('/locations/{id}', [AdminLocationController::class, 'destroy']);

        Route::get('/availability', [AdminAvailabilityController::class, 'index']);
        Route::post('/availability/schedule', [AdminAvailabilityController::class, 'updateSchedule']);
        Route::post('/availability/seed-default', [AdminAvailabilityController::class, 'seedDefaultSchedule']);
        Route::post('/availability/assign-locations', [AdminAvailabilityController::class, 'assignLocations']);
        Route::post('/availability/exceptions', [AdminAvailabilityController::class, 'storeException']);
        Route::delete('/availability/exceptions/{id}', [AdminAvailabilityController::class, 'destroyException']);

        Route::get('/google-calendar/overview', [AdminGoogleCalendarController::class, 'overview']);
        Route::post('/google-calendar/{instructorId}/sync', [AdminGoogleCalendarController::class, 'syncProvider']);
        Route::post('/google-calendar/conflicts/{conflictId}/resolve', [AdminGoogleCalendarController::class, 'resolveConflict']);
        Route::post('/google-calendar/bookings/{bookingId}/retry-sync', [AdminGoogleCalendarController::class, 'retryBookingSync']);

        Route::get('/payments', [AdminPaymentController::class, 'index']);
        Route::post('/provider-payouts', [ProviderPortalController::class, 'recordPayout']);
        Route::delete('/payments/{id}', [AdminPaymentController::class, 'destroy']);
        Route::post('/payments/{id}/refund', [AdminPaymentController::class, 'refund']);

        Route::get('/faqs', [AdminFaqController::class, 'index']);
        Route::post('/faqs', [AdminFaqController::class, 'store']);
        Route::put('/faqs/{id}', [AdminFaqController::class, 'update']);
        Route::delete('/faqs/{id}', [AdminFaqController::class, 'destroy']);

        Route::get('/testimonials', [AdminTestimonialController::class, 'index']);
        Route::post('/testimonials', [AdminTestimonialController::class, 'store']);
        Route::patch('/testimonials/{id}/toggle', [AdminTestimonialController::class, 'toggleApproval']);
        Route::delete('/testimonials/{id}', [AdminTestimonialController::class, 'destroy']);

        Route::get('/enquiries', [AdminEnquiryController::class, 'index']);
        Route::put('/enquiries/{id}/status', [AdminEnquiryController::class, 'updateStatus']);

        Route::get('/settings', [AdminSettingController::class, 'index']);
        Route::post('/settings', [AdminSettingController::class, 'update']);
    });
});
