import React, { useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import {
  Search,
  RefreshCw,
  Check,
  Calendar,
  Clock,
  Wallet,
  CreditCard,
  TrendingUp,
  BarChart3,
} from 'lucide-react';

const currency = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' });

function formatNextLessonDate(raw) {
  if (!raw) return 'No upcoming';
  const iso = String(raw).replace(' ', 'T').slice(0, 19) + 'Z';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10);
  return d.toLocaleDateString('en-AU', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function getInitial(name = '') {
  return String(name || 'S').trim().slice(0, 1).toUpperCase();
}

function buildSmoothPath(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export default function ProviderRecords({ section, isExaminer }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [data, setData] = useState(null);
  const [payoutTab, setPayoutTab] = useState('summary'); // 'summary' | 'fy' | 'history'
  const [hoverIdx, setHoverIdx] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  const isPayouts = section === 'payouts';
  const who = isExaminer ? 'Candidates' : 'Students';

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError('');
    api.get(`/instructors/me/${section}`, {
      params: {
        page,
        ...( !isPayouts && submittedSearch ? { search: submittedSearch } : {}),
      },
      signal: controller.signal,
      skipDemoAuth: true,
    })
      .then(({ data: response }) => { if (!controller.signal.aborted) setData(response); })
      .catch(() => { if (!controller.signal.aborted) setError('Could not load these records.'); });
    return () => controller.abort();
  }, [page, retry, section, submittedSearch, isPayouts]);

  const series = useMemo(() => {
    const raw = data?.summary?.monthly_series || [];
    if (payoutTab === 'fy') {
      const julIdx = raw.findIndex((m) => String(m.short).toLowerCase() === 'jul');
      return julIdx >= 0 ? raw.slice(julIdx) : raw;
    }
    return raw;
  }, [data, payoutTab]);

  const chartGeometry = useMemo(() => {
    const width = 760;
    const height = 210;
    const padX = 28;
    const padTop = 20;
    const padBottom = 32;
    const innerW = width - padX * 2;
    const innerH = height - padTop - padBottom;
    const maxVal = Math.max(100, ...series.map((s) => Number(s.total || 0))) * 1.15;

    const pts = series.map((item, idx) => {
      const x = series.length > 1 ? padX + (idx / (series.length - 1)) * innerW : padX + innerW / 2;
      const ratio = Number(item.total || 0) / maxVal;
      const y = padTop + innerH - ratio * innerH;
      return { x, y, ...item };
    });

    const linePath = buildSmoothPath(pts);
    const areaPath = pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x} ${padTop + innerH} L ${pts[0].x} ${padTop + innerH} Z`
      : '';

    return { width, height, padTop, innerH, pts, linePath, areaPath };
  }, [series]);

  const activePoint = hoverIdx !== null && chartGeometry.pts[hoverIdx] ? chartGeometry.pts[hoverIdx] : null;

  if (!isPayouts) {
    const totals = data?.totals || { total_students: data?.total || 0, total_hours_left: 0 };
    const rows = data?.data || [];

    return (
      <div>
        {/* Exact LicenceMate Students Page (Screenshot 2) */}
        <div className="lm-page-head">
          <div>
            <h1 className="lm-page-title">{who}</h1>
            <p className="lm-page-sub">
              {totals.total_students} {who.toLowerCase()} &middot; {totals.total_hours_left} hours left across them
            </p>
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); setPage(1); setSubmittedSearch(search.trim()); }}
            className="lm-head-actions"
          >
            <div className="lm-search-input-wrap" style={{ minWidth: '230px' }}>
              <Search size={15} />
              <input
                type="text"
                className="lm-search-input"
                placeholder={`Search ${who.toLowerCase()}...`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button type="submit" className="lm-btn-green">Search</button>
            <button type="button" onClick={() => setRetry((r) => r + 1)} className="lm-btn-outline">
              <RefreshCw size={14} /> Refresh
            </button>
          </form>
        </div>

        {error && (
          <div className="alert alert-error" role="alert" style={{ marginBottom: '1rem' }}>
            {error}{' '}
            <button type="button" className="lm-btn-outline" onClick={() => setRetry(retry + 1)}>Retry</button>
          </div>
        )}

        <div className="lm-surface">
          {!data && !error ? (
            <div style={{ textAlign: 'center', padding: '2.5rem' }} role="status">
              <div className="loading-spinner" style={{ margin: '0 auto' }} />
            </div>
          ) : rows.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#6b7d6f', padding: '2.5rem' }}>
              No assigned {who.toLowerCase()} found yet.
            </div>
          ) : (
            <div className="lm-student-list">
              {rows.map((row) => {
                const completedHrs = Number(row.completed_hours || 0);
                const upcomingCnt = Number(row.upcoming_bookings_count || 0);
                const hoursLeft = Number(row.remaining_hours || 0);

                return (
                  <div
                    key={row.id}
                    className="lm-student-row"
                    style={{ gridTemplateColumns: 'minmax(190px, 1.1fr) minmax(260px, 2fr) auto' }}
                  >
                    <div className="lm-student-ident">
                      <span className="lm-avatar-circle" style={{ width: '38px', height: '38px' }}>
                        {getInitial(row.name)}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="lm-learner-name">{row.name}</div>
                        <div className="lm-learner-phone" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {row.phone || row.email || `${row.booking_count} booking${row.booking_count === 1 ? '' : 's'}`}
                        </div>
                      </div>
                    </div>

                    <div className="lm-student-badges">
                      <span className="lm-pill lm-pill--neutral">
                        <Check size={11} />
                        {completedHrs > 0 ? `${completedHrs} hour${completedHrs === 1 ? '' : 's'} completed` : 'No hours completed yet'}
                      </span>

                      <span className={`lm-pill ${upcomingCnt > 0 ? 'lm-pill--mint' : 'lm-pill--neutral'}`}>
                        <Calendar size={11} />
                        {upcomingCnt > 0
                          ? `${upcomingCnt} upcoming booking${upcomingCnt === 1 ? '' : 's'}`
                          : 'No upcoming bookings'}
                      </span>

                      <span className="lm-pill lm-pill--neutral">
                        <Clock size={11} />
                        {hoursLeft > 0 ? `${hoursLeft} hour${hoursLeft === 1 ? '' : 's'} left` : 'No hours left'}
                      </span>

                      {row.has_vort_test && (
                        <span className="lm-pill lm-pill--neutral">incl. VORT test</span>
                      )}
                    </div>

                    <div className="lm-next-lesson">
                      <small>Next lesson</small>
                      <strong>{formatNextLessonDate(row.next_lesson_at || row.latest_appointment)}</strong>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {data?.last_page > 1 && (
          <nav style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', marginTop: '1rem' }}>
            <button type="button" className="lm-btn-outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span style={{ fontSize: '0.84rem', color: '#4b5c4f' }}>Page {page} of {data.last_page}</span>
            <button type="button" className="lm-btn-outline" disabled={page >= data.last_page} onClick={() => setPage(page + 1)}>Next</button>
          </nav>
        )}
      </div>
    );
  }

  // Exact LicenceMate Payouts & Earnings View (Screenshot 4)
  const summary = data?.summary || null;
  const rows = data?.data || [];

  return (
    <div>
      <div className="lm-page-head">
        <div>
          <h1 className="lm-page-title">Payouts</h1>
          <p className="lm-page-sub">
            Payout summary and paid earnings history.
          </p>
        </div>
        <div className="lm-head-actions">
          <button type="button" className="lm-btn-outline" onClick={() => setRetry((r) => r + 1)}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      <div className="lm-tabs-bar">
        {[
          ['summary', 'Summary'],
          ['fy', summary?.fy_label || 'This Financial Year'],
          ['history', 'Payout Transfers'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`lm-tab-btn ${payoutTab === key ? 'is-active' : ''}`}
            onClick={() => setPayoutTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: '1rem' }}>
          {error}{' '}
          <button type="button" className="lm-btn-outline" onClick={() => setRetry(retry + 1)}>Retry</button>
        </div>
      )}

      {!data && !error ? (
        <div className="lm-surface" style={{ padding: '2.5rem', textAlign: 'center' }} role="status">
          <div className="loading-spinner" style={{ margin: '0 auto' }} />
        </div>
      ) : (
        <>
          {payoutTab !== 'history' && (
            <>
              <div className="lm-kpi-grid">
                <div className="lm-kpi-card">
                  <div className="lm-kpi-top">
                    <span className="lm-kpi-icon"><Wallet size={17} /></span>
                    <div>
                      <div className="lm-kpi-label">This Month</div>
                      <div className="lm-kpi-sub">Paid transfers this month</div>
                    </div>
                  </div>
                  <div className="lm-kpi-value">{currency.format(summary?.this_month || 0)}</div>
                </div>

                <div className="lm-kpi-card">
                  <div className="lm-kpi-top">
                    <span className="lm-kpi-icon"><CreditCard size={17} /></span>
                    <div>
                      <div className="lm-kpi-label">Previous Payout</div>
                      <div className="lm-kpi-sub">
                        {summary?.previous_payout?.paid_on ? summary.previous_payout.paid_on : 'No transfers yet'}
                      </div>
                    </div>
                  </div>
                  <div className="lm-kpi-value">{currency.format(summary?.previous_payout?.amount || 0)}</div>
                </div>

                <div className="lm-kpi-card">
                  <div className="lm-kpi-top">
                    <span className="lm-kpi-icon is-green"><Calendar size={17} /></span>
                    <div>
                      <div className="lm-kpi-label">Paid This FY</div>
                      <div className="lm-kpi-sub">{summary?.fy_label || 'FY 2025/26'}</div>
                    </div>
                  </div>
                  <div className="lm-kpi-value">{currency.format(summary?.paid_this_fy || 0)}</div>
                </div>

                <div className="lm-kpi-card">
                  <div className="lm-kpi-top">
                    <span className="lm-kpi-icon is-green"><TrendingUp size={17} /></span>
                    <div>
                      <div className="lm-kpi-label">All-Time Earnings</div>
                      <div className="lm-kpi-sub">Total paid transfers</div>
                    </div>
                  </div>
                  <div className="lm-kpi-value">{currency.format(summary?.all_time_earnings || 0)}</div>
                </div>
              </div>

              <div className="lm-chart-card">
                <div className="lm-chart-head">
                  <div>
                    <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <BarChart3 size={16} color="#526356" /> Earnings Report
                    </h3>
                    <p>Monthly paid payout totals ({payoutTab === 'fy' ? summary?.fy_label || 'Financial Year' : 'Last 12 months'})</p>
                  </div>
                  <div>
                    {activePoint ? (
                      <span className="lm-pill lm-pill--amber">
                        {activePoint.month}: {currency.format(activePoint.total)}
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.76rem', color: '#7c8d80' }}>Hover points to inspect monthly total</span>
                    )}
                  </div>
                </div>

                {chartGeometry.pts.length > 0 && (
                  <div style={{ width: '100%', overflowX: 'auto' }}>
                    <svg
                      viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                      style={{ width: '100%', minWidth: '520px', height: '210px', display: 'block' }}
                      role="img"
                      aria-label="Provider monthly payouts chart"
                    >
                      <defs>
                        <linearGradient id="lmProviderGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#d99b38" stopOpacity="0.32" />
                          <stop offset="100%" stopColor="#d99b38" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>

                      {[0.25, 0.5, 0.75, 1].map((frac) => {
                        const y = chartGeometry.padTop + chartGeometry.innerH * (1 - frac);
                        return (
                          <line
                            key={frac}
                            x1="20"
                            x2={chartGeometry.width - 20}
                            y1={y}
                            y2={y}
                            stroke="#eef2ee"
                            strokeDasharray="3 3"
                          />
                        );
                      })}

                      {chartGeometry.areaPath && (
                        <path d={chartGeometry.areaPath} fill="url(#lmProviderGrad)" />
                      )}
                      {chartGeometry.linePath && (
                        <path d={chartGeometry.linePath} fill="none" stroke="#c68626" strokeWidth="2.5" strokeLinecap="round" />
                      )}

                      {chartGeometry.pts.map((pt, idx) => (
                        <g
                          key={pt.month}
                          onMouseEnter={() => setHoverIdx(idx)}
                          onMouseLeave={() => setHoverIdx(null)}
                          style={{ cursor: 'pointer' }}
                        >
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={hoverIdx === idx ? 5.5 : 3.5}
                            fill="#ffffff"
                            stroke="#c68626"
                            strokeWidth="2.2"
                          />
                          <text
                            x={pt.x}
                            y={chartGeometry.height - 8}
                            textAnchor="middle"
                            fontSize="11"
                            fill="#708274"
                            fontWeight={hoverIdx === idx ? '700' : '500'}
                          >
                            {pt.short}
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>
                )}
              </div>
            </>
          )}

          <div className="lm-surface">
            {rows.length === 0 ? (
              <div style={{ textAlign: 'center', color: '#6b7d6f', padding: '2rem' }}>
                No payouts have been recorded for your account yet.
              </div>
            ) : (
              <div className="lm-table-scroll">
                <table className="lm-table">
                  <thead>
                    <tr>
                      <th>Paid Date</th>
                      <th>Amount</th>
                      <th>Transfer Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id}>
                        <td style={{ fontWeight: 500 }}>{row.paid_on}</td>
                        <td style={{ fontWeight: 700, color: '#132217' }}>{currency.format(row.amount)}</td>
                        <td><span className="lm-booking-code">{row.reference}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {data?.last_page > 1 && (
            <nav style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', marginTop: '1rem' }}>
              <button type="button" className="lm-btn-outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span style={{ fontSize: '0.84rem', color: '#4b5c4f' }}>Page {page} of {data.last_page}</span>
              <button type="button" className="lm-btn-outline" disabled={page >= data.last_page} onClick={() => setPage(page + 1)}>Next</button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
