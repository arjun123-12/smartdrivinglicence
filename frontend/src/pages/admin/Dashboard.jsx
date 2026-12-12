import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import useTableDelete from '../../components/admin/useTableDelete';
import { extractArray, safeArray } from '../../utils/apiHelpers';
import {
  DollarSign,
  CalendarCheck,
  Users,
  UserCheck,
  ArrowRight,
  Calendar,
} from 'lucide-react';

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  async function load() {
    setLoading(true);
    setLoadError('');
    try {
      const { data: response } = await api.get('/admin/dashboard', { skipDemoAuth: true });
      if (response?.status !== 'success') throw new Error('Unexpected dashboard response.');
      setData(response);
    } catch {
      setData(null);
      setLoadError('Dashboard data could not load.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const recentBookings = extractArray(data?.recent_bookings);
  const deletion = useTableDelete(recentBookings, 'bookings', load, { loading });

  if (loading) {
    return (
      <div className="flex-center" style={{ minHeight: '60vh' }}>
        <div className="loading-spinner" />
      </div>
    );
  }

  const stats = data?.stats || {};
  const recentLogs = extractArray(data?.recent_logs);

  return (
    <div>
      {loadError && <p role="alert" className="alert alert-error">{loadError}</p>}

      <div className="lm-page-head">
        <div>
          <h1 className="lm-page-title">Dashboard</h1>
          <p className="lm-page-sub">
            Live platform metrics, student activity, and dispatch schedule.
          </p>
        </div>
        <div className="lm-head-actions">
          <Link to="/admin/bookings" className="lm-btn-green">
            <CalendarCheck size={15} /> View Bookings
          </Link>
          <Link to="/admin/availability" className="lm-btn-outline">
            <Calendar size={14} /> Bookings Calendar
          </Link>
          <Link to="/admin/customers" className="lm-btn-outline">
            <Users size={14} /> Students
          </Link>
        </div>
      </div>

      {/* LicenceMate KPI Cards */}
      <div className="lm-kpi-grid">
        <div className="lm-kpi-card">
          <div className="lm-kpi-top">
            <span className="lm-kpi-icon is-green"><DollarSign size={17} /></span>
            <div>
              <div className="lm-kpi-label">Total Revenue</div>
              <div className="lm-kpi-sub">This Month: ${stats.month_revenue || '0.00'} AUD</div>
            </div>
          </div>
          <div className="lm-kpi-value">${stats.total_revenue || '0.00'}</div>
        </div>

        <div className="lm-kpi-card">
          <div className="lm-kpi-top">
            <span className="lm-kpi-icon is-green"><CalendarCheck size={17} /></span>
            <div>
              <div className="lm-kpi-label">Upcoming Bookings</div>
              <div className="lm-kpi-sub">All-time: {stats.total_bookings || 0}</div>
            </div>
          </div>
          <div className="lm-kpi-value">{stats.upcoming_bookings || 0}</div>
        </div>

        <div className="lm-kpi-card">
          <div className="lm-kpi-top">
            <span className="lm-kpi-icon"><Users size={17} /></span>
            <div>
              <div className="lm-kpi-label">Active Instructors</div>
              <div className="lm-kpi-sub">Serving Greater Adelaide</div>
            </div>
          </div>
          <div className="lm-kpi-value">{stats.active_instructors || 0}</div>
        </div>

        <div className="lm-kpi-card">
          <div className="lm-kpi-top">
            <span className="lm-kpi-icon"><UserCheck size={17} /></span>
            <div>
              <div className="lm-kpi-label">Students Registered</div>
              <div className="lm-kpi-sub">{stats.pending_enquiries || 0} pending enquiries</div>
            </div>
          </div>
          <div className="lm-kpi-value">{stats.registered_customers || 0}</div>
        </div>
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start', gap: '1.25rem' }}>
        {/* Recent Bookings */}
        <div className="lm-surface" style={{ padding: '1.25rem' }}>
          <div className="flex-between" style={{ marginBottom: '0.85rem' }}>
            <h3 style={{ fontSize: '1rem', margin: 0, color: '#132217' }}>Recent Bookings</h3>
            <Link to="/admin/bookings" style={{ fontSize: '0.78rem', fontWeight: 600, color: '#166534', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              View All <ArrowRight size={13} />
            </Link>
          </div>

          {deletion.toolbar}
          <div className="lm-table-scroll">
            <table className="lm-table">
              <thead>
                <tr>
                  {deletion.header}
                  <th>Ref</th>
                  <th>Learner</th>
                  <th>Instructor</th>
                  <th>Service</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Del</th>
                </tr>
              </thead>
              <tbody>
                {recentBookings.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', color: '#6b7d6f' }}>
                      No recent bookings.
                    </td>
                  </tr>
                ) : (
                  safeArray(recentBookings).map((b) => (
                    <tr key={b.id}>
                      {deletion.cell(b)}
                      <td><span className="lm-booking-code">{String(b.booking_reference || '').slice(-8).toLowerCase()}</span></td>
                      <td style={{ fontWeight: 600 }}>{b.customer?.name}</td>
                      <td>{b.instructor?.name ?? b.instructor_name_snapshot}</td>
                      <td>{b.service_type?.name}</td>
                      <td>
                        <span className={`lm-status-pill ${b.booking_status === 'confirmed' ? 'is-confirmed' : b.booking_status === 'cancelled' ? 'is-cancelled' : 'is-pending'}`}>
                          {b.booking_status}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>{deletion.button(b)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Audit Log Feed */}
        <div className="lm-surface" style={{ padding: '1.25rem' }}>
          <div className="flex-between" style={{ marginBottom: '0.85rem' }}>
            <h3 style={{ fontSize: '1rem', margin: 0, color: '#132217' }}>Recent Activity</h3>
            <Link to="/admin/settings" style={{ fontSize: '0.78rem', fontWeight: 600, color: '#166534', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              Full Audit Trail <ArrowRight size={13} />
            </Link>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {safeArray(recentLogs).map((log) => (
              <div
                key={log.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.7rem 0.85rem',
                  backgroundColor: '#f7faf7',
                  border: '1px solid #ebf0eb',
                  borderRadius: '10px',
                  fontSize: '0.78rem',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, color: '#166534' }}>
                    {log.action ? String(log.action).replaceAll('_', ' ').toUpperCase() : 'AUDIT ACTION'}
                  </div>
                  <div style={{ color: '#647569' }}>
                    {log.entity_type} {log.entity_id ? `#${log.entity_id}` : ''} · By: {log.user?.name || 'System / Guest'}
                  </div>
                </div>
                <div style={{ color: '#7c8d80', textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {new Date(log.created_at).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
