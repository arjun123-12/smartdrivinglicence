import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import api from '../../services/api';

const endpoint = '/instructors/me/calendar';

export default function GoogleCalendarConnection() {
  const [status, setStatus] = useState(null);
  const [pending, setPending] = useState(true);
  const [message, setMessage] = useState('');
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    async function initialize() {
      const url = new URL(window.location.href);
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      const error = url.searchParams.get('error');

      if (code || state || error) {
        for (const key of ['code', 'state', 'error', 'error_description', 'scope', 'authuser', 'prompt']) {
          url.searchParams.delete(key);
        }
        window.history.replaceState(window.history.state, '', url);
      }

      try {
        const response = code && state
          ? await api.post(endpoint + '/complete', { code, state })
          : await api.get(endpoint);

        setStatus(response.data);
        if (error) setMessage('Google Calendar was not connected.');
      } catch (err) {
        setMessage(err.response?.data?.message || 'Calendar connection could not be loaded.');
        if (code && state) {
          setStatus(await api.get(endpoint).then((response) => response.data).catch(() => null));
        }
      } finally {
        setPending(false);
      }
    }

    initialize();
  }, []);

  async function connect() {
    setPending(true);
    setMessage('');
    try {
      const response = await api.post(endpoint + '/connect');
      window.location.assign(response.data.url);
    } catch (err) {
      setMessage(err.response?.data?.message || 'Could not start the Google Calendar connection.');
      setPending(false);
    }
  }

  async function disconnect() {
    setPending(true);
    setMessage('');
    try {
      await api.delete(endpoint);
      setStatus((previous) => ({ ...previous, connected: false }));
    } catch (err) {
      setMessage(err.response?.data?.message || 'Could not disconnect Google Calendar.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card" style={{ marginBottom: '1.5rem' }}>
      <div className="card-body">
        <h3><CalendarDays size={20} aria-hidden="true" /> Google Calendar</h3>
        <p>Busy times in your primary Google Calendar are blocked from online bookings.</p>
        {status?.connected && <p>Calendar connected.</p>}
        {status && !status.configured && <p>Google Calendar setup is pending.</p>}
        {message && <p role="status">{message}</p>}
        {status?.configured && (
          <button className="button button-primary" type="button" disabled={pending} onClick={connect}>
            {status.connected ? 'Reconnect Google Calendar' : 'Connect Google Calendar'}
          </button>
        )}
        {status?.connected && (
          <button className="button button-outline" type="button" disabled={pending} onClick={disconnect}>
            Disconnect
          </button>
        )}
      </div>
    </section>
  );
}
