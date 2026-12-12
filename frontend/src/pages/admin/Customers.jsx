import React, { useState, useEffect } from 'react';
import adminService from '../../services/adminService';
import useTableDelete from '../../components/admin/useTableDelete';
import api from '../../services/api';
import { extractArray, safeArray } from '../../utils/apiHelpers';
import { Search, Eye, Power, RefreshCw, Check, Calendar, Clock } from 'lucide-react';

function formatNextLessonDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-AU', {
    timeZone: 'Australia/Adelaide',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function getInitial(name = '') {
  return String(name || 'S').trim().slice(0, 1).toUpperCase();
}

export default function AdminCustomers() {
  const [customers, setCustomers] = useState([]);
  const [totals, setTotals] = useState({ total_students: 0, total_hours_left: 0 });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [viewCustomerData, setViewCustomerData] = useState(null);
  const [adjustPkgId, setAdjustPkgId] = useState(null);
  const [adjustMinutes, setAdjustMinutes] = useState('60');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustStatus, setAdjustStatus] = useState('');
  const [adjustBusy, setAdjustBusy] = useState(false);
  const [retryingEmailId, setRetryingEmailId] = useState(null);

  useEffect(() => {
    loadCustomers();
  }, []);

  const loadCustomers = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/customers', { skipDemoAuth: true, params: { search } });
      const list = extractArray(data);
      setCustomers(list);
      if (data?.totals) {
        setTotals(data.totals);
      } else {
        const hrs = list.reduce((sum, c) => sum + Number(c?.package_summary?.remaining_hours || 0), 0);
        setTotals({ total_students: list.length, total_hours_left: Math.round(hrs * 10) / 10 });
      }
    } catch {
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadCustomers();
  };

  const handleToggle = async (id) => {
    try {
      await adminService.toggleCustomer(id);
      loadCustomers();
    } catch {
      alert('Could not toggle customer status.');
    }
  };

  const openCustomerView = async (id) => {
    try {
      const res = await adminService.getCustomerDetails(id);
      setViewCustomerData(res);
    } catch {
      alert('Could not load customer details.');
    }
  };

  const handleAdjustPackage = async (e) => {
    e.preventDefault();
    if (!adjustPkgId || !adjustReason.trim()) return;
    setAdjustBusy(true);
    try {
      await adminService.adjustCustomerPackage(adjustPkgId, {
        delta_minutes: Number(adjustMinutes || 0),
        reason: adjustReason.trim(),
        ...(adjustStatus ? { status: adjustStatus } : {}),
      });
      setAdjustPkgId(null);
      setAdjustReason('');
      setAdjustMinutes('60');
      setAdjustStatus('');
      if (viewCustomerData?.data?.id) {
        await openCustomerView(viewCustomerData.data.id);
      }
      loadCustomers();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not adjust package credits.');
    } finally {
      setAdjustBusy(false);
    }
  };

  const handleRetryEmail = async (emailLogId) => {
    setRetryingEmailId(emailLogId);
    try {
      await adminService.retryEmailLog(emailLogId);
      if (viewCustomerData?.data?.id) {
        await openCustomerView(viewCustomerData.data.id);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Retry failed.');
    } finally {
      setRetryingEmailId(null);
    }
  };

  const viewCustomer = viewCustomerData?.data || null;
  const viewPackages = safeArray(viewCustomerData?.packages);
  const viewEmails = safeArray(viewCustomerData?.email_logs);

  const deletion = useTableDelete(safeArray(customers), 'customers', loadCustomers, { loading });

  return (
    <div>
      {/* LicenceMate Students Page Header */}
      <div className="lm-page-head">
        <div>
          <h1 className="lm-page-title">Students</h1>
          <p className="lm-page-sub">
            {totals.total_students} student{totals.total_students === 1 ? '' : 's'} &middot; {totals.total_hours_left} hours left across them
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="lm-head-actions">
          <div className="lm-search-input-wrap" style={{ minWidth: '240px' }}>
            <Search size={15} />
            <input
              type="text"
              className="lm-search-input"
              placeholder="Search student name, email, phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="submit" className="lm-btn-green">Search</button>
          <button type="button" onClick={loadCustomers} className="lm-btn-outline">
            <RefreshCw size={14} /> Refresh
          </button>
        </form>
      </div>

      {deletion.toolbar}

      {/* LicenceMate Students List Surface */}
      <div className="lm-surface">
        {loading ? (
          <div style={{ textAlign: 'center', padding: '2.5rem' }}>
            <div className="loading-spinner" style={{ margin: '0 auto' }} />
          </div>
        ) : safeArray(customers).length === 0 ? (
          <div style={{ textAlign: 'center', color: '#6b7d6f', padding: '2.5rem' }}>
            No student accounts found.
          </div>
        ) : (
          <div className="lm-student-list">
            {safeArray(customers).map((c) => {
              const completedHrs = Number(c.completed_hours || c.package_summary?.used_hours || 0);
              const upcomingCnt = Number(c.upcoming_bookings_count || 0);
              const hoursLeft = Number(c.package_summary?.remaining_hours || 0);

              return (
                <div key={c.id} className="lm-student-row">
                  <div style={{ display: 'inline-flex', alignItems: 'center' }}>
                    {deletion.checkbox(c)}
                  </div>

                  <div className="lm-student-ident">
                    <span className="lm-avatar-circle" style={{ width: '38px', height: '38px' }}>
                      {getInitial(c.name)}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div className="lm-learner-name">{c.name}</div>
                      <div className="lm-learner-phone" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.phone || c.email}
                      </div>
                    </div>
                  </div>

                  <div className="lm-student-badges">
                    <span className="lm-pill lm-pill--neutral">
                      <Check size={11} />
                      {completedHrs > 0 ? `${completedHrs} hour${completedHrs === 1 ? '' : 's'} completed` : 'No hours completed yet'}
                    </span>

                    <span className={`lm-pill ${upcomingCnt > 0 ? 'lm-pill--mint' : 'lm-pill--neutral'}`}>
                      <Calendar size={11} />
                      {upcomingCnt > 0
                        ? `${upcomingCnt} upcoming booking${upcomingCnt === 1 ? '' : 's'}`
                        : 'No upcoming bookings'}
                    </span>

                    <span className="lm-pill lm-pill--neutral">
                      <Clock size={11} />
                      {hoursLeft > 0 ? `${hoursLeft} hour${hoursLeft === 1 ? '' : 's'} left` : 'No hours left'}
                    </span>

                    {c.has_vort_test && (
                      <span className="lm-pill lm-pill--neutral">incl. VORT test</span>
                    )}

                    {!c.is_active && (
                      <span className="lm-pill lm-pill--rose">Blocked</span>
                    )}
                  </div>

                  <div className="lm-next-lesson">
                    <small>Next lesson</small>
                    <strong>{formatNextLessonDate(c.next_lesson_at)}</strong>
                  </div>

                  <div className="lm-icon-actions">
                    <button onClick={() => openCustomerView(c.id)} className="lm-icon-btn" title="View details, packages & history">
                      <Eye size={13} /> View
                    </button>
                    <button
                      onClick={() => handleToggle(c.id)}
                      className="lm-icon-btn"
                      title={c.is_active ? 'Suspend student' : 'Reactivate student'}
                    >
                      <Power size={13} />
                    </button>
                    {deletion.button(c)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Customer View Modal (Packages, Credit Ledger Adjustments, Bookings & Email Logs) */}
      {viewCustomer && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1150, padding: '1rem' }}>
          <div className="card" style={{ maxWidth: '820px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '2rem' }}>
            <div className="flex-between" style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: '1rem', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ margin: 0 }}>{viewCustomer.name}</h3>
                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                  {viewCustomer.email} | {viewCustomer.phone || 'No phone'}
                </div>
              </div>
              <button onClick={() => { setViewCustomerData(null); setAdjustPkgId(null); }} className="button button-sm button-outline">
                ✕ Close
              </button>
            </div>

            <div className="card" style={{ padding: '1rem', backgroundColor: 'var(--color-surface-subtle)', marginBottom: '1.5rem', fontSize: 'var(--font-size-sm)' }}>
              <div className="grid grid-2">
                <div><strong>Licence Number:</strong> {viewCustomer.customer_profile?.licence_number || 'Not supplied'}</div>
                <div><strong>Licence Type:</strong> {viewCustomer.customer_profile?.licence_type || 'Learner'}</div>
                <div><strong>Residential Address:</strong> {viewCustomer.customer_profile?.address || '—'}</div>
                <div><strong>Emergency Contact:</strong> {viewCustomer.customer_profile?.emergency_contact_name || '—'}</div>
              </div>
            </div>

            <h4 style={{ fontSize: '1.05rem', marginBottom: '0.65rem' }}>Purchased Packages &amp; Credits ({viewPackages.length})</h4>
            {viewPackages.length === 0 ? (
              <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', marginBottom: '1.25rem' }}>No packages purchased.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
                {viewPackages.map((pkg) => (
                  <div key={pkg.id} style={{ padding: '0.9rem', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}>
                    <div className="flex-between" style={{ marginBottom: '0.45rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <div>
                        <strong>{pkg.package_name}</strong>{' '}
                        <span className={`badge ${pkg.status === 'active' ? 'badge-success' : 'badge-info'}`}>{pkg.status}</span>
                      </div>
                      <button
                        type="button"
                        className="button button-sm button-outline"
                        onClick={() => { setAdjustPkgId(pkg.id); setAdjustStatus(pkg.status); }}
                      >
                        Adjust Credits
                      </button>
                    </div>
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                      <span>Total: <strong>{pkg.total_hours}h</strong> ({pkg.purchased_minutes}m)</span>
                      <span>Completed: <strong>{pkg.completed_hours}h</strong></span>
                      <span>Reserved: <strong>{pkg.reserved_hours}h</strong></span>
                      <span>Remaining: <strong style={{ color: '#1B6C31' }}>{pkg.remaining_hours}h</strong></span>
                    </div>
                    {safeArray(pkg.transactions).length > 0 && (
                      <div style={{ marginTop: '0.55rem', paddingTop: '0.55rem', borderTop: '1px dashed var(--color-border)', fontSize: '11.5px', color: 'var(--color-text-muted)' }}>
                        <strong>Recent Ledger:</strong>
                        {safeArray(pkg.transactions).slice(0, 4).map((t) => (
                          <div key={t.id}>
                            {t.type} ({t.minutes_delta >= 0 ? `+${t.minutes_delta}` : t.minutes_delta}m) &mdash; {t.reason}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {adjustPkgId && (
              <form onSubmit={handleAdjustPackage} className="card" style={{ padding: '1rem', marginBottom: '1.5rem', background: '#f8faf8', border: '1px solid #cbded1' }}>
                <h5 style={{ margin: '0 0 0.65rem 0' }}>Adjust Package #{adjustPkgId} Credits</h5>
                <div className="grid grid-2" style={{ gap: '0.75rem' }}>
                  <div className="form-group">
                    <label className="form-label">Delta Minutes (+ or -)</label>
                    <input type="number" className="form-control" required value={adjustMinutes} onChange={(e) => setAdjustMinutes(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Status</label>
                    <select className="form-select" value={adjustStatus} onChange={(e) => setAdjustStatus(e.target.value)}>
                      <option value="active">Active</option>
                      <option value="completed">Completed</option>
                      <option value="suspended">Suspended</option>
                      <option value="expired">Expired</option>
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Audit Reason *</label>
                  <input type="text" className="form-control" required value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} placeholder="e.g. Goodwill bonus 60 mins" />
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button type="submit" className="button button-primary button-sm" disabled={adjustBusy}>
                    {adjustBusy ? 'Saving...' : 'Apply Adjustment'}
                  </button>
                  <button type="button" className="button button-outline button-sm" onClick={() => setAdjustPkgId(null)}>Cancel</button>
                </div>
              </form>
            )}

            <h4 style={{ fontSize: '1.05rem', marginBottom: '0.65rem' }}>Booking History ({safeArray(viewCustomer.bookings).length})</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1.5rem' }}>
              {safeArray(viewCustomer.bookings).length === 0 ? (
                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>No bookings yet.</div>
              ) : (
                safeArray(viewCustomer.bookings).map((b) => (
                  <div key={b.id} style={{ padding: '0.75rem', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--font-size-xs)', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: 700 }}>{b.package?.name || b.service_type?.name} ({b.booking_reference})</div>
                      <div style={{ color: 'var(--color-text-muted)' }}>
                        {new Date(b.start_time).toLocaleString()} with {b.instructor?.name ?? b.instructor_name_snapshot}
                      </div>
                      <div style={{ marginTop: '0.2rem', color: 'var(--color-text-muted)' }}>
                        Payment: <strong>{b.payment_status}</strong> &bull; Calendar: <strong>{b.google_sync_status || 'not_required'}</strong>
                      </div>
                    </div>
                    <span className={`badge ${b.booking_status === 'confirmed' ? 'badge-success' : b.booking_status === 'cancelled' ? 'badge-danger' : 'badge-warning'}`}>
                      {b.booking_status}
                    </span>
                  </div>
                ))
              )}
            </div>

            <h4 style={{ fontSize: '1.05rem', marginBottom: '0.65rem' }}>Email Delivery Logs ({viewEmails.length})</h4>
            {viewEmails.length === 0 ? (
              <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>No emails recorded yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {viewEmails.map((em) => (
                  <div key={em.id} style={{ padding: '0.65rem 0.75rem', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--font-size-xs)', gap: '0.5rem' }}>
                    <div>
                      <strong>{em.subject}</strong>
                      <div style={{ color: 'var(--color-text-muted)' }}>{em.template_key} &bull; {em.recipient_email}</div>
                      {em.error_message && <div style={{ color: '#dc2626' }}>{em.error_message}</div>}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span className={`badge ${em.status === 'sent' ? 'badge-success' : em.status === 'failed' ? 'badge-danger' : 'badge-warning'}`}>
                        {em.status}
                      </span>
                      {em.status !== 'sent' && (
                        <button type="button" className="button button-sm button-outline" disabled={retryingEmailId === em.id} onClick={() => handleRetryEmail(em.id)}>
                          {retryingEmailId === em.id ? 'Retrying...' : 'Retry'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
