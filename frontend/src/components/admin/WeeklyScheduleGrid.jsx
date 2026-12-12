import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const ADELAIDE_TZ = 'Australia/Adelaide';
const HOURS = Array.from({ length: 15 }, (_, idx) => idx + 6); // 6 AM -> 8 PM

function toAdelaideDateKey(value) {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ADELAIDE_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function getAdelaideHour(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 9;
  const parts = new Intl.DateTimeFormat('en-AU', {
    timeZone: ADELAIDE_TZ,
    hour: 'numeric',
    hour12: false,
  }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 9);
  return h === 24 ? 0 : h;
}

function formatAdelaideTime(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-AU', {
    timeZone: ADELAIDE_TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).toUpperCase();
}

function startOfWeekMonday(dateObj) {
  const d = new Date(dateObj);
  d.setHours(12, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function formatHourLabel(hour) {
  if (hour === 12) return '12:00 PM';
  if (hour > 12) return `${hour - 12}:00 PM`;
  return `${hour}:00 AM`;
}

export default function WeeklyScheduleGrid({
  bookings = [],
  exceptions = [],
  schedules = [],
  onSelectBooking,
  initialMode = 'week',
}) {
  const [viewMode, setViewMode] = useState(initialMode); // 'day' | 'week' | 'month'
  const [cursorDate, setCursorDate] = useState(() => new Date());

  const todayKey = useMemo(() => toAdelaideDateKey(new Date()), []);

  const visibleDays = useMemo(() => {
    if (viewMode === 'day') {
      const d = new Date(cursorDate);
      d.setHours(12, 0, 0, 0);
      return [d];
    }
    if (viewMode === 'month') {
      const first = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1, 12);
      const start = startOfWeekMonday(first);
      return Array.from({ length: 35 }, (_, i) => {
        const x = new Date(start);
        x.setDate(start.getDate() + i);
        return x;
      });
    }
    const mon = startOfWeekMonday(cursorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const x = new Date(mon);
      x.setDate(mon.getDate() + i);
      return x;
    });
  }, [cursorDate, viewMode]);

  const shiftPeriod = (dir) => {
    setCursorDate((prev) => {
      const d = new Date(prev);
      if (viewMode === 'day') d.setDate(d.getDate() + dir);
      else if (viewMode === 'month') d.setMonth(d.getMonth() + dir);
      else d.setDate(d.getDate() + dir * 7);
      return d;
    });
  };

  const rangeLabel = useMemo(() => {
    if (viewMode === 'day') {
      return cursorDate.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    }
    if (viewMode === 'month') {
      return cursorDate.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });
    }
    const first = visibleDays[0];
    const last = visibleDays[visibleDays.length - 1];
    return `${first.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })} - ${last.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}`;
  }, [visibleDays, viewMode, cursorDate]);

  // Index bookings & exceptions by Adelaide YYYY-MM-DD and start hour
  const bookingsByDayHour = useMemo(() => {
    const map = {};
    bookings.forEach((b) => {
      if (!b?.start_time || b.booking_status === 'cancelled') return;
      const key = toAdelaideDateKey(b.start_time);
      const hr = getAdelaideHour(b.start_time);
      const bucket = `${key}|${hr}`;
      if (!map[bucket]) map[bucket] = [];
      map[bucket].push(b);
    });
    return map;
  }, [bookings]);

  const bookingsByDay = useMemo(() => {
    const map = {};
    bookings.forEach((b) => {
      if (!b?.start_time || b.booking_status === 'cancelled') return;
      const key = toAdelaideDateKey(b.start_time);
      if (!map[key]) map[key] = [];
      map[key].push(b);
    });
    return map;
  }, [bookings]);

  const exceptionsByDay = useMemo(() => {
    const map = {};
    exceptions.forEach((ex) => {
      const key = String(ex.date || '').slice(0, 10);
      if (!key) return;
      if (!map[key]) map[key] = [];
      map[key].push(ex);
    });
    return map;
  }, [exceptions]);

  const scheduleByDow = useMemo(() => {
    const map = {};
    schedules.forEach((s) => {
      map[Number(s.day_of_week)] = s;
    });
    return map;
  }, [schedules]);

  const isOffHour = (dateObj, hour) => {
    if (!schedules || schedules.length === 0) return false;
    const rule = scheduleByDow[dateObj.getDay()];
    if (!rule || !rule.is_active) return true;
    const startH = Number(String(rule.start_time || '08:00').slice(0, 2));
    const endH = Number(String(rule.end_time || '17:30').slice(0, 2));
    return hour < startH || hour >= endH;
  };

  const hasExceptionAtHour = (dateKey, hour) => {
    const list = exceptionsByDay[dateKey] || [];
    return list.find((ex) => {
      if (!ex.start_time || !ex.end_time) return hour >= 7 && hour <= 17; // Full-day block display
      const sH = Number(String(ex.start_time).slice(0, 2));
      const eH = Number(String(ex.end_time).slice(0, 2));
      return hour >= sH && hour < Math.max(sH + 1, eH);
    });
  };

  return (
    <div>
      <div className="lm-cal-toolbar">
        <div className="lm-segmented">
          {[
            ['day', 'Day'],
            ['week', 'Week'],
            ['month', 'Month'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`lm-segmented-btn ${viewMode === key ? 'is-active' : ''}`}
              onClick={() => setViewMode(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="lm-cal-nav-group">
          <button type="button" className="lm-cal-nav-btn" onClick={() => shiftPeriod(-1)} aria-label="Previous period">
            <ChevronLeft size={16} />
          </button>
          <button type="button" className="lm-cal-nav-btn" onClick={() => setCursorDate(new Date())}>
            Today
          </button>
          <button type="button" className="lm-cal-nav-btn" onClick={() => shiftPeriod(1)} aria-label="Next period">
            <ChevronRight size={16} />
          </button>
        </div>

        <span className="lm-btn-outline" style={{ pointerEvents: 'none', height: '32px' }}>
          {rangeLabel}
        </span>
      </div>

      {viewMode === 'month' ? (
        <div className="lm-week-grid-wrap">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(120px, 1fr))' }}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="lm-week-head-cell" style={{ borderLeft: '1px solid #eff3ef' }}>
                <small>{d}</small>
              </div>
            ))}
            {visibleDays.map((dayObj) => {
              const key = toAdelaideDateKey(dayObj);
              const dayBookings = bookingsByDay[key] || [];
              const dayExceptions = exceptionsByDay[key] || [];
              return (
                <div
                  key={key}
                  style={{
                    minHeight: '108px',
                    padding: '0.45rem',
                    borderTop: '1px solid #eef2ee',
                    borderLeft: '1px solid #eef2ee',
                    background: key === todayKey ? '#f2faf4' : '#ffffff',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.25rem',
                  }}
                >
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: key === todayKey ? '#166534' : '#334155' }}>
                    {dayObj.getDate()} {dayObj.toLocaleDateString('en-AU', { month: 'short' })}
                  </div>
                  {dayBookings.slice(0, 3).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onSelectBooking?.(b)}
                      className="lm-cal-event is-booking"
                      style={{ textAlign: 'left', width: '100%' }}
                    >
                      <strong>{b.customer?.name || b.booking_reference}</strong>
                      <span>{formatAdelaideTime(b.start_time)}</span>
                    </button>
                  ))}
                  {dayBookings.length > 3 && (
                    <span style={{ fontSize: '0.68rem', color: '#166534', fontWeight: 600 }}>
                      +{dayBookings.length - 3} more
                    </span>
                  )}
                  {dayExceptions.slice(0, 1).map((ex) => (
                    <div key={ex.id} className="lm-cal-event is-blocked">
                      <strong>Blocked</strong>
                      <span>{ex.reason || 'Unavailable'}</span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="lm-week-grid-wrap">
          <div
            className="lm-week-grid"
            style={
              viewMode === 'day'
                ? { minWidth: '100%', gridTemplateColumns: '84px minmax(0, 1fr)' }
                : undefined
            }
          >
            {/* Header row */}
            <div className="lm-week-head-cell" style={{ borderLeft: 'none', textAlign: 'left', paddingLeft: '0.7rem' }}>
              <small>Time</small>
            </div>
            {visibleDays.map((dayObj) => {
              const key = toAdelaideDateKey(dayObj);
              return (
                <div key={key} className={`lm-week-head-cell ${key === todayKey ? 'is-today' : ''}`}>
                  <small>{dayObj.toLocaleDateString('en-AU', { weekday: 'short' })}</small>
                  <strong>{dayObj.getDate()}</strong>
                </div>
              );
            })}

            {/* Hour rows 6:00 AM -> 8:00 PM */}
            {HOURS.map((hour) => (
              <React.Fragment key={hour}>
                <div className="lm-week-time-col">{formatHourLabel(hour)}</div>
                {visibleDays.map((dayObj) => {
                  const key = toAdelaideDateKey(dayObj);
                  const slotBookings = bookingsByDayHour[`${key}|${hour}`] || [];
                  const blockedEx = hasExceptionAtHour(key, hour);
                  const off = isOffHour(dayObj, hour);
                  return (
                    <div
                      key={`${key}-${hour}`}
                      className={`lm-week-slot-cell ${off && slotBookings.length === 0 ? 'is-off-hours' : ''}`}
                    >
                      {slotBookings.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => onSelectBooking?.(b)}
                          className="lm-cal-event is-booking"
                          style={{ textAlign: 'left', width: '100%' }}
                          title={`${b.customer?.name || 'Learner'} · ${formatAdelaideTime(b.start_time)} · ${b.service_type?.name || ''}`}
                        >
                          <strong>{b.customer?.name || b.booking_reference}</strong>
                          <span>
                            {formatAdelaideTime(b.start_time)} · {b.service_type?.is_test ? 'VORT Test' : 'Lesson'}
                          </span>
                        </button>
                      ))}
                      {slotBookings.length === 0 && blockedEx && (
                        <div className="lm-cal-event is-blocked" title={blockedEx.reason || 'Unavailable'}>
                          <strong>{blockedEx.reason || 'Unavailable'}</strong>
                        </div>
                      )}
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
