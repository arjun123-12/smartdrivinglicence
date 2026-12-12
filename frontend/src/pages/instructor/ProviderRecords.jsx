import React, { useEffect, useState } from 'react';
import api from '../../services/api';

const currency = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' });

export default function ProviderRecords({ section, isExaminer }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const payouts = section === 'payouts';
  const who = isExaminer ? 'Candidates' : 'Students';

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError('');
    api.get(`/instructors/me/${section}`, { params: { page }, signal: controller.signal, skipDemoAuth: true })
      .then(({ data: response }) => { if (!controller.signal.aborted) setData(response); })
      .catch(() => { if (!controller.signal.aborted) setError('Could not load these records.'); });
    return () => controller.abort();
  }, [page, retry, section]);

  return (
    <section className="card" style={{ padding: '1rem', marginBottom: '1.5rem' }}>
      <h2>{payouts ? 'My Payouts' : `My ${who}`}</h2>
      {error && <p role="alert">{error} <button type="button" className="button button-outline button-sm" onClick={() => setRetry(retry + 1)}>Retry</button></p>}
      {!data && !error && <p role="status">Loading records…</p>}
      {data?.data.length === 0 && <p>{payouts ? 'No payouts have been recorded for your account.' : `No assigned ${who.toLowerCase()} yet.`}</p>}
      {data?.data.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', textAlign: 'left' }}>
            <thead>
              {payouts ? <tr><th>Paid date</th><th>Amount</th><th>Transfer reference</th></tr>
                : <tr><th>Name</th><th>Appointments</th><th>Latest appointment (Adelaide)</th></tr>}
            </thead>
            <tbody>
              {data.data.map((row) => (
                <tr key={row.id}>
                  {payouts ? <><td>{row.paid_on}</td><td>{currency.format(row.amount)}</td><td>{row.reference}</td></>
                    : <><td>{row.name}</td><td>{row.booking_count}</td><td>{row.latest_appointment?.slice(0, 16)}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data?.last_page > 1 && (
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '1rem' }}>
          <button type="button" className="button button-outline button-sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {data.last_page}</span>
          <button type="button" className="button button-outline button-sm" disabled={page >= data.last_page} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </section>
  );
}
