import React, { useState, useEffect } from 'react';
import adminService from '../../services/adminService';
import useTableDelete from '../../components/admin/useTableDelete';
import api from '../../services/api';
import { extractArray, safeArray } from '../../utils/apiHelpers';
import { Search, UserCheck, Eye, Power, RefreshCw } from 'lucide-react';

export default function AdminCustomers() {
  const [customers, setCustomers] = useState([]);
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
      setCustomers(extractArray(data));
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
      <div className="flex-between" style={{ marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2>Customer & Learner Registry</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)', margin: 0 }}>
            Registered learner drivers, licence details, and booking logs
          </p>
        </div>
        <button onClick={loadCustomers} className="button button-sm button-outline">
          <RefreshCw size={14} /> Refresh Records
        </button>
      </div>

      {/* Search */}
      <div className="card" style={{ padding: '1rem', marginBottom: '1.5rem', backgroundColor: 'var(--color-surface-subtle)' }}>
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '0.75rem', maxWidth: '500px' }}>
          <input
            type="text"
            className="form-control"
            placeholder="Search learner name, email, or mobile..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="submit" className="button button-primary">
            <Search size={16} /> Search
          </button>
        </form>
      </div>

      {deletion.toolbar}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                {deletion.header}
                <th>Customer Name</th>
                <th>Contact</th>
                <th>Licence Stage</th>
                <th>Suburb</th>
                <th>Package Credits</th>
                <th>Bookings Count</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '2rem' }}>
                    <div className="loading-spinner" style={{ margin: '0 auto' }} />
                  </td>
                </tr>
              ) : safeArray(customers).length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: '2rem' }}>
                    No customer accounts found.
                  </td>
                </tr>
              ) : (
                safeArray(customers).map((c) => (
                  <tr key={c.id}>
                    {deletion.cell(c)}
                    <td style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{c.name}</td>
                    <td>
                      <div>{c.email}</div>
                      <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{c.phone || 'No phone'}</div>
                    </td>
                    <td>
                      <span className="badge badge-info" style={{ textTransform: 'capitalize' }}>
                        {c.customer_profile?.licence_type || 'Learner'}
                      </span>
                    </td>
                    <td>{c.customer_profile?.suburb || 'Adelaide'}</td>
                    <td style={{ fontSize: 'var(--font-size-xs)' }}>
                      {c.package_summary?.packages_count > 0 ? (
                        <div>
                          <strong>{c.package_summary.remaining_hours}h left</strong>
                          <div style={{ color: 'var(--color-text-muted)' }}>
                            {c.package_summary.purchased_hours}h total · {c.package_summary.used_hours}h used · {c.package_summary.reserved_hours}h res.
                          </div>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--color-text-muted)' }}>No packages</span>
                      )}
                    </td>
                    <td style={{ fontWeight: 700 }}>{c.bookings_count} lessons/tests</td>
                    <td>
                      <span className={`badge ${c.is_active ? 'badge-success' : 'badge-danger'}`}>
                        {c.is_active ? 'Active' : 'Blocked'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {deletion.button(c)}
                      <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                        <button onClick={() => openCustomerView(c.id)} className="button button-sm button-outline">
                          <Eye size={14} /> View
                        </button>
                        <button onClick={() => handleToggle(c.id)} className="button button-sm button-outline" title="Toggle Active">
                          <Power size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer View Modal */}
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

