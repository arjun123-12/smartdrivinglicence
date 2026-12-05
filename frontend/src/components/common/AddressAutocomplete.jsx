import React, { useEffect, useId, useRef, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import {
  resolveAddressSuggestion,
  searchAustralianAddresses,
  searchLocalSuburbs,
} from '../../utils/addressSearch';

export default function AddressAutocomplete({
  id,
  name,
  value,
  onChange,
  onSelect,
  placeholder = 'Start typing an address or suburb...',
  className = 'form-control',
  required = false,
  disabled = false,
  mode = 'address', // 'address' | 'suburb'
  biasSouthAustralia = true,
  minChars = 2,
  limit = 6,
  ariaLabel,
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const containerRef = useRef(null);
  const abortRef = useRef(null);
  const debounceRef = useRef(null);
  const suppressOpenRef = useRef(false);

  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const query = String(value || '').trim();

    if (suppressOpenRef.current) {
      suppressOpenRef.current = false;
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (abortRef.current) abortRef.current.abort();

    if (query.length < minChars) {
      setSuggestions([]);
      setOpen(false);
      setLoading(false);
      return;
    }

    const localMatches = searchLocalSuburbs(query, mode === 'suburb' ? 6 : 3);
    if (localMatches.length > 0) {
      setSuggestions(localMatches);
      setOpen(true);
      setActiveIndex(-1);
    }

    debounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      try {
        const remote = await searchAustralianAddresses(query, {
          limit,
          biasSouthAustralia,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        const merged = mode === 'suburb' ? [...localMatches] : [...remote];
        const secondary = mode === 'suburb' ? remote : localMatches;
        const seen = new Set(merged.map((item) => item.formatted.toLowerCase()));
        for (const item of secondary) {
          const key = item.formatted.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(item);
          }
        }

        const finalSuggestions = merged.slice(0, limit + 2);
        setSuggestions(finalSuggestions);
        setOpen(finalSuggestions.length > 0);
        setActiveIndex(-1);
      } catch (err) {
        if (err?.name !== 'AbortError') {
          setSuggestions(localMatches);
          setOpen(localMatches.length > 0);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, [value, minChars, limit, mode, biasSouthAustralia]);

  const pickSuggestion = async (item) => {
    suppressOpenRef.current = true;
    setOpen(false);
    setSuggestions([]);
    setActiveIndex(-1);

    const immediateText =
      mode === 'suburb'
        ? item.suburb || item.primaryText || item.formatted
        : item.street_address || item.primaryText || item.formatted;
    if (immediateText) {
      onChange?.(immediateText);
    }

    if (!item.magicKey || (item.lat != null && item.lng != null)) {
      onSelect?.(item);
      return;
    }

    try {
      const resolved = await resolveAddressSuggestion(item);
      suppressOpenRef.current = true;
      onSelect?.(resolved || item);
    } catch {
      onSelect?.(item);
    }
  };

  const handleKeyDown = (e) => {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      pickSuggestion(suggestions[activeIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="sd-address-autocomplete" ref={containerRef}>
      <div className="sd-address-input-wrap">
        <input
          id={inputId}
          name={name}
          type="text"
          className={className}
          value={value}
          required={required}
          disabled={disabled}
          placeholder={placeholder}
          aria-label={ariaLabel}
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={open}
          onFocus={() => {
            if (suggestions.length > 0) setOpen(true);
          }}
          onChange={(e) => onChange?.(e.target.value, e)}
          onKeyDown={handleKeyDown}
        />
        {loading && (
          <span className="sd-address-spinner" aria-hidden="true">
            <Loader2 size={15} className="sd-address-spin" />
          </span>
        )}
      </div>

      {open && suggestions.length > 0 && (
        <div className="sd-address-dropdown" role="listbox" aria-label="Address suggestions">
          {suggestions.map((item, idx) => {
            const mainLabel = item.primaryText || item.formatted;
            const subLabel =
              item.secondaryText ||
              (item.display_name && item.display_name !== mainLabel ? item.display_name : '');

            return (
              <button
                key={item.id || `${item.formatted}-${idx}`}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className={`sd-address-option ${idx === activeIndex ? 'is-active' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pickSuggestion(item);
                }}
              >
                <MapPin size={14} className="sd-address-option-icon" />
                <div className="sd-address-option-text">
                  <span className="sd-address-option-main">{mainLabel}</span>
                  {subLabel && <span className="sd-address-option-sub">{subLabel}</span>}
                </div>
                {item.is_test_centre && <span className="sd-address-option-tag">DIT Hub</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
