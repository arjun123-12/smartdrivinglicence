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
  RefreshCw,
  Eye,
  Sliders,
  CalendarX,
} from 'lucide-react';
import WeeklyScheduleGrid from '../../components/admin/WeeklyScheduleGrid';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function AdminAvailability() {
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() =>
    searchParams.get('section') === 'unavailable-dates' ? 'overrides' : 'preview'
  );
  const [instructors, setInstructors] = useState([]);
  const [requestedId, setRequestedId] = useState(searchParams.get('instructor_id') || '');
  const [selectedInstructor, setSelectedInstructor] = useState(null);
  const selectedInstructorId = String(selectedInstructor?.id ?? '');
  const [providerBookings, setProviderBookings] = useState([]);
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
    if (!selectedInstructorId) return;
    api.get('/admin/bookings', {
      params: { instructor_id: selectedInstructorId, tab: 'all', per_page: 100 },
      skipDemoAuth: true,
    })
      .then(({ data }) => {
        setProviderBookings(data?.data?.data || []);
      })
      .catch(() => setProviderBookings([]));
  }, [selectedInstructorId]);

  useEffect(() => {
    if (!loading && searchParams.get('section') === 'unavailable-dates') {
      setActiveTab('overrides');
      setTimeout(() => unavailableDateInput.current?.focus(), 60);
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
      {/* Top Tabs + Provider Switcher matching LicenceMate Availability */}
      <div className="lm-tabs-bar" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '1.4rem', flexWrap: 'wrap' }}>
          {[
            ['preview', 'Preview', Eye],
            ['rules', 'Weekly Rules', Sliders],
            ['overrides', 'Add/Remove Times', CalendarX],
            ['sync', 'Calendar Sync', RefreshCw],
          ].map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              className={`lm-tab-btn ${activeTab === key ? 'is-active' : ''}`}
              onClick={() => setActiveTab(key)}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div style={{ paddingBottom: '0.45rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <select
            className="lm-select"
            style={{ minWidth: '220px', fontWeight: 600 }}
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
        <div className="alert alert-success" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle size={18} />
          <span>{alertMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="alert alert-error" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertCircle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="lm-surface" style={{ padding: '3rem', textAlign: 'center' }}>
          <div className="loading-spinner" style={{ margin: '0 auto' }} />
        </div>
      ) : !selectedInstructor ? (
        <button type="button" className="lm-btn-outline" onClick={() => {
          if (requestedId) setRequestedId('');
          else loadAvailability();
        }}>Reload availability</button>
      ) : (
        <fieldset disabled={busy} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
          {/* TAB 1: Bookings Calendar Preview (Screenshot 3) */}
          {activeTab === 'preview' && (
            <div>
              <div className="lm-page-head" style={{ marginBottom: '0.85rem' }}>
                <div>
                  <h2 className="lm-page-title" style={{ fontSize: '1.35rem' }}>Bookings Calendar</h2>
                  <p className="lm-page-sub">
                    View {selectedInstructor.name}&apos;s live bookings against weekly working rules and blocked times.
                  </p>
                </div>
                <div className="lm-head-actions">
                  <span className="lm-pill lm-pill--mint">Booked Lesson / VORT</span>
                  <span className="lm-pill lm-pill--rose">Blocked / Leave</span>
                </div>
              </div>

              <WeeklyScheduleGrid
                bookings={providerBookings}
                exceptions={exceptions}
                schedules={schedules}
              />
            </div>
          )}

          {/* TAB 2: Weekly Working Rules & Suburb Coverage */}
          {activeTab === 'rules' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="lm-surface" style={{ padding: '1.35rem' }}>
                <div className="flex-between" style={{ marginBottom: '1.15rem', flexWrap: 'wrap', gap: '0.65rem' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#132217' }}>Regular Weekly Working Shifts</h3>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#647569' }}>
                      Appointments generate automatically within active shift hours in Australia/Adelaide time.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <button type="button" onClick={() => applyPreset('all7')} className="lm-btn-outline">All 7 Days</button>
                    <button type="button" onClick={() => applyPreset('weekdays')} className="lm-btn-outline">Mon–Fri</button>
                    <button type="button" onClick={handleSeedSchedule} disabled={seedingSchedules} className="lm-btn-green">
                      <RefreshCw size={14} /> {seedingSchedules ? 'Activating...' : 'Activate 7-Day Default'}
                    </button>
                  </div>
                </div>

                <form onSubmit={handleSaveSchedule}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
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
                            padding: '0.7rem 1rem',
                            borderRadius: '10px',
                            backgroundColor: sched.is_active ? '#f7faf7' : '#f9fafb',
                            border: sched.is_active ? '1px solid #d9e6dc' : '1px dashed #cbd5e1',
                            opacity: sched.is_active ? 1 : 0.68,
                            flexWrap: 'wrap',
                          }}
                        >
                          <label
                            style={{
                              width: '125px',
                              fontWeight: 700,
                              fontSize: '0.86rem',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.5rem',
                              cursor: 'pointer',
                              color: sched.is_active ? '#146c2e' : '#64748b',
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
                              style={{ padding: '0.35rem 0.5rem', width: '130px', fontSize: '0.86rem' }}
                              disabled={!sched.is_active}
                              value={sched.start_time?.slice(0, 5) || '08:00'}
                              onChange={(e) => handleScheduleChange(dayIdx, 'start_time', e.target.value)}
                            />
                            <span style={{ color: '#647569', fontSize: '0.84rem' }}>to</span>
                            <input
                              type="time"
                              className="form-control"
                              style={{ padding: '0.35rem 0.5rem', width: '130px', fontSize: '0.86rem' }}
                              disabled={!sched.is_active}
                              value={sched.end_time?.slice(0, 5) || '17:30'}
                              onChange={(e) => handleScheduleChange(dayIdx, 'end_time', e.target.value)}
                            />
                          </div>

                          <span className={`lm-pill ${sched.is_active ? 'lm-pill--mint' : 'lm-pill--rose'}`}>
                            {sched.is_active ? 'Active' : 'Day Off'}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.15rem' }}>
                    <button type="submit" disabled={savingSchedule} className="lm-btn-green">
                      {savingSchedule ? 'Saving...' : 'Save Weekly Schedule'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="lm-surface" style={{ padding: '1.35rem' }}>
                <div className="flex-between" style={{ gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#132217' }}>
                      Assigned Suburbs &amp; Cities ({selectedAreaCount} / {areas.length})
                    </h3>
                  </div>
                  <button type="button" className="lm-btn-green" onClick={handleAssignLocations} disabled={assigningLocations}>
                    <MapPin size={14} /> {assigningLocations ? 'Saving…' : 'Save Assigned Areas'}
                  </button>
                </div>
                <input
                  type="search"
                  className="lm-search-input"
                  value={areaQuery}
                  aria-label="Search suburbs and cities"
                  placeholder="Search by suburb, city or postcode..."
                  style={{ maxWidth: '380px', paddingLeft: '0.85rem' }}
                  onChange={(event) => setAreaQuery(event.target.value)}
                />
                <div className="grid grid-3" style={{ maxHeight: '19rem', overflowY: 'auto', gap: '0.5rem', marginTop: '0.85rem' }}>
                  {visibleAreas.map((area) => {
                    const checked = area.ids.some((id) => selectedAreaIds.has(id));
                    return (
                      <label
                        key={area.key}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.6rem',
                          cursor: 'pointer',
                          padding: '0.55rem 0.75rem',
                          border: checked ? '1px solid #8fc99e' : '1px solid #e4ebe4',
                          borderRadius: '10px',
                          background: checked ? '#eff8f1' : '#ffffff',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={assigningLocations}
                          onChange={(event) => {
                            const enabled = event.target.checked;
                            setLocationIds((ids) => enabled ? [...new Set([...ids, ...area.ids])] : ids.filter((id) => !area.ids.includes(id)));
                          }}
                        />
                        <span>
                          <strong style={{ fontSize: '0.84rem' }}>{area.name}</strong>
                          <small style={{ display: 'block', color: '#647569', fontSize: '0.74rem' }}>
                            {[area.city, area.state, area.postcode].filter(Boolean).join(' · ')}
                          </small>
                        </span>
                      </label>
                    );
                  })}
                  {visibleAreas.length === 0 && <p style={{ fontSize: '0.84rem', color: '#647569' }}>No matching suburbs or cities.</p>}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Add / Remove Blocked Dates & Times */}
          {activeTab === 'overrides' && (
            <div className="grid grid-2" style={{ gap: '1.25rem', alignItems: 'start' }}>
              <div className="lm-surface" style={{ padding: '1.35rem' }}>
                <h3 style={{ fontSize: '1.05rem', margin: '0 0 0.45rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Calendar size={18} color="#166534" /> Block Specific Date or Hours
                </h3>
                <p style={{ fontSize: '0.8rem', color: '#647569', marginBottom: '1rem' }}>
                  Block a specific date or time for {selectedInstructor.name}.
                </p>

                <form onSubmit={handleAddException}>
                  <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                    <label htmlFor="unavailable-date" className="form-label" style={{ fontSize: '0.78rem' }}>Date *</label>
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
                    <div className="grid grid-2" style={{ gap: '0.75rem' }}>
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
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Reason</label>
                    <input
                      type="text"
                      className="form-control"
                      required
                      value={exReason}
                      onChange={(e) => setExReason(e.target.value)}
                      placeholder="e.g. Annual leave, vehicle service, medical"
                    />
                  </div>

                  <button type="submit" disabled={savingException} className="lm-btn-green" style={{ width: '100%', justifyContent: 'center' }}>
                    <Plus size={16} /> {savingException ? 'Saving…' : 'Save Unavailable Date'}
                  </button>
                </form>
              </div>

              <div className="lm-surface" style={{ padding: '1.35rem' }}>
                <h3 style={{ fontSize: '1.05rem', margin: '0 0 0.85rem' }}>
                  Upcoming Blocked Entries ({safeArray(exceptions).length})
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {safeArray(exceptions).length === 0 ? (
                    <div style={{ fontSize: '0.82rem', color: '#647569' }}>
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
                          padding: '0.6rem 0.85rem',
                          backgroundColor: '#fdf6f6',
                          border: '1px solid #f2dada',
                          borderRadius: '10px',
                          fontSize: '0.82rem',
                        }}
                      >
                        <div>
                          <strong>{new Date(ex.date.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-AU')}</strong>
                          {' · '}{ex.start_time && ex.end_time ? `${ex.start_time.slice(0, 5)}–${ex.end_time.slice(0, 5)}` : 'Full day'}
                          {' · '}{ex.reason}
                        </div>
                        <button
                          onClick={() => handleDeleteException(ex.id)}
                          className="lm-icon-btn is-danger"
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
          )}

          {/* TAB 4: Google Calendar Sync + Live Slot Tester */}
          {activeTab === 'sync' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="lm-surface" style={{ padding: '1.25rem 1.4rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span>Google Calendar Connection:</span>
                    <span className={`lm-pill ${
                      selectedInstructor.google_connection_status === 'connected'
                        ? 'lm-pill--mint'
                        : selectedInstructor.google_connection_status === 'reconnect_required'
                          ? 'lm-pill--amber'
                          : 'lm-pill--rose'
                    }`}>
                      {selectedInstructor.google_connection_status || 'disconnected'}
                    </span>
                    {selectedInstructor.google_account_email && (
                      <span style={{ fontSize: '0.82rem', color: '#475569' }}>
                        ({selectedInstructor.google_account_email})
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#647569', marginTop: '0.3rem' }}>
                    Booking calendar: <strong>{selectedInstructor.google_booking_calendar_name || (selectedInstructor.is_examiner ? 'A1 Smart Driving - VORT Tests' : 'A1 Smart Driving - Driving Lessons')}</strong>
                    {' · '}Travel Buffer: <strong>{selectedInstructor.travel_buffer_minutes ?? 15} mins</strong>
                    {selectedInstructor.google_last_synced_at && (
                      <> · Last synced: {new Date(selectedInstructor.google_last_synced_at).toLocaleString('en-AU', { timeZone: 'Australia/Adelaide' })}</>
                    )}
                  </div>
                </div>
                {selectedInstructor.google_connection_status === 'connected' && (
                  <button
                    type="button"
                    className="lm-btn-green"
                    disabled={syncingGoogle}
                    onClick={handleAdminCalendarSync}
                  >
                    <RefreshCw size={14} /> {syncingGoogle ? 'Syncing…' : 'Sync Google Calendar Now'}
                  </button>
                )}
              </div>

              <div className="lm-surface" style={{ padding: '1.35rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                  <Search size={16} color="#166534" /> Live Customer Slot Checker
                </div>
                <p style={{ fontSize: '0.8rem', color: '#647569', marginBottom: '0.85rem' }}>
                  Verify exact bookable slots calculated across working rules, Google Calendar FreeBusy, and existing bookings.
                </p>

                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
                  <select className="lm-select" aria-label="Service to test" value={testService}
                    onChange={(event) => { setTestService(event.target.value); setTestSlots([]); setTested(false); }}>
                    <option value="" disabled>Select a service</option>
                    {services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
                  </select>
                  <select className="lm-select" aria-label="Location to test" value={testLocation}
                    onChange={(event) => { setTestLocation(event.target.value); setTestSlots([]); setTested(false); }}>
                    <option value="" disabled>Select an assigned location</option>
                    {safeArray(selectedInstructor.locations).map((location) => (
                      <option key={location.id} value={location.id}>{location.name} ({location.postcode})</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    className="lm-select"
                    value={testDate}
                    min={new Date().toISOString().split('T')[0]}
                    onChange={(e) => { setTestDate(e.target.value); setTestSlots([]); setTested(false); }}
                  />
                  <button
                    type="button"
                    onClick={handleRunLiveTest}
                    disabled={testingSlots || !testService || !testLocation || !testDate}
                    className="lm-btn-green"
                  >
                    {testingSlots ? 'Checking...' : 'Check Live Slots'}
                  </button>
                </div>

                {testSlots.length > 0 ? (
                  <div>
                    <div style={{ fontSize: '0.82rem', color: '#166534', fontWeight: 700, marginBottom: '0.5rem' }}>
                      ✓ {testSlots.length} bookable slot{testSlots.length === 1 ? '' : 's'} on {testDate}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      {testSlots.slice(0, 18).map((s, idx) => (
                        <span key={idx} className="lm-pill lm-pill--mint">
                          {s.display_time} (${s.price})
                        </span>
                      ))}
                      {testSlots.length > 18 && (
                        <span className="lm-pill lm-pill--neutral">+{testSlots.length - 18} more</span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: '0.8rem', color: '#647569' }}>
                    {tested ? 'No bookable slots found for this selection.' : 'Pick service, location & date above to verify live availability.'}
                  </div>
                )}
              </div>
            </div>
          )}
        </fieldset>
      )}
    </div>
  );
}
