import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AlertCircle } from 'lucide-react';

export default function Login({ admin = false }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const from = location.state?.from?.pathname || null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage('');

    try {
      await login({ email, password }, { audience: admin ? 'admin' : 'customer' });
      const isAdminPath = from === '/admin' || from?.startsWith('/admin/');
      const destination = admin
        ? (isAdminPath ? from : '/admin')
        : (from && !isAdminPath ? from : '/dashboard');
      navigate(destination, { replace: true });
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Invalid email or password credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: 'calc(100vh - 120px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '3rem 1.5rem',
        background: 'radial-gradient(circle at 50% 15%, rgba(27, 108, 49, 0.08) 0%, #F8FAF8 70%)',
      }}
    >
      <div
        className="card"
        style={{
          maxWidth: '460px',
          width: '100%',
          padding: '2.5rem',
          borderRadius: '20px',
          boxShadow: '0 20px 45px rgba(13, 38, 69, 0.08)',
          border: '1px solid var(--color-border, #DCE5DE)',
          backgroundColor: '#FFFFFF',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <Link to="/" style={{ display: 'inline-block', marginBottom: '1.25rem' }}>
            <img
              src="/logo.png"
              alt="A1 Smart Driving"
              style={{ height: '42px', width: 'auto', objectFit: 'contain' }}
            />
            </Link>

          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--color-secondary, #0D2645)', marginBottom: '0.35rem' }}>
            {admin ? 'Admin Sign In' : 'Customer Login'}
          </h1>
          <p style={{ color: 'var(--color-text-muted, #5A6E7F)', fontSize: '0.9rem' }}>
            {admin ? 'Sign in to manage A1 Smart Driving.' : 'Sign in to manage your driving lessons, test bookings, and profile.'}
          </p>
        </div>

        {location.search.includes('expired=1') && (
          <div className="alert alert-warning" style={{ fontSize: 'var(--font-size-xs)' }}>
            Your session expired. Please sign in again.
          </div>
        )}

        {errorMessage && (
          <div className="alert alert-error">
            <AlertCircle size={18} />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group" style={{ marginBottom: '1.25rem' }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.875rem' }}>Email Address</label>
            <input
              type="email"
              className="form-control"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              style={{ borderRadius: '10px', padding: '12px 14px' }}
            />
          </div>

          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <div className="flex-between">
              <label className="form-label" style={{ fontWeight: 600, fontSize: '0.875rem' }}>Password</label>
              {!admin && (
                <Link to="/forgot-password" style={{ fontSize: '0.8rem', color: 'var(--color-primary, #1B6C31)', fontWeight: 600 }}>
                  Forgot password?
                </Link>
              )}
            </div>
            <input
              type="password"
              className="form-control"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              style={{ borderRadius: '10px', padding: '12px 14px' }}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="button button-primary button-full button-lg"
            style={{
              padding: '12px',
              fontSize: '1rem',
              fontWeight: 700,
              borderRadius: '10px',
            }}
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        {!admin && (
          <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.875rem', color: 'var(--color-text-muted)' }}>
            Don't have an account yet?{' '}
            <Link to="/register" style={{ fontWeight: 700, color: 'var(--color-primary, #1B6C31)' }}>
              Sign Up
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

