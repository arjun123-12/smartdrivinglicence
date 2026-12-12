import React from 'react';
import {
  MapPin,
  User,
  Calendar,
  Package,
  CreditCard,
  ShieldCheck,
  Sparkles,
  Edit3,
  Loader2,
} from 'lucide-react';
import { displayProviderName } from '../../utils/providerDisplay';

export default function ReviewPaymentStep({
  addressState,
  selectedInstructor,
  selectedDate,
  selectedSlot,
  selectedMode,
  selectedService,
  selectedPackage,
  selectedCustomerPackage,
  selectedDurationMinutes,
  selectedAddOns = [],
  vortAddOnsCatalog = {},
  customerDetails,
  priceQuote,
  loadingQuote = false,
  processingPayment = false,
  onJumpToStep,
  onConfirmStripe,
  onConfirmCredits,
}) {
  const isCreditMode = selectedMode === 'customer_package';
  const durationLabel = selectedDurationMinutes === 60
    ? '1 Hour (60 mins)'
    : selectedDurationMinutes === 90
      ? '1.5 Hours (90 mins)'
      : `${Math.round((selectedDurationMinutes / 60) * 10) / 10} Hours (${selectedDurationMinutes} mins)`;

  const fullName = `${customerDetails.firstName} ${customerDetails.lastName}`.trim() || customerDetails.email;

  return (
    <div className="bw-step6-wrap">
      <div className="bw-review-cards">
        <div className="bw-review-row">
          <div className="bw-review-row__content">
            <span className="bw-review-kicker"><MapPin size={13} /> Pickup / Test Address</span>
            <strong>{addressState?.formattedAddress}</strong>
            <small>{addressState?.matchedLocation?.name} &bull; SA {addressState?.matchedLocation?.postcode || addressState?.postcode}</small>
          </div>
          <button type="button" className="bw-change-link" onClick={() => onJumpToStep(1)}>
            <Edit3 size={13} /> Change
          </button>
        </div>

        <div className="bw-review-row">
          <div className="bw-review-row__content">
            <span className="bw-review-kicker"><User size={13} /> {selectedInstructor?.is_examiner ? 'VORT Examiner' : 'Driving Instructor'}</span>
            <strong>{displayProviderName(selectedInstructor)}</strong>
            <small>
              {selectedInstructor?.car_model || 'Dual-Control Vehicle'} ({String(selectedInstructor?.car_transmission || 'Auto').toUpperCase()})
            </small>
          </div>
          <button type="button" className="bw-change-link" onClick={() => onJumpToStep(2)}>
            <Edit3 size={13} /> Change
          </button>
        </div>

        <div className="bw-review-row">
          <div className="bw-review-row__content">
            <span className="bw-review-kicker"><Calendar size={13} /> Date &amp; Time (Adelaide)</span>
            <strong>
              {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </strong>
            <small>Starting at {selectedSlot?.display_time} &bull; Session Duration: {durationLabel}</small>
          </div>
          <button type="button" className="bw-change-link" onClick={() => onJumpToStep(3)}>
            <Edit3 size={13} /> Change
          </button>
        </div>

        <div className="bw-review-row">
          <div className="bw-review-row__content">
            <span className="bw-review-kicker"><Package size={13} /> Lesson / Package Selection</span>
            <strong>
              {isCreditMode
                ? `${selectedCustomerPackage?.package_name} (Existing Package Credits)`
                : selectedMode === 'package'
                  ? selectedPackage?.name
                  : selectedService?.name}
            </strong>
            <small>
              {isCreditMode
                ? `Reserves ${durationLabel} from your ${selectedCustomerPackage?.remaining_hours} hrs remaining balance`
                : selectedMode === 'package'
                  ? `${selectedPackage?.lesson_hours} total hours included; first lesson: ${durationLabel}`
                  : `Session duration: ${durationLabel}`}
            </small>
            {selectedAddOns.length > 0 && (
              <small style={{ color: '#1B6C31', fontWeight: 600 }}>
                Add-ons: {selectedAddOns.map((k) => vortAddOnsCatalog[k]?.name || k).join(', ')}
              </small>
            )}
          </div>
          <button type="button" className="bw-change-link" onClick={() => onJumpToStep(4)}>
            <Edit3 size={13} /> Change
          </button>
        </div>

        <div className="bw-review-row">
          <div className="bw-review-row__content">
            <span className="bw-review-kicker"><User size={13} /> Customer Details</span>
            <strong>{fullName}</strong>
            <small>{customerDetails.email} &bull; {customerDetails.phone}</small>
          </div>
          <button type="button" className="bw-change-link" onClick={() => onJumpToStep(5)}>
            <Edit3 size={13} /> Change
          </button>
        </div>
      </div>

      {/* Authoritative Server Pricing Box */}
      <div className="bw-price-summary-box">
        <h3 style={{ margin: '0 0 0.75rem 0', fontSize: '1rem' }}>Payment Summary</h3>

        {loadingQuote ? (
          <div className="skeleton-shimmer" style={{ height: '72px', borderRadius: '10px' }} />
        ) : (
          <>
            <div className="bw-price-line">
              <span>Subtotal</span>
              <strong>${Number(priceQuote?.subtotal ?? 0).toFixed(2)} AUD</strong>
            </div>
            {Number(priceQuote?.discount_amount || 0) > 0 && (
              <div className="bw-price-line is-discount">
                <span>Package Discount</span>
                <strong>-${Number(priceQuote.discount_amount).toFixed(2)} AUD</strong>
              </div>
            )}
            {isCreditMode && (
              <div className="bw-price-line is-discount">
                <span>Package Credits Applied</span>
                <strong>-{durationLabel}</strong>
              </div>
            )}
            <div className="bw-price-total-line">
              <span>Total Payable Today</span>
              <strong>${Number(priceQuote?.total_amount ?? 0).toFixed(2)} AUD</strong>
            </div>
          </>
        )}
      </div>

      <div className="bw-security-note">
        <ShieldCheck size={17} />
        <span>
          {isCreditMode
            ? 'Instant calendar confirmation & credit reservation protected by server-side transaction locking.'
            : 'Secured by 256-bit Stripe Checkout. Your time slot is held while you complete card payment and verified server-side via webhook.'}
        </span>
      </div>

      <div className="bw-pay-action-row">
        {isCreditMode ? (
          <button
            type="button"
            className="button button-primary button-lg button-full flash-sweep"
            disabled={processingPayment || loadingQuote}
            onClick={onConfirmCredits}
          >
            {processingPayment ? (
              <><Loader2 size={18} className="bw-spin" /> Confirming Booking...</>
            ) : (
              <><Sparkles size={18} /> Confirm Lesson Using Package Credits</>
            )}
          </button>
        ) : (
          <button
            type="button"
            className="button button-primary button-lg button-full flash-sweep"
            disabled={processingPayment || loadingQuote}
            onClick={onConfirmStripe}
          >
            {processingPayment ? (
              <><Loader2 size={18} className="bw-spin" /> Redirecting to Secure Stripe Checkout...</>
            ) : (
              <><CreditCard size={18} /> Pay ${Number(priceQuote?.total_amount ?? 0).toFixed(2)} AUD Securely with Stripe</>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
