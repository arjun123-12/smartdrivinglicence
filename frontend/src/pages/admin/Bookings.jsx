import React, { useState, useEffect } from 'react';
import adminService from '../../services/adminService';
import api from '../../services/api';
import { Link } from 'react-router-dom';
import { Search, CheckCircle, RefreshCw, Trash2 } from 'lucide-react';

export default function AdminBookings({ type = '' }) {
  const [bookings, setBookings] = useState([]);
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [locations, setLocations] = useState([]);
  const [locationError, setLocationError] = useState('');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState('');
  const [locationBooking, setLocationBooking] = useState(null);
  const [editLocationId, setEditLocationId] = useState('');
  const [savingLocation, setSavingLocation] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Status update modal
  const [editingBooking, setEditingBooking] = useState(null);
  const [newStatus, setNewStatus] = useState('');
  const [statusNotes, setStatusNotes] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Reschedule modal
  const [reschedulingBooking, setReschedulingBooking] = useState(null);
  const [rescheduleStartTime, setRescheduleStartTime] = useState('');
  const [rescheduleEndTime, setRescheduleEndTime] = useState('');
  const [rescheduling, setRescheduling] = useState(false);
  const [alertMsg, setAlertMsg] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/admin/locations', { skipDemoAuth: true }).then(({ data }) => {
      if (active) {
        setLocations(data.data);
        setLocationError('');
      }
    }).catch(() => {
      if (active) setLocationError('Location list could not load.');
    });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api.get('/admin/bookings', {
      params: { type, status: statusFilter, search: submittedSearch, location_id: locationFilter, page },
      skipDemoAuth: true,
      signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      if (page > data.data.last_page) {
        setPage(data.data.last_page);
        return;
      }
      setBookings(data.data.data);
      setSelectedIds([]);
      setLastPage(data.data.last_page);
    }).catch((err) => {
      if (!controller.signal.aborted) setError(err.response?.data?.message || 'Bookings could not load.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [type, statusFilter, submittedSearch, locationFilter, page, refresh]);

  const loadBookings = () => setRefresh((value) => value + 1);
  const deletableIds = bookings.map((booking) => booking.id);
  const allSelected = deletableIds.length > 0 && deletableIds.every((id) => selectedIds.includes(id));

  const deleteBookings = async (ids) => {
    const count = ids.length;
    if (!count || deleting || !window.confirm(`Archive ${count === 1 ? 'this booking' : `these ${count} bookings`} from the admin list? Booking and payment history will be kept.`)) return;

    setDeleting(true);
    setDeleteError('');
    setAlertMsg('');
    try {
      const { data } = await api.post('/admin/bookings/bulk-delete', { booking_ids: ids }, { skipDemoAuth: true });
      if (data?.status !== 'success' || data.deleted_count !== count) throw new Error('Unexpected booking deletion response.');
      setBookings((current) => current.filter((booking) => !ids.includes(booking.id)));
      setSelectedIds([]);
      setAlertMsg(count === 1 ? 'Booking archived.' : `${count} bookings archived.`);
      loadBookings();
    } catch (err) {
      setDeleteError(err.response?.data?.message || 'Bookings could not be deleted.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setSubmittedSearch(search.trim());
  };

  const handleLocationSubmit = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const locationId = form.get('location_id');
    const locationFields = locationId === 'new'
      ? {
          new_location: {
            name: form.get('name').trim(),
            postcode: form.get('postcode').trim(),
            state: form.get('state').trim().toUpperCase(),
            is_test_centre: form.get('kind') === 'test_centre',
          },
        }
      : { location_id: locationId };

    setSavingLocation(true);
    try {
      const { data } = await api.put(`/admin/bookings/${locationBooking.id}/location`, {
        ...locationFields,
      }, { skipDemoAuth: true });
      if (data?.status !== 'success') throw new Error('Unexpected response from the booking API.');
      setAlertMsg(`Location saved for ${locationBooking.booking_reference}.`);
      setLocationBooking(null);
      loadBookings();
    } catch (err) {
      window.alert(err.response?.data?.message || 'Booking location could not be saved.');
    } finally {
      setSavingLocation(false);
    }
  };

  const locationOptions = [false, true].map((testCentre) => (
    <optgroup key={String(testCentre)} label={testCentre ? 'Test centres' : 'Suburbs and cities'}>
      {locations.filter((location) => Boolean(location.is_test_centre) === testCentre).map((location) => (
        <option key={location.id} value={location.id}>
          {location.test_centre_name || location.name} ({location.postcode}, {location.state})
        </option>
      ))}
    </optgroup>
  ));

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    if (!editingBooking) return;
    setUpdatingStatus(true);
    try {
      await adminService.updateBookingStatus(editingBooking.id, {
        booking_status: newStatus,
        notes: statusNotes,
      });
      setAlertMsg(`Booking ${editingBooking.booking_reference} status changed to ${newStatus}.`);
      setEditingBooking(null);
      loadBookings();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update booking status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    if (!reschedulingBooking) return;
    setRescheduling(true);
    try {
      await adminService.rescheduleBooking(reschedulingBooking.id, {
        start_time: rescheduleStartTime,
        end_time: rescheduleEndTime,
      });
      setAlertMsg(`Booking ${reschedulingBooking.booking_reference} rescheduled successfully.`);
      setReschedulingBooking(null);
      loadBookings();
    } catch (err) {
      alert(err.response?.data?.message || 'Conflict: Slot unavailable for this instructor.');
    } finally {
      setRescheduling(false);
    }
  };

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2>{type === 'lesson' ? 'Lesson Bookings' : type === 'vort' ? 'VORT Test Bookings' : 'All Bookings'}</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)', margin: 0 }}>
            Manage appointments, locations and booking status.
          </p>
        </div>
        <button onClick={loadBookings} disabled={deleting} className="button button-sm button-outline">
          <RefreshCw size={14} /> Refresh Records
        </button>
      </div>
      <nav aria-label="Booking modules" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        {[
          ['', '/admin/bookings', 'All bookings'],
          ['lesson', '/admin/bookings/lessons', 'Lessons'],
          ['vort', '/admin/bookings/vort', 'VORT tests'],
        ].map(([value, path, label]) => (
          <Link key={path} to={path} aria-current={value === type ? 'page' : undefined}
            className={`button button-sm ${value === type ? 'button-primary' : 'button-outline'}`}>
            {label}
          </Link>
        ))}
      </nav>

      {alertMsg && (
        <div className="alert alert-success" style={{ marginBottom: '1.5rem' }}>
          <CheckCircle size={18} />
          <span>{alertMsg}</span>
        </div>
      )}
      {deleteError && <p role="alert" className="alert alert-error">{deleteError}</p>}

      {/* Filter and Search Bar */}
      <div className="card" style={{ padding: '1rem', marginBottom: '1.5rem', backgroundColor: 'var(--color-surface-subtle)' }}>
        <form onSubmit={handleSearchSubmit} className="flex-between" style={{ flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', gap: '0.75rem', flex: 1, minWidth: '260px' }}>
            <div style={{ position: 'relative', width: '100%' }}>
              <input
                type="text"
                className="form-control"
                placeholder="Search reference, customer name, email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button type="submit" className="button button-primary">
              <Search size={16} /> Search
            </button>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--color-text-muted)' }}>Status:</span>
            <select
              className="form-select"
              style={{ width: 'auto' }}
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            >
              <option value="">All Statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="pending">Pending Payment</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <select className="form-select" aria-label="Filter by location" style={{ width: 'auto', maxWidth: '100%' }}
            value={locationFilter} onChange={(e) => { setLocationFilter(e.target.value); setPage(1); }}>
            <option value="">All locations</option>
            {locationOptions}
          </select>
        </form>
        {locationError && <p role="alert">{locationError}</p>}
      </div>

      {/* Table */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
        <button type="button" className="button button-danger button-sm"
          disabled={loading || deleting || Boolean(error) || selectedIds.length === 0}
          title={selectedIds.length === 0 ? 'Select eligible unpaid bookings to delete' : 'Delete selected bookings'}
          onClick={() => deleteBookings(selectedIds)}>
          <Trash2 size={14} /> Delete selected{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
        </button>
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>
                  <input type="checkbox" aria-label="Select all deletable bookings on this page"
                    checked={allSelected} disabled={loading || deleting || Boolean(error) || !deletableIds.length}
                    onChange={() => setSelectedIds(allSelected ? [] : deletableIds)} />
                </th>
                <th>Reference</th>
                <th>Learner</th>
                <th>Service Type</th>
                <th>{type === 'vort' ? 'Examiner' : type === 'lesson' ? 'Instructor' : 'Instructor / Examiner'}</th>
                <th>Date & Time</th>
                <th>Booking Area</th>
                <th>Price & Status</th>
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
              ) : error ? (
                <tr><td colSpan="9" role="alert">{error}</td></tr>
              ) : bookings.length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: '2rem' }}>
                    No bookings found matching current filters.
                  </td>
                </tr>
              ) : (
                bookings.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <input type="checkbox" aria-label={`Select booking ${b.booking_reference}`}
                        checked={selectedIds.includes(b.id)} disabled={deleting}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setSelectedIds((current) => checked ? [...current, b.id] : current.filter((id) => id !== b.id));
                        }} />
                    </td>
                    <td style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                      {b.booking_reference}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{b.customer?.name}</div>
                      <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{b.customer?.email}</div>
                    </td>
                    <td>{b.service_type?.name}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{b.instructor?.name ?? b.instructor_name_snapshot}</div>
                      <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{b.instructor?.car_model}</div>
                    </td>
                    <td>
                      <div>{new Date(b.start_time).toLocaleDateString()}</div>
                      <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                        {new Date(b.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </td>
                    <td style={{ fontSize: 'var(--font-size-xs)', maxWidth: '200px' }}>
                      <strong>{b.location?.test_centre_name || b.location?.name || '—'}</strong>
                      {b.location?.postcode && <div>{b.location.postcode} {b.location.state}</div>}
                    </td>
                    <td>
                      <div style={{ fontWeight: 700 }}>${b.price_snapshot} AUD</div>
                      {Array.isArray(b.vort_add_ons) && b.vort_add_ons.length > 0 && (
                        <div className="form-hint">
                          <strong>VORT add-ons</strong>
                          <ul style={{ paddingInlineStart: '1rem', marginBottom: '0.25rem' }}>
                            {b.vort_add_ons.map((item) => <li key={item.key}>{item.name}</li>)}
                          </ul>
                        </div>
                      )}
                      <span className={`badge ${b.booking_status === 'confirmed' ? 'badge-success' : b.booking_status === 'cancelled' ? 'badge-danger' : 'badge-warning'}`}>
                        {b.booking_status}
                      </span>
                      <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>
                        Pay: <strong>{b.booking_payment_type === 'package_credit' ? 'Credits' : b.payment_status}</strong>
                        {' · '}Cal: <strong>{b.google_sync_status || 'n/a'}</strong>
                        {Array.isArray(b.email_logs) && b.email_logs.length > 0 && (
                          <> · Email: <strong>{b.email_logs.every((e) => e.status === 'sent') ? 'sent' : b.email_logs.some((e) => e.status === 'failed') ? 'failed' : 'pending'}</strong></>
                        )}
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                        <button type="button" className="button button-danger button-sm"
                          aria-label={`Delete booking ${b.booking_reference}`}
                          title="Archive booking"
                          disabled={deleting} onClick={() => deleteBookings([b.id])}>
                          <Trash2 size={14} />
                        </button>
                        <button type="button" className="button button-sm button-outline" onClick={() => {
                          setEditLocationId(String(b.location_id ?? ''));
                          setLocationBooking(b);
                        }}>
                          Edit Location
                        </button>
                        <button
                          onClick={() => {
                            setEditingBooking(b);
                            setNewStatus(b.booking_status);
                            setStatusNotes(b.notes || '');
                          }}
                          className="button button-sm button-outline"
                          title="Change Status"
                        >
                          Status
                        </button>
                        <button
                          onClick={() => {
                            setReschedulingBooking(b);
                            setRescheduleStartTime(b.start_time.replace(' ', 'T').slice(0, 16));
                            setRescheduleEndTime(b.end_time.replace(' ', 'T').slice(0, 16));
                          }}
                          className="button button-sm button-outline"
                          title="Reschedule Date/Time"
                        >
                          Reschedule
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
      {!error && lastPage > 1 && (
        <nav aria-label="Booking pages" style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '1rem' }}>
          <button type="button" className="button button-sm button-outline" disabled={loading || deleting || page <= 1}
            onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {lastPage}</span>
          <button type="button" className="button button-sm button-outline" disabled={loading || deleting || page >= lastPage}
            onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}

      {locationBooking && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1150, padding: '1rem' }}>
          <div className="card" role="dialog" aria-modal="true" aria-labelledby="booking-location-title"
            style={{ width: '100%', maxWidth: '480px', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
            <h3 id="booking-location-title">Edit booking location</h3>
            <p>{locationBooking.booking_reference}</p>
            <form onSubmit={handleLocationSubmit}>
              <label className="form-group">
                <span className="form-label">Suburb, city or test centre</span>
                <select name="location_id" className="form-select" required value={editLocationId}
                  onChange={(event) => setEditLocationId(event.target.value)}>
                  <option value="">Select a location</option>
                  {locationOptions}
                  <option value="new">Add a new location</option>
                </select>
              </label>
              {editLocationId === 'new' && (
                <>
                  <label className="form-group">
                    <span className="form-label">Location type</span>
                    <select name="kind" className="form-select">
                      <option value="area">Suburb or city</option>
                      <option value="test_centre">Test centre</option>
                    </select>
                  </label>
                  <label className="form-group">
                    <span className="form-label">Name</span>
                    <input name="name" className="form-control" required maxLength={255} />
                  </label>
                  <label className="form-group">
                    <span className="form-label">Postcode</span>
                    <input name="postcode" className="form-control" required maxLength={10} />
                  </label>
                  <label className="form-group">
                    <span className="form-label">State</span>
                    <input name="state" className="form-control" required maxLength={10} defaultValue="SA" />
                  </label>
                </>
              )}
              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
                <button type="button" disabled={savingLocation} onClick={() => setLocationBooking(null)} className="button button-outline">Cancel</button>
                <button type="submit" disabled={savingLocation} className="button button-primary">
                  {savingLocation ? 'Saving…' : 'Save Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Status Modal */}
      {editingBooking && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1150, padding: '1rem' }}>
          <div className="card" style={{ maxWidth: '440px', width: '100%', padding: '2rem' }}>
            <h3>Update Booking Status</h3>
            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginBottom: '1.25rem' }}>
              Ref: <strong>{editingBooking.booking_reference}</strong> ({editingBooking.customer?.name})
            </p>

            <form onSubmit={handleStatusSubmit}>
              <div className="form-group">
                <label className="form-label">Select New Status</label>
                <select
                  className="form-select"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                >
                  <option value="pending">Pending Payment</option>
                  <option value="confirmed">Confirmed / Paid</option>
                  <option value="in_progress">In Progress / Active</option>
                  <option value="completed">Completed / Passed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Internal Notes</label>
                <textarea
                  className="form-control"
                  rows="3"
                  value={statusNotes}
                  onChange={(e) => setStatusNotes(e.target.value)}
                  placeholder="Notes from examiner or instructor scorecard..."
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
                <button type="button" onClick={() => setEditingBooking(null)} className="button button-outline">
                  Cancel
                </button>
                <button type="submit" disabled={updatingStatus} className="button button-primary">
                  {updatingStatus ? 'Saving...' : 'Save Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {reschedulingBooking && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1150, padding: '1rem' }}>
          <div className="card" style={{ maxWidth: '440px', width: '100%', padding: '2rem' }}>
            <h3>Reschedule Appointment</h3>
            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginBottom: '1.25rem' }}>
              Ref: <strong>{reschedulingBooking.booking_reference}</strong> (Instructor: {reschedulingBooking.instructor?.name ?? reschedulingBooking.instructor_name_snapshot})
            </p>

            <form onSubmit={handleRescheduleSubmit}>
              <div className="form-group">
                <label className="form-label">New Start Time</label>
                <input
                  type="datetime-local"
                  className="form-control"
                  required
                  value={rescheduleStartTime}
                  onChange={(e) => setRescheduleStartTime(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">New End Time</label>
                <input
                  type="datetime-local"
                  className="form-control"
                  required
                  value={rescheduleEndTime}
                  onChange={(e) => setRescheduleEndTime(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
                <button type="button" onClick={() => setReschedulingBooking(null)} className="button button-outline">
                  Cancel
                </button>
                <button type="submit" disabled={rescheduling} className="button button-primary">
                  {rescheduling ? 'Checking Slot...' : 'Confirm Reschedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

