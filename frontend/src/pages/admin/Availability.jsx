import React, { useState, useEffect, useRef } from 'react';
import adminService from '../../services/adminService';
import bookingService from '../../services/bookingService';
import api from '../../services/api';
import { extractArray, safeArray } from '../../utils/apiHelpers';
import { useSearchParams } from 'react-router-dom';
import {
  Clock,
  Plus,
  Trash2,
  CheckCircle,
  Calendar,
  AlertCircle,
  MapPin,
  Search,
  Check,
  RefreshCw,
} from 'lucide-react';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function AdminAvailability() {
  const [searchParams] = useSearchParams();
  const [instructors, setInstructors] = useState([]);
  const [requestedId, setRequestedId] = useState(searchParams.get('instructor_id') || '');
  const [selectedInstructor, setSelectedInstructor] = useState(null);
  const selectedInstructorId = String(selectedInstructor?.id ?? '');
  const [locations, setLocations] = useState([]);
  const [locationIds, setLocationIds] = useState([]);
  const [services, setServices] = useState([]);
  const [testLocation, setTestLocation] = useState('');
  const [testService, setTestService] = useState('');
  const [tested, setTested] = useState(false);
  const [deletingException, setDeletingException] = useState(false);
  const [areaQuery, setAreaQuery] = useState('');
  const [schedules, setSchedules] = useState([]);
  const [exceptions, setExceptions] = useState([]);
  const [loading, setLoading] = useState(true);

  // Exception form
  const [exDate, setExDate] = useState('');
  const [leavePeriod, setLeavePeriod] = useState('full');
  const [leaveStart, setLeaveStart] = useState('09:00');
  const [leaveEnd, setLeaveEnd] = useState('12:00');
  const unavailableDateInput = useRef(null);
  const [exReason, setExReason] = useState('Personal leave / holiday');
  const [savingException, setSavingException] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [assigningLocations, setAssigningLocations] = useState(false);
  const [seedingSchedules, setSeedingSchedules] = useState(false);
  const [syncingGoogle, setSyncingGoogle] = useState(false);
  const [alertMsg, setAlertMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Live Slot Tester
  const [testDate, setTestDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [testSlots, setTestSlots] = useState([]);
  const [testingSlots, setTestingSlots] = useState(false);

  useEffect(() => {
    loadAvailability(requestedId);
  }, [requestedId]);

  useEffect(() => {
    if (!loading && searchParams.get('section') === 'unavailable-dates') {
      unavailableDateInput.current?.focus();
    }
  }, [loading, searchParams]);

  const loadAvailability = async (id = '') => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await adminService.getAvailability(id ? { instructor_id: id } : {});
      const provider = res.selected_instructor;
      const assigned = safeArray(provider?.locations);
      const matchingServices = safeArray(res.services).filter((service) => Boolean(service.is_test) === Boolean(provider?.is_examiner));
      setInstructors(safeArray(res.instructors));
      setSelectedInstructor(provider);
      setLocations(safeArray(res.locations));
      setLocationIds(assigned.map((location) => String(location.id)));
      setServices(matchingServices);
      setTestLocation(String(assigned[0]?.id ?? ''));
      setTestService(String(matchingServices[0]?.id ?? ''));
      setTestSlots([]);
      setTested(false);

      // Normalise schedules for all 7 days
      const rawScheds = extractArray(res?.schedules, []);
      const completeScheds = DAYS.map((_, dayIdx) => {
        const found = rawScheds.find((s) => s.day_of_week === dayIdx);
        return {
          day_of_week: dayIdx,
          start_time: found?.start_time ? found.start_time.slice(0, 8) : '08:00:00',
          end_time: found?.end_time ? found.end_time.slice(0, 8) : '17:30:00',
          is_active: found !== undefined ? Boolean(found.is_active) : true,
        };
      });

      setSchedules(completeScheds);
      setExceptions(extractArray(res?.exceptions, []));
    } catch (err) {
      setSelectedInstructor(null);
      setErrorMsg(err.response?.data?.message || 'Could not load provider availability.');
    } finally {
      setLoading(false);
    }
  };

  const handleScheduleChange = (dayOfWeek, field, value) => {
    setSchedules((prev) => {
      const list = safeArray(prev);
      const exists = list.some((s) => s.day_of_week === dayOfWeek);
      if (exists) {
        return list.map((s) => (s.day_of_week === dayOfWeek ? { ...s, [field]: value } : s));
      }
      return [
        ...list,
        {
          day_of_week: dayOfWeek,
          start_time: '08:00:00',
          end_time: '17:30:00',
          is_active: true,
          [field]: value,
        },
      ];
    });
  };

  const applyPreset = (presetType) => {
    setSchedules((prev) =>
      safeArray(prev).map((s) => {
        if (presetType === 'all7') {
          return { ...s, is_active: true, start_time: '08:00:00', end_time: '17:30:00' };
        }
        if (presetType === 'weekdays') {
          return {
            ...s,
            is_active: s.day_of_week >= 1 && s.day_of_week <= 5,
            start_time: '08:00:00',
            end_time: '17:30:00',
          };
        }
        if (presetType === 'weekend') {
          return {
            ...s,
            is_active: s.day_of_week === 0 || s.day_of_week === 6,
            start_time: '09:00:00',
            end_time: '16:00:00',
          };
        }
        return s;
      })
    );
    setAlertMsg(`Preset "${presetType}" applied to form. Click "Save Weekly Schedule" to confirm.`);
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    setSavingSchedule(true);
    setAlertMsg('');
    setErrorMsg('');
    try {
      await adminService.updateSchedule({
        instructor_id: selectedInstructorId,
        schedules: safeArray(schedules).map((s) => ({
          day_of_week: s.day_of_week,
          start_time: s.start_time.length === 5 ? s.start_time + ':00' : s.start_time,
          end_time: s.end_time.length === 5 ? s.end_time + ':00' : s.end_time,
          is_active: Boolean(s.is_active),
        })),
      });
      setAlertMsg('Weekly shift roster saved successfully for this instructor.');
      setTestSlots([]);
      setTested(false);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to update working hours schedule.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleAssignLocations = async () => {
    if (!selectedInstructorId) return;
    setAssigningLocations(true);
    setAlertMsg('');
    setErrorMsg('');
    try {
      const res = await adminService.assignLocations({
        instructor_id: selectedInstructorId,
        location_ids: locationIds,
      });
      setAlertMsg(res.message || 'Assigned suburbs and cities saved.');
      loadAvailability(selectedInstructorId);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to assign locations.');
    } finally {
      setAssigningLocations(false);
    }
  };

  const handleSeedSchedule = async () => {
    if (!confirm('Activate 7-day schedule (Mon-Sun 8:00 AM - 5:30 PM) for this instructor?')) return;
    setSeedingSchedules(true);
    setAlertMsg('');
    setErrorMsg('');
    try {
      const res = await adminService.seedDefaultSchedule(selectedInstructorId);
      setAlertMsg(res.message || '7-day schedule activated.');
      loadAvailability(selectedInstructorId);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to activate default schedule.');
    } finally {
      setSeedingSchedules(false);
    }
  };

  const handleAddException = async (e) => {
    e.preventDefault();
    if (!exDate) return;
    if (leavePeriod === 'partial' && leaveEnd <= leaveStart) {
      setErrorMsg('End time must be after start time.');
      return;
    }
    setSavingException(true);
    setAlertMsg('');
    setErrorMsg('');
    try {
      await adminService.createException({
        instructor_id: selectedInstructorId,
        date: exDate,
        start_time: leavePeriod === 'partial' ? leaveStart + ':00' : null,
        end_time: leavePeriod === 'partial' ? leaveEnd + ':00' : null,
        is_unavailable: true,
        reason: exReason,
      });
      setAlertMsg(`Unavailability saved for ${selectedInstructor.name}.`);
      setExDate('');
      loadAvailability(selectedInstructorId);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Could not save exception.');
    } finally {
      setSavingException(false);
    }
  };

  const handleDeleteException = async (id) => {
    setDeletingException(true);
    try {
      await adminService.deleteException(id);
      setAlertMsg('Exception removed.');
      loadAvailability(selectedInstructorId);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Could not delete exception.');
    } finally {
      setDeletingException(false);
    }
  };

  const handleAdminCalendarSync = async () => {
    if (!selectedInstructorId) return;
    setSyncingGoogle(true);
    setAlertMsg('');
    setErrorMsg('');
    try {
      const { data } = await api.post(`/admin/google-calendar/${selectedInstructorId}/sync`, {}, { skipDemoAuth: true });
      setAlertMsg(data?.message || 'Google Calendar synchronised.');
      await loadAvailability(selectedInstructorId);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Google Calendar sync failed.');
    } finally {
      setSyncingGoogle(false);
    }
  };

  const handleRunLiveTest = async () => {
    if (!testDate || !testLocation || !testService) return;
    setTestingSlots(true);
    setTested(false);
    setTestSlots([]);
    setErrorMsg('');
    try {
      const res = await bookingService.searchAvailability({
        service_type_id: testService,
        location_id: testLocation,
        date: testDate,
        instructor_id: selectedInstructorId,
      }, { allowMock: false });
      setTestSlots(extractArray(res?.slots, []));
      setTested(true);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Could not check live slots.');
    } finally {
      setTestingSlots(false);
    }
  };

  const busy = savingException || savingSchedule || assigningLocations || seedingSchedules || testingSlots || deletingException;

  const areasByKey = new Map();
  for (const location of locations) {
    if (location.is_test_centre || !location.name?.trim()) continue;
    const name = location.name.trim();
    const city = location.city?.trim();
    const key = [name, location.postcode, location.state]
      .map((part) => String(part ?? '').trim().replace(/\s+/g, ' ').toLowerCase()).join('|');
    const existing = areasByKey.get(key);
    if (existing) {
      existing.ids.push(String(location.id));
      if (!existing.city && city && city.toLowerCase() !== name.toLowerCase()) existing.city = city;
    } else {
      areasByKey.set(key, {
        key, name, postcode: location.postcode, state: location.state,
        city: city?.toLowerCase() === name.toLowerCase() ? '' : city,
        ids: [String(location.id)],
      });
    }
  }
  const areas = [...areasByKey.values()];
  const selectedAreaIds = new Set(locationIds);
  const selectedAreaCount = areas.filter((area) => area.ids.some((id) => selectedAreaIds.has(id))).length;
  const visibleAreas = areas.filter((area) =>
    [area.name, area.city, area.postcode, area.state].filter(Boolean).join(' ').toLowerCase().includes(areaQuery.trim().toLowerCase())
  );

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2>Instructor & Examiner Availability</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)', margin: 0 }}>
            Configure regular working shifts (Mon–Sun), Adelaide suburb coverage, and blackout dates for bookings
          </p>
        </div>

        {/* Instructor picker */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 700, color: 'var(--color-text-muted)' }}>
            Select instructor or examiner
          </span>
          <select
            className="form-select"
            style={{ width: 'auto', minWidth: '240px', fontWeight: 600 }}
            aria-label="Select instructor or examiner"
            value={requestedId || selectedInstructorId}
            disabled={loading || busy}
            onChange={(event) => {
              setAlertMsg('');
              setExDate('');
              setAreaQuery('');
              setLeavePeriod('full');
              setRequestedId(event.target.value);
            }}
          >
            {safeArray(instructors).map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.name} {inst.is_examiner ? '★ (VORT Examiner)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {alertMsg && (
        <div className="alert alert-success" style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle size={18} />
          <span>{alertMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="alert alert-error" style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertCircle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? <p role="status">Loading availability…</p> : !selectedInstructor ? (
        <button type="button" className="button button-outline" onClick={() => {
          if (requestedId) setRequestedId('');
          else loadAvailability();
        }}>Reload availability</button>
      ) : (
      <fieldset disabled={busy} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
      <legend style={{ marginBottom: '0.75rem', fontWeight: 700 }}>{selectedInstructor.name}</legend>

      {/* Google Calendar Status Card */}
      <div
        className="card"
        style={{
          padding: '1rem 1.35rem',
          marginBottom: '1rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span>Google Calendar:</span>
            <span
              className={`badge ${
                selectedInstructor.google_connection_status === 'connected'
                  ? 'badge-success'
                  : selectedInstructor.google_connection_status === 'reconnect_required'
                  ? 'badge-warning'
                  : 'badge-danger'
              }`}
            >
              {selectedInstructor.google_connection_status || 'disconnected'}
            </span>
            {selectedInstructor.google_account_email && (
              <span style={{ fontSize: '0.82rem', color: '#475569' }}>
                ({selectedInstructor.google_account_email})
              </span>
            )}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>
            Booking calendar: <strong>{selectedInstructor.google_booking_calendar_name || (selectedInstructor.is_examiner ? 'A1 Smart Driving - VORT Tests' : 'A1 Smart Driving - Driving Lessons')}</strong>
            {' · '}Buffer: <strong>{selectedInstructor.travel_buffer_minutes ?? 15} mins</strong>
            {selectedInstructor.google_last_synced_at && (
              <> · Last synced: {new Date(selectedInstructor.google_last_synced_at).toLocaleString('en-AU', { timeZone: 'Australia/Adelaide' })}</>
            )}
          </div>
        </div>
        {selectedInstructor.google_connection_status === 'connected' && (
          <button
            type="button"
            className="button button-sm button-primary"
            disabled={syncingGoogle}
            onClick={handleAdminCalendarSync}
          >
            <RefreshCw size={14} /> {syncingGoogle ? 'Syncing…' : 'Sync Google Calendar'}
          </button>
        )}
      </div>

      {/* Suburb Coverage & Fast Preset Banner */}
      <div
        className="card"
        style={{
          padding: '1.25rem 1.5rem',
          marginBottom: '1.5rem',
          backgroundColor: 'var(--color-surface-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '8px',
              backgroundColor: 'var(--color-primary-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--color-primary)',
            }}
          >
            <MapPin size={22} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
              Suburb & City Coverage
            </div>
            <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
              Assigned to{' '}
              <strong style={{ color: 'var(--color-primary)' }}>
                {selectedAreaCount} / {areas.length}
              </strong>{' '}
              suburbs and cities
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleSeedSchedule}
            disabled={seedingSchedules}
            className="button button-sm button-secondary"
            title="Ensure 7-day shifts are active (8:00 AM - 5:30 PM)"
          >
            <RefreshCw size={14} /> {seedingSchedules ? 'Activating...' : 'Activate Full 7-Day Shifts'}
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: '1.25rem', marginBottom: '1.5rem' }}>
        <div className="flex-between" style={{ gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
          <h3 style={{ margin: 0 }}>Assigned suburbs and cities</h3>
          <button type="button" className="button button-sm button-primary" onClick={handleAssignLocations} disabled={assigningLocations}>
            {assigningLocations ? 'Saving…' : 'Save Assigned Areas'}
          </button>
        </div>
        <input type="search" className="form-control" value={areaQuery} aria-label="Search suburbs and cities"
          placeholder="Search by suburb, city or postcode" onChange={(event) => setAreaQuery(event.target.value)} />
        <div className="grid grid-3" style={{ maxHeight: '19rem', overflowY: 'auto', gap: '0.5rem', marginTop: '0.75rem' }}>
          {visibleAreas.map((area) => {
            const checked = area.ids.some((id) => selectedAreaIds.has(id));
            return (
              <label key={area.key} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer',
                padding: '0.6rem 0.75rem', border: '1px solid var(--color-border)', borderRadius: '0.65rem',
                background: checked ? 'var(--color-primary-light)' : 'var(--color-surface-subtle)' }}>
                <input type="checkbox" checked={checked} disabled={assigningLocations} onChange={(event) => {
                  const enabled = event.target.checked;
                  setLocationIds((ids) => enabled ? [...new Set([...ids, ...area.ids])] : ids.filter((id) => !area.ids.includes(id)));
                }} />
                <span>
                  <strong>{area.name}</strong>
                  <small style={{ display: 'block', color: 'var(--color-text-muted)' }}>
                    {[area.city, area.state, area.postcode].filter(Boolean).join(' · ')}
                  </small>
                </span>
              </label>
            );
          })}
          {visibleAreas.length === 0 && <p>No matching suburbs or cities.</p>}
        </div>
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start', gap: '2rem' }}>
        {/* Weekly Shifts */}
        <div className="card" style={{ padding: '1.75rem' }}>
          <div className="flex-between" style={{ marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3 style={{ fontSize: '1.2rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Clock size={20} color="var(--color-secondary)" /> Regular Weekly Working Shifts
            </h3>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <button
                type="button"
                onClick={() => applyPreset('all7')}
                className="button button-xs button-outline"
                title="Mon to Sun 8:00 AM - 5:30 PM"
              >
                All 7 Days
              </button>
              <button
                type="button"
                onClick={() => applyPreset('weekdays')}
                className="button button-xs button-outline"
                title="Mon to Fri only"
              >
                Mon–Fri
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveSchedule}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {DAYS.map((dayName, dayIdx) => {
                const sched = schedules.find((s) => s.day_of_week === dayIdx) || {
                  day_of_week: dayIdx,
                  start_time: '08:00:00',
                  end_time: '17:30:00',
                  is_active: false,
                };

                return (
                  <div
                    key={dayIdx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.75rem',
                      padding: '0.75rem 1rem',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: sched.is_active ? 'var(--color-surface-subtle)' : '#f8fafc',
                      border: sched.is_active ? '1px solid var(--color-border)' : '1px dashed #cbd5e1',
                      opacity: sched.is_active ? 1 : 0.65,
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <label
                      style={{
                        width: '120px',
                        fontWeight: 700,
                        fontSize: 'var(--font-size-sm)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        cursor: 'pointer',
                        color: sched.is_active ? 'var(--color-primary)' : 'var(--color-text-muted)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(sched.is_active)}
                        onChange={(e) => handleScheduleChange(dayIdx, 'is_active', e.target.checked)}
                      />
                      {dayName}
                    </label>

                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flex: 1 }}>
                      <input
                        type="time"
                        className="form-control"
                        style={{ padding: '0.35rem 0.5rem', width: '130px', fontSize: '0.875rem' }}
                        disabled={!sched.is_active}
                        value={sched.start_time?.slice(0, 5) || '08:00'}
                        onChange={(e) => handleScheduleChange(dayIdx, 'start_time', e.target.value)}
                      />
                      <span style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>to</span>
                      <input
                        type="time"
                        className="form-control"
                        style={{ padding: '0.35rem 0.5rem', width: '130px', fontSize: '0.875rem' }}
                        disabled={!sched.is_active}
                        value={sched.end_time?.slice(0, 5) || '17:30'}
                        onChange={(e) => handleScheduleChange(dayIdx, 'end_time', e.target.value)}
                      />
                    </div>

                    <span
                      className={`badge ${sched.is_active ? 'badge-success' : 'badge-danger'}`}
                      style={{ fontSize: '10px' }}
                    >
                      {sched.is_active ? 'Active' : 'Day Off'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.5rem' }}>
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                * Appointments generate automatically within active shift hours.
              </span>
              <button type="submit" disabled={savingSchedule} className="button button-primary">
                {savingSchedule ? 'Saving...' : 'Save Weekly Schedule'}
              </button>
            </div>
          </form>
        </div>

        {/* Leave & Blackout Exceptions + Live Tester */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Add Blackout Date */}
          <div className="card" style={{ padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1.15rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Calendar size={18} color="var(--color-secondary)" /> Unavailable Dates
            </h3>
            <p>Block a specific date or time for {selectedInstructor.name}. Use Weekly Working Shifts for recurring days off.</p>

            <form onSubmit={handleAddException}>
              <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                <label htmlFor="unavailable-date" className="form-label" style={{ fontSize: 'var(--font-size-xs)' }}>Date *</label>
                <input
                  id="unavailable-date"
                  ref={unavailableDateInput}
                  type="date"
                  className="form-control"
                  required
                  min={new Intl.DateTimeFormat('sv-SE', { timeZone: 'Australia/Adelaide', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())}
                  value={exDate}
                  onChange={(e) => setExDate(e.target.value)}
                />
              </div>
              <label className="form-group">
                <span className="form-label">Unavailable for</span>
                <select className="form-select" value={leavePeriod} onChange={(event) => setLeavePeriod(event.target.value)}>
                  <option value="full">Full day</option>
                  <option value="partial">Specific hours</option>
                </select>
              </label>
              {leavePeriod === 'partial' && (
                <div className="grid grid-2">
                  <label className="form-group">
                    <span className="form-label">Start time (Adelaide)</span>
                    <input type="time" className="form-control" required value={leaveStart} onChange={(event) => setLeaveStart(event.target.value)} />
                  </label>
                  <label className="form-group">
                    <span className="form-label">End time (Adelaide)</span>
                    <input type="time" className="form-control" required value={leaveEnd} onChange={(event) => setLeaveEnd(event.target.value)} />
                  </label>
                </div>
              )}

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label" style={{ fontSize: 'var(--font-size-xs)' }}>Reason</label>
                <input
                  type="text"
                  className="form-control"
                  required
                  value={exReason}
                  onChange={(e) => setExReason(e.target.value)}
                  placeholder="e.g. Annual leave, vehicle service, medical"
                />
              </div>

              <button type="submit" disabled={savingException} className="button button-outline button-full">
                <Plus size={16} /> {savingException ? 'Saving…' : 'Save Unavailable Date'}
              </button>
            </form>

            {/* Exceptions list */}
            <div style={{ marginTop: '1.25rem', borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}>
              <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--color-text-muted)' }}>
                UPCOMING LEAVE ENTRIES ({safeArray(exceptions).length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {safeArray(exceptions).length === 0 ? (
                  <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                    No upcoming leave or blackout days registered.
                  </div>
                ) : (
                  safeArray(exceptions).map((ex) => (
                    <div
                      key={ex.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.5rem 0.75rem',
                        backgroundColor: 'var(--color-surface-subtle)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: 'var(--font-size-xs)',
                      }}
                    >
                      <div>
                        <strong>{new Date(ex.date.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-AU')}</strong>
                        {' · '}{ex.start_time && ex.end_time ? `${ex.start_time.slice(0, 5)}–${ex.end_time.slice(0, 5)}` : 'Full day'}
                        {' · '}{ex.reason}
                      </div>
                      <button
                        onClick={() => handleDeleteException(ex.id)}
                        className="button button-sm button-outline"
                        style={{ color: 'var(--color-error)', border: 'none', padding: '0.2rem 0.4rem' }}
                        title="Remove blackout"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Real-Time Live Slot Tester */}
          <div className="card" style={{ padding: '1.5rem', backgroundColor: '#fdfbf7', border: '1px solid var(--color-border)' }}>
            <div className="flex-between" style={{ marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Search size={16} color="var(--color-secondary)" /> Live Appointment Slot Tester
              </div>
            </div>
            <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', marginBottom: '0.75rem' }}>
              Preview customer booking slots generated in real time for this instructor:
            </p>

            <div style={{ display: 'grid', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <select className="form-select" aria-label="Service to test" value={testService}
                onChange={(event) => { setTestService(event.target.value); setTestSlots([]); setTested(false); }}>
                <option value="" disabled>Select a service</option>
                {services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
              </select>
              <select className="form-select" aria-label="Location to test" value={testLocation}
                onChange={(event) => { setTestLocation(event.target.value); setTestSlots([]); setTested(false); }}>
                <option value="" disabled>Select an assigned location</option>
                {safeArray(selectedInstructor.locations).map((location) => (
                  <option key={location.id} value={location.id}>{location.name} ({location.postcode})</option>
                ))}
              </select>
              <input
                type="date"
                className="form-control"
                style={{ fontSize: '0.85rem', padding: '0.35rem 0.5rem' }}
                value={testDate}
                min={new Date().toISOString().split('T')[0]}
                onChange={(e) => { setTestDate(e.target.value); setTestSlots([]); setTested(false); }}
              />
              <button
                type="button"
                onClick={handleRunLiveTest}
                disabled={testingSlots || !testService || !testLocation || !testDate}
                className="button button-sm button-outline"
              >
                {testingSlots ? 'Querying...' : 'Test Date'}
              </button>
            </div>

            {testSlots.length > 0 ? (
              <div>
                <div style={{ fontSize: '11px', color: 'var(--color-secondary)', fontWeight: 700, marginBottom: '0.4rem' }}>
                  ✓ {testSlots.length} Bookable Slots available on {testDate}:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', maxHeight: '120px', overflowY: 'auto' }}>
                  {testSlots.slice(0, 12).map((s, idx) => (
                    <span
                      key={idx}
                      style={{
                        padding: '0.2rem 0.45rem',
                        backgroundColor: '#ffffff',
                        border: '1px solid var(--color-border)',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: 600,
                      }}
                    >
                      {s.display_time} (${s.price})
                    </span>
                  ))}
                  {testSlots.length > 12 && (
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', alignSelf: 'center' }}>
                      +{testSlots.length - 12} more slots
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                {tested ? 'No bookable slots for this selection.' : 'Choose a service, location and date to check live slots.'}
              </div>
            )}
          </div>
        </div>
      </div>
      </fieldset>
      )}
    </div>
  );
}
