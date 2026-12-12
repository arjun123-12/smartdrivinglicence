import React, { useState } from 'react';
import adminService from '../../services/adminService';
import api from '../../services/api';

export default function RecordProviderPayout() {
  const [providers, setProviders] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const open = async () => {
    setLoading(true);
    setError('');
    try {
      setProviders(await adminService.getInstructors());
    } catch {
      setError('Could not load instructors and examiners.');
    } finally {
      setLoading(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    setSaving(true);
    setNotice('');
    setError('');
    try {
      await api.post('/admin/provider-payouts', Object.fromEntries(new FormData(form)), { skipDemoAuth: true });
      form.reset();
      setNotice('Payout recorded and visible in the provider portal.');
    } catch (err) {
      const messages = err.response?.data?.errors;
      setError(Object.values(messages || {})[0]?.[0] || 'Could not record this payout.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card" style={{ padding: '1rem', marginBottom: '1rem' }}>
      <h2>Provider payouts</h2>
      <p>Record a transfer you have already made to an instructor or examiner.</p>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {providers === null ? (
        <button type="button" className="button button-outline button-sm" disabled={loading} onClick={open}>
          {loading ? 'Loading providers…' : 'Record a payout'}
        </button>
      ) : (
        <form onSubmit={save}>
          <fieldset disabled={saving} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'end', border: 0, padding: 0 }}>
            <label>Provider
              <select name="instructor_id" className="form-select" defaultValue="" required>
                <option value="" disabled>Select a provider</option>
                {providers.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.name} ({provider.is_examiner ? 'Examiner' : 'Instructor'})
                  </option>
                ))}
              </select>
            </label>
            <label>Amount (AUD)<input name="amount" className="form-input" type="number" min="0.01" step="0.01" required /></label>
            <label>Paid date<input name="paid_on" className="form-input" type="date" required /></label>
            <label>Transfer reference<input name="reference" className="form-input" maxLength={100} required /></label>
            <button type="submit" className="button button-primary button-sm">{saving ? 'Saving…' : 'Save payout record'}</button>
          </fieldset>
        </form>
      )}
    </section>
  );
}
