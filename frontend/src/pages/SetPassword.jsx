import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, CheckCircle2, AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import { authService } from '../services/authService';
import { useAuth } from '../context/AuthContext';

export default function SetPassword() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setAuthSession } = useAuth();

  const token = searchParams.get('token') || '';
  const email = searchParams.get('email') || '';
  const purpose = searchParams.get('purpose') || 'account_setup';
  const expires = searchParams.get('expires') || '';
  const sig = searchParams.get('sig') || '';

  const [checking, setChecking] = useState(true);
  const [validLink, setValidLink] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [linkError, setLinkError] = useState('');

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    let active = true;
    if (!token || !email) {
      setValidLink(false);
      setLinkError('Missing password setup link parameters. Please request a fresh link.');
      setChecking(false);
      return;
    }

    authService
      .verifyPasswordSetup({ token, email, purpose, ...(expires ? { expires } : {}), ...(sig ? { sig } : {}) })
      .then((res) => {
        if (!active) return;
        setValidLink(Boolean(res?.valid));
        setFirstName(res?.first_name || 'there');
      })
      .catch((err) => {
        if (!active) return;
        setValidLink(false);
        setLinkError(err.response?.data?.message || 'This link is invalid, already used, or expired.');
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => { active = false; };
  }, [token, email, purpose, expires, sig]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (password.length < 8) {
      setSubmitError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setSubmitError('Password confirmation does not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authService.completePasswordSetup({
        token,
        email,
        purpose,
        ...(expires ? { expires: Number(expires) } : {}),
        ...(sig ? { sig } : {}),
        password,
        password_confirmation: confirm,
      });
      if (res?.user && res?.token) {
        setAuthSession(res.user, res.token);
      }
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Unable to set password. Please request a fresh link.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ background: 'var(--color-bg-subtle, #f8fafc)', minHeight: '78vh', padding: '4rem 1rem' }}>
      <div className="card" style={{ maxWidth: '460px', margin: '0 auto', padding: '2.25rem' }}>
        {checking ? (
          <div style={{ textAlign: 'center', padding: '2rem 0' }}>
            <Loader2 size={28} className="bw-spin" style={{ color: '#1B6C31', marginBottom: '0.75rem' }} />
            <p style={{ margin: 0, color: '#5a6e7f' }}>Verifying secure link...</p>
          </div>
        ) : !validLink ? (
          <div style={{ textAlign: 'center' }}>
            <AlertCircle size={42} color="#dc2626" style={{ marginBottom: '0.85rem' }} />
            <h1 style={{ fontSize: '1.35rem', marginBottom: '0.5rem' }}>Link Invalid or Expired</h1>
            <p style={{ color: '#5a6e7f', marginBottom: '1.5rem' }}>{linkError}</p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link to="/forgot-password" className="button button-primary">Request Fresh Link</Link>
              <Link to="/login" className="button button-outline">Back to Login</Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
              <div style={{ width: '52px', height: '52px', borderRadius: '14px', background: '#ebf5ee', color: '#1B6C31', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '0.75rem' }}>
                <Lock size={24} />
              </div>
              <h1 style={{ fontSize: '1.45rem', fontWeight: 800, marginBottom: '0.35rem' }}>
                {purpose === 'password_reset' ? 'Reset Your Password' : `Welcome, ${firstName}!`}
              </h1>
              <p style={{ color: '#5a6e7f', fontSize: '0.9rem', margin: 0 }}>
                Set a secure password for <strong>{email}</strong> to access your A1 Smart Driving dashboard anytime.
              </p>
            </div>

            {submitError && (
              <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>
                {submitError}
              </div>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="setup-pwd">New Password (min 8 characters)</label>
              <input
                id="setup-pwd"
                type="password"
                className="form-control"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Choose a strong password"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="setup-pwd-confirm">Confirm New Password</label>
              <input
                id="setup-pwd-confirm"
                type="password"
                className="form-control"
                required
                minLength={8}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Re-enter your password"
              />
            </div>

            <button type="submit" className="button button-primary button-full flash-sweep" disabled={submitting}>
              {submitting ? 'Saving Password...' : 'Save Password & Go to Dashboard'}
              <ArrowRight size={16} />
            </button>

            <div style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#5a6e7f' }}>
              <CheckCircle2 size={14} color="#1B6C31" /> Single-use signed setup link
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
