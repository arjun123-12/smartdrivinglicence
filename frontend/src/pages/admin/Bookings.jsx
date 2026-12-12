import React, { useState, useEffect } from 'react';
import adminService from '../../services/adminService';
import api from '../../services/api';
import { Link } from 'react-router-dom';
import {
  Search,
  CheckCircle,
  RefreshCw,
  Trash2,
  List,
  Calendar as CalendarIcon,
  CalendarPlus,
  Clock,
  GraduationCap,
  MapPin,
  Edit3,
} from 'lucide-react';
import WeeklyScheduleGrid from '../../components/admin/WeeklyScheduleGrid';

const ADELAIDE_TZ = 'Australia/Adelaide';

function formatBookingDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-AU', {
    timeZone: ADELAIDE_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatBookingTimeRange(startStr, endStr) {
  if (!startStr) return '—';
  const s = new Date(startStr);
  if (Number.isNaN(s.getTime())) return '—';
  const fmt = (d) =>
    d.toLocaleTimeString('en-AU', {
      timeZone: ADELAIDE_TZ,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).toUpperCase();
  if (!endStr) return fmt(s);
  const e = new Date(endStr);
  return Number.isNaN(e.getTime()) ? fmt(s) : `${fmt(s)} - ${fmt(e)}`;
}

function getTypePillMeta(b) {
  if (b?.service_type?.is_test) {
    return { label: b?.vort_add_ons?.length ? 'VORT + Add-on' : 'VORT Test', cls: 'lm-pill--violet' };
  }
  if (b?.customer_package_id || b?.package_id) {
    return { label: b?.package?.name || 'Package', cls: 'lm-pill--violet' };
  }
  if (b?.learner_meta?.is_first_lesson) {
    return { label: 'Intro', cls: 'lm-pill--blue' };
  }
  return { label: b?.service_type?.name || 'Standard', cls: 'lm-pill--blue' };
}

function getInitials(name = '') {
  const parts = String(name || 'L').trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return String(name || 'L').slice(0, 1).toUpperCase();
}

export default function AdminBookings({ type = '' }) {
  const [bookings, setBookings] = useState([]);
  const [tab, setTab] = useState('upcoming'); // 'upcoming' | 'pending' | 'history' | 'all'
  const [tabCounts, setTabCounts] = useState({ upcoming: 0, pending: 0, history: 0, total: 0 });
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'calendar'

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
      params: {
        type,
        tab: viewMode === 'calendar' ? 'all' : tab,
        status: statusFilter,
        search: submittedSearch,
        location_id: locationFilter,
        per_page: viewMode === 'calendar' ? 100 : 15,
        page: viewMode === 'calendar' ? 1 : page,
      },
      skipDemoAuth: true,
      signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      if (viewMode === 'list' && page > data.data.last_page) {
        setPage(data.data.last_page);
        return;
      }
      setBookings(data.data.data || []);
      if (data.tab_counts) setTabCounts(data.tab_counts);
      setSelectedIds([]);
      setLastPage(data.data.last_page || 1);
    }).catch((err) => {
      if (!controller.signal.aborted) setError(err.response?.data?.message || 'Bookings could not load.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [type, tab, viewMode, statusFilter, submittedSearch, locationFilter, page, refresh]);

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
      {/* LicenceMate Top Header Row */}
      <div className="lm-page-head">
        <div>
          <h1 className="lm-page-title">
            {type === 'lesson' ? 'Lesson Bookings' : type === 'vort' ? 'VORT Test Bookings' : 'Bookings'}
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap', marginTop: '0.65rem' }}>
            <Link to={type === 'vort' ? '/book-test' : '/book-lesson'} target="_blank" className="lm-btn-green">
              <CalendarPlus size={15} /> Create Booking
            </Link>
            {[
              ['', '/admin/bookings', 'All'],
              ['lesson', '/admin/bookings/lessons', 'Lessons'],
              ['vort', '/admin/bookings/vort', 'VORT Tests'],
            ].map(([value, path, label]) => (
              <Link
                key={path}
                to={path}
                aria-current={value === type ? 'page' : undefined}
                className="lm-btn-outline"
                style={value === type ? { background: '#e9f6ec', borderColor: '#9ec5a8', color: '#146c2e' } : undefined}
              >
                {label}
              </Link>
            ))}
            <button onClick={loadBookings} disabled={deleting} className="lm-btn-outline">
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>

        {/* Top-right List | Calendar Switcher */}
        <div className="lm-head-actions">
          <div className="lm-segmented" role="group" aria-label="View mode">
            <button
              type="button"
              className={`lm-segmented-btn ${viewMode === 'list' ? 'is-active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              <List size={14} /> List
            </button>
            <button
              type="button"
              className={`lm-segmented-btn ${viewMode === 'calendar' ? 'is-active' : ''}`}
              onClick={() => setViewMode('calendar')}
            >
              <CalendarIcon size={14} /> Calendar
            </button>
          </div>
        </div>
      </div>

      {/* LicenceMate Underline Tabs */}
      {viewMode === 'list' && (
        <div className="lm-tabs-bar" role="tablist" aria-label="Booking timeframe">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'upcoming'}
            className={`lm-tab-btn ${tab === 'upcoming' ? 'is-active' : ''}`}
            onClick={() => { setTab('upcoming'); setPage(1); }}
          >
            <span>Upcoming Bookings</span>
            {tabCounts.upcoming > 0 && <span className="lm-tab-count is-neutral">{tabCounts.upcoming}</span>}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'pending'}
            className={`lm-tab-btn ${tab === 'pending' ? 'is-active' : ''}`}
            onClick={() => { setTab('pending'); setPage(1); }}
          >
            <span>Pending Proposals</span>
            {tabCounts.pending > 0 && <span className="lm-tab-count">{tabCounts.pending}</span>}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            className={`lm-tab-btn ${tab === 'history' ? 'is-active' : ''}`}
            onClick={() => { setTab('history'); setPage(1); }}
          >
            <span>Booking History</span>
            <span className="lm-tab-count">{tabCounts.history}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'all'}
            className={`lm-tab-btn ${tab === 'all' ? 'is-active' : ''}`}
            onClick={() => { setTab('all'); setPage(1); }}
          >
            <span>All Records</span>
            <span className="lm-tab-count is-neutral">{tabCounts.total}</span>
          </button>
        </div>
      )}

      {alertMsg && (
        <div className="alert alert-success" style={{ marginBottom: '1rem' }}>
          <CheckCircle size={18} />
          <span>{alertMsg}</span>
        </div>
      )}
      {deleteError && <p role="alert" className="alert alert-error">{deleteError}</p>}

      {/* Compact Filter Strip */}
      <form onSubmit={handleSearchSubmit} className="lm-filter-bar">
        <div style={{ display: 'flex', gap: '0.55rem', flex: 1, minWidth: '250px' }}>
          <div className="lm-search-input-wrap">
            <Search size={15} />
            <input
              type="text"
              className="lm-search-input"
              placeholder="Search ref, learner name, email, phone, or pickup address..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="submit" className="lm-btn-outline">Search</button>
        </div>

        <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="lm-select"
            aria-label="Filter by status"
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

          <select
            className="lm-select"
            aria-label="Filter by location"
            value={locationFilter}
            onChange={(e) => { setLocationFilter(e.target.value); setPage(1); }}
          >
            <option value="">All locations</option>
            {locationOptions}
          </select>

          {selectedIds.length > 0 && (
            <button
              type="button"
              className="button button-danger button-sm"
              disabled={loading || deleting || Boolean(error)}
              onClick={() => deleteBookings(selectedIds)}
            >
              <Trash2 size={14} /> Archive ({selectedIds.length})
            </button>
          )}
        </div>
      </form>
      {locationError && <p role="alert">{locationError}</p>}

      {/* Calendar Mode OR LicenceMate List Table */}
      {viewMode === 'calendar' ? (
        loading ? (
          <div className="lm-surface" style={{ padding: '3rem', textAlign: 'center' }}>
            <div className="loading-spinner" style={{ margin: '0 auto' }} />
          </div>
        ) : (
          <WeeklyScheduleGrid
            bookings={bookings}
            onSelectBooking={(b) => {
              setEditingBooking(b);
              setNewStatus(b.booking_status);
              setStatusNotes(b.notes || '');
            }}
          />
        )
      ) : (
        <div className="lm-surface">
          <div className="lm-table-scroll">
            <table className="lm-table">
              <thead>
                <tr>
                  <th style={{ width: '36px' }}>
                    <input
                      type="checkbox"
                      aria-label="Select all bookings on this page"
                      checked={allSelected}
                      disabled={loading || deleting || Boolean(error) || !deletableIds.length}
                      onChange={() => setSelectedIds(allSelected ? [] : deletableIds)}
                    />
                  </th>
                  <th>Booking</th>
                  <th>Learner</th>
                  <th>Date</th>
                  <th>Time</th>
                  <th>Pickup</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="9" style={{ textAlign: 'center', padding: '2.5rem' }}>
                      <div className="loading-spinner" style={{ margin: '0 auto' }} />
                    </td>
                  </tr>
                ) : error ? (
                  <tr><td colSpan="9" role="alert" style={{ padding: '1.5rem', color: '#b91c1c' }}>{error}</td></tr>
                ) : bookings.length === 0 ? (
                  <tr>
                    <td colSpan="9" style={{ textAlign: 'center', color: '#6b7d6f', padding: '2.5rem' }}>
                      No bookings found in this view.
                    </td>
                  </tr>
                ) : (
                  bookings.map((b) => {
                    const typePill = getTypePillMeta(b);
                    const meta = b.learner_meta || {};
                    const shortCode = String(b.booking_reference || b.id).slice(-8).toLowerCase();
                    const pickupDisplay =
                      b.pickup_address ||
                      (b.location
                        ? `${b.location.test_centre_name || b.location.name}${b.location.postcode ? ` ${b.location.postcode}` : ''}, ${b.location.state || 'SA'}`
                        : '—');
                    const statusClass =
                      b.booking_status === 'confirmed'
                        ? 'is-confirmed'
                        : b.booking_status === 'in_progress'
                          ? 'is-in_progress'
                          : b.booking_status === 'pending'
                            ? 'is-pending'
                            : b.booking_status === 'completed'
                              ? 'is-completed'
                              : 'is-cancelled';

                    return (
                      <tr key={b.id}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Select booking ${b.booking_reference}`}
                            checked={selectedIds.includes(b.id)}
                            disabled={deleting}
                            onChange={(event) => {
                              const checked = event.target.checked;
                              setSelectedIds((current) => checked ? [...current, b.id] : current.filter((id) => id !== b.id));
                            }}
                          />
                        </td>

                        <td>
                          <span className="lm-booking-code">{shortCode}</span>
                          <span className="lm-booking-subref">{b.booking_reference}</span>
                        </td>

                        <td>
                          <div className="lm-learner-cell">
                            <span className="lm-avatar-circle" aria-hidden="true">
                              {getInitials(b.customer?.name)}
                            </span>
                            <div>
                              <div className="lm-learner-name">{b.customer?.name || 'Guest Learner'}</div>
                              <div className="lm-learner-phone">
                                {b.customer?.phone || b.customer?.email || 'No contact'}
                              </div>
                              <div className="lm-chip-row">
                                {meta.is_first_lesson ? (
                                  <span className="lm-pill lm-pill--blue">
                                    <GraduationCap size={11} /> First lesson
                                  </span>
                                ) : (
                                  <>
                                    {Number(meta.upcoming_bookings_count || 0) > 0 && (
                                      <span className="lm-pill lm-pill--mint">
                                        <CalendarIcon size={11} /> {meta.upcoming_bookings_count} upcoming booking{meta.upcoming_bookings_count > 1 ? 's' : ''}
                                      </span>
                                    )}
                                    {Number(meta.remaining_hours || 0) > 0 && (
                                      <span className="lm-pill lm-pill--neutral">
                                        <Clock size={11} /> {meta.remaining_hours} hr{meta.remaining_hours === 1 ? '' : 's'} left
                                      </span>
                                    )}
                                  </>
                                )}
                                {b.instructor?.name && (
                                  <span className="lm-pill lm-pill--neutral" title="Assigned Instructor">
                                    {b.instructor.name}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>
                          {formatBookingDate(b.start_time)}
                        </td>

                        <td style={{ whiteSpace: 'nowrap', color: '#3f5044' }}>
                          {formatBookingTimeRange(b.start_time, b.end_time)}
                        </td>

                        <td style={{ maxWidth: '250px', fontSize: '0.8rem', color: '#334438' }}>
                          <div>{pickupDisplay}</div>
                        </td>

                        <td>
                          <span className={`lm-pill ${typePill.cls}`}>{typePill.label}</span>
                          {Array.isArray(b.vort_add_ons) && b.vort_add_ons.length > 0 && (
                            <div style={{ fontSize: '0.7rem', color: '#6b7d6f', marginTop: '3px' }}>
                              +{b.vort_add_ons.map((i) => i.name).join(', ')}
                            </div>
                          )}
                        </td>

                        <td>
                          <span className={`lm-status-pill ${statusClass}`}>
                            {String(b.booking_status || 'pending').replaceAll('_', ' ')}
                          </span>
                          <div style={{ fontSize: '0.71rem', color: '#708274', marginTop: '4px', whiteSpace: 'nowrap' }}>
                            ${b.price_snapshot} · {b.booking_payment_type === 'package_credit' ? 'Credit' : b.payment_status} · Cal: {b.google_sync_status || 'n/a'}
                          </div>
                        </td>

                        <td style={{ textAlign: 'right' }}>
                          <div className="lm-icon-actions">
                            <button
                              type="button"
                              className="lm-icon-btn"
                              onClick={() => {
                                setEditLocationId(String(b.location_id ?? ''));
                                setLocationBooking(b);
                              }}
                              title="Edit Location"
                            >
                              <MapPin size={12} /> Area
                            </button>
                            <button
                              type="button"
                              className="lm-icon-btn"
                              onClick={() => {
                                setEditingBooking(b);
                                setNewStatus(b.booking_status);
                                setStatusNotes(b.notes || '');
                              }}
                              title="Update Status"
                            >
                              <Edit3 size={12} /> Status
                            </button>
                            <button
                              type="button"
                              className="lm-icon-btn"
                              onClick={() => {
                                setReschedulingBooking(b);
                                setRescheduleStartTime(b.start_time.replace(' ', 'T').slice(0, 16));
                                setRescheduleEndTime(b.end_time.replace(' ', 'T').slice(0, 16));
                              }}
                              title="Reschedule"
                            >
                              <Clock size={12} /> Time
                            </button>
                            <button
                              type="button"
                              className="lm-icon-btn is-danger"
                              aria-label={`Delete booking ${b.booking_reference}`}
                              title="Archive booking"
                              disabled={deleting}
                              onClick={() => deleteBookings([b.id])}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {viewMode === 'list' && !error && lastPage > 1 && (
        <nav aria-label="Booking pages" style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', marginTop: '1rem' }}>
          <button type="button" className="lm-btn-outline" disabled={loading || deleting || page <= 1}
            onClick={() => setPage(page - 1)}>Previous</button>
          <span style={{ fontSize: '0.84rem', color: '#4b5c4f' }}>Page {page} of {lastPage}</span>
          <button type="button" className="lm-btn-outline" disabled={loading || deleting || page >= lastPage}
            onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}

      {/* Location Modal */}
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
