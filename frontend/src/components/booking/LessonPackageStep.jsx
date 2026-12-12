import React from 'react';
import {
  Package,
  Clock,
  CheckCircle2,
  Sparkles,
  Layers3,
  AlertCircle,
  Calendar,
} from 'lucide-react';

export default function LessonPackageStep({
  isTestMode = false,
  services = [],
  packages = [],
  customerPackages = [],
  vortAddOnsCatalog = {},
  selectedMode = 'service', // 'service' | 'package' | 'customer_package'
  selectedServiceId = '',
  selectedPackageId = '',
  selectedCustomerPackageId = '',
  selectedDurationMinutes = 60,
  selectedAddOns = [],
  durationError = '',
  validatingDuration = false,
  onSelectService,
  onSelectPackage,
  onSelectCustomerPackage,
  onSelectDuration,
  onToggleAddOn,
  onReturnToDateTime,
}) {
  const filteredServices = services.filter((s) => Boolean(s.is_test) === Boolean(isTestMode));
  const selectedPkg = packages.find((p) => String(p.id) === String(selectedPackageId));
  const selectedCustomerPkg = customerPackages.find((cp) => String(cp.id) === String(selectedCustomerPackageId));

  const packageDurationOptions = selectedPkg?.first_lesson_duration_options || [60, 90, 120];
  const customerPkgDurationOptions = selectedCustomerPkg
    ? [60, 90, 120].filter((m) => m <= Number(selectedCustomerPkg.remaining_minutes || 0))
    : [60];

  const addOnEntries = !isTestMode ? Object.entries(vortAddOnsCatalog || {}) : [];

  return (
    <div className="bw-step4-wrap">
      {durationError && (
        <div className="bw-alert-banner" role="alert" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.55rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
            <AlertCircle size={18} />
            <span>Selected time slot cannot fit this lesson duration</span>
          </div>
          <p style={{ margin: 0 }}>{durationError}</p>
          <button
            type="button"
            className="button button-sm button-primary"
            onClick={onReturnToDateTime}
          >
            <Calendar size={14} /> Choose another date or time slot
          </button>
        </div>
      )}

      {/* Existing Customer Package Credits (shown if logged-in customer has active credits & booking lessons) */}
      {!isTestMode && customerPackages.length > 0 && (
        <div className="bw-catalog-section">
          <div className="bw-section-head" style={{ marginTop: 0 }}>
            <div className="bw-section-head-left">
              <Sparkles size={18} />
              <h3>Book Using Your Active Package Credits</h3>
            </div>
            <span className="bw-slots-count-pill">No extra payment required</span>
          </div>

          <div className="bw-options-grid">
            {customerPackages.map((cp) => {
              const isSel = selectedMode === 'customer_package' && String(selectedCustomerPackageId) === String(cp.id);
              return (
                <button
                  key={cp.id}
                  type="button"
                  className={`bw-option-card bw-option-card--credit flash-sweep ${isSel ? 'is-selected' : ''}`}
                  onClick={() => onSelectCustomerPackage(cp)}
                >
                  <div className="bw-option-card__top">
                    <strong>{cp.package_name}</strong>
                    <span className="bw-credit-pill">{cp.remaining_hours} hrs left</span>
                  </div>
                  <p className="bw-option-card__desc">
                    Total {cp.total_hours} hrs &bull; Completed {cp.completed_hours} hrs &bull; Reserved {cp.reserved_hours} hrs
                  </p>
                  <div className="bw-option-card__price-row">
                    <span className="bw-price-strong">$0.00 AUD</span>
                    <span className="bw-duration-chip">Uses Package Credits</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Services (Single, Double, Assessment, VORT Test) */}
      <div className="bw-catalog-section">
        <div className="bw-section-head" style={{ marginTop: customerPackages.length > 0 ? '1.35rem' : 0 }}>
          <div className="bw-section-head-left">
            <Clock size={18} />
            <h3>{isTestMode ? 'VORT Test Service Options' : 'Individual Driving Lessons & Assessments'}</h3>
          </div>
        </div>

        <div className="bw-options-grid">
          {filteredServices.map((svc) => {
            const isSel = selectedMode === 'service' && String(selectedServiceId) === String(svc.id);
            const dur = Number(svc.duration_minutes || 60);
            return (
              <button
                key={svc.id}
                type="button"
                className={`bw-option-card flash-sweep ${isSel ? 'is-selected' : ''}`}
                onClick={() => onSelectService(svc)}
              >
                <div className="bw-option-card__top">
                  <strong>{svc.name}</strong>
                  {isSel && <CheckCircle2 size={17} color="#1B6C31" />}
                </div>
                {svc.description && <p className="bw-option-card__desc">{svc.description}</p>}
                <div className="bw-option-card__price-row">
                  <span className="bw-price-strong">${Number(svc.price).toFixed(2)} {svc.currency || 'AUD'}</span>
                  <span className="bw-duration-chip"><Clock size={12} /> {dur} mins</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Multi-Hour Packages */}
      {!isTestMode && packages.length > 0 && (
        <div className="bw-catalog-section" style={{ marginTop: '1.5rem' }}>
          <div className="bw-section-head">
            <div className="bw-section-head-left">
              <Package size={18} />
              <h3>Multi-Hour Value Packages</h3>
            </div>
            <span className="bw-field-hint" style={{ margin: 0 }}>
              Book your first lesson now; remaining hours stay as dashboard credits
            </span>
          </div>

          <div className="bw-options-grid">
            {packages.map((pkg) => {
              const isSel = selectedMode === 'package' && String(selectedPackageId) === String(pkg.id);
              const savings = Number(pkg.savings_amount || 0);
              return (
                <button
                  key={pkg.id}
                  type="button"
                  className={`bw-option-card bw-option-card--pkg flash-sweep ${isSel ? 'is-selected' : ''}`}
                  onClick={() => onSelectPackage(pkg)}
                >
                  <div className="bw-option-card__top">
                    <strong>{pkg.name}</strong>
                    {pkg.is_featured && <span className="bw-provider-badge">Popular</span>}
                  </div>
                  <p className="bw-option-card__desc">
                    {pkg.short_description || `${pkg.lesson_hours} total training hours with flexible lesson scheduling.`}
                  </p>

                  {Array.isArray(pkg.features) && pkg.features.length > 0 && (
                    <ul className="bw-pkg-mini-features">
                      {pkg.features.slice(0, 4).map((feat, i) => (
                        <li key={i}>
                          <CheckCircle2 size={12} />{' '}
                          <span>{typeof feat === 'string' ? feat : feat?.feature_text || feat?.title || ''}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {pkg.terms && (
                    <p className="bw-pkg-terms-note">{pkg.terms}</p>
                  )}

                  <div className="bw-option-card__price-row">
                    <div>
                      <span className="bw-price-strong">${Number(pkg.current_price).toFixed(2)}</span>
                      {savings > 0 && (
                        <span className="bw-price-strike">${Number(pkg.original_price).toFixed(2)}</span>
                      )}
                    </div>
                    <span className="bw-duration-chip">
                      <Layers3 size={12} /> {pkg.lesson_hours} hrs total
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* First Scheduled Lesson Duration Selector for Multi-Hour Packages OR Package Credits */}
      {((selectedMode === 'package' && selectedPkg) || (selectedMode === 'customer_package' && selectedCustomerPkg)) && (
        <div className="bw-first-lesson-box">
          <div className="bw-first-lesson-box__head">
            <Clock size={17} />
            <div>
              <strong>
                {selectedMode === 'package'
                  ? `Select your first lesson duration (${selectedPkg.lesson_hours} hrs total in package)`
                  : `Select lesson duration (from your ${selectedCustomerPkg.remaining_hours} hrs remaining)`}
              </strong>
              <p>
                Only this first scheduled lesson is booked on your calendar today. Your remaining hours stay ready in your dashboard.
              </p>
            </div>
          </div>

          <div className="bw-duration-pills">
            {(selectedMode === 'package' ? packageDurationOptions : customerPkgDurationOptions).map((mins) => {
              const active = Number(selectedDurationMinutes) === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  className={`bw-duration-pill ${active ? 'is-selected' : ''}`}
                  onClick={() => onSelectDuration(mins)}
                >
                  {mins === 60 ? '1 Hour (60 mins)' : mins === 90 ? '1.5 Hours (90 mins)' : '2 Hours (120 mins)'}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional Add-ons (server-driven from booking.vort_add_ons config) */}
      {!isTestMode && selectedMode !== 'customer_package' && addOnEntries.length > 0 && (
        <div className="bw-addons-box">
          <h4 style={{ margin: '0 0 0.65rem 0', fontSize: '0.92rem' }}>Optional VORT Add-ons</h4>
          <div className="bw-addons-list">
            {addOnEntries.map(([key, addon]) => {
              const checked = selectedAddOns.includes(key);
              return (
                <label key={key} className={`bw-addon-row ${checked ? 'is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleAddOn(key)}
                  />
                  <div style={{ flex: 1 }}>
                    <strong>{addon.name}</strong>
                    <small>{addon.description}</small>
                  </div>
                  <span className="bw-price-strong">+${(Number(addon.price_cents || 0) / 100).toFixed(2)}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {validatingDuration && (
        <p className="bw-field-hint" style={{ marginTop: '0.75rem' }}>
          Validating full lesson duration against Google Calendar availability...
        </p>
      )}
    </div>
  );
}
