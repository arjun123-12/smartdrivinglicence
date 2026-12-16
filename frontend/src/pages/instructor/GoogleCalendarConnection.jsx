import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import FullCalendar from '@fullcalendar/react';
import classicThemePlugin from '@fullcalendar/react/themes/classic';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/classic/theme.css';
import '@fullcalendar/react/themes/classic/palette.css';
import {
  AlertTriangle,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlink,
} from 'lucide-react';
import api from '../../services/api';
import '../../styles/google-calendar.css';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function GoogleBrandMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.58-5.15 3.58-8.83z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.3A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.3V6.6H1.28a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1c.95-2.84 3.6-4.95 6.72-4.95z" />
    </svg>
  );
}

function formatAdelaideTimestamp(iso) {
  if (!iso) return 'Not synced yet';
  try {
    return new Date(iso).toLocaleString('en-AU', {
      timeZone: 'Australia/Adelaide',
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export default function GoogleCalendarConnection() {
  const [status, setStatus] = useState(null);
  const [activeTab, setActiveTab] = useState('calendar'); // 'calendar' | 'hours' | 'holidays' | 'settings'
  const [pending, setPending] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Local editable settings state
  const [selectedCalendars, setSelectedCalendars] = useState(['primary']);
  const [availabilityMode, setAvailabilityMode] = useState('weekly_hours');
  const [availabilityCalendarId, setAvailabilityCalendarId] = useState('');
  const [travelBuffer, setTravelBuffer] = useState(15);
  const [minNotice, setMinNotice] = useState('');
  const [schedules, setSchedules] = useState([]);

  // Leave / holiday form state
  const [exDate, setExDate] = useState('');
  const [leavePeriod, setLeavePeriod] = useState('full');
  const [leaveStart, setLeaveStart] = useState('09:00');
  const [leaveEnd, setLeaveEnd] = useState('12:00');
  const [exReason, setExReason] = useState('Personal leave / holiday');

  const initialized = useRef(false);

  const hydrateFromStatus = (data) => {
    setStatus(data);
    setSelectedCalendars(
      Array.isArray(data?.selected_calendars) && data.selected_calendars.length > 0
        ? data.selected_calendars
        : ['primary']
    );
    setAvailabilityMode(data?.google_availability_mode || 'weekly_hours');
    setAvailabilityCalendarId(data?.google_availability_calendar_id || '');
    setTravelBuffer(data?.travel_buffer_minutes ?? 15);
    setMinNotice(
      data?.min_booking_notice_hours !== null && data?.min_booking_notice_hours !== undefined
        ? String(data.min_booking_notice_hours)
        : ''
    );
    if (Array.isArray(data?.working_hours)) {
      setSchedules(
        DAYS.map((_, idx) => {
          const found = data.working_hours.find((w) => w.day_of_week === idx);
          return {
            day_of_week: idx,
            start_time: (found?.start_time || '08:30:00').slice(0, 8),
            end_time: (found?.end_time || '17:30:00').slice(0, 8),
            is_active: found ? Boolean(found.is_active) : true,
          };
        })
      );
    }
  };

  const loadStatus = async () => {
    try {
      const res = await api.get('/google-calendar/status');
      hydrateFromStatus(res.data);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Calendar connection could not be loaded.');
    }
  };

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    async function initialize() {
      const url = new URL(window.location.href);
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      const callbackStatus = url.searchParams.get('google_calendar');
      const callbackReason = url.searchParams.get('reason');
      const error = url.searchParams.get('error');

      if (code || state || error || callbackStatus || callbackReason) {
        for (const key of ['code', 'state', 'error', 'error_description', 'scope', 'authuser', 'prompt', 'google_calendar', 'reason']) {
          url.searchParams.delete(key);
        }
        window.history.replaceState(window.history.state, '', url);
      }

      try {
        if (callbackStatus === 'connected') {
          setMessage('Google Calendar connected and dedicated booking calendar initialised.');
        } else if (callbackStatus === 'cancelled' || error) {
          setErrorMsg('Google Calendar connection was cancelled.');
        } else if (callbackStatus === 'error') {
          setErrorMsg('Google Calendar authorization could not be completed. Please try connecting again.');
        }

        const response = code && state
          ? await api.post('/instructors/me/calendar/complete', { code, state })
          : await api.get('/google-calendar/status');

        hydrateFromStatus(response.data);
        if (code && state) {
          setMessage('Google Calendar connected successfully.');
        }
      } catch (err) {
        setErrorMsg(err.response?.data?.message || 'Calendar connection could not be loaded.');
        await loadStatus();
      } finally {
        setPending(false);
      }
    }

    initialize();
  }, []);

  async function connect() {
    setPending(true);
    setMessage('');
    setErrorMsg('');
    try {
      const response = await api.post('/google-calendar/connect', {
        return_to: window.location.pathname,
      });
      window.location.assign(response.data.url);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Could not start Google Calendar authorization.');
      setPending(false);
    }
  }

  async function disconnect() {
    if (!window.confirm('Disconnect your Google Calendar? Website bookings will still remain in A1 Smart Driving.')) {
      return;
    }
    setPending(true);
    setMessage('');
    setErrorMsg('');
    try {
      await api.post('/google-calendar/disconnect');
      await loadStatus();
      setMessage('Google Calendar disconnected.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Could not disconnect Google Calendar.');
    } finally {
      setPending(false);
    }
  }

  async function handleSyncNow() {
    setSyncing(true);
    setMessage('');
    setErrorMsg('');
    try {
      const res = await api.post('/google-calendar/sync');
      hydrateFromStatus(res.data);
      const summary = res.data?.sync_summary;
      setMessage(
        `Synced successfully (${summary?.busy_blocks_count ?? 0} busy block(s) verified${
          summary?.conflicts_detected ? `, ${summary.conflicts_detected} new conflict notice(s)` : ''
        }).`
      );
    } catch (err) {
      if (err.response?.data?.connection_status) {
        hydrateFromStatus(err.response.data);
      }
      setErrorMsg(err.response?.data?.message || 'Synchronisation failed.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleRefreshCalendars() {
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await api.get('/google-calendar/calendars');
      setStatus((prev) => ({
        ...prev,
        account_email: res.data.account_email ?? prev?.account_email,
        booking_calendar_id: res.data.booking_calendar_id ?? prev?.booking_calendar_id,
        calendars: res.data.calendars ?? prev?.calendars,
      }));
      setMessage('Refreshed Google Calendar list.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Unable to load Google Calendars.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSettings(extra = {}) {
    setSaving(true);
    setMessage('');
    setErrorMsg('');
    try {
      const payload = {
        selected_calendars: selectedCalendars,
        google_availability_mode: availabilityMode,
        google_availability_calendar_id: availabilityCalendarId || null,
        travel_buffer_minutes: Number(travelBuffer) || 0,
        min_booking_notice_hours: minNotice === '' ? null : Number(minNotice),
        ...extra,
      };
      const res = await api.put('/google-calendar/settings', payload);
      hydrateFromStatus(res.data);
      setMessage(res.data?.message || 'Settings saved.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Could not save calendar settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveWorkingHours(e) {
    e.preventDefault();
    const formattedSchedules = schedules.map((s) => ({
      day_of_week: s.day_of_week,
      start_time: s.start_time.length === 5 ? `${s.start_time}:00` : s.start_time,
      end_time: s.end_time.length === 5 ? `${s.end_time}:00` : s.end_time,
      is_active: Boolean(s.is_active),
    }));
    await handleSaveSettings({ schedules: formattedSchedules });
  }

  async function handleAddException(e) {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setErrorMsg('');
    try {
      await api.post('/google-calendar/exceptions', {
        date: exDate,
        start_time: leavePeriod === 'partial' ? leaveStart : null,
        end_time: leavePeriod === 'partial' ? leaveEnd : null,
        reason: exReason,
      });
      await loadStatus();
      setExDate('');
      setMessage('Holiday / unavailable time added.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Could not save unavailable date.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteException(id) {
    setSaving(true);
    setErrorMsg('');
    try {
      await api.delete(`/google-calendar/exceptions/${id}`);
      await loadStatus();
      setMessage('Unavailable entry removed.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Could not remove entry.');
    } finally {
      setSaving(false);
    }
  }

  async function handleResolveConflict(id) {
    setSaving(true);
    setErrorMsg('');
    try {
      await api.post(`/google-calendar/conflicts/${id}/resolve`);
      await loadStatus();
      setMessage('Conflict marked resolved.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Could not resolve conflict.');
    } finally {
      setSaving(false);
    }
  }

  const toggleCalendarSelection = (calId) => {
    setSelectedCalendars((prev) => {
      if (prev.includes(calId)) {
        const next = prev.filter((id) => id !== calId);
        return next.length > 0 ? next : prev;
      }
      return [...prev, calId];
    });
  };

  const fullCalendarEvents = useMemo(() => {
    const items = [];

    // 1. Confirmed / Active Website Bookings
    (status?.upcoming_bookings || []).forEach((b) => {
      const startIso = typeof b.start_time === 'string' ? b.start_time : '';
      const endIso = typeof b.end_time === 'string' ? b.end_time : '';
      if (!startIso || !endIso) return;
      items.push({
        id: `booking-${b.id}`,
        title: `${b.service_type?.is_test ? 'VORT Test' : 'Lesson'} · ${b.booking_reference}`,
        start: startIso,
        end: endIso,
        backgroundColor: b.google_sync_status === 'conflict' ? '#dc2626' : '#1B6C31',
        borderColor: b.google_sync_status === 'conflict' ? '#b91c1c' : '#145326',
        textColor: '#ffffff',
      });
    });

    // 1b. Google-Managed Availability Windows (when schedule mode = google_calendar)
    (status?.availability_blocks || []).forEach((win, idx) => {
      items.push({
        id: `avail-${idx}`,
        title: 'Available Shift (Google)',
        start: win.start,
        end: win.end,
        display: 'background',
        backgroundColor: '#bbf7d0',
      });
    });

    // 2. Sanitised Google Busy Blocks (no private event titles/descriptions)
    (status?.busy_blocks || []).forEach((blk, idx) => {
      items.push({
        id: `busy-${idx}`,
        title: 'Google Calendar Busy',
        start: blk.start,
        end: blk.end,
        backgroundColor: '#e2e8f0',
        borderColor: '#94a3b8',
        textColor: '#334155',
      });
    });

    // 3. Holiday / Unavailable Dates
    (status?.exceptions || []).forEach((ex) => {
      const d = String(ex.date).slice(0, 10);
      items.push({
        id: `ex-${ex.id}`,
        title: ex.reason || 'Unavailable',
        start: ex.start_time ? `${d}T${ex.start_time.slice(0, 8)}` : d,
        end: ex.end_time ? `${d}T${ex.end_time.slice(0, 8)}` : undefined,
        allDay: !(ex.start_time && ex.end_time),
        backgroundColor: '#fef3c7',
        borderColor: '#f59e0b',
        textColor: '#92400e',
      });
    });

    return items;
  }, [status]);

  const businessHours = useMemo(() => {
    return (schedules || [])
      .filter((s) => s.is_active)
      .map((s) => ({
        daysOfWeek: [s.day_of_week],
        startTime: s.start_time.slice(0, 5),
        endTime: s.end_time.slice(0, 5),
      }));
  }, [schedules]);

  const connStatus = status?.connection_status || 'disconnected';
  const badgeClass =
    connStatus === 'connected'
      ? 'is-connected'
      : connStatus === 'reconnect_required'
      ? 'is-reconnect'
      : connStatus === 'error'
      ? 'is-error'
      : 'is-disconnected';

  const badgeLabel =
    connStatus === 'connected'
      ? 'Connected'
      : connStatus === 'reconnect_required'
      ? 'Reconnect Required'
      : connStatus === 'error'
      ? 'Sync Attention Needed'
      : 'Disconnected';

  const openConflicts = status?.conflicts || [];

  return (
    <div className="sd-gc-shell">
      <section className="sd-gc-card" aria-label="Google Calendar & Availability">
        <div className="sd-gc-header">
          <div>
            <div className="sd-gc-title-row">
              <span className="sd-gc-google-icon">
                <GoogleBrandMark />
              </span>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0D2645' }}>
                  Calendar &amp; Availability
                </h2>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.84rem', color: '#64748b' }}>
                  Sync your personal Google Calendar free/busy schedule &amp; dedicated{' '}
                  <strong>{status?.booking_calendar_name || 'A1 Smart Driving'}</strong> calendar.
                </p>
              </div>
              <span className={`sd-gc-status-badge ${badgeClass}`}>{badgeLabel}</span>
            </div>
          </div>

          <div className="sd-gc-actions">
            {status?.configured && (
              <button
                type="button"
                className="sd-gc-google-btn"
                disabled={pending || syncing}
                onClick={connect}
              >
                <GoogleBrandMark />
                <span>
                  {connStatus === 'reconnect_required'
                    ? 'Reconnect Google Calendar'
                    : status?.connected
                    ? 'Switch Google Account'
                    : 'Connect Google Calendar'}
                </span>
              </button>
            )}

            {status?.connected && (
              <>
                <button
                  type="button"
                  className="button button-primary button-sm"
                  disabled={syncing || pending}
                  onClick={handleSyncNow}
                >
                  <RefreshCw size={14} /> {syncing ? 'Syncing…' : 'Sync Now'}
                </button>
                <button
                  type="button"
                  className="button button-outline button-sm"
                  disabled={pending || syncing}
                  onClick={disconnect}
                  style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                >
                  <Unlink size={14} /> Disconnect
                </button>
              </>
            )}
          </div>
        </div>

        <div className="sd-gc-privacy-banner" role="note" aria-label="Google Calendar data and privacy notice">
          <ShieldCheck size={18} />
          <div>
            <strong>Google Calendar Permissions &amp; Privacy:</strong> Connecting your Google Account grants A1 Smart Driving
            read-only Free/Busy availability access (<code>calendar.freebusy</code>), calendar list access
            (<code>calendar.calendarlist.readonly</code>), and access to app-created booking calendars
            (<code>calendar.app.created</code>). Only busy time intervals are read to prevent double bookings—private personal
            event titles and descriptions are not read or shown to learners. Disconnecting revokes your OAuth tokens and
            clears stored calendar cache data.{' '}
            <Link to="/privacy">Read our Privacy Policy</Link>.
          </div>
        </div>

        {status && !status.configured && (
          <div className="alert alert-warning" style={{ marginTop: '1rem' }}>
            <AlertTriangle size={18} />
            <span>
              Google Calendar OAuth is currently disabled or awaiting administrator credentials (`GOOGLE_CALENDAR_ENABLED`). You can still configure your working hours, travel buffer, and leave dates below.
            </span>
          </div>
        )}

        {message && (
          <div className="alert alert-success" role="status" style={{ marginTop: '1rem' }}>
            <CheckCircle2 size={18} />
            <span>{message}</span>
          </div>
        )}

        {(errorMsg || status?.sync_error) && (
          <div className="alert alert-error" role="alert" style={{ marginTop: '1rem' }}>
            <ShieldAlert size={18} />
            <span>{errorMsg || status?.sync_error}</span>
          </div>
        )}

        {openConflicts.length > 0 && (
          <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {openConflicts.map((c) => (
              <div
                key={c.id}
                className={`sd-gc-conflict-card ${c.severity === 'critical' ? 'is-critical' : ''}`}
              >
                <div>
                  <strong style={{ fontSize: '0.9rem', color: '#0D2645', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <AlertTriangle size={16} color={c.severity === 'critical' ? '#dc2626' : '#d97706'} />
                    {c.title}
                  </strong>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: '#475569' }}>
                    {c.details}
                  </p>
                </div>
                <button
                  type="button"
                  className="button button-sm button-outline"
                  disabled={saving}
                  onClick={() => handleResolveConflict(c.id)}
                >
                  Mark Resolved
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="sd-gc-meta-grid">
          <div className="sd-gc-meta-item">
            <span className="sd-gc-meta-label">Connected Google Account</span>
            <span className="sd-gc-meta-value">{status?.account_email || 'Not connected'}</span>
          </div>
          <div className="sd-gc-meta-item">
            <span className="sd-gc-meta-label">Dedicated Booking Calendar</span>
            <span className="sd-gc-meta-value">
              {status?.booking_calendar_id
                ? `${status?.booking_calendar_name} (Linked)`
                : status?.booking_calendar_name || 'Created automatically on connect'}
            </span>
          </div>
          <div className="sd-gc-meta-item">
            <span className="sd-gc-meta-label">Last Synchronisation</span>
            <span className="sd-gc-meta-value">{formatAdelaideTimestamp(status?.last_synced_at)}</span>
          </div>
          <div className="sd-gc-meta-item">
            <span className="sd-gc-meta-label">Buffer &amp; Notice</span>
            <span className="sd-gc-meta-value">
              {status?.travel_buffer_minutes ?? 15} min buffer · {status?.effective_notice_hours ?? 12} hr notice
            </span>
          </div>
        </div>

        <div className="sd-gc-tabs" role="tablist" aria-label="Calendar dashboard sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'calendar'}
            className={`sd-gc-tab ${activeTab === 'calendar' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('calendar')}
          >
            <CalendarDays size={15} /> Schedule View
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'hours'}
            className={`sd-gc-tab ${activeTab === 'hours' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('hours')}
          >
            <Clock size={15} /> Working Hours
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'holidays'}
            className={`sd-gc-tab ${activeTab === 'holidays' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('holidays')}
          >
            <Calendar size={15} /> Holidays &amp; Leave ({status?.exceptions?.length ?? 0})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'settings'}
            className={`sd-gc-tab ${activeTab === 'settings' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            <Settings size={15} /> Calendars &amp; Buffers
          </button>
        </div>

        {/* TAB 1: INTERACTIVE FULLCALENDAR SCHEDULE */}
        {activeTab === 'calendar' && (
          <div className="sd-gc-fc-wrap">
            <FullCalendar
              plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, classicThemePlugin]}
              initialView="timeGridWeek"
              headerToolbar={{
                left: 'prev,next today',
                center: 'title',
                right: 'dayGridMonth,timeGridWeek,timeGridDay',
              }}
              timeZone="local"
              slotMinTime="06:00:00"
              slotMaxTime="21:00:00"
              allDaySlot={true}
              height="auto"
              nowIndicator={true}
              businessHours={businessHours}
              events={fullCalendarEvents}
            />
          </div>
        )}

        {/* TAB 2: WEEKLY WORKING HOURS & GOOGLE AVAILABILITY CALENDAR */}
        {activeTab === 'hours' && (
          <form onSubmit={handleSaveWorkingHours} style={{ marginTop: '1rem' }}>
            {status?.connected && (
              <div style={{ marginBottom: '1rem', padding: '0.9rem 1rem', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <div>
                    <strong style={{ display: 'block', fontSize: '0.9rem', color: '#0D2645' }}>
                      Availability Schedule Source
                    </strong>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      Choose website weekly hours or manage your bookable working shifts directly in Google Calendar.
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`button button-xs ${availabilityMode === 'weekly_hours' ? 'button-primary' : 'button-outline'}`}
                      disabled={saving}
                      onClick={() => {
                        setAvailabilityMode('weekly_hours');
                        handleSaveSettings({ google_availability_mode: 'weekly_hours' });
                      }}
                    >
                      Website Weekly Hours
                    </button>
                    <button
                      type="button"
                      className={`button button-xs ${availabilityMode === 'google_calendar' ? 'button-primary' : 'button-outline'}`}
                      disabled={saving}
                      onClick={() => {
                        setAvailabilityMode('google_calendar');
                        handleSaveSettings({
                          google_availability_mode: 'google_calendar',
                          create_availability_calendar: !status?.google_availability_calendar_id,
                        });
                      }}
                    >
                      Google Calendar Working Hours
                    </button>
                  </div>
                </div>

                {availabilityMode === 'google_calendar' && (
                  <div style={{ marginTop: '0.85rem', paddingTop: '0.85rem', borderTop: '1px solid #e2e8f0', fontSize: '0.83rem', color: '#334155' }}>
                    <p style={{ margin: '0 0 0.5rem' }}>
                      <strong>How Google-managed availability works:</strong> Explicit events added in{' '}
                      <strong>{status?.google_availability_calendar_name || 'A1 Smart Driving - Availability'}</strong>{' '}
                      define bookable working windows. Busy events from your selected personal calendars, website bookings, holidays, and travel buffers are automatically subtracted. Days with no availability events show zero bookable slots.
                    </p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                      <select
                        className="form-select"
                        style={{ maxWidth: '340px' }}
                        aria-label="Availability calendar"
                        value={availabilityCalendarId}
                        onChange={(e) => setAvailabilityCalendarId(e.target.value)}
                      >
                        <option value="">
                          {status?.google_availability_calendar_id
                            ? `Dedicated: ${status.google_availability_calendar_name}`
                            : 'Create dedicated A1 Smart Driving - Availability'}
                        </option>
                        {(status?.calendars || [])
                          .filter((c) => !c.is_booking_calendar)
                          .map((cal) => (
                            <option key={cal.id} value={cal.id}>
                              {cal.summary} {cal.is_availability_calendar ? '(A1 Availability)' : ''}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        className="button button-primary button-sm"
                        disabled={saving}
                        onClick={() =>
                          handleSaveSettings({
                            google_availability_mode: 'google_calendar',
                            create_availability_calendar: !availabilityCalendarId,
                          })
                        }
                      >
                        {saving ? 'Saving…' : 'Apply Google Availability'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {availabilityMode === 'weekly_hours' && (
              <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <p style={{ margin: 0, fontSize: '0.85rem', color: '#475569' }}>
                Set your regular Adelaide weekly hours. Customers can only book slots within active hours minus bookings, holidays, and Google Busy times.
              </p>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  type="button"
                  className="button button-xs button-outline"
                  onClick={() =>
                    setSchedules((prev) =>
                      prev.map((s) => ({
                        ...s,
                        is_active: s.day_of_week >= 1 && s.day_of_week <= 5,
                      }))
                    )
                  }
                >
                  Mon–Fri
                </button>
                <button
                  type="button"
                  className="button button-xs button-outline"
                  onClick={() => setSchedules((prev) => prev.map((s) => ({ ...s, is_active: true })))}
                >
                  All 7 Days
                </button>
              </div>
            </div>

            <div className="sd-gc-schedule-rows">
              {DAYS.map((dayName, idx) => {
                const row = schedules.find((s) => s.day_of_week === idx) || {
                  day_of_week: idx,
                  start_time: '08:30:00',
                  end_time: '17:30:00',
                  is_active: true,
                };
                return (
                  <div key={idx} className={`sd-gc-schedule-row ${row.is_active ? '' : 'is-off'}`}>
                    <label style={{ width: '125px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={row.is_active}
                        onChange={(e) =>
                          setSchedules((prev) =>
                            prev.map((s) => (s.day_of_week === idx ? { ...s, is_active: e.target.checked } : s))
                          )
                        }
                      />
                      {dayName}
                    </label>
                    <input
                      type="time"
                      className="form-control"
                      style={{ width: '130px', padding: '0.35rem 0.5rem' }}
                      disabled={!row.is_active}
                      value={row.start_time.slice(0, 5)}
                      onChange={(e) =>
                        setSchedules((prev) =>
                          prev.map((s) => (s.day_of_week === idx ? { ...s, start_time: `${e.target.value}:00` } : s))
                        )
                      }
                    />
                    <span style={{ color: '#64748b', fontSize: '0.84rem' }}>to</span>
                    <input
                      type="time"
                      className="form-control"
                      style={{ width: '130px', padding: '0.35rem 0.5rem' }}
                      disabled={!row.is_active}
                      value={row.end_time.slice(0, 5)}
                      onChange={(e) =>
                        setSchedules((prev) =>
                          prev.map((s) => (s.day_of_week === idx ? { ...s, end_time: `${e.target.value}:00` } : s))
                        )
                      }
                    />
                    <span className={`badge ${row.is_active ? 'badge-success' : 'badge-danger'}`} style={{ marginLeft: 'auto' }}>
                      {row.is_active ? 'Available' : 'Day Off'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="button button-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save Working Hours'}
              </button>
            </div>
              </>
            )}
          </form>
        )}

        {/* TAB 3: HOLIDAYS & LEAVE */}
        {activeTab === 'holidays' && (
          <div style={{ marginTop: '1rem' }}>
            <form onSubmit={handleAddException} className="grid grid-2" style={{ gap: '0.85rem', alignItems: 'end' }}>
              <label className="form-group" style={{ marginBottom: 0 }}>
                <span className="form-label">Date (Adelaide) *</span>
                <input
                  type="date"
                  className="form-control"
                  required
                  value={exDate}
                  min={new Intl.DateTimeFormat('sv-SE', { timeZone: 'Australia/Adelaide' }).format(new Date())}
                  onChange={(e) => setExDate(e.target.value)}
                />
              </label>

              <label className="form-group" style={{ marginBottom: 0 }}>
                <span className="form-label">Period</span>
                <select className="form-select" value={leavePeriod} onChange={(e) => setLeavePeriod(e.target.value)}>
                  <option value="full">Full Day Off</option>
                  <option value="partial">Specific Hours</option>
                </select>
              </label>

              {leavePeriod === 'partial' && (
                <>
                  <label className="form-group" style={{ marginBottom: 0 }}>
                    <span className="form-label">Start Time</span>
                    <input type="time" className="form-control" required value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} />
                  </label>
                  <label className="form-group" style={{ marginBottom: 0 }}>
                    <span className="form-label">End Time</span>
                    <input type="time" className="form-control" required value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} />
                  </label>
                </>
              )}

              <label className="form-group" style={{ marginBottom: 0 }}>
                <span className="form-label">Reason</span>
                <input
                  type="text"
                  className="form-control"
                  required
                  value={exReason}
                  onChange={(e) => setExReason(e.target.value)}
                  placeholder="Holiday, personal appointment, car service..."
                />
              </label>

              <button type="submit" className="button button-primary" disabled={saving}>
                <Plus size={15} /> {saving ? 'Saving…' : 'Block Date / Leave'}
              </button>
            </form>

            <div style={{ marginTop: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {(status?.exceptions || []).length === 0 ? (
                <p style={{ color: '#64748b', fontSize: '0.86rem', margin: 0 }}>
                  No upcoming holidays or leave dates scheduled.
                </p>
              ) : (
                status.exceptions.map((ex) => (
                  <div
                    key={ex.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '0.6rem 0.85rem',
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px',
                      background: '#f8fafc',
                      fontSize: '0.86rem',
                    }}
                  >
                    <div>
                      <strong>{new Date(String(ex.date).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-AU')}</strong>
                      {' · '}
                      {ex.start_time && ex.end_time ? `${ex.start_time.slice(0, 5)}–${ex.end_time.slice(0, 5)}` : 'Full day'}
                      {' · '}
                      {ex.reason}
                    </div>
                    <button
                      type="button"
                      className="button button-sm button-outline"
                      onClick={() => handleDeleteException(ex.id)}
                      aria-label={`Remove ${ex.reason}`}
                      style={{ color: '#dc2626', borderColor: '#fecaca' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 4: GOOGLE CALENDARS, DEDICATED BOOKING CALENDAR & BUFFERS */}
        {activeTab === 'settings' && (
          <div style={{ marginTop: '1rem' }}>
            {status?.connected && (
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1rem', color: '#0D2645' }}>
                      Calendars Checked for Availability (Free/Busy)
                    </h4>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                      Busy times on any selected calendar block customer slots automatically. Website bookings are created exclusively inside{' '}
                      <strong>{status.booking_calendar_name}</strong>.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem' }}>
                    <button type="button" className="button button-sm button-outline" disabled={saving} onClick={handleRefreshCalendars}>
                      <RefreshCw size={13} /> Refresh List
                    </button>
                    {!status?.booking_calendar_id && (
                      <button
                        type="button"
                        className="button button-sm button-primary"
                        disabled={saving}
                        onClick={() => handleSaveSettings({ create_booking_calendar: true })}
                      >
                        <CalendarCheck size={13} /> Create Dedicated Calendar
                      </button>
                    )}
                  </div>
                </div>

                <div className="sd-gc-calendar-list">
                  {(status?.calendars?.length > 0 ? status.calendars : [{ id: 'primary', summary: 'Primary Calendar', primary: true }])
                    .filter((cal) => !cal.is_availability_calendar && cal.id !== status?.google_availability_calendar_id)
                    .map((cal) => {
                    const isChecked = selectedCalendars.includes(cal.id);
                    return (
                      <label key={cal.id} className={`sd-gc-calendar-item ${isChecked ? 'is-selected' : ''}`}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleCalendarSelection(cal.id)}
                        />
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ display: 'block', fontSize: '0.86rem', color: '#0D2645', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {cal.summary}
                          </strong>
                          <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                            {cal.is_booking_calendar
                              ? 'A1 Booking Calendar'
                              : cal.primary
                              ? 'Primary Personal Calendar'
                              : cal.access_role || 'Calendar'}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-2" style={{ gap: '1rem' }}>
              <label className="form-group">
                <span className="form-label">Travel Buffer Between Bookings</span>
                <select
                  className="form-select"
                  value={travelBuffer}
                  onChange={(e) => setTravelBuffer(Number(e.target.value))}
                >
                  {[0, 10, 15, 20, 30, 45, 60].map((mins) => (
                    <option key={mins} value={mins}>
                      {mins === 0 ? 'No buffer (0 mins)' : `${mins} minutes`}
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-group">
                <span className="form-label">Minimum Booking Notice (Hours)</span>
                <select
                  className="form-select"
                  value={minNotice}
                  onChange={(e) => setMinNotice(e.target.value)}
                >
                  <option value="">Use Default ({status?.effective_notice_hours ?? 12} hours)</option>
                  {[2, 4, 6, 12, 24, 36, 48, 72].map((hrs) => (
                    <option key={hrs} value={String(hrs)}>
                      {hrs} hours notice
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {Array.isArray(status?.service_durations) && status.service_durations.length > 0 && (
              <div style={{ marginTop: '0.5rem', marginBottom: '1rem', padding: '0.85rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', marginBottom: '0.4rem' }}>
                  Active Service Durations ({status?.is_examiner ? 'VORT Tests' : 'Driving Lessons'})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {status.service_durations.map((svc) => (
                    <span key={svc.id} className="badge badge-info">
                      {svc.name} · {svc.default_duration_minutes} mins
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="button button-primary"
                disabled={saving}
                onClick={() => handleSaveSettings()}
              >
                {saving ? 'Saving…' : 'Save Calendar & Buffer Settings'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
