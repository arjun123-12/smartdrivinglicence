import React, { useState, useEffect, useMemo } from 'react';
import adminService from '../../services/adminService';
import useTableDelete from '../../components/admin/useTableDelete';
import api from '../../services/api';
import RecordProviderPayout from './RecordProviderPayout';
import { extractArray, safeArray } from '../../utils/apiHelpers';
import {
  RotateCcw,
  CheckCircle,
  RefreshCw,
  Calendar,
  TrendingUp,
  Wallet,
  CreditCard,
  BarChart3,
} from 'lucide-react';

function formatMoney(val) {
  const num = Number(val || 0);
  return `$${num.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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

export default function AdminPayments() {
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState(null);
  const [tab, setTab] = useState('summary'); // 'summary' | 'fy' | 'ledger'
  const [hoverIdx, setHoverIdx] = useState(null);
  const [loading, setLoading] = useState(true);

  // Refund Modal
  const [refundPayment, setRefundPayment] = useState(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('Customer cancellation within policy window');
  const [processingRefund, setProcessingRefund] = useState(false);
  const [alertMsg, setAlertMsg] = useState('');

  useEffect(() => {
    loadPayments();
  }, []);

  const loadPayments = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/payments', { skipDemoAuth: true });
      setPayments(extractArray(data));
      if (data?.summary) setSummary(data.summary);
    } catch {
      setPayments([]);
    } finally {
      setLoading(false);
    }
  };

  const openRefund = (pmt) => {
    setRefundPayment(pmt);
    setRefundAmount(pmt.amount);
    setRefundReason('Customer cancellation within policy window');
  };

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    if (!refundPayment) return;
    setProcessingRefund(true);
    try {
      await adminService.processRefund(refundPayment.id, {
        amount: refundAmount,
        reason: refundReason,
      });
      setAlertMsg(`Refund of $${refundAmount} AUD issued successfully.`);
      setRefundPayment(null);
      loadPayments();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to process refund.');
    } finally {
      setProcessingRefund(false);
    }
  };

  const deletion = useTableDelete(safeArray(payments), 'payments', loadPayments, { loading });

  const series = useMemo(() => {
    const raw = summary?.monthly_series || [];
    if (tab === 'fy') {
      // Show current Australian FY subset (Jul onwards) if available
      const julIdx = raw.findIndex((m) => String(m.short).toLowerCase() === 'jul');
      return julIdx >= 0 ? raw.slice(julIdx) : raw;
    }
    return raw;
  }, [summary, tab]);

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

  return (
    <div>
      {/* Header */}
      <div className="lm-page-head">
        <div>
          <h1 className="lm-page-title">Payouts &amp; Earnings</h1>
          <p className="lm-page-sub">
            Payout summary, Stripe earnings trends, and refund ledger.
          </p>
        </div>
        <div className="lm-head-actions">
          <button onClick={loadPayments} className="lm-btn-outline">
            <RefreshCw size={14} /> Refresh Ledger
          </button>
        </div>
      </div>

      <RecordProviderPayout />

      {/* Underline Tabs matching LicenceMate Payouts */}
      <div className="lm-tabs-bar">
        {[
          ['summary', 'Summary'],
          ['fy', summary?.fy_label || 'This Financial Year'],
          ['ledger', 'Transactions & Refunds'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`lm-tab-btn ${tab === key ? 'is-active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {alertMsg && (
        <div className="alert alert-success" style={{ marginBottom: '1rem' }}>
          <CheckCircle size={18} />
          <span>{alertMsg}</span>
        </div>
      )}

      {/* 4 KPI Summary Cards (Screenshot 4) */}
      {tab !== 'ledger' && (
        <>
          <div className="lm-kpi-grid">
            <div className="lm-kpi-card">
              <div className="lm-kpi-top">
                <span className="lm-kpi-icon"><Wallet size={17} /></span>
                <div>
                  <div className="lm-kpi-label">This Month</div>
                  <div className="lm-kpi-sub">Current calendar month</div>
                </div>
              </div>
              <div className="lm-kpi-value">{formatMoney(summary?.this_month)}</div>
            </div>

            <div className="lm-kpi-card">
              <div className="lm-kpi-top">
                <span className="lm-kpi-icon"><CreditCard size={17} /></span>
                <div>
                  <div className="lm-kpi-label">Latest Transaction</div>
                  <div className="lm-kpi-sub">
                    {summary?.latest_payment?.paid_at
                      ? new Date(summary.latest_payment.paid_at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
                      : 'No paid records'}
                  </div>
                </div>
              </div>
              <div className="lm-kpi-value">{formatMoney(summary?.latest_payment?.amount)}</div>
            </div>

            <div className="lm-kpi-card">
              <div className="lm-kpi-top">
                <span className="lm-kpi-icon is-green"><Calendar size={17} /></span>
                <div>
                  <div className="lm-kpi-label">Paid This FY</div>
                  <div className="lm-kpi-sub">{summary?.fy_label || 'FY 2025/26'}</div>
                </div>
              </div>
              <div className="lm-kpi-value">{formatMoney(summary?.paid_this_fy)}</div>
            </div>

            <div className="lm-kpi-card">
              <div className="lm-kpi-top">
                <span className="lm-kpi-icon is-green"><TrendingUp size={17} /></span>
                <div>
                  <div className="lm-kpi-label">All-Time Earnings</div>
                  <div className="lm-kpi-sub">Verified Stripe payments</div>
                </div>
              </div>
              <div className="lm-kpi-value">{formatMoney(summary?.all_time_earnings)}</div>
            </div>
          </div>

          {/* Earnings Report Smooth Area Chart */}
          <div className="lm-chart-card">
            <div className="lm-chart-head">
              <div>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <BarChart3 size={16} color="#526356" /> Earnings Report
                </h3>
                <p>Monthly paid earnings totals ({tab === 'fy' ? summary?.fy_label || 'Financial Year' : 'Last 12 months'})</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                {activePoint ? (
                  <span className="lm-pill lm-pill--amber">
                    {activePoint.month}: {formatMoney(activePoint.total)} AUD
                  </span>
                ) : (
                  <span style={{ fontSize: '0.76rem', color: '#7c8d80' }}>Hover points to inspect monthly total</span>
                )}
              </div>
            </div>

            {chartGeometry.pts.length > 0 ? (
              <div style={{ width: '100%', overflowX: 'auto' }}>
                <svg
                  viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                  style={{ width: '100%', minWidth: '520px', height: '210px', display: 'block' }}
                  role="img"
                  aria-label="Monthly earnings report chart"
                >
                  <defs>
                    <linearGradient id="lmEarningsGrad" x1="0" y1="0" x2="0" y2="1">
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
                    <path d={chartGeometry.areaPath} fill="url(#lmEarningsGrad)" />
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
            ) : (
              <p style={{ fontSize: '0.84rem', color: '#6b7d6f' }}>No monthly earnings data available yet.</p>
            )}
          </div>
        </>
      )}

      {/* Transactions & Refunds Ledger */}
      {deletion.toolbar}
      <div className="lm-surface">
        <div className="lm-table-scroll">
          <table className="lm-table">
            <thead>
              <tr>
                {deletion.header}
                <th>Payment Ref</th>
                <th>Booking</th>
                <th>Learner</th>
                <th>Amount</th>
                <th>Method &amp; Gateway</th>
                <th>Status</th>
                <th>Paid At</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '2.25rem' }}>
                    <div className="loading-spinner" style={{ margin: '0 auto' }} />
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', color: '#6b7d6f', padding: '2.25rem' }}>
                    No payment transactions recorded yet.
                  </td>
                </tr>
              ) : (
                safeArray(payments).map((p) => (
                  <tr key={p.id}>
                    {deletion.cell(p)}
                    <td><span className="lm-booking-code">{p.payment_reference}</span></td>
                    <td style={{ fontWeight: 600 }}>{p.booking?.booking_reference || '—'}</td>
                    <td>{p.booking?.customer?.name || 'Guest / Direct'}</td>
                    <td style={{ fontWeight: 700, color: '#132217' }}>{formatMoney(p.amount)} {p.currency}</td>
                    <td>
                      <div style={{ textTransform: 'capitalize', fontWeight: 600 }}>{p.payment_method}</div>
                      <div style={{ fontSize: '11px', color: '#708274' }}>{p.transaction_id || 'stripe_checkout'}</div>
                    </td>
                    <td>
                      <span className={`lm-status-pill ${p.payment_status === 'succeeded' ? 'is-confirmed' : p.payment_status === 'refunded' ? 'is-cancelled' : 'is-pending'}`}>
                        {p.payment_status}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.78rem', color: '#4b5c4f', whiteSpace: 'nowrap' }}>
                      {p.paid_at ? new Date(p.paid_at).toLocaleString('en-AU', { timeZone: 'Australia/Adelaide' }) : 'Pending'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="lm-icon-actions">
                        {p.payment_status === 'succeeded' && (
                          <button onClick={() => openRefund(p)} className="lm-icon-btn">
                            <RotateCcw size={13} /> Refund
                          </button>
                        )}
                        {deletion.button(p)}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Refund Modal */}
      {refundPayment && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1150, padding: '1rem' }}>
          <div className="card" style={{ maxWidth: '440px', width: '100%', padding: '2rem' }}>
            <h3>Process Customer Refund</h3>
            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginBottom: '1.25rem' }}>
              Ref: <strong>{refundPayment.payment_reference}</strong> (Original Amount: ${refundPayment.amount} AUD)
            </p>

            <form onSubmit={handleRefundSubmit}>
              <div className="form-group">
                <label className="form-label">Refund Amount (AUD) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  max={refundPayment.amount}
                  className="form-control"
                  required
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Reason for Refund *</label>
                <textarea
                  className="form-control"
                  rows="3"
                  required
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
                <button type="button" onClick={() => setRefundPayment(null)} className="button button-outline">
                  Cancel
                </button>
                <button type="submit" disabled={processingRefund} className="button button-danger">
                  {processingRefund ? 'Processing...' : 'Confirm Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
