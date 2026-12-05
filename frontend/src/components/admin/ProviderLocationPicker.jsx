import { useEffect, useRef, useState } from 'react';
import { Check, MapPin, Plus, Search, X } from 'lucide-react';
import api from '../../services/api';
import { resolveAddressSuggestion, searchAustralianAddresses } from '../../utils/addressSearch';

const states = { NSW: 'New South Wales', VIC: 'Victoria', QLD: 'Queensland', WA: 'Western Australia',
  SA: 'South Australia', TAS: 'Tasmania', ACT: 'Australian Capital Territory', NT: 'Northern Territory' };

const emptyLocation = { name: '', city: '', street_address: '', postcode: '', state: '', is_test_centre: false };

export default function ProviderLocationPicker({ locations, selectedIds, onChange, onCreate, onSaving, disabled }) {
  const [filter, setFilter] = useState('');
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [draft, setDraft] = useState(emptyLocation);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const suppressAutoRef = useRef(false);
  const abortRef = useRef(null);
  const debounceRef = useRef(null);
  const selected = new Set(selectedIds.map(String));
  const visible = locations.filter((location) =>
    [location.name, location.city, location.postcode, location.state, location.street_address, location.test_centre_name]
      .filter(Boolean).join(' ').toLowerCase().includes(filter.trim().toLowerCase())
  );

  const toggleLocation = (id) => {
    onChange(selected.has(String(id))
      ? selectedIds.filter((selectedId) => String(selectedId) !== String(id))
      : [...selectedIds, id]);
  };

  useEffect(() => {
    if (!adding) return;
    if (suppressAutoRef.current) {
      suppressAutoRef.current = false;
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (abortRef.current) abortRef.current.abort();

    const clean = query.trim();
    if (clean.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      setSearching(true);
      setMessage('');
      try {
        const parsed = await searchAustralianAddresses(clean, {
          limit: 6,
          biasSouthAustralia: false,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setResults(parsed);
        }
      } catch (err) {
        if (err?.name !== 'AbortError') {
          setMessage('Address search is unavailable. You can enter the location manually below.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 180);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, [query, adding]);

  const searchAddress = async () => {
    if (query.trim().length < 2 || searching) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (abortRef.current) abortRef.current.abort();
    setSearching(true);
    setResults([]);
    setMessage('');
    try {
      const parsed = await searchAustralianAddresses(query.trim(), { limit: 6, biasSouthAustralia: false });
      setResults(parsed);
      if (!parsed.length) setMessage('No matching Australian address. Try adding a postcode or enter the details below.');
    } catch {
      setMessage('Address search is unavailable. You can enter the location manually below.');
    } finally {
      setSearching(false);
    }
  };

  const useAddress = async (result) => {
    suppressAutoRef.current = true;
    setResults([]);
    const resolved = await resolveAddressSuggestion(result);
    const item = resolved || result;
    const address = item.address || {};
    const regionCode = (
      item.state ||
      address['ISO3166-2-lvl4'] ||
      address.state_code ||
      ''
    )
      .replace(/^AU-/i, '')
      .toUpperCase();
    setDraft({
      ...draft,
      name:
        item.suburb ||
        address.suburb ||
        address.city_district ||
        address.town ||
        address.village ||
        address.hamlet ||
        address.city ||
        '',
      city: item.city || address.city || address.town || address.municipality || address.village || '',
      street_address:
        item.street_address ||
        [address.house_number, address.road || address.pedestrian].filter(Boolean).join(' '),
      postcode: /^\d{4}$/.test(item.postcode || address.postcode || '')
        ? item.postcode || address.postcode
        : '',
      state: states[regionCode]
        ? regionCode
        : Object.keys(states).find((key) => states[key] === address.state) || '',
    });
    setMessage('Address selected. Review the location details before saving.');
  };

  const saveLocation = async () => {
    setMessage('');
    const name = draft.name.trim();
    const postcode = draft.postcode.trim();
    if (!name || !/^\d{4}$/.test(postcode) || !draft.state) {
      setMessage('Enter a suburb or locality, a four-digit postcode and a state or territory.');
      return;
    }
    const existing = locations.find((location) =>
      location.is_active !== false && location.name.trim().toLowerCase() === name.toLowerCase()
      && String(location.postcode) === postcode && location.state === draft.state
      && Boolean(location.is_test_centre) === draft.is_test_centre
      && (!draft.is_test_centre || (location.street_address || '') === draft.street_address.trim())
    );

    setSaving(true);
    onSaving(true);
    try {
      let location = existing;
      if (!location) {
        const { data } = await api.post('/admin/locations', {
          ...draft, name, postcode, city: draft.city.trim() || null, street_address: draft.street_address.trim() || null,
        }, { skipDemoAuth: true });
        if (data?.status !== 'success' || !data.data?.id) throw new Error('Could not save the location.');
        location = data.data;
      }
      onCreate(location);
      setFilter('');
      setQuery('');
      setDraft(emptyLocation);
      setResults([]);
      setAdding(false);
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not save the location.');
    } finally {
      setSaving(false);
      onSaving(false);
    }
  };

  return (
    <fieldset disabled={disabled || saving} className="card" style={{ padding: '1rem', minWidth: 0 }}>
      <legend className="form-label"><MapPin size={15} /> Booking locations</legend>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
        {locations.filter((location) => selected.has(String(location.id))).map((location) => (
          <button type="button" key={location.id} className="button button-sm button-outline"
            aria-label={`Remove ${location.name}`} onClick={() => toggleLocation(location.id)}>
            {location.test_centre_name || location.name} <X size={13} />
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <input type="search" className="form-control" style={{ flex: '1 1 180px' }}
          aria-label="Filter booking locations" placeholder="Find a suburb, city or postcode"
          value={filter} onChange={(event) => setFilter(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} />
        <button type="button" className="button button-sm button-outline" aria-expanded={adding}
          onClick={() => { setAdding(!adding); setMessage(''); }}>
          {adding ? <X size={15} /> : <Plus size={15} />} {adding ? 'Close' : 'Add location'}
        </button>
      </div>
      <div style={{ maxHeight: '200px', overflowY: 'auto', padding: '0.25rem 0.5rem' }}>
        {!visible.length && <p>No matching locations.</p>}
        {[false, true].map((testCentre) => {
          const group = visible.filter((location) => Boolean(location.is_test_centre) === testCentre);
          if (!group.length) return null;
          return (
            <div key={String(testCentre)} style={{ marginBottom: '0.5rem' }}>
              <strong>{testCentre ? 'Test centres' : 'Suburbs and cities'}</strong>
              {group.map((location) => (
                <label key={location.id} style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', padding: '0.35rem 0' }}>
                  <input type="checkbox" checked={selected.has(String(location.id))} onChange={() => toggleLocation(location.id)} />
                  <span>{location.test_centre_name || location.name}
                    <small style={{ display: 'block', color: 'var(--color-text-muted)' }}>
                      {[location.city, [location.state, location.postcode].filter(Boolean).join(' '),
                        location.is_active === false ? 'Disabled' : ''].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                </label>
              ))}
            </div>
          );
        })}
      </div>
      {adding && (
        <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem', marginTop: '0.75rem' }}
          onKeyDown={(event) => { if (event.key === 'Enter' && event.target.tagName === 'INPUT') event.preventDefault(); }}>
          <label className="form-group">
            <span className="form-label">Search Australian address</span>
            <input type="search" className="form-control" value={query} placeholder="Street, suburb, city or postcode"
              onChange={(event) => { setQuery(event.target.value); setResults([]); }}
              onKeyDown={(event) => { if (event.key === 'Enter') searchAddress(); }} />
          </label>
          <button type="button" className="button button-sm button-outline" onClick={searchAddress} disabled={searching || query.trim().length < 2} title={query.trim().length < 2 ? 'Enter at least 2 characters to search' : 'Search Australian address'}>
            <Search size={14} /> {searching ? 'Searching…' : 'Find address'}
          </button>
          <small style={{ marginLeft: '0.5rem' }}>Address data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></small>
          {results.map((result, idx) => (
            <button type="button" key={result.id || result.place_id || idx} className="button button-sm button-outline"
              style={{ display: 'block', width: '100%', whiteSpace: 'normal', textAlign: 'left', marginTop: '0.4rem' }}
              onClick={() => useAddress(result)}>
              <strong>{result.primaryText || result.formatted || result.display_name}</strong>
              {result.secondaryText ? (
                <span style={{ color: '#64748b', marginLeft: '6px' }}>{result.secondaryText}</span>
              ) : null}
            </button>
          ))}
          {message && <p role="status">{message}</p>}
          <div className="grid grid-2" style={{ marginTop: '0.75rem' }}>
            {[
              ['name', 'Suburb or locality'], ['city', 'City or town'], ['street_address', 'Street address'],
              ['postcode', 'Postcode'],
            ].map(([key, label]) => (
              <label key={key} className="form-group">
                <span className="form-label">{label}</span>
                <input className="form-control" value={draft[key]} maxLength={key === 'postcode' ? 4 : 255}
                  onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
              </label>
            ))}
            <label className="form-group">
              <span className="form-label">State or territory</span>
              <select className="form-select" value={draft.state} onChange={(event) => setDraft({ ...draft, state: event.target.value })}>
                <option value="">Select state or territory</option>
                {Object.entries(states).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            </label>
            <label className="form-group">
              <span className="form-label">Location type</span>
              <select className="form-select" value={draft.is_test_centre ? 'test' : 'area'}
                onChange={(event) => setDraft({ ...draft, is_test_centre: event.target.value === 'test' })}>
                <option value="area">Suburb or city</option>
                <option value="test">Test centre</option>
              </select>
            </label>
          </div>
          <button type="button" className="button button-sm button-primary" onClick={saveLocation}>
            <Check size={15} /> {saving ? 'Saving…' : 'Save and select location'}
          </button>
        </div>
      )}
    </fieldset>
  );
}
