import React, { useEffect, useState } from 'react';
import { CalendarDays, Users, Wallet } from 'lucide-react';
import api from '../../services/api';

const aud = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' });
const dateTime = new Intl.DateTimeFormat('en-AU', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
});

function formatAppointment(value) {
  if (!value) return 'Time unavailable';
  // The database stores Adelaide wall time. Format without shifting the clock.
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

  if (error) return <div className="card provider-panel" role="alert">
    <p>Could not load your overview.</p>
    <button type="button" className="button button-outline button-sm" onClick={() => setAttempt(attempt + 1)}>Try again</button>
  </div>;
  if (!data) return <div className="card provider-panel" role="status">Loading your overview…</div>;

  const metrics = [
    [CalendarDays, 'Upcoming appointments', data.upcoming_count],
    [Users, isExaminer ? 'Assigned candidates' : 'Assigned students', data.student_count],
    [Wallet, 'Total recorded payouts', aud.format(data.total_paid)],
  ];

  return (
    <section aria-labelledby="provider-overview-title">
      <h2 id="provider-overview-title" className="provider-overview-title">Overview</h2>
      <div className="provider-metrics">
        {metrics.map(([Icon, label, value]) => (
          <div className="card provider-metric" key={label}>
            <span className="provider-metric-icon"><Icon size={21} aria-hidden="true" /></span>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="provider-overview-panels">
        <section className="card provider-panel">
          <header>
            <h3>{isExaminer ? 'Upcoming VORT tests' : 'Upcoming lessons'}</h3>
            <button type="button" className="button button-outline button-sm" onClick={() => onNavigate('calendar')}>Open calendar</button>
          </header>
          {data.upcoming.length === 0 ? <p>No upcoming appointments.</p> : (
            <ul className="provider-activity">
              {data.upcoming.map((item) => (
                <li key={item.reference}>
                  <strong>{item.customer || 'Customer'} · {item.service || (isExaminer ? 'VORT test' : 'Driving lesson')}</strong>
                  <span>{formatAppointment(item.starts_at)} Adelaide{item.location ? ` · ${item.location}` : ''}</span>
                  <small>{item.reference} · {item.status.replaceAll('_', ' ')}</small>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card provider-panel">
          <header>
            <h3>Recent payouts</h3>
            <button type="button" className="button button-outline button-sm" onClick={() => onNavigate('payouts')}>View payouts</button>
          </header>
          {data.recent_payouts.length === 0 ? <p>No payouts recorded yet.</p> : (
            <ul className="provider-activity">
              {data.recent_payouts.map((payout) => (
                <li key={payout.id}>
                  <strong>{aud.format(payout.amount)}</strong>
                  <span>{payout.paid_on} · {payout.reference}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </section>
  );
}
