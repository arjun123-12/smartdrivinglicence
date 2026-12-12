import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  User,
  Mail,
  Phone,
  ShieldCheck,
  CheckCircle2,
  Lock,
  KeyRound,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { authService } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';

export default function CustomerDetailsStep({
  customerDetails,
  onChangeDetails,
  emailConflict,
  onCheckEmail,
  onClearConflict,
}) {
  const { user, isAuthenticated, isCustomer, setAuthSession, updateUser } = useAuth();
  const [authMode, setAuthMode] = useState('otp'); // 'otp' | 'password'
  const [password, setPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authFeedback, setAuthFeedback] = useState({ type: '', text: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  // Logged-in customer view
  if (isAuthenticated && isCustomer && user) {
    const handleSaveCustomerProfile = async () => {
      if (!customerDetails.firstName.trim() || !customerDetails.lastName.trim() || !customerDetails.phone.trim()) {
        setAuthFeedback({ type: 'error', text: 'Name and phone number are required.' });
        return;
      }
      setSavingProfile(true);
      setAuthFeedback({ type: '', text: '' });
      try {
        const fullName = `${customerDetails.firstName.trim()} ${customerDetails.lastName.trim()}`.trim();
        const res = await authService.updateProfile({
          name: fullName,
          phone: customerDetails.phone.trim(),
        });
        if (res?.user) updateUser(res.user);
        setAuthFeedback({ type: 'success', text: 'Your profile details were updated.' });
      } catch (err) {
        setAuthFeedback({ type: 'error', text: err.response?.data?.message || 'Unable to update profile right now.' });
      } finally {
        setSavingProfile(false);
      }
    };

    return (
      <div className="bw-step5-wrap">
        <div className="bw-auth-banner is-authenticated">
          <CheckCircle2 size={20} />
          <div>
            <strong>Signed in as {user.name}</strong>
            <p>Your account details are loaded automatically. No extra registration needed — you can update permitted details below or continue straight to review &amp; payment.</p>
          </div>
        </div>

        {authFeedback.text && (
          <div className={`alert ${authFeedback.type === 'error' ? 'alert-danger' : 'alert-success'}`} style={{ marginBottom: '1rem' }}>
            {authFeedback.text}
          </div>
        )}

        <div className="bw-form-grid-2">
          <div className="form-group">
            <label className="form-label" htmlFor="bw-first-name">First Name *</label>
            <input
              id="bw-first-name"
              type="text"
              className="form-control"
              required
              value={customerDetails.firstName}
              onChange={(e) => onChangeDetails({ firstName: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="bw-last-name">Last Name *</label>
            <input
              id="bw-last-name"
              type="text"
              className="form-control"
              required
              value={customerDetails.lastName}
              onChange={(e) => onChangeDetails({ lastName: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="bw-email">Email Address</label>
            <input
              id="bw-email"
              type="email"
              className="form-control"
              disabled
              value={user.email || customerDetails.email}
            />
            <span className="bw-field-hint">Signed-in customer email</span>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="bw-phone">Phone Number *</label>
            <input
              id="bw-phone"
              type="tel"
              className="form-control"
              required
              value={customerDetails.phone}
              onChange={(e) => onChangeDetails({ phone: e.target.value })}
              placeholder="e.g. 0412 345 678"
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
          <button
            type="button"
            className="button button-outline button-sm"
            onClick={handleSaveCustomerProfile}
            disabled={savingProfile}
          >
            {savingProfile ? 'Saving...' : 'Save Updated Contact Details'}
          </button>
        </div>

        <label className="bw-policy-check">
          <input
            type="checkbox"
            checked={Boolean(customerDetails.termsAccepted)}
            onChange={(e) => onChangeDetails({ termsAccepted: e.target.checked })}
          />
          <span>
            I accept the A1 Smart Driving <Link to="/terms" target="_blank">Booking Terms &amp; Cancellation Policy</Link> and <Link to="/privacy" target="_blank">Privacy Policy</Link>.
          </span>
        </label>
      </div>
    );
  }

  // Handlers for existing email sign-in or OTP verification inside Step 5
  const handlePasswordSignIn = async (e) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthFeedback({ type: '', text: '' });
    try {
      const data = await authService.login(
        { email: customerDetails.email.trim(), password },
        { audience: 'customer' }
      );
      if (data?.user && data?.token) {
        setAuthSession(data.user, data.token);
        onClearConflict();
      }
    } catch (err) {
      setAuthFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Incorrect password. Try again or use a 6-digit email verification code instead.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSendOtp = async () => {
    setAuthBusy(true);
    setAuthFeedback({ type: '', text: '' });
    try {
      const res = await authService.sendBookingOtp(customerDetails.email.trim());
      setOtpSent(true);
      setAuthFeedback({
        type: 'success',
        text: res?.debug_otp
          ? `Verification code sent (Dev preview code: ${res.debug_otp}).`
          : `We sent a 6-digit verification code to ${customerDetails.email.trim()}.`,
      });
    } catch (err) {
      setAuthFeedback({
        type: 'error',
        text: err.response?.data?.message || err.response?.data?.errors?.email?.[0] || 'Could not send verification code.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthFeedback({ type: '', text: '' });
    try {
      const data = await authService.verifyBookingOtp(customerDetails.email.trim(), otpCode.trim());
      if (data?.user && data?.token) {
        setAuthSession(data.user, data.token);
        onClearConflict();
      }
    } catch (err) {
      setAuthFeedback({
        type: 'error',
        text: err.response?.data?.message || err.response?.data?.errors?.code?.[0] || 'Invalid or expired code.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="bw-step5-wrap">
      {isAuthenticated && !isCustomer && (
        <div className="bw-alert-banner" style={{ marginBottom: '1rem' }}>
          <AlertCircle size={17} />
          <span>
            You are currently signed in with an {user?.role} account. Enter the customer&apos;s booking details below — customer bookings stay separate from instructor/admin permissions.
          </span>
        </div>
      )}

      <div className="bw-form-grid-2">
        <div className="form-group">
          <label className="form-label" htmlFor="bw-guest-first-name">
            <User size={14} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
            First Name *
          </label>
          <input
            id="bw-guest-first-name"
            type="text"
            className="form-control"
            required
            value={customerDetails.firstName}
            onChange={(e) => onChangeDetails({ firstName: e.target.value })}
            placeholder="First name"
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="bw-guest-last-name">Last Name *</label>
          <input
            id="bw-guest-last-name"
            type="text"
            className="form-control"
            required
            value={customerDetails.lastName}
            onChange={(e) => onChangeDetails({ lastName: e.target.value })}
            placeholder="Last name"
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="bw-guest-email">
            <Mail size={14} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
            Email Address *
          </label>
          <input
            id="bw-guest-email"
            type="email"
            className="form-control"
            required
            value={customerDetails.email}
            onBlur={() => onCheckEmail(customerDetails.email)}
            onChange={(e) => {
              onChangeDetails({ email: e.target.value });
              if (emailConflict?.exists) onClearConflict();
              setOtpSent(false);
              setOtpCode('');
            }}
            placeholder="you@example.com"
          />
          <span className="bw-field-hint">
            New customers automatically receive a secure password setup link after confirmation.
          </span>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="bw-guest-phone">
            <Phone size={14} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
            Phone Number *
          </label>
          <input
            id="bw-guest-phone"
            type="tel"
            className="form-control"
            required
            value={customerDetails.phone}
            onChange={(e) => onChangeDetails({ phone: e.target.value })}
            placeholder="e.g. 0412 345 678"
          />
        </div>
      </div>

      {/* Existing email verification prompt (never duplicates or auto-authenticates) */}
      {emailConflict?.exists && (
        <div className="bw-existing-email-card" role="region" aria-label="Verify existing customer account">
          <div className="bw-existing-email-card__head">
            <ShieldCheck size={20} color="#1B6C31" />
            <div>
              <strong>Account Already Exists</strong>
              <p>{emailConflict.message}</p>
            </div>
          </div>

          {!emailConflict.role_conflict && (
            <>
              <div className="bw-auth-tabs">
                <button
                  type="button"
                  className={`bw-auth-tab ${authMode === 'otp' ? 'is-active' : ''}`}
                  onClick={() => { setAuthMode('otp'); setAuthFeedback({ type: '', text: '' }); }}
                >
                  <KeyRound size={14} /> Verify via 6-Digit Email Code
                </button>
                <button
                  type="button"
                  className={`bw-auth-tab ${authMode === 'password' ? 'is-active' : ''}`}
                  onClick={() => { setAuthMode('password'); setAuthFeedback({ type: '', text: '' }); }}
                >
                  <Lock size={14} /> Sign In with Password
                </button>
              </div>

              {authFeedback.text && (
                <div className={`alert ${authFeedback.type === 'error' ? 'alert-danger' : 'alert-success'}`} style={{ marginBottom: '0.85rem' }}>
                  {authFeedback.text}
                </div>
              )}

              {authMode === 'otp' ? (
                <form onSubmit={handleVerifyOtp} className="bw-inline-auth-form">
                  {!otpSent ? (
                    <button type="button" className="button button-primary button-sm" disabled={authBusy} onClick={handleSendOtp}>
                      {authBusy ? <><Loader2 size={14} className="bw-spin" /> Sending...</> : 'Send 6-Digit Verification Code'}
                    </button>
                  ) : (
                    <div className="bw-otp-verify-row">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        className="form-control"
                        placeholder="Enter 6-digit code"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        required
                      />
                      <button type="submit" className="button button-primary button-sm" disabled={authBusy}>
                        {authBusy ? 'Verifying...' : 'Verify & Continue'}
                      </button>
                      <button type="button" className="button button-outline button-sm" disabled={authBusy} onClick={handleSendOtp}>
                        Resend
                      </button>
                    </div>
                  )}
                </form>
              ) : (
                <form onSubmit={handlePasswordSignIn} className="bw-inline-auth-form">
                  <div className="bw-otp-verify-row">
                    <input
                      type="password"
                      className="form-control"
                      placeholder="Enter your account password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button type="submit" className="button button-primary button-sm" disabled={authBusy}>
                      {authBusy ? 'Signing in...' : 'Sign In & Keep Booking'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      )}

      <label className="bw-policy-check" style={{ marginTop: '1rem' }}>
        <input
          type="checkbox"
          checked={Boolean(customerDetails.termsAccepted)}
          onChange={(e) => onChangeDetails({ termsAccepted: e.target.checked })}
        />
        <span>
          I accept the A1 Smart Driving <Link to="/terms" target="_blank">Terms &amp; Conditions</Link>,{' '}
          <Link to="/terms" target="_blank">Cancellation Policy</Link>, and{' '}
          <Link to="/privacy" target="_blank">Privacy Policy</Link>. *
        </span>
      </label>
    </div>
  );
}
