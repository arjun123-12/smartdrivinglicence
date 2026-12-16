import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import instructorService from '../../services/instructorService';
import SignupProviderRoster from './SignupProviderRoster';
import {
  UserCheck,
  FileText,
  Car,
  Award,
  AlertCircle,
  Upload,
  CheckCircle,
  ArrowRight,
  ArrowLeft,
  Shield,
  HelpCircle
} from 'lucide-react';

const COMMON_LANGUAGES = [
  'English',
  'Mandarin',
  'Arabic',
  'Hindi',
  'Punjabi',
  'Vietnamese',
  'Cantonese',
  'Spanish',
  'Filipino',
  'Persian (Farsi)',
  'Urdu',
];

export default function InstructorSignup({ examiner = false }) {
  const role = examiner ? 'VORT Examiner' : 'Driving Instructor';
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [serviceAreas, setServiceAreas] = useState(null);
  const [serviceAreasError, setServiceAreasError] = useState(false);
  const [areaSearch, setAreaSearch] = useState('');
  const [areaLoadAttempt, setAreaLoadAttempt] = useState(0);

  useEffect(() => {
    if (step !== 4) return;

    let ignore = false;
    instructorService.getServiceAreas()
      .then((areas) => {
        if (!Array.isArray(areas)) throw new Error('Invalid service areas response');
        if (!ignore) {
          setServiceAreas(areas);
          setServiceAreasError(false);
        }
      })
      .catch(() => {
        if (!ignore) setServiceAreasError(true);
      });
    return () => { ignore = true; };
  }, [step, areaLoadAttempt]);

  // Form State
  const [formData, setFormData] = useState({
    // Account
    name: '',
    email: '',
    phone: '',
    password: '',
    password_confirmation: '',

    // Documents
    doc_wwcc: null,
    doc_licence: null,
    doc_licence_back: null,
    doc_permit: null,
    examiner_accreditation_no: '',

    // Vehicle
    car_make: '',
    car_model: '',
    car_year: new Date().getFullYear(),
    car_transmission: 'auto',
    car_rego: '',

    // Profile
    experience_years: 3,
    languages: ['English'],
    location_ids: [],
    bio: '',
    profile_photo: null,
  });

  const handleTextChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (e, field) => {
    const file = e.target.files?.[0] || null;
    const maxSize = 50;
    if (file && file.size > maxSize * 1024 * 1024) {
      e.target.value = '';
      setFormData((prev) => ({ ...prev, [field]: null }));
      setErrorMessage(`Selected file exceeds the maximum ${maxSize}MB limit.`);
      return;
    }
    setFormData((prev) => ({ ...prev, [field]: file }));
    setErrorMessage('');
  };

  const toggleLanguage = (lang) => {
    setFormData((prev) => {
      const exists = prev.languages.includes(lang);
      const updated = exists
        ? prev.languages.filter((l) => l !== lang)
        : [...prev.languages, lang];
      return { ...prev, languages: updated.length ? updated : ['English'] };
    });
  };

  const validateStep = (currentStep) => {
    setErrorMessage('');
    if (currentStep === 1) {
      if (!formData.name.trim()) return 'Please enter your full legal name.';
      if (!formData.email.trim() || !formData.email.includes('@')) return 'Please provide a valid email address.';
      if (!formData.phone.trim()) return 'Please provide your mobile number. Include the country code for international numbers.';
      if (formData.password.length < 8) return 'Password must be at least 8 characters long.';
      if (formData.password !== formData.password_confirmation) return 'Passwords do not match.';
    }
    if (currentStep === 2) {
      if (!formData.doc_wwcc) return 'Please upload your Working With Children Check (WWCC).';
      if (!formData.doc_licence) return 'Please upload the front of your driving licence.';
      if (!formData.doc_licence_back) return 'Please upload the back of your driving licence.';
      if (!formData.doc_permit) return examiner ? 'Please upload your VORT examiner accreditation.' : 'Please upload your Driving Instructor Permit.';
      if (examiner && !formData.examiner_accreditation_no.trim()) return 'Please enter your examiner accreditation number.';
    }
    if (currentStep === 3) {
      if (!formData.car_make.trim()) return 'Please enter your vehicle make (e.g. Toyota).';
      if (!formData.car_model.trim()) return 'Please enter your vehicle model (e.g. Corolla).';
      if (!formData.car_year || formData.car_year < 2010) return 'Vehicle year must be 2010 or newer for safety compliance.';
      if (!formData.car_rego.trim()) return 'Please enter your vehicle registration number.';
    }
    if (currentStep === 4) {
      if (!formData.profile_photo) return 'Please upload your profile photo.';
      if (formData.experience_years < 0) return 'Experience years cannot be negative.';
      if (formData.location_ids.length === 0) return 'Select at least one service area.';
      if (!formData.bio.trim() || formData.bio.trim().length < 20) return 'Please provide an instructor bio of at least 20 characters.';
    }
    return null;
  };

  const nextStep = () => {
    const error = validateStep(step);
    if (error) {
      setErrorMessage(error);
      return;
    }
    setStep((s) => Math.min(s + 1, 4));
  };

  const prevStep = () => {
    setErrorMessage('');
    setStep((s) => Math.max(s - 1, 1));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const error = validateStep(step);
    if (error) {
      setErrorMessage(error);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const payload = new FormData();
    payload.append('name', formData.name.trim());
    payload.append('email', formData.email.trim());
    payload.append('phone', formData.phone.trim());
    payload.append('password', formData.password);
    payload.append('password_confirmation', formData.password_confirmation);
    payload.append('application_role', examiner ? 'examiner' : 'instructor');
    if (examiner) payload.append('examiner_accreditation_no', formData.examiner_accreditation_no.trim());

    payload.append('doc_wwcc', formData.doc_wwcc);
    payload.append('doc_licence', formData.doc_licence);
    payload.append('doc_licence_back', formData.doc_licence_back);
    payload.append('doc_permit', formData.doc_permit);

    payload.append('car_make', formData.car_make.trim());
    payload.append('car_model', formData.car_model.trim());
    payload.append('car_year', formData.car_year);
    payload.append('car_transmission', 'auto');
    payload.append('car_rego', formData.car_rego.trim().toUpperCase());

    payload.append('experience_years', formData.experience_years);
    payload.append('languages', JSON.stringify(formData.languages));
    formData.location_ids.forEach((id) => payload.append('location_ids[]', id));
    payload.append('bio', formData.bio.trim());
    payload.append('profile_photo', formData.profile_photo);

    try {
      const response = await instructorService.signup(payload);
      // Navigate to phone verification screen with phone and debug OTP info
      navigate(`/instructor/verify-phone?phone=${encodeURIComponent(response.phone || formData.phone)}`, {
        state: {
          phone: response.phone || formData.phone,
          debug_otp: response.debug_otp,
          message: response.message,
          cooldown_seconds: response.cooldown_seconds,
        },
      });
    } catch (err) {
      const msgs = err.response?.data?.errors;
      if (err.response?.status === 413) {
        setErrorMessage('The upload exceeded the server request limit. Try smaller photos or PDFs and submit again.');
      } else if (msgs) {
        const firstKey = Object.keys(msgs)[0];
        setErrorMessage(msgs[firstKey][0]);
      } else {
        setErrorMessage(err.response?.data?.message || 'Failed to submit application. Please check your details.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="section" style={{ padding: '2.5rem 1rem', minHeight: 'calc(100vh - 160px)', background: 'var(--color-bg-secondary, #f8fafc)' }}>
      <div style={{ maxWidth: '780px', margin: '0 auto' }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{ display: 'inline-flex', padding: '0.6rem', borderRadius: '50%', background: 'rgba(27, 108, 49, 0.1)', color: 'var(--color-primary, #1B6C31)', marginBottom: '0.75rem' }}>
            <Award size={28} />
          </div>
          <h1 style={{ fontSize: '2rem', fontWeight: 800, marginBottom: '0.5rem', color: '#1e293b' }}>
            Join A1 Smart Driving as a {role}
          </h1>
          <p style={{ color: '#64748b', fontSize: '1rem', maxWidth: '580px', margin: '0 auto' }}>
            Teach learner drivers across Adelaide with flexible scheduling, guaranteed weekly bookings, and competitive payouts.
          </p>
        </div>

        <SignupProviderRoster examiner={examiner} />

        {/* Step Progress Indicators */}
        <div className="instructor-signup-steps">
          {[
            { num: 1, label: 'Account', icon: UserCheck },
            { num: 2, label: 'Documents', icon: FileText },
            { num: 3, label: 'Vehicle', icon: Car },
            { num: 4, label: 'Profile', icon: Award },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = step === item.num;
            const isDone = step > item.num;
            return (
              <div
                key={item.num}
                className={`instructor-signup-step ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
              >
                <div className="instructor-signup-step-num">
                  {isDone ? '✓' : item.num}
                </div>
                <div className="instructor-signup-step-label">
                  <Icon size={14} className="instructor-signup-step-icon" />
                  <span>{item.label}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="alert alert-error" style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={18} />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Main Card */}
        <div className="card" style={{ padding: '2rem', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.06)' }}>
          <form onSubmit={handleSubmit}>
            {/* STEP 1: ACCOUNT DETAILS */}
            {step === 1 && (
              <div>
                <h3 style={{ fontSize: '1.25rem', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <UserCheck size={20} color="var(--color-primary, #1B6C31)" />
                  {role} Account Information
                </h3>
                <p style={{ color: '#64748b', fontSize: '0.875rem', marginBottom: '1.25rem' }}>
                  Enter your contact details. An SMS verification code will be sent to your mobile.
                </p>

                <div className="form-group" style={{ marginBottom: '1rem' }}>
                  <label className="form-label">Full Legal Name *</label>
                  <input
                    type="text"
                    name="name"
                    className="form-control"
                    required
                    value={formData.name}
                    onChange={handleTextChange}
                    placeholder="e.g. Johnathan Smith"
                  />
                </div>

                <div className="grid grid-2" style={{ gap: '1rem', marginBottom: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">Email Address *</label>
                    <input
                      type="email"
                      name="email"
                      className="form-control"
                      required
                      value={formData.email}
                      onChange={handleTextChange}
                      placeholder="e.g. jsmith@example.com"
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Mobile Number *</label>
                    <input
                      type="tel"
                      name="phone"
                      className="form-control"
                      required
                      value={formData.phone}
                      onChange={handleTextChange}
                      placeholder="0412 345 678"
                    />
                    <small style={{ color: '#64748b', fontSize: '11px' }}>
                      Use 04xx xxx xxx in Australia, or include the country code (e.g. +61 or +91).
                    </small>
                  </div>
                </div>

                <div className="grid grid-2" style={{ gap: '1rem', marginBottom: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">Password *</label>
                    <input
                      type="password"
                      name="password"
                      className="form-control"
                      required
                      minLength={8}
                      value={formData.password}
                      onChange={handleTextChange}
                      placeholder="At least 8 characters"
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Confirm Password *</label>
                    <input
                      type="password"
                      name="password_confirmation"
                      className="form-control"
                      required
                      minLength={8}
                      value={formData.password_confirmation}
                      onChange={handleTextChange}
                      placeholder="Re-enter password"
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
                  <button type="button" onClick={nextStep} className="button button-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    Continue to Documents <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: REQUIRED ACCREDITATION DOCUMENTS */}
            {step === 2 && (
              <div>
                <h3 style={{ fontSize: '1.25rem', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Shield size={20} color="var(--color-primary, #1B6C31)" />
                  Required Identity & Accreditation Documents
                </h3>
                <p style={{ color: '#64748b', fontSize: '0.875rem', marginBottom: '1.25rem' }}>
                  Upload your WWCC, both sides of your driving licence and your accreditation document. Accepted formats are PDF, JPG, PNG and WebP. Maximum 50 MB per file.
                </p>

                {/* Document 1: WWCC */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem', marginBottom: '1rem', background: '#fafafa' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                    <div>
                      <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>1. Working With Children Check (WWCC) *</strong>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>
                        Issued by SA DHS Screening Unit or equivalent.
                      </div>
                    </div>
                    {formData.doc_wwcc && (
                      <span className="badge badge-success" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <CheckCircle size={12} /> Selected
                      </span>
                    )}
                  </div>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={(e) => handleFileChange(e, 'doc_wwcc')}
                    style={{ marginTop: '0.5rem' }}
                  />
                  {formData.doc_wwcc && (
                    <div style={{ fontSize: '12px', color: '#059669', marginTop: '4px' }}>
                      File: {formData.doc_wwcc.name} ({(formData.doc_wwcc.size / 1024 / 1024).toFixed(2)} MB)
                    </div>
                  )}
                </div>

                {/* Document 2: Driving Licence */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem', marginBottom: '1rem', background: '#fafafa' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                    <div>
                      <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>2. Full Australian Driving Licence *</strong>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>
                        Upload each side of your unrestricted driver licence as a separate file.
                      </div>
                    </div>
                    {formData.doc_licence && (
                      <span className="badge badge-success" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <CheckCircle size={12} /> Selected
                      </span>
                    )}
                  </div>
                  <input
                    type="file"
                    aria-label="Driving licence front"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={(e) => handleFileChange(e, 'doc_licence')}
                    style={{ marginTop: '0.5rem' }}
                  />
                  {formData.doc_licence && (
                    <div style={{ fontSize: '12px', color: '#059669', marginTop: '4px' }}>
                      File: {formData.doc_licence.name} ({(formData.doc_licence.size / 1024 / 1024).toFixed(2)} MB)
                    </div>
                  )}
                  <label className="form-group" style={{ display: 'block', marginTop: '0.75rem' }}>
                    <span className="form-label">Driving Licence Back *</span>
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp"
                      onChange={(e) => handleFileChange(e, 'doc_licence_back')} />
                    {formData.doc_licence_back && <small>{formData.doc_licence_back.name}</small>}
                  </label>
                </div>

                {/* Document 3: Driving Instructor Permit */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem', marginBottom: '1rem', background: '#fafafa' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                    <div>
                      <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>3. {examiner ? 'VORT Examiner Accreditation' : 'Driving Instructor Permit (MDI / Certificate IV)'} *</strong>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>
                        {examiner ? 'Upload your VORT examiner authorisation or licence card.' : 'Upload your Motor Driving Instructor authority.'}
                      </div>
                    </div>
                    {formData.doc_permit && (
                      <span className="badge badge-success" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <CheckCircle size={12} /> Selected
                      </span>
                    )}
                  </div>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={(e) => handleFileChange(e, 'doc_permit')}
                    style={{ marginTop: '0.5rem' }}
                  />
                  {formData.doc_permit && (
                    <div style={{ fontSize: '12px', color: '#059669', marginTop: '4px' }}>
                      File: {formData.doc_permit.name} ({(formData.doc_permit.size / 1024 / 1024).toFixed(2)} MB)
                    </div>
                  )}
                  {examiner && (
                    <label className="form-group" style={{ marginTop: '0.75rem' }}>
                      <span className="form-label">Examiner Accreditation Number *</span>
                      <input className="form-control" name="examiner_accreditation_no"
                        value={formData.examiner_accreditation_no} maxLength={100} required onChange={handleTextChange} />
                    </label>
                  )}
                </div>

                <p style={{ fontSize: '0.82rem', color: '#475569', marginTop: '1rem', lineHeight: 1.5 }}>
                  Uploaded accreditation documents (WWCC, Driving Licence, and ADI/Examiner Permit) are stored in private server storage for compliance verification and admin review only, in accordance with our{' '}
                  <Link to="/privacy" target="_blank" rel="noopener noreferrer" style={{ color: '#1B6C31', fontWeight: 600, textDecoration: 'underline' }}>
                    Privacy Policy
                  </Link>
                  .
                </p>

                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.25rem' }}>
                  <button type="button" onClick={prevStep} className="button button-outline" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <ArrowLeft size={16} /> Back
                  </button>
                  <button type="button" onClick={nextStep} className="button button-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    Continue to Vehicle <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: TRAINING VEHICLE */}
            {step === 3 && (
              <div>
                <h3 style={{ fontSize: '1.25rem', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Car size={20} color="var(--color-primary, #1B6C31)" />
                  Training Vehicle Specifications
                </h3>
                <p style={{ color: '#64748b', fontSize: '0.875rem', marginBottom: '1.25rem' }}>
                  Details of the dual-controlled vehicle you will operate for lessons and VORT tests.
                </p>

                <div className="grid grid-2" style={{ gap: '1rem', marginBottom: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">Vehicle Make *</label>
                    <input
                      type="text"
                      name="car_make"
                      className="form-control"
                      required
                      value={formData.car_make}
                      onChange={handleTextChange}
                      placeholder="e.g. Toyota, Mazda, Hyundai"
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Vehicle Model *</label>
                    <input
                      type="text"
                      name="car_model"
                      className="form-control"
                      required
                      value={formData.car_model}
                      onChange={handleTextChange}
                      placeholder="e.g. Corolla, CX-3, i30"
                    />
                  </div>
                </div>

                <div className="grid grid-3" style={{ gap: '1rem', marginBottom: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">Manufacturing Year *</label>
                    <input
                      type="number"
                      name="car_year"
                      className="form-control"
                      min={2010}
                      max={new Date().getFullYear() + 1}
                      required
                      value={formData.car_year}
                      onChange={handleTextChange}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Transmission</label>
                    <select
                      name="car_transmission"
                      className="form-select"
                      disabled
                      value={formData.car_transmission}
                    >
                      <option value="auto">Automatic (Strict standard)</option>
                    </select>
                    <small style={{ color: '#64748b', fontSize: '11px' }}>Automatic dual-control fleet only</small>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Registration Number (Rego) *</label>
                    <input
                      type="text"
                      name="car_rego"
                      className="form-control"
                      required
                      value={formData.car_rego}
                      onChange={handleTextChange}
                      placeholder="e.g. S123ABC"
                    />
                  </div>
                </div>

                <p style={{ fontSize: '0.82rem', color: '#475569', marginTop: '1rem', lineHeight: 1.5 }}>
                  Uploaded accreditation documents (WWCC, Driving Licence, and ADI/Examiner Permit) are stored in private server storage for compliance verification and admin review only, in accordance with our{' '}
                  <Link to="/privacy" target="_blank" rel="noopener noreferrer" style={{ color: '#1B6C31', fontWeight: 600, textDecoration: 'underline' }}>
                    Privacy Policy
                  </Link>
                  .
                </p>

                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.25rem' }}>
                  <button type="button" onClick={prevStep} className="button button-outline" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <ArrowLeft size={16} /> Back
                  </button>
                  <button type="button" onClick={nextStep} className="button button-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    Continue to Profile <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4: INSTRUCTOR PROFILE */}
            {step === 4 && (
              <div>
                <h3 style={{ fontSize: '1.25rem', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Award size={20} color="var(--color-primary, #1B6C31)" />
                  {role} Experience & Bio
                </h3>
                <p style={{ color: '#64748b', fontSize: '0.875rem', marginBottom: '1.25rem' }}>
                  Present yourself to future students. This profile will be published once reviewed and approved by admin.
                </p>

                <div className="grid grid-2" style={{ gap: '1rem', marginBottom: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">Years of Instruction Experience *</label>
                    <input
                      type="number"
                      name="experience_years"
                      className="form-control"
                      min={0}
                      max={50}
                      required
                      value={formData.experience_years}
                      onChange={handleTextChange}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="applicant-profile-photo">Profile Photo *</label>
                    <input
                      type="file"
                      id="applicant-profile-photo"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={(e) => handleFileChange(e, 'profile_photo')}
                    />
                    <small style={{ color: '#64748b', fontSize: '11px' }}>
                      Professional headshot or selfie (max 50 MB)
                    </small>
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: '1rem' }}>
                  <label className="form-label">Languages Spoken (Select all that apply) *</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.35rem' }}>
                    {COMMON_LANGUAGES.map((lang) => {
                      const selected = formData.languages.includes(lang);
                      return (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => toggleLanguage(lang)}
                          style={{
                            padding: '0.35rem 0.75rem',
                            borderRadius: '20px',
                            fontSize: '13px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            border: selected ? '1px solid var(--color-primary, #1B6C31)' : '1px solid #cbd5e1',
                            background: selected ? 'var(--color-primary, #1B6C31)' : '#ffffff',
                            color: selected ? '#ffffff' : '#334155',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          {selected ? '✓ ' : '+ '}{lang}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <fieldset className="form-group" style={{ border: 0, padding: 0, minWidth: 0 }}>
                  <legend className="form-label">Service areas *</legend>
                  <p className="form-hint">Select every city, suburb or test centre where you can offer services.</p>
                  {serviceAreasError || serviceAreas?.length === 0 ? (
                    <div role="status">
                      <p>{serviceAreasError ? 'Service areas could not be loaded.' : 'No service areas have been added yet.'}</p>
                      <button type="button" className="button button-outline" onClick={() => setAreaLoadAttempt((attempt) => attempt + 1)}>Reload service areas</button>
                    </div>
                  ) : !serviceAreas ? (
                    <p role="status">Loading service areas…</p>
                  ) : (
                    <>
                      <input type="search" className="form-control" aria-label="Filter service areas"
                        placeholder="Search by city, suburb, test centre or postcode"
                        value={areaSearch} onChange={(event) => setAreaSearch(event.target.value)} />
                      <p className="form-hint">{formData.location_ids.length} selected</p>
                      <div style={{ maxHeight: '15rem', overflowY: 'auto', display: 'grid', gap: '0.5rem', padding: '0.5rem' }}>
                        {serviceAreas.filter((area) =>
                          [area.name, area.postcode, area.test_centre_name].join(' ').toLowerCase().includes(areaSearch.trim().toLowerCase())
                        ).map((area) => (
                          <label key={area.id} style={{ display: 'flex', gap: '0.5rem', alignItems: 'baseline' }}>
                            <input type="checkbox" checked={formData.location_ids.includes(area.id)}
                              onChange={(event) => {
                                const { checked } = event.target;
                                setFormData((previous) => ({
                                  ...previous,
                                  location_ids: checked
                                    ? [...previous.location_ids, area.id]
                                    : previous.location_ids.filter((id) => id !== area.id),
                                }));
                              }} />
                            <span>{area.name}{area.postcode ? ` (${area.postcode})` : ''}</span>
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                </fieldset>

                <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                  <label className="form-label">Professional Bio *</label>
                  <textarea
                    name="bio"
                    className="form-control"
                    rows={4}
                    required
                    value={formData.bio}
                    onChange={handleTextChange}
                    placeholder="Tell learners about your teaching style, patience, focus on defensive driving, and test preparation techniques..."
                  />
                  <small style={{ color: '#64748b', fontSize: '11px' }}>Minimum 20 characters.</small>
                </div>

                <p style={{ fontSize: '0.82rem', color: '#475569', marginTop: '1rem', lineHeight: 1.5 }}>
                  Uploaded accreditation documents (WWCC, Driving Licence, and ADI/Examiner Permit) are stored in private server storage for compliance verification and admin review only, in accordance with our{' '}
                  <Link to="/privacy" target="_blank" rel="noopener noreferrer" style={{ color: '#1B6C31', fontWeight: 600, textDecoration: 'underline' }}>
                    Privacy Policy
                  </Link>
                  .
                </p>

                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.25rem' }}>
                  <button type="button" onClick={prevStep} className="button button-outline" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <ArrowLeft size={16} /> Back
                  </button>
                  <button type="submit" disabled={loading} className="button button-primary" style={{ padding: '0.75rem 1.75rem', fontWeight: 700 }}>
                    {loading ? 'Submitting Application...' : 'Submit Application & Verify Phone'}
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Existing Member Footer */}
        <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.875rem', color: '#64748b' }}>
          Already registered?{' '}
          <Link to="/instructor/login" style={{ color: 'var(--color-primary, #1B6C31)', fontWeight: 700 }}>
            Sign in with Email OTP
          </Link>
          {' | '}
          <Link to="/instructor/verify-phone" style={{ color: '#2563eb', fontWeight: 600 }}>
            Resume phone verification
          </Link>
          {' | '}
          <Link to="/privacy" style={{ color: '#64748b', fontWeight: 600, textDecoration: 'underline' }}>
            Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
