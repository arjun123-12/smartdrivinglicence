import React from 'react';
import {
  Calendar,
  Clock,
  Sun,
  Sunset,
  Moon,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

export default function DateTimeStep({
  dateRange = [],
  dateAvailabilityMap = {},
  minutesByDate = {},
  selectedDate = '',
  minDate = '',
  slots = [],
  loadingSlots = false,
  loadingDates = false,
  calendarWarning = null,
  selectedSlot = null,
  selectedInstructor = null,
  onSelectDate,
  onSelectSlot,
  onRefresh,
}) {
  const formatDayChip = (dateStr) => {
    const d = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return { wk: '', day: dateStr, mo: '' };
    return {
      wk: d.toLocaleDateString('en-AU', { weekday: 'short' }),
      day: String(d.getDate()),
      mo: d.toLocaleDateString('en-AU', { month: 'short' }),
    };
  };

  const hourOf = (slot) => {
    const m = String(slot?.start_time || '').match(/\s(\d{2}):/);
    return m ? Number(m[1]) : 12;
  };

  const groups = [
    { key: 'morning', title: 'Morning (Before 12 PM)', Icon: Sun, items: slots.filter((s) => hourOf(s) < 12) },
    { key: 'afternoon', title: 'Afternoon (12 PM – 5 PM)', Icon: Sunset, items: slots.filter((s) => hourOf(s) >= 12 && hourOf(s) < 17) },
    { key: 'evening', title: 'Evening (After 5 PM)', Icon: Moon, items: slots.filter((s) => hourOf(s) >= 17) },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="bw-step3-wrap">
      <div className="bw-section-head" style={{ marginTop: 0 }}>
        <div className="bw-section-head-left">
          <Calendar size={18} />
          <h3>Choose a date ({selectedInstructor?.name || 'Instructor'})</h3>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span className="bw-tz-badge">Timezone: Australia/Adelaide</span>
          <label className="bw-jump-date-btn">
            <Calendar size={14} />
            <span>Pick date</span>
            <input
              type="date"
              className="bw-hidden-date-input"
              min={minDate}
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) onSelectDate(e.target.value);
              }}
              aria-label="Choose calendar date"
            />
          </label>
        </div>
      </div>

      {/* Interactive Date Strip */}
      <div className="bw-date-cards bw-date-cards--two-weeks" role="radiogroup" aria-label="Available booking dates">
        {dateRange.map((d) => {
          const isSel = selectedDate === d;
          const info = formatDayChip(d);
          const dateMeta = dateAvailabilityMap[d];
          const noSlotsKnown = dateMeta && dateMeta.has_slots === false;
          const scheduled = minutesByDate[d] || 0;

          return (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={isSel}
              className={`bw-date-card ${isSel ? 'is-selected' : ''} ${noSlotsKnown && !scheduled ? 'is-muted-date' : ''}`}
              onClick={() => onSelectDate(d)}
            >
              <span className="bw-date-wk">{info.wk}</span>
              <span className="bw-date-num">{info.day}</span>
              <span className="bw-date-mo">{info.mo}</span>
              {scheduled > 0 && <span className="bw-package-date-minutes">{scheduled} min</span>}
              {dateMeta && (
                <span className={`bw-date-dot ${dateMeta.has_slots ? 'is-open' : 'is-closed'}`} aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {loadingDates && (
        <p className="bw-field-hint" style={{ marginTop: '0.45rem' }}>
          Syncing upcoming calendar availability...
        </p>
      )}

      {calendarWarning && (
        <div className="bw-alert-banner" style={{ marginTop: '0.85rem', marginBottom: '0.5rem' }}>
          <AlertTriangle size={17} />
          <span>{calendarWarning}</span>
        </div>
      )}

      {/* Time Slot Grid */}
      <div className="bw-section-head">
        <div className="bw-section-head-left">
          <Clock size={18} />
          <h3>Choose a start time</h3>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {!loadingSlots && (
            <span className="bw-slots-count-pill">
              {slots.length} {slots.length === 1 ? 'start time' : 'start times'} open
            </span>
          )}
          <button type="button" className="bw-clear-provider-btn" onClick={onRefresh} title="Refresh Google Calendar availability">
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      {loadingSlots ? (
        <div className="bw-time-grid">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="skeleton-shimmer" style={{ height: '48px', borderRadius: '10px' }} />
          ))}
        </div>
      ) : slots.length === 0 ? (
        <div className="bw-empty-slots">
          <Clock size={26} />
          <strong>No start times open on this date</strong>
          <p>
            This date is either fully booked, occupied on Google Calendar, inside minimum booking notice, or outside working hours. Please pick another date above.
          </p>
        </div>
      ) : (
        <div className="bw-time-groups">
          {groups.map((group) => {
            const Icon = group.Icon;
            return (
              <div key={group.key} className={`bw-time-group bw-time-group--${group.key}`}>
                <div className="bw-time-group-title">
                  <Icon size={15} />
                  <span>{group.title}</span>
                </div>
                <div className="bw-time-grid">
                  {group.items.map((slot) => {
                    const isSelected =
                      selectedSlot &&
                      selectedSlot.start_time === slot.start_time &&
                      Number(selectedSlot.instructor_id) === Number(slot.instructor_id);
                    return (
                      <button
                        key={`${slot.instructor_id}-${slot.start_time}`}
                        type="button"
                        className={`bw-slot-pill flash-sweep ${isSelected ? 'is-selected' : ''}`}
                        onClick={() => onSelectSlot(slot)}
                      >
                        <span className="bw-slot-time">{slot.display_time}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="bw-field-hint" style={{ marginTop: '0.85rem' }}>
        Note: In the next step you&apos;ll choose your lesson length or package. We will validate the full duration against {selectedInstructor?.name || 'your instructor'}&apos;s Google Calendar automatically.
      </p>
    </div>
  );
}
