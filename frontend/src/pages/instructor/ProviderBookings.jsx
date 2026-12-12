import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import {
  Search,
  RefreshCw,
  List,
  Calendar as CalendarIcon,
  GraduationCap,
  Clock,
} from 'lucide-react';
import WeeklyScheduleGrid from '../../components/admin/WeeklyScheduleGrid';

function parseAdelaideWallAsUtc(raw) {
  if (!raw) return null;
  const iso = String(raw).replace(' ', 'T').slice(0, 19) + 'Z';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDate(raw) {
  const d = parseAdelaideWallAsUtc(raw);
  if (!d) return '—';
  return d.toLocaleDateString('en-AU', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatTimeRange(startRaw, endRaw) {
  const s = parseAdelaideWallAsUtc(startRaw);
  if (!s) return '—';
  const fmt = (d) =>
    d.toLocaleTimeString('en-AU', {
      timeZone: 'UTC',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).toUpperCase();
  const e = parseAdelaideWallAsUtc(endRaw);
  return e ? `${fmt(s)} - ${fmt(e)}` : fmt(s);
}

function getInitials(name = '') {
  const parts = String(name || 'S').trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return String(name || 'S').slice(0, 1).toUpperCase();
}

function getTypePill(b) {
  if (b?.service_type?.is_test) {
    return { label: b?.service_type?.name || 'VORT Test', cls: 'lm-pill--violet' };
  }
  if (b?.package?.name) {
    return { label: b.package.name, cls: 'lm-pill--violet' };
  }
  if (b?.learner_meta?.is_first_lesson) {
    return { label: 'Intro', cls: 'lm-pill--blue' };
  }
  return { label: b?.service_type?.name || 'Standard', cls: 'lm-pill--blue' };
}

export default function ProviderBookings({ isExaminer = false }) {
  const [bookings, setBookings] = useState([]);
  const [tab, setTab] = useState('upcoming');
  const [tabCounts, setTabCounts] = useState({ upcoming: 0, pending: 0, history: 0, total: 0 });
  const [viewMode, setViewMode] = useState('list');
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api.get('/instructors/me/bookings', {
      params: {
        tab: viewMode === 'calendar' ? 'all' : tab,
        search: submittedSearch,
        per_page: viewMode === 'calendar' ? 100 : 15,
        page: viewMode === 'calendar' ? 1 : page,
      },
      skipDemoAuth: true,
      signal: controller.signal,
    })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setBookings(data?.data || []);
        if (data?.tab_counts) setTabCounts(data.tab_counts);
        setLastPage(data?.last_page || 1);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not load your bookings right now.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [tab, viewMode, submittedSearch, page, reloadNonce]);

  const calendarBookings = bookings.map((b) => ({
    ...b,
    // Ensure WeeklyScheduleGrid aligns Adelaide wall-time accurately
    start_time: b.starts_at_raw ? b.starts_at_raw.replace(' ', 'T') + '+09:30' : b.start_time,
    end_time: b.ends_at_raw ? b.ends_at_raw.replace(' ', 'T') + '+09:30' : b.end_time,
  }));

  return (
    <div>
      <div className="lm-page-head">
        <div>
          <h1 className="lm-page-title">
            {isExaminer ? 'VORT Test Bookings' : 'Bookings'}
          </h1>
          <p className="lm-page-sub">
            {isExaminer
              ? 'Manage your scheduled VORT assessments and test history.'
              : 'Manage upcoming driving lessons, pending slots, and student history.'}
          </p>
        </div>

        <div className="lm-head-actions">
          <button type="button" className="lm-btn-outline" onClick={() => setReloadNonce((n) => n + 1)}>
            <RefreshCw size={14} /> Refresh
          </button>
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

      {viewMode === 'list' && (
        <div className="lm-tabs-bar" role="tablist">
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
        </div>
      )}

      <form
        onSubmit={(e) => { e.preventDefault(); setPage(1); setSubmittedSearch(search.trim()); }}
        className="lm-filter-bar"
      >
        <div className="lm-search-input-wrap">
          <Search size={15} />
          <input
            type="text"
            className="lm-search-input"
            placeholder="Search booking ref, learner name, phone, or pickup address..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button type="submit" className="lm-btn-outline">Search</button>
      </form>

      {viewMode === 'calendar' ? (
        loading ? (
          <div className="lm-surface" style={{ padding: '3rem', textAlign: 'center' }}>
            <div className="loading-spinner" style={{ margin: '0 auto' }} />
          </div>
        ) : (
          <WeeklyScheduleGrid bookings={calendarBookings} />
        )
      ) : (
        <div className="lm-surface">
          <div className="lm-table-scroll">
            <table className="lm-table">
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Learner</th>
                  <th>Date</th>
                  <th>Time</th>
                  <th>Pickup</th>
                  <th>Type</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '2.5rem' }}>
                      <div className="loading-spinner" style={{ margin: '0 auto' }} />
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan="7" role="alert" style={{ padding: '1.5rem', color: '#b91c1c' }}>{error}</td>
                  </tr>
                ) : bookings.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', color: '#6b7d6f', padding: '2.5rem' }}>
                      No bookings found in this view.
                    </td>
                  </tr>
                ) : (
                  bookings.map((b) => {
                    const meta = b.learner_meta || {};
                    const typePill = getTypePill(b);
                    const shortCode = String(b.booking_reference || b.id).slice(-8).toLowerCase();
                    const pickup =
                      b.pickup_address ||
                      (b.location
                        ? `${b.location.test_centre_name || b.location.name}${b.location.postcode ? ` ${b.location.postcode}` : ''}, ${b.location.state || 'SA'}`
                        : '—');

                    const statusCls =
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
                          <span className="lm-booking-code">{shortCode}</span>
                          <span className="lm-booking-subref">{b.booking_reference}</span>
                        </td>

                        <td>
                          <div className="lm-learner-cell">
                            <span className="lm-avatar-circle" aria-hidden="true">
                              {getInitials(b.customer?.name)}
                            </span>
                            <div>
                              <div className="lm-learner-name">{b.customer?.name || 'Learner'}</div>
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
                              </div>
                            </div>
                          </div>
                        </td>

                        <td style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>
                          {formatDate(b.starts_at_raw || b.start_time)}
                        </td>

                        <td style={{ whiteSpace: 'nowrap', color: '#3f5044' }}>
                          {formatTimeRange(b.starts_at_raw || b.start_time, b.ends_at_raw || b.end_time)}
                        </td>

                        <td style={{ maxWidth: '260px', fontSize: '0.82rem', color: '#334438' }}>
                          {pickup}
                        </td>

                        <td>
                          <span className={`lm-pill ${typePill.cls}`}>{typePill.label}</span>
                        </td>

                        <td>
                          <span className={`lm-status-pill ${statusCls}`}>
                            {String(b.booking_status || 'confirmed').replaceAll('_', ' ')}
                          </span>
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

      {viewMode === 'list' && lastPage > 1 && (
        <nav aria-label="Provider booking pages" style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', marginTop: '1rem' }}>
          <button type="button" className="lm-btn-outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span style={{ fontSize: '0.84rem', color: '#4b5c4f' }}>Page {page} of {lastPage}</span>
          <button type="button" className="lm-btn-outline" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}
    </div>
  );
}
