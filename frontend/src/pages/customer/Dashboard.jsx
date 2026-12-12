import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Package,
  Clock,
  Calendar,
  History,
  Receipt,
  User,
  ArrowRight,
  CheckCircle2,
  Car,
  MapPin,
  Lock,
  AlertCircle,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import bookingService from '../../services/bookingService';
import authService from '../../services/authService';
import AddressAutocomplete from '../../components/common/AddressAutocomplete';

export default function CustomerDashboard() {
  const { user, updateUser } = useAuth();
  const [searchParams] = useSearchParams();
  const requestedSection = searchParams.get('section');
  const section = ['packages', 'progress', 'payments'].includes(requestedSection) ? requestedSection : 'overview';
  const isOverview = section === 'overview';
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Cancel modal state
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Receipt modal state
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  // Profile & password state
  const [profileForm, setProfileForm] = useState({
    name: '',
    phone: '',
    address: '',
    suburb: '',
    postcode: '',
    licence_number: '',
    licence_type: 'learner',
  });
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwdForm, setPwdForm] = useState({
    current_password: '',
    password: '',
    password_confirmation: '',
  });
  const [pwdMsg, setPwdMsg] = useState({ type: '', text: '' });
  const [savingPwd, setSavingPwd] = useState(false);
  const [resetEmailSent, setResetEmailSent] = useState(false);

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await bookingService.getCustomerDashboard();
      setDashboard(data);
      const cust = data?.customer;
      if (cust) {
        setProfileForm({
          name: cust.name || '',
          phone: cust.phone || '',
          address: cust.profile?.address || '',
          suburb: cust.profile?.suburb || '',
          postcode: cust.profile?.postcode || '',
          licence_number: cust.profile?.licence_number || '',
          licence_type: cust.profile?.licence_type || 'learner',
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load dashboard data right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const firstName =
    dashboard?.customer?.first_name ||
    String(user?.name || '').trim().split(/\s+/)[0] ||
    'Driver';

  const packages = dashboard?.packages || [];
  const stats = dashboard?.hour_stats || {};
  const upcoming = dashboard?.upcoming_lessons || [];
  const history = dashboard?.booking_history || [];
  const payments = dashboard?.payments || [];

  const handleCancelBooking = async (e) => {
    e.preventDefault();
    if (!cancelTarget || !cancelReason.trim()) return;
    setCancelling(true);
    try {
      const res = await bookingService.cancelBooking(cancelTarget.id, cancelReason.trim());
      setCancelTarget(null);
      setCancelReason('');
      await loadDashboard();
      if (res?.message) {
        setProfileMsg({ type: 'success', text: res.message });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to cancel booking.');
    } finally {
      setCancelling(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg({ type: '', text: '' });
    try {
      const res = await authService.updateProfile(profileForm);
      if (res?.user) updateUser(res.user);
      setProfileMsg({ type: 'success', text: 'Profile updated successfully.' });
      await loadDashboard();
    } catch (err) {
      setProfileMsg({ type: 'error', text: err.response?.data?.message || 'Failed updating profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSavingPwd(true);
    setPwdMsg({ type: '', text: '' });
    try {
      await authService.changePassword(pwdForm);
      setPwdForm({ current_password: '', password: '', password_confirmation: '' });
      setPwdMsg({ type: 'success', text: 'Your password has been updated.' });
    } catch (err) {
      setPwdMsg({
        type: 'error',
        text: err.response?.data?.message || err.response?.data?.errors?.current_password?.[0] || 'Could not update password.',
      });
    } finally {
      setSavingPwd(false);
    }
  };

  const handleSendPasswordResetLink = async () => {
    const email = dashboard?.customer?.email || user?.email;
    if (!email) return;
    try {
      await authService.forgotPassword(email);
      setResetEmailSent(true);
    } catch {
      setPwdMsg({ type: 'error', text: 'Unable to send reset link right now.' });
    }
  };

  return (
    <div className="sd-cust-dash">
      {/* Personalized Welcome Header */}
      {isOverview && <div className="sd-dash-hero">
        <div>
          <span className="sd-dash-eyebrow">A1 SMART DRIVING CUSTOMER HUB</span>
          <h1>Welcome back, {firstName}!</h1>
          <p>
            Track your active lesson packages, book your next lesson with remaining credits, review upcoming appointments, and download receipts.
          </p>
        </div>
        <div className="sd-dash-hero-actions">
          <Link to="/book-lesson" className="button button-primary flash-sweep">
            Book Lesson <ArrowRight size={15} />
          </Link>
          <Link to="/book-test" className="button button-outline-white">
            Book VORT Test
          </Link>
        </div>
      </div>}

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertCircle size={17} /> {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton-shimmer" style={{ height: '160px', borderRadius: '14px' }} />
          ))}
        </div>
      ) : (
        <div className="sd-dash-sections">
          {isOverview && dashboard && (
            <section aria-label="Student summary" className="sd-hours-grid">
              <div className="card sd-stat-tile"><span>Upcoming appointments</span><strong>{upcoming.length}</strong></div>
              <div className="card sd-stat-tile"><span>Completed lesson hours</span><strong>{stats.completed_hours ?? 0} hrs</strong></div>
              <div className="card sd-stat-tile"><span>Remaining package hours</span><strong>{stats.remaining_hours ?? 0} hrs</strong></div>
            </section>
          )}
          {/* 1. MY PACKAGES (FIRST SECTION) */}
          {(isOverview || section === 'packages') && <section className="sd-dash-section" aria-labelledby="dash-packages-title">
            <div className="sd-dash-section-head">
              <div className="sd-dash-section-title">
                <Package size={20} color="#1B6C31" />
                <h2 id="dash-packages-title">My Packages</h2>
              </div>
              <Link to="/lesson-packages" className="button button-outline button-sm">
                Explore Packages
              </Link>
            </div>

            {packages.length === 0 ? (
              <div className="card sd-dash-empty">
                <Package size={30} color="#64748b" />
                <strong>No active multi-hour packages yet</strong>
                <p>Save up to 15% per hour when you bundle 5, 10, or 20 hours and schedule lessons flexibly from your dashboard.</p>
                <Link to="/book-lesson" className="button button-primary button-sm flash-sweep">
                  Browse Lesson Packages <ArrowRight size={14} />
                </Link>
              </div>
            ) : (
              <div className="sd-pkg-grid">
                {packages.map((pkg) => {
                  const pctUsed = pkg.purchased_minutes > 0
                    ? Math.min(100, Math.round(((pkg.consumed_minutes + pkg.reserved_minutes) / pkg.purchased_minutes) * 100))
                    : 0;
                  return (
                    <article key={pkg.id} className="card sd-pkg-card">
                      <div className="sd-pkg-card__head">
                        <div>
                          <span className={`badge ${pkg.status === 'active' ? 'badge-success' : pkg.status === 'completed' ? 'badge-info' : 'badge-warning'}`}>
                            {String(pkg.status || 'active').toUpperCase()}
                          </span>
                          <h3>{pkg.package_name}</h3>
                          <small>
                            Purchased {pkg.purchased_at ? new Date(pkg.purchased_at).toLocaleDateString('en-AU', { dateStyle: 'medium' }) : 'Recently'}
                            {pkg.expires_at ? ` · Expires ${new Date(pkg.expires_at).toLocaleDateString('en-AU', { dateStyle: 'medium' })}` : ''}
                          </small>
                        </div>
                        {pkg.can_book_lesson && (
                          <Link
                            to={`/book-lesson?use_package=${pkg.id}`}
                            className="button button-primary button-sm flash-sweep"
                          >
                            Book Next Lesson <ArrowRight size={14} />
                          </Link>
                        )}
                      </div>

                      <div className="sd-pkg-metrics">
                        <div>
                          <span>Total Purchased</span>
                          <strong>{pkg.total_hours} hrs</strong>
                        </div>
                        <div>
                          <span>Completed</span>
                          <strong>{pkg.completed_hours} hrs</strong>
                        </div>
                        <div>
                          <span>Reserved</span>
                          <strong>{pkg.reserved_hours} hrs</strong>
                        </div>
                        <div>
                          <span>Remaining</span>
                          <strong style={{ color: '#1B6C31' }}>{pkg.remaining_hours} hrs</strong>
                        </div>
                      </div>

                      <div className="sd-pkg-progress-wrap">
                        <div className="sd-pkg-progress-bar">
                          <div className="sd-pkg-progress-fill" style={{ width: `${pctUsed}%` }} />
                        </div>
                        <small>
                          {pkg.completed_hours} hrs completed, {pkg.reserved_hours} hrs reserved, {pkg.remaining_hours} hrs available to book
                        </small>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>}

          {/* 2. LESSON HOURS AND PROGRESS */}
          {(isOverview || section === 'progress') && <section className="sd-dash-section" aria-labelledby="dash-hours-title">
            <div className="sd-dash-section-head">
              <div className="sd-dash-section-title">
                <Clock size={20} color="#1B6C31" />
                <h2 id="dash-hours-title">Lesson Hours and Progress</h2>
              </div>
            </div>
            <div className="sd-hours-grid">
              <div className="card sd-stat-tile">
                <span>Purchased Package Hours</span>
                <strong>{stats.purchased_hours ?? 0} hrs</strong>
              </div>
              <div className="card sd-stat-tile">
                <span>Completed Hours</span>
                <strong style={{ color: '#1B6C31' }}>{stats.completed_hours ?? 0} hrs</strong>
              </div>
              <div className="card sd-stat-tile">
                <span>Reserved Upcoming</span>
                <strong style={{ color: '#0D2645' }}>{stats.reserved_hours ?? 0} hrs</strong>
              </div>
              <div className="card sd-stat-tile">
                <span>Remaining Available</span>
                <strong style={{ color: '#15803d' }}>{stats.remaining_hours ?? 0} hrs</strong>
              </div>
            </div>
          </section>}

          {/* 3. UPCOMING LESSONS */}
          {(isOverview) && <section className="sd-dash-section" aria-labelledby="dash-upcoming-title">
            <div className="sd-dash-section-head">
              <div className="sd-dash-section-title">
                <Calendar size={20} color="#1B6C31" />
                <h2 id="dash-upcoming-title">Upcoming Lessons</h2>
              </div>
              <Link to="/book-lesson" className="button button-outline button-sm">Schedule New Lesson</Link>
            </div>

            {upcoming.length === 0 ? (
              <div className="card sd-dash-empty">
                <Calendar size={28} color="#64748b" />
                <strong>No upcoming lessons scheduled</strong>
                <p>Book your next driving lesson or official VORT test in under two minutes.</p>
              </div>
            ) : (
              <div className="sd-bookings-list">
                {upcoming.map((b) => (
                  <div key={b.id} className="card sd-booking-row">
                    <div className="sd-booking-row__main">
                      <div className="sd-booking-row__top">
                        <span className={`badge ${b.booking_status === 'confirmed' ? 'badge-success' : 'badge-warning'}`}>
                          {b.booking_status.toUpperCase()}
                        </span>
                        <span className="sd-ref-pill">{b.booking_reference}</span>
                        {b.booking_payment_type === 'package_credit' && (
                          <span className="bw-provider-badge">Package Credit ({b.duration_minutes} mins)</span>
                        )}
                      </div>
                      <h3>{b.package_name || b.service_type?.name || 'Driving Lesson'}</h3>
                      <div className="sd-booking-row__meta">
                        <span><Calendar size={14} /> {b.display_date} &bull; {b.display_time}</span>
                        <span><Car size={14} /> {b.instructor?.name || 'Assigned Instructor'} {b.instructor?.car_model ? `(${b.instructor.car_model})` : ''}</span>
                        <span><MapPin size={14} /> {b.pickup_address || b.location_name || 'Adelaide, SA'}</span>
                      </div>
                    </div>
                    <div className="sd-booking-row__actions">
                      {b.can_cancel && (
                        <button
                          type="button"
                          className="button button-danger button-sm"
                          onClick={() => { setCancelTarget(b); setCancelReason(''); }}
                        >
                          Cancel Lesson
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>}

          {/* 4. BOOKING HISTORY */}
          {(isOverview) && <section className="sd-dash-section" aria-labelledby="dash-history-title">
            <div className="sd-dash-section-head">
              <div className="sd-dash-section-title">
                <History size={20} color="#1B6C31" />
                <h2 id="dash-history-title">Booking History</h2>
              </div>
              <Link to="/dashboard/bookings" className="button button-outline button-sm">Full Bookings View</Link>
            </div>

            {history.length === 0 ? (
              <div className="card sd-dash-empty">
                <p style={{ margin: 0 }}>Completed and past appointments will appear here.</p>
              </div>
            ) : (
              <div className="card" style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Reference</th>
                      <th>Service / Package</th>
                      <th>Date &amp; Time</th>
                      <th>Instructor</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.slice(0, 10).map((b) => (
                      <tr key={b.id}>
                        <td><strong>{b.booking_reference}</strong></td>
                        <td>
                          {b.package_name || b.service_type?.name}
                          <br /><small>{b.duration_minutes} mins</small>
                        </td>
                        <td>{b.display_date}<br /><small>{b.display_time}</small></td>
                        <td>{b.instructor?.name || 'Assigned Instructor'}</td>
                        <td>
                          <span className={`badge ${b.booking_status === 'completed' ? 'badge-success' : b.booking_status === 'cancelled' ? 'badge-danger' : 'badge-info'}`}>
                            {b.booking_status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>}

          {/* 5. PAYMENTS AND RECEIPTS */}
          {(isOverview || section === 'payments') && <section className="sd-dash-section" aria-labelledby="dash-payments-title">
            <div className="sd-dash-section-head">
              <div className="sd-dash-section-title">
                <Receipt size={20} color="#1B6C31" />
                <h2 id="dash-payments-title">Payments and Receipts</h2>
              </div>
            </div>

            {payments.length === 0 ? (
              <div className="card sd-dash-empty">
                <p style={{ margin: 0 }}>Verified payment receipts will appear here once transactions complete.</p>
              </div>
            ) : (
              <div className="card" style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Receipt Ref</th>
                      <th>Booking Ref</th>
                      <th>Description</th>
                      <th>Paid Date</th>
                      <th>Amount</th>
                      <th>Receipt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td><strong>{p.payment_reference}</strong></td>
                        <td>{p.booking_reference}</td>
                        <td>{p.item_name}</td>
                        <td>{p.paid_at_display || 'Verified'}</td>
                        <td><strong>${p.amount} {p.currency}</strong></td>
                        <td>
                          <button type="button" className="button button-outline button-sm" onClick={() => setSelectedReceipt(p)}>
                            View Receipt
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>}

          {/* 6. PROFILE AND ACCOUNT SETTINGS */}
          {(isOverview) && <section className="sd-dash-section" aria-labelledby="dash-profile-title">
            <div className="sd-dash-section-head">
              <div className="sd-dash-section-title">
                <User size={20} color="#1B6C31" />
                <h2 id="dash-profile-title">Profile and Account Settings</h2>
              </div>
            </div>

            <div className="sd-profile-grid">
              <form className="card" style={{ padding: '1.5rem' }} onSubmit={handleSaveProfile}>
                <h3 style={{ marginTop: 0 }}>Personal Details</h3>
                {profileMsg.text && (
                  <div className={`alert ${profileMsg.type === 'error' ? 'alert-danger' : 'alert-success'}`} style={{ marginBottom: '1rem' }}>
                    {profileMsg.text}
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Full Name</label>
                  <input
                    type="text"
                    className="form-control"
                    required
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone Number</label>
                  <input
                    type="tel"
                    className="form-control"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Default Pickup Address</label>
                  <AddressAutocomplete
                    mode="address"
                    value={profileForm.address}
                    onChange={(val) => setProfileForm({ ...profileForm, address: val })}
                    onSelect={(parsed) =>
                      setProfileForm((prev) => ({
                        ...prev,
                        address: parsed.formatted || prev.address,
                        suburb: parsed.suburb || prev.suburb,
                        postcode: parsed.postcode || prev.postcode,
                      }))
                    }
                    placeholder="Street address in South Australia"
                  />
                </div>
                <div className="bw-form-grid-2">
                  <div className="form-group">
                    <label className="form-label">Suburb</label>
                    <input
                      type="text"
                      className="form-control"
                      value={profileForm.suburb}
                      onChange={(e) => setProfileForm({ ...profileForm, suburb: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Postcode</label>
                    <input
                      type="text"
                      className="form-control"
                      value={profileForm.postcode}
                      onChange={(e) => setProfileForm({ ...profileForm, postcode: e.target.value })}
                    />
                  </div>
                </div>
                <button type="submit" className="button button-primary" disabled={savingProfile}>
                  {savingProfile ? 'Saving...' : 'Update Profile'}
                </button>
              </form>

              <form className="card" style={{ padding: '1.5rem' }} onSubmit={handleChangePassword}>
                <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Lock size={17} /> Security &amp; Password
                </h3>
                {pwdMsg.text && (
                  <div className={`alert ${pwdMsg.type === 'error' ? 'alert-danger' : 'alert-success'}`} style={{ marginBottom: '1rem' }}>
                    {pwdMsg.text}
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Current Password</label>
                  <input
                    type="password"
                    className="form-control"
                    required
                    value={pwdForm.current_password}
                    onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">New Password (min 8 chars)</label>
                  <input
                    type="password"
                    className="form-control"
                    required
                    minLength={8}
                    value={pwdForm.password}
                    onChange={(e) => setPwdForm({ ...pwdForm, password: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Confirm New Password</label>
                  <input
                    type="password"
                    className="form-control"
                    required
                    minLength={8}
                    value={pwdForm.password_confirmation}
                    onChange={(e) => setPwdForm({ ...pwdForm, password_confirmation: e.target.value })}
                  />
                </div>

                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <button type="submit" className="button button-secondary" disabled={savingPwd}>
                    {savingPwd ? 'Updating...' : 'Change Password'}
                  </button>
                  <button type="button" className="button button-outline button-sm" onClick={handleSendPasswordResetLink}>
                    Email Reset Link Instead
                  </button>
                </div>

                {resetEmailSent && (
                  <p style={{ marginTop: '0.75rem', fontSize: '0.82rem', color: '#1B6C31', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <CheckCircle2 size={14} /> Signed password reset link sent to your email address.
                  </p>
                )}
              </form>
            </div>
          </section>}
        </div>
      )}

      {/* Cancel Booking Modal */}
      {cancelTarget && (
        <div className="bw-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setCancelTarget(null)}>
          <div className="bw-modal-card" style={{ maxWidth: '460px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bw-modal-head">
              <h3 style={{ margin: 0 }}>Cancel Lesson ({cancelTarget.booking_reference})</h3>
              <button type="button" className="bw-modal-close" onClick={() => setCancelTarget(null)}><X size={18} /></button>
            </div>
            <form onSubmit={handleCancelBooking} className="bw-modal-body">
              <p style={{ marginTop: 0, fontSize: '0.9rem' }}>
                {cancelTarget.customer_package_id
                  ? cancelTarget.eligible_for_credit_release
                    ? `Cancelling outside the ${dashboard?.cancellation_hours || 24}h notice window will restore ${cancelTarget.duration_minutes} mins back into your package credits.`
                    : `Note: cancelling within ${dashboard?.cancellation_hours || 24} hours of start time forfeits the reserved session credits under policy.`
                  : 'Please confirm your cancellation reason below.'}
              </p>
              <div className="form-group">
                <label className="form-label">Reason *</label>
                <textarea
                  className="form-control"
                  rows={3}
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Let your instructor know why you need to cancel..."
                />
              </div>
              <div className="bw-modal-foot" style={{ padding: 0, borderTop: 'none' }}>
                <button type="button" className="button button-outline" onClick={() => setCancelTarget(null)}>Keep Lesson</button>
                <button type="submit" className="button button-danger" disabled={cancelling}>
                  {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Receipt Modal */}
      {selectedReceipt && (
        <div className="bw-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setSelectedReceipt(null)}>
          <div className="bw-modal-card" style={{ maxWidth: '460px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bw-modal-head">
              <h3 style={{ margin: 0 }}>Payment Receipt</h3>
              <button type="button" className="bw-modal-close" onClick={() => setSelectedReceipt(null)}><X size={18} /></button>
            </div>
            <div className="bw-modal-body">
              <div className="bw-price-summary-box">
                <div className="bw-price-line"><span>Receipt Reference</span><strong>{selectedReceipt.payment_reference}</strong></div>
                <div className="bw-price-line"><span>Booking Reference</span><strong>{selectedReceipt.booking_reference}</strong></div>
                <div className="bw-price-line"><span>Service / Package</span><strong>{selectedReceipt.item_name}</strong></div>
                <div className="bw-price-line"><span>Instructor</span><strong>{selectedReceipt.instructor_name}</strong></div>
                <div className="bw-price-line"><span>Paid Date</span><strong>{selectedReceipt.paid_at_display || 'Verified'}</strong></div>
                <div className="bw-price-total-line"><span>Total Paid</span><strong>${selectedReceipt.amount} {selectedReceipt.currency}</strong></div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
