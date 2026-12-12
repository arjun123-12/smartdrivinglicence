import React, { useEffect, useState } from 'react';
import { CalendarDays, Users, Wallet, CalendarCheck, ArrowRight, Clock } from 'lucide-react';
import api from '../../services/api';

const aud = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' });
const dateTime = new Intl.DateTimeFormat('en-AU', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

function formatAppointment(value) {
  if (!value) return 'Time unavailable';
  // Database stores Adelaide wall time. Preserve wall-clock digits via UTC display.
  const date = new Date(value.replace(' ', 'T') + 'Z');
  return Number.isNaN(date.getTime()) ? value : dateTime.format(date);
}

export default function ProviderOverview({ isExaminer, onNavigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    setError(false);
    api.get('/instructors/me/overview', { signal: request.signal, skipDemoAuth: true })
      .then(({ data: overview }) => { if (!request.signal.aborted) setData(overview); })
      .catch(() => { if (!request.signal.aborted) setError(true); });
    return () => request.abort();
  }, [attempt]);

  if (error) {
    return (
      <div className="lm-surface" style={{ padding: '1.5rem' }} role="alert">
        <p style={{ margin: '0 0 0.75rem' }}>Could not load your overview.</p>
        <button type="button" className="lm-btn-outline" onClick={() => setAttempt(attempt + 1)}>
          Try again
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="lm-surface" style={{ padding: '2.5rem', textAlign: 'center' }} role="status">
        <div className="loading-spinner" style={{ margin: '0 auto' }} />
      </div>
    );
  }

  return (
    <section aria-labelledby="provider-overview-title">
      <div className="lm-page-head">
        <div>
          <h1 id="provider-overview-title" className="lm-page-title">Overview</h1>
          <p className="lm-page-sub">
            Your upcoming lessons, active learners, and recorded payouts at a glance.
          </p>
        </div>
        <div className="lm-head-actions">
          <button type="button" className="lm-btn-green" onClick={() => onNavigate('bookings')}>
            <CalendarCheck size={15} /> View Bookings
          </button>
          <button type="button" className="lm-btn-outline" onClick={() => onNavigate('calendar')}>
            <CalendarDays size={15} /> Calendar &amp; Sync
          </button>
        </div>
      </div>

      {/* 3 LicenceMate KPI Cards */}
      <div className="provider-metrics">
        <div className="lm-kpi-card">
          <div className="lm-kpi-top">
            <span className="lm-kpi-icon is-green"><CalendarDays size={17} /></span>
            <div>
              <div className="lm-kpi-label">{isExaminer ? 'Upcoming VORT Tests' : 'Upcoming Bookings'}</div>
              <div className="lm-kpi-sub">Confirmed schedule</div>
            </div>
          </div>
          <div className="lm-kpi-value">{data.upcoming_count}</div>
        </div>

        <div className="lm-kpi-card">
          <div className="lm-kpi-top">
            <span className="lm-kpi-icon"><Users size={17} /></span>
            <div>
              <div className="lm-kpi-label">{isExaminer ? 'Assigned Candidates' : 'Active Students'}</div>
              <div className="lm-kpi-sub">Learners booked with you</div>
            </div>
          </div>
          <div className="lm-kpi-value">{data.student_count}</div>
        </div>

        <div className="lm-kpi-card">
          <div className="lm-kpi-top">
            <span className="lm-kpi-icon is-green"><Wallet size={17} /></span>
            <div>
              <div className="lm-kpi-label">Total Recorded Payouts</div>
              <div className="lm-kpi-sub">Paid transfers to date</div>
            </div>
          </div>
          <div className="lm-kpi-value">{aud.format(data.total_paid)}</div>
        </div>
      </div>

      <div className="provider-overview-panels">
        <section className="lm-surface provider-panel">
          <header>
            <h3>{isExaminer ? 'Upcoming VORT Tests' : 'Upcoming Bookings'}</h3>
            <button type="button" className="lm-btn-outline" onClick={() => onNavigate('bookings')}>
              View all <ArrowRight size={13} />
            </button>
          </header>
          {data.upcoming.length === 0 ? (
            <p style={{ color: '#6b7d6f', fontSize: '0.84rem', margin: 0 }}>No upcoming appointments scheduled.</p>
          ) : (
            <ul className="provider-activity">
              {data.upcoming.map((item) => (
                <li key={item.reference}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <strong style={{ color: '#132217', fontSize: '0.88rem' }}>
                      {item.customer || 'Customer'} &middot; {item.service || (isExaminer ? 'VORT test' : 'Driving lesson')}
                    </strong>
                    <span className="lm-status-pill is-confirmed">{item.status.replaceAll('_', ' ')}</span>
                  </div>
                  <span>
                    <Clock size={12} style={{ verticalAlign: '-1px', marginRight: '4px' }} />
                    {formatAppointment(item.starts_at)} Adelaide
                    {item.location ? ` · ${item.location}` : ''}
                  </span>
                  <small>
                    {item.reference}
                    {item.phone ? ` · ${item.phone}` : ''}
                  </small>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lm-surface provider-panel">
          <header>
            <h3>Recent Payouts</h3>
            <button type="button" className="lm-btn-outline" onClick={() => onNavigate('payouts')}>
              Payouts &amp; Report <ArrowRight size={13} />
            </button>
          </header>
          {data.recent_payouts.length === 0 ? (
            <p style={{ color: '#6b7d6f', fontSize: '0.84rem', margin: 0 }}>No payouts recorded yet.</p>
          ) : (
            <ul className="provider-activity">
              {data.recent_payouts.map((payout) => (
                <li key={payout.id}>
                  <strong style={{ color: '#132217', fontSize: '0.94rem' }}>{aud.format(payout.amount)}</strong>
                  <span>{payout.paid_on} &middot; Ref: {payout.reference}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </section>
  );
}
