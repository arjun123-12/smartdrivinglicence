import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { extractArray } from '../../utils/apiHelpers';
import { displayProviderName } from '../../utils/providerDisplay';
import './signup-provider-roster.css';

export default function SignupProviderRoster({ examiner }) {
  const [providers, setProviders] = useState(null);
  const [failed, setFailed] = useState(false);
  const title = examiner ? 'Meet Our VORT Examiners' : 'Meet Our Driving Instructors';

  useEffect(() => {
    const controller = new AbortController();
    setProviders(null);
    setFailed(false);
    api.get('/instructors', {
      params: { examiner_only: examiner ? 1 : 0 },
      signal: controller.signal,
      skipDemoAuth: true,
    }).then((response) => {
      if (!controller.signal.aborted) setProviders(extractArray(response));
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [examiner]);

  return (
    <section className="signup-provider-roster" aria-labelledby="signup-provider-roster-title">
      <h2 id="signup-provider-roster-title">{title}</h2>
      {failed && <p role="status">The team list is temporarily unavailable.</p>}
      {!failed && !providers && <p role="status">Loading team profiles…</p>}
      {providers?.length === 0 && <p>No profiles are available yet.</p>}
      {providers?.length > 0 && (
        <ul className="signup-provider-list" tabIndex={0} aria-label={title}>
          {providers.map((provider) => {
            const name = displayProviderName(provider.name);
            return (
              <li key={provider.id}>
                <div className="signup-provider-avatar" aria-hidden="true">
                  {name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}
                  {provider.profile_image && (
                    <img src={provider.profile_image} alt="" width="72" height="72"
                      onError={(event) => { event.currentTarget.hidden = true; }} />
                  )}
                </div>
                <strong>{name}</strong>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
