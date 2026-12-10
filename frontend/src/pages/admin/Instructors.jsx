import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import adminService from '../../services/adminService';
import useTableDelete from '../../components/admin/useTableDelete';
import api from '../../services/api';
import { extractArray, safeArray } from '../../utils/apiHelpers';
import ProviderLocationPicker from '../../components/admin/ProviderLocationPicker';
import {
  Plus,
  Edit,
  CheckCircle,
  Shield,
  Award,
  Power,
  RefreshCw,
  FileText,
  Clock,
  AlertTriangle,
  ExternalLink,
  Eye,
  Check,
  X,
  Car,
  CalendarDays,
} from 'lucide-react';

const providerUploads = [
  ['doc_licence', 'Driving licence (front)', '.pdf,.jpg,.jpeg,.png,.webp'],
  ['doc_licence_back', 'Driving licence (back)', '.pdf,.jpg,.jpeg,.png,.webp'],
  ['doc_wwcc', 'Working with Children Check (WWCC)', '.pdf,.jpg,.jpeg,.png,.webp'],
  ['doc_permit', 'Driving accreditation / permit', '.pdf,.jpg,.jpeg,.png,.webp'],
];

const imageAccept = 'image/jpeg,image/png,image/webp';
const photoUploads = [
  ['profile_photo', 'Profile photo', 'profile_image'],
  ['vehicle_photo', 'Vehicle photo', 'vehicle_photo_url'],
];

export default function AdminInstructors({ examinerModule = false }) {
  const roleLabel = examinerModule ? 'VORT Examiner' : 'Driving Instructor';
  const [instructors, setInstructors] = useState([]);
  const [locations, setLocations] = useState([]);
  const [savingLocation, setSavingLocation] = useState(false);
  const [locationLoadError, setLocationLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [calendarOverview, setCalendarOverview] = useState({ open_conflicts: [], failed_bookings: [], failed_jobs_count: 0, cron_status: null });
  const [syncingProviderId, setSyncingProviderId] = useState(null);
  const [calendarActionMsg, setCalendarActionMsg] = useState('');
  const [activeTab, setActiveTab] = useState('all'); // 'all', 'pending_review', 'approved', 'changes_requested'

  // Add / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    bio: '',
    profile_image: '',
    vehicle_photo_url: '',
    booking_gallery: [],
    languages: 'English',
    is_examiner: examinerModule,
    wwcc_verified: false,
    examiner_accreditation_no: '',
    car_transmission: 'auto',
    car_model: 'Toyota Corolla Hybrid',
    car_year: '2023',
    location_ids: [],
  });
  const [saving, setSaving] = useState(false);
  const [alertMsg, setAlertMsg] = useState('');

  // Application Review Modal
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewData, setReviewData] = useState(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [requestingChanges, setRequestingChanges] = useState(false);
  const [changeReason, setChangeReason] = useState('');
  const [actionProcessing, setActionProcessing] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const results = await Promise.allSettled([
        adminService.getInstructors(),
        api.get('/admin/locations', { skipDemoAuth: true }),
        api.get('/admin/google-calendar/overview', { skipDemoAuth: true }),
      ]);

      const insts = results[0].status === 'fulfilled' ? results[0].value : [];
      const locationData = results[1].status === 'fulfilled' ? results[1].value.data : null;
      const calData = results[2].status === 'fulfilled' ? results[2].value.data : null;

      setInstructors(insts);
      setLocations(extractArray(locationData));
      setLocationLoadError(!Array.isArray(locationData?.data));
      if (calData) {
        setCalendarOverview({
          open_conflicts: safeArray(calData.open_conflicts),
          failed_bookings: safeArray(calData.failed_bookings),
          failed_jobs_count: Number(calData.failed_jobs_count || 0),
          cron_status: calData.cron_status || null,
        });
      }
      if (results[0].status === 'rejected') {
        setLoadError('Could not load instructors. Refresh the page to try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleTriggerCalendarSync = async (inst) => {
    setSyncingProviderId(inst.id);
    setCalendarActionMsg('');
    try {
      const { data } = await api.post(`/admin/google-calendar/${inst.id}/sync`, {}, { skipDemoAuth: true });
      setCalendarActionMsg(data?.message || `Synchronised calendar for ${inst.name}.`);
      loadData();
    } catch (err) {
      setCalendarActionMsg(err.response?.data?.message || `Calendar sync failed for ${inst.name}.`);
      loadData();
    } finally {
      setSyncingProviderId(null);
    }
  };

  const handleResolveConflict = async (conflictId) => {
    try {
      await api.post(`/admin/google-calendar/conflicts/${conflictId}/resolve`, {}, { skipDemoAuth: true });
      setCalendarActionMsg('Calendar conflict marked as resolved.');
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to resolve conflict.');
    }
  };

  const handleRetryBookingSync = async (bookingId) => {
    try {
      const { data } = await api.post(`/admin/google-calendar/bookings/${bookingId}/retry-sync`, {}, { skipDemoAuth: true });
      setCalendarActionMsg(data?.message || 'Retried booking calendar sync.');
      loadData();
    } catch (err) {
      setCalendarActionMsg(err.response?.data?.message || 'Retry sync failed.');
      loadData();
    }
  };

  const handleToggle = async (id) => {
    try {
      await adminService.toggleInstructor(id);
      loadData();
    } catch {
      alert('Could not toggle instructor status.');
    }
  };

  const openAdd = () => {
    setEditingId(null);
    setFormData({
      name: '',
      email: '',
      phone: '',
      bio: '',
      profile_image: '',
      vehicle_photo_url: '',
      booking_gallery: [],
      languages: 'English',
      is_examiner: examinerModule,
      wwcc_verified: false,
      examiner_accreditation_no: '',
      car_transmission: 'auto',
      car_model: 'Toyota Corolla Hybrid',
      car_year: '2023',
      location_ids: [],
    });
    setModalOpen(true);
  };

  const openEdit = (inst) => {
    setEditingId(inst.id);
    setFormData({
      name: inst.name,
      email: inst.email,
      phone: inst.phone,
      bio: inst.bio || '',
      profile_image: inst.profile_image || '',
      vehicle_photo_url: inst.vehicle_photo_url || '',
      booking_gallery: safeArray(inst.booking_gallery),
      languages: safeArray(inst.languages).join(', '),
      is_examiner: inst.is_examiner,
      wwcc_verified: Boolean(inst.wwcc_verified),
      examiner_accreditation_no: inst.examiner_accreditation_no || '',
      car_transmission: inst.car_transmission || 'auto',
      car_make: inst.car_make || '',
      car_rego: inst.car_rego || '',
      car_model: inst.car_model || '',
      car_year: inst.car_year || '',
      location_ids: safeArray(inst.locations).map((l) => l.id),
    });
    setModalOpen(true);
  };

  const removeDocument = async (type, label, reject = false) => {
    if (!window.confirm(reject ? `Reject ${label} and request a clearer upload?` : `Remove ${label} from this application?`)) return;
    setActionProcessing(true);
    try {
      await adminService.deleteInstructorDocument(reviewData.id, type, reject);
      if (reject) {
        const response = await adminService.reviewInstructorApplication(reviewData.id);
        setReviewData(response.data);
        loadData();
        return;
      }
      const key = type === 'licence-back' ? 'licence_back' : type;
      setReviewData((current) => ({
        ...current,
        documents: { ...current.documents, [key]: { has_document: false, preview_url: null } },
      }));
      loadData();
    } catch (error) {
      alert(error.response?.data?.message || 'Failed to remove document.');
    } finally {
      setActionProcessing(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (savingLocation) return;
    const form = new FormData(e.currentTarget);
    setSaving(true);
    try {
      const payload = {
        ...formData,
        profile_image: formData.profile_image.trim() || null,
        vehicle_photo_url: formData.vehicle_photo_url.trim() || null,
        languages: formData.languages.split(',').map((language) => language.trim()).filter(Boolean),
      };
      if (editingId && formData.profile_image === (instructors.find((instructor) => instructor.id === editingId)?.profile_image || '')) {
        delete payload.profile_image;
      }
      if (editingId) delete payload.vehicle_photo_url;

      const uploads = new FormData();
      for (const [field, label] of [...providerUploads, ...photoUploads]) {
        const file = form.get(field);
        if (!file?.name) continue;
        if (file.size > 50 * 1024 * 1024) {
          alert(`${label} must be 50 MB or smaller.`);
          return;
        }
        uploads.append(field, file);
      }
      const galleryFiles = form.getAll('gallery_photos[]').filter((file) => file?.name);
      if (payload.booking_gallery.length + galleryFiles.length > 6) {
        alert('Keep up to six learner pass photos in total.');
        return;
      }
      for (const photo of galleryFiles) {
        if (photo.size > 50 * 1024 * 1024) {
          alert('Learner pass photos must be 50 MB or smaller per file.');
          return;
        }
        uploads.append('gallery_photos[]', photo);
      }
      const data = uploads.keys().next().done ? payload : uploads;
      if (data === uploads) uploads.append('payload', JSON.stringify(payload));

      if (editingId) {
        await adminService.updateInstructor(editingId, data);
        setAlertMsg('Instructor details updated successfully.');
      } else {
        await adminService.createInstructor(data);
        setAlertMsg('New instructor created successfully.');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      alert(err.response?.status === 413
        ? 'The server rejected the upload size. Try smaller files.'
        : err.response?.data?.message || 'Failed to save instructor.');
    } finally {
      setSaving(false);
    }
  };

  // Open Application Review Modal
  const openReviewModal = async (inst) => {
    setReviewLoading(true);
    setReviewModalOpen(true);
    setRequestingChanges(false);
    setChangeReason('');
    try {
      const res = await adminService.reviewInstructorApplication(inst.id);
      setReviewData(res.data);
    } catch (err) {
      // Fallback display if offline/mock
      setReviewData({
        locations: inst.locations,
        id: inst.id,
        name: inst.name,
        email: inst.email,
        phone: inst.phone,
        verification_status: inst.verification_status || 'approved',
        car_make: inst.car_make || 'Toyota',
        car_model: inst.car_model || 'Corolla',
        car_year: inst.car_year || 2023,
        car_rego: inst.car_rego || 'S999ABC',
        car_transmission: inst.car_transmission || 'auto',
        experience_years: inst.experience_years || 5,
        languages: inst.languages || ['English'],
        bio: inst.bio,
        admin_feedback: inst.admin_feedback,
        documents: {},
      });
    } finally {
      setReviewLoading(false);
    }
  };

  // Securely view document blob with Sanctum authorization header
  const viewPrivateDoc = async (instId, type) => {
    try {
      const res = await api.get(`/instructors/${instId}/documents/${type}`, {
        responseType: 'blob',
      });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: res.headers['content-type'] }));
      window.open(blobUrl, '_blank');
    } catch (err) {
      alert(err.response?.data?.message || 'Unable to open private document. File may not exist.');
    }
  };

  // Approve Application
  const handleApprove = async (id) => {
    if (!window.confirm('Are you sure you want to approve this instructor application? They will become active immediately.')) {
      return;
    }
    setActionProcessing(true);
    try {
      await adminService.approveInstructorApplication(id);
      setAlertMsg('Instructor application approved successfully!');
      setReviewModalOpen(false);
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to approve application.');
    } finally {
      setActionProcessing(false);
    }
  };

  // Request Changes
  const handleRequestChanges = async (id) => {
    if (!changeReason.trim() || changeReason.trim().length < 5) {
      alert('Please provide a specific reason of at least 5 characters for requesting changes.');
      return;
    }
    setActionProcessing(true);
    try {
      await adminService.requestInstructorChanges(id, changeReason.trim());
      setAlertMsg('Application status updated to changes requested.');
      setReviewModalOpen(false);
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to request changes.');
    } finally {
      setActionProcessing(false);
    }
  };

  // Filter instructors by tab
  const originalTransmission = instructors.find((provider) => provider.id === editingId)?.car_transmission;
  const moduleProviders = instructors.filter((provider) => Boolean(provider.is_examiner) === examinerModule);
  const pendingCount = moduleProviders.filter((i) => i.verification_status === 'pending_review').length;
  const filteredInstructors = moduleProviders.filter((inst) => {
    if (activeTab === 'pending_review') return inst.verification_status === 'pending_review';
    if (activeTab === 'approved') return inst.is_active && ['approved', 'verified'].includes(inst.verification_status);
    if (activeTab === 'changes_requested') return inst.verification_status === 'changes_requested';
    return true;
  });

  const deletion = useTableDelete(filteredInstructors, 'instructors', loadData, { loading });

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2>{roleLabel}s</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)', margin: 0 }}>
            Manage profiles, accreditations, vehicles and onboarding applications.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button onClick={openAdd} className="button button-primary">
            <Plus size={16} /> Add {roleLabel}
          </button>
        </div>
      </div>

      {alertMsg && (
        <div className="alert alert-success" style={{ marginBottom: '1.5rem' }}>
          <CheckCircle size={18} />
          <span>{alertMsg}</span>
        </div>
      )}

      {/* Filter Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.5rem' }}>
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          style={{
            padding: '0.5rem 1rem',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'all' ? '2px solid var(--color-primary, #e63946)' : '2px solid transparent',
            color: activeTab === 'all' ? 'var(--color-primary, #e63946)' : '#64748b',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          All ({moduleProviders.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pending_review')}
          style={{
            padding: '0.5rem 1rem',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'pending_review' ? '2px solid #ca8a04' : '2px solid transparent',
            color: activeTab === 'pending_review' ? '#ca8a04' : '#64748b',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <span>Pending Review</span>
          {pendingCount > 0 && (
            <span style={{ background: '#ca8a04', color: '#fff', borderRadius: '12px', padding: '2px 8px', fontSize: '11px' }}>
              {pendingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('approved')}
          style={{
            padding: '0.5rem 1rem',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'approved' ? '2px solid #16a34a' : '2px solid transparent',
            color: activeTab === 'approved' ? '#16a34a' : '#64748b',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Approved & Active
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('changes_requested')}
          style={{
            padding: '0.5rem 1rem',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'changes_requested' ? '2px solid #dc2626' : '2px solid transparent',
            color: activeTab === 'changes_requested' ? '#dc2626' : '#64748b',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Changes Requested
        </button>
      </div>

      {deletion.toolbar}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                {deletion.header}
                <th>{roleLabel}</th>
                <th>Accreditation & Role</th>
                <th>Compliance Status</th>
                <th>Vehicle & Rego</th>
                <th>Google Calendar</th>
                <th>Active</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '2rem' }}>
                    <div className="loading-spinner" style={{ margin: '0 auto' }} />
                  </td>
                </tr>
              ) : loadError ? (
                <tr><td colSpan="8" role="alert">{loadError}</td></tr>
              ) : filteredInstructors.length === 0 ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                    No {roleLabel.toLowerCase()}s found for this filter.
                  </td>
                </tr>
              ) : (
                filteredInstructors.map((inst) => {
                  const isPending = inst.verification_status === 'pending_review';
                  const isChangesReq = inst.verification_status === 'changes_requested';
                  const isApproved = inst.verification_status === 'approved' || inst.verification_status === 'verified';

                  return (
                    <tr key={inst.id}>
                    {deletion.cell(inst)}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <img
                            src={inst.profile_image || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200'}
                            alt={inst.name}
                            style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover' }}
                          />
                          <div>
                            <div style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{inst.name}</div>
                            <div className="form-hint">Service areas: {safeArray(inst.locations).map((location) => location.name).join(', ') || 'None selected'}</div>
                            <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{inst.email} | {inst.phone}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        {inst.is_examiner ? (
                          <div>
                            <span className="badge badge-success">VORT Examiner</span>
                            {inst.examiner_accreditation_no && (
                              <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                                #{inst.examiner_accreditation_no}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="badge badge-info">Driving Instructor</span>
                        )}
                      </td>
                      <td>
                        {isPending && (
                          <span className="badge" style={{ background: '#fef08a', color: '#854d0e', fontWeight: 700, border: '1px solid #fde047' }}>
                            Pending Review
                          </span>
                        )}
                        {isChangesReq && (
                          <span className="badge badge-danger">
                            Changes Requested
                          </span>
                        )}
                        {isApproved && (
                          <span className="badge badge-success">
                            Approved
                          </span>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{inst.car_model || 'Dual Control Car'}</div>
                        <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                          {(inst.car_transmission || 'auto').toUpperCase()} {inst.car_rego ? `• ${inst.car_rego}` : ''}
                        </div>
                      </td>
                      <td>
                        {inst.google_connection_status === 'connected' ? (
                          <span className="badge badge-success">Connected</span>
                        ) : inst.google_connection_status === 'reconnect_required' ? (
                          <span className="badge" style={{ background: '#fef3c7', color: '#92400e', fontWeight: 700 }}>
                            Reconnect Required
                          </span>
                        ) : inst.google_connection_status === 'error' ? (
                          <span className="badge badge-danger">Sync Error</span>
                        ) : (
                          <span className="badge" style={{ background: '#f1f5f9', color: '#475569' }}>Not Connected</span>
                        )}
                        {inst.google_account_email && (
                          <div style={{ fontSize: '11px', color: '#475569', marginTop: '3px' }}>
                            {inst.google_account_email}
                          </div>
                        )}
                        <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                          {inst.upcoming_bookings_count ?? 0} upcoming
                          {inst.google_last_synced_at
                            ? ` · Synced ${new Date(inst.google_last_synced_at).toLocaleDateString('en-AU')}`
                            : ''}
                        </div>
                        {(inst.open_conflicts_count > 0 || inst.failed_syncs_count > 0) && (
                          <div style={{ fontSize: '11px', color: '#b91c1c', fontWeight: 700, marginTop: '2px' }}>
                            {inst.open_conflicts_count > 0 ? `${inst.open_conflicts_count} conflict(s)` : ''}
                            {inst.open_conflicts_count > 0 && inst.failed_syncs_count > 0 ? ' · ' : ''}
                            {inst.failed_syncs_count > 0 ? `${inst.failed_syncs_count} failed sync` : ''}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${inst.is_active ? 'badge-success' : 'badge-danger'}`}>
                          {inst.is_active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.4rem', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'nowrap' }}>
                          {inst.google_connection_status === 'connected' && (
                            <button
                              type="button"
                              onClick={() => handleTriggerCalendarSync(inst)}
                              disabled={syncingProviderId === inst.id}
                              className="button button-sm button-outline"
                              title="Trigger Google Calendar synchronisation now"
                            >
                              <RefreshCw size={14} /> {syncingProviderId === inst.id ? 'Syncing…' : 'Sync'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openReviewModal(inst)}
                            className="button button-sm button-primary"
                            title="Review accreditation documents and application"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                          >
                            <Eye size={14} /> Review
                          </button>
                          <Link to={`/admin/availability?instructor_id=${inst.id}`}
                            className="button button-sm button-outline" title={`Manage availability for ${inst.name}`}>
                            Schedule
                          </Link>
                          <Link to={`/admin/availability?instructor_id=${inst.id}&section=unavailable-dates`}
                            className="button button-sm button-outline" aria-label={`Manage unavailable dates for ${inst.name}`}>
                            Unavailable Dates
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEdit(inst)}
                            className="button button-sm button-outline"
                            title="Edit instructor"
                            aria-label={`Edit ${inst.name}`}
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggle(inst.id)}
                            className={`button button-sm ${inst.is_active ? 'button-outline' : 'button-secondary'}`}
                            title={inst.is_active ? 'Disable instructor' : 'Enable instructor'}
                            aria-label={`${inst.is_active ? 'Disable' : 'Enable'} ${inst.name}`}
                          >
                            <Power size={14} />
                          </button>
                          {deletion.button(inst)}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* GOOGLE CALENDAR CONFLICTS & FAILED SYNC JOBS REVIEW */}
      {(calendarActionMsg ||
        calendarOverview.open_conflicts.length > 0 ||
        calendarOverview.failed_bookings.length > 0 ||
        calendarOverview.failed_jobs_count > 0 ||
        calendarOverview.cron_status?.ran_at) && (
        <div className="card" style={{ marginTop: '1.5rem', padding: '1.35rem' }}>
          <div className="flex-between" style={{ marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CalendarDays size={18} color="var(--color-primary)" /> Google Calendar Health &amp; Conflicts
            </h3>
            <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
              {calendarOverview.cron_status?.ran_at && (
                <span className="badge badge-info">
                  Last cron sync: {new Date(calendarOverview.cron_status.ran_at).toLocaleString('en-AU', { timeZone: 'Australia/Adelaide', dateStyle: 'short', timeStyle: 'short' })}
                  {' '}({calendarOverview.cron_status.synced ?? 0} synced)
                </span>
              )}
              {calendarOverview.failed_jobs_count > 0 && (
                <span className="badge badge-danger">
                  {calendarOverview.failed_jobs_count} Failed Queue Job(s)
                </span>
              )}
            </div>
          </div>

          {calendarActionMsg && (
            <div className="alert alert-info" role="status" style={{ marginBottom: '0.85rem' }}>
              <span>{calendarActionMsg}</span>
            </div>
          )}

          {calendarOverview.open_conflicts.length > 0 && (
            <div style={{ marginBottom: '1rem' }}>
              <strong style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.5rem', color: '#92400e' }}>
                Open Calendar Conflicts ({calendarOverview.open_conflicts.length})
              </strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {calendarOverview.open_conflicts.map((conflict) => (
                  <div
                    key={conflict.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                      flexWrap: 'wrap',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid #fde68a',
                      background: '#fffbeb',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                        {conflict.instructor?.name ? `${conflict.instructor.name}: ` : ''}
                        {conflict.title}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#475569' }}>{conflict.details}</div>
                    </div>
                    <button
                      type="button"
                      className="button button-sm button-outline"
                      onClick={() => handleResolveConflict(conflict.id)}
                    >
                      Mark Resolved
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {calendarOverview.failed_bookings.length > 0 && (
            <div>
              <strong style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.5rem', color: '#991b1b' }}>
                Failed Event Synchronisations ({calendarOverview.failed_bookings.length})
              </strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {calendarOverview.failed_bookings.map((fb) => (
                  <div
                    key={fb.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                      flexWrap: 'wrap',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid #fecaca',
                      background: '#fef2f2',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                        {fb.booking_reference} · {fb.instructor?.name || 'Provider'}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#7f1d1d' }}>
                        {fb.google_sync_error || 'Booking event sync failed.'} (Attempts: {fb.google_sync_attempts || 1})
                      </div>
                    </div>
                    <button
                      type="button"
                      className="button button-sm button-primary"
                      onClick={() => handleRetryBookingSync(fb.id)}
                    >
                      <RefreshCw size={13} /> Retry Sync
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* APPLICATION REVIEW MODAL */}
      {reviewModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1150, padding: '1rem' }}>
          <div className="card" style={{ maxWidth: '720px', width: '100%', maxHeight: '92vh', overflowY: 'auto', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.35rem' }}>Instructor Application Review</h3>
                <span style={{ fontSize: '13px', color: '#64748b' }}>
                  Verification & Accreditation Document Inspection
                </span>
                {reviewData && !reviewLoading && (
                  <button type="button" className="button button-outline button-sm"
                    onClick={() => {
                      const instructor = instructors.find(({ id }) => id === reviewData.id);
                      if (instructor) {
                        setReviewModalOpen(false);
                        openEdit(instructor);
                      }
                    }}>
                    Edit application & uploads
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={22} />
              </button>
            </div>

            {reviewLoading ? (
              <div style={{ textAlign: 'center', padding: '3rem' }}>
                <div className="loading-spinner" style={{ margin: '0 auto 1rem auto' }} />
                <p>Loading application data...</p>
              </div>
            ) : reviewData ? (
              <div>
                {/* Header Information */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', background: '#f8fafc', padding: '1rem', borderRadius: '8px', marginBottom: '1.25rem' }}>
                  <img
                    src={reviewData.profile_image || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200'}
                    alt={reviewData.name}
                    style={{ width: '60px', height: '60px', borderRadius: '50%', objectFit: 'cover' }}
                  />
                  <div style={{ flex: 1 }}>
                    <h4 style={{ margin: '0 0 0.25rem 0', fontSize: '1.15rem', color: '#0f172a' }}>{reviewData.name}</h4>
                    <div style={{ fontSize: '13px', color: '#475569' }}>
                      Email: <strong>{reviewData.email}</strong> • Mobile: <strong>{reviewData.phone}</strong>
                    </div>
                    <div style={{ marginTop: '0.4rem' }}>
                      <span className="badge" style={{
                        background: reviewData.verification_status === 'approved' ? '#dcfce7' : reviewData.verification_status === 'pending_review' ? '#fef08a' : '#fee2e2',
                        color: reviewData.verification_status === 'approved' ? '#166534' : reviewData.verification_status === 'pending_review' ? '#854d0e' : '#991b1b',
                        fontWeight: 700,
                      }}>
                        Status: {reviewData.verification_status}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Section 1: Professional Experience */}
                <div style={{ marginBottom: '1.25rem' }}>
                  <h5 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#334155', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.4rem', marginBottom: '0.6rem' }}>
                    Professional Background & Bio
                  </h5>
                  <div style={{ fontSize: '13px', color: '#1e293b' }}>
                    <div><strong>Instruction Experience:</strong> {reviewData.experience_years || 'N/A'} years</div>
                    {reviewData.is_examiner && (
                      <div><strong>Examiner accreditation:</strong> {reviewData.examiner_accreditation_no || 'Not provided'}</div>
                    )}
                    <div><strong>Languages Spoken:</strong> {Array.isArray(reviewData.languages) ? reviewData.languages.join(', ') : 'English'}</div>
                    <div><strong>Service areas:</strong> {safeArray(reviewData.locations).map((location) => location.name).join(', ') || 'None selected'}</div>
                    {reviewData.bio && (
                      <p style={{ marginTop: '0.5rem', fontStyle: 'italic', background: '#fdfdfd', padding: '0.6rem', border: '1px solid #f1f5f9', borderRadius: '6px' }}>
                        "{reviewData.bio}"
                      </p>
                    )}
                  </div>
                </div>

                {/* Section 2: Vehicle Specifications */}
                <div style={{ marginBottom: '1.25rem' }}>
                  <h5 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#334155', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.4rem', marginBottom: '0.6rem' }}>
                    Training Vehicle Details
                  </h5>
                  <div className="grid grid-3" style={{ gap: '0.75rem', fontSize: '13px', color: '#1e293b' }}>
                    <div><strong>Make & Model:</strong> {reviewData.car_make} {reviewData.car_model}</div>
                    <div><strong>Year:</strong> {reviewData.car_year}</div>
                    <div><strong>Transmission:</strong> {(reviewData.car_transmission || 'auto').toUpperCase()}</div>
                    <div><strong>Registration:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f172a' }}>{reviewData.car_rego || 'Not provided'}</span></div>
                  </div>
                </div>

                {/* Section 3: Private Accreditation Documents */}
                <div style={{ marginBottom: '1.5rem' }}>
                  <h5 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#334155', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.4rem', marginBottom: '0.6rem' }}>
                    Confidential Accreditation Documents (Private Storage)
                  </h5>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.75rem' }}>
                    {/* WWCC */}
                    <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.75rem', textAlign: 'center', background: '#fafafa' }}>
                      <FileText size={24} style={{ color: '#2563eb', margin: '0 auto 0.4rem auto' }} />
                      <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '0.4rem' }}>WWCC Check</div>
                      {reviewData.documents?.wwcc?.has_document ? (
                        <button
                          type="button"
                          onClick={() => viewPrivateDoc(reviewData.id, 'wwcc')}
                          className="button button-sm button-outline"
                          style={{ width: '100%', fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                        >
                          <ExternalLink size={12} /> View File
                        </button>
                      ) : (
                        <span style={{ fontSize: '11px', color: '#dc2626' }}>Not uploaded</span>
                      )}
                    </div>

                    {[
                      ['licence', 'licence', 'Driver Licence Front'],
                      ['licence_back', 'licence-back', 'Driver Licence Back'],
                    ].map(([key, type, label]) => (
                    <div key={key} style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.75rem', textAlign: 'center', background: '#fafafa' }}>
                      <FileText size={24} style={{ color: '#2563eb', margin: '0 auto 0.4rem auto' }} />
                      <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '0.4rem' }}>{label}</div>
                      {reviewData.documents?.[key]?.has_document ? (
                        <button
                          type="button"
                          onClick={() => viewPrivateDoc(reviewData.id, type)}
                          className="button button-sm button-outline"
                          style={{ width: '100%', fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                        >
                          <ExternalLink size={12} /> View File
                        </button>
                      ) : (
                        <span style={{ fontSize: '11px', color: '#dc2626' }}>Not uploaded</span>
                      )}
                    </div>
                    ))}

                    {/* Permit */}
                    <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.75rem', textAlign: 'center', background: '#fafafa' }}>
                      <FileText size={24} style={{ color: '#2563eb', margin: '0 auto 0.4rem auto' }} />
                      <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '0.4rem' }}>{reviewData.is_examiner ? 'Examiner Accreditation' : 'Instructor Permit'}</div>
                      {reviewData.documents?.permit?.has_document ? (
                        <button
                          type="button"
                          onClick={() => viewPrivateDoc(reviewData.id, 'permit')}
                          className="button button-sm button-outline"
                          style={{ width: '100%', fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                        >
                          <ExternalLink size={12} /> View File
                        </button>
                      ) : (
                        <span style={{ fontSize: '11px', color: '#dc2626' }}>Not uploaded</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Existing Admin Feedback if any */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
                  {[
                    ['wwcc', 'wwcc', 'WWCC'],
                    ['licence', 'licence', 'licence front'],
                    ['licence-back', 'licence_back', 'licence back'],
                    ['permit', 'permit', 'accreditation / permit'],
                  ].filter(([, key]) => reviewData.documents?.[key]?.has_document).map(([type, , label]) => (
                    <div key={type} style={{ display: 'flex', gap: '0.35rem' }}>
                      <button type="button" className="button button-outline button-sm"
                        disabled={actionProcessing} onClick={() => removeDocument(type, label)}>
                        Remove {label}
                      </button>
                      {reviewData.phone_verified_at && (
                        <button type="button" className="button button-outline button-sm"
                          disabled={actionProcessing} onClick={() => removeDocument(type, label, true)}>
                          Reject {label}
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {reviewData.profile_image && reviewData.phone_verified_at && (
                  <button type="button" className="button button-outline button-sm" disabled={actionProcessing}
                    onClick={() => removeDocument('profile-photo', 'profile photo', true)}>
                    Reject profile photo
                  </button>
                )}

                {reviewData.admin_feedback && (
                  <div style={{ padding: '0.75rem 1rem', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', marginBottom: '1.25rem', fontSize: '13px', color: '#92400e' }}>
                    <strong>Current Admin Feedback:</strong> {reviewData.admin_feedback}
                  </div>
                )}

                {/* Action Section */}
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1.25rem' }}>
                  {requestingChanges ? (
                    <div>
                      <label className="form-label" style={{ fontWeight: 700 }}>
                        Reason for Requesting Changes *
                      </label>
                      <textarea
                        rows={3}
                        className="form-control"
                        placeholder="Please state clearly what needs to be corrected (e.g. 'WWCC photo is blurry, please re-upload clear scan', 'Registration number does not match vehicle')."
                        value={changeReason}
                        onChange={(e) => setChangeReason(e.target.value)}
                        style={{ marginBottom: '0.75rem' }}
                      />
                      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          onClick={() => setRequestingChanges(false)}
                          className="button button-outline button-sm"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={actionProcessing || !changeReason.trim()}
                          onClick={() => handleRequestChanges(reviewData.id)}
                          className="button button-sm"
                          style={{ background: '#dc2626', color: '#fff' }}
                        >
                          {actionProcessing ? 'Submitting...' : 'Send Changes Request'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <button
                        type="button"
                        onClick={() => setRequestingChanges(true)}
                        className="button button-outline button-sm"
                        style={{ color: '#dc2626', borderColor: '#fca5a5' }}
                      >
                        <AlertTriangle size={14} /> Request Changes
                      </button>

                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          type="button"
                          onClick={() => setReviewModalOpen(false)}
                          className="button button-outline button-sm"
                        >
                          Close
                        </button>
                        <button
                          type="button"
                          disabled={actionProcessing || reviewData.verification_status === 'approved'}
                          onClick={() => handleApprove(reviewData.id)}
                          className="button button-primary button-sm"
                          style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                        >
                          <Check size={14} />
                          {reviewData.verification_status === 'approved' ? 'Already Approved' : 'Approve & Activate Instructor'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Add / Edit Instructor Modal */}
      {modalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1150, padding: '1rem' }}>
          <div className="card" style={{ maxWidth: '640px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '2rem' }}>
            <h3>{editingId ? 'Edit' : 'Add'} {roleLabel}</h3>

            <form onSubmit={handleSave} style={{ marginTop: '1.25rem' }}>
              <div className="grid grid-2">
                <div className="form-group">
                  <label className="form-label">Full Name *</label>
                  <input
                    type="text"
                    className="form-control"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Email Address *</label>
                  <input
                    type="email"
                    className="form-control"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-2">
                <div className="form-group">
                  <label className="form-label">Phone Number *</label>
                  <input
                    type="tel"
                    className="form-control"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="instructor-role">Booking role</label>
                  <select
                    id="instructor-role"
                    className="form-select"
                    value={formData.is_examiner ? 'examiner' : 'instructor'}
                                        disabled={!editingId}
                    title={!editingId ? 'Role is set automatically based on the active section (Instructors or Examiners)' : 'Change booking role'}
                    onChange={(e) => setFormData({ ...formData, is_examiner: e.target.value === 'examiner' })}
                  >
                    <option value="instructor">Driving Instructor</option>
                    <option value="examiner">Authorised VORT Examiner</option>
                  </select>
                </div>
                {formData.is_examiner && (
                  <div className="form-group">
                    <label className="form-label">Examiner Accreditation No</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.examiner_accreditation_no}
                      onChange={(e) => setFormData({ ...formData, examiner_accreditation_no: e.target.value })}
                      placeholder="e.g. SA-EX-9921"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-2">
                <div className="form-group">
                  <label className="form-label">Vehicle Transmission</label>
                  <select
                    className="form-select"
                    value={formData.car_transmission}
                    onChange={(e) => setFormData({ ...formData, car_transmission: e.target.value })}
                  >
                    <option value="auto">Automatic</option>
                    {originalTransmission && originalTransmission !== 'auto' && (
                      <option value={originalTransmission}>
                        {originalTransmission === 'both' ? 'Automatic and manual' : originalTransmission === 'manual' ? 'Manual' : originalTransmission}
                      </option>
                    )}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Car Model</label>
                  <input
                    type="text"
                    className="form-control"
                    value={formData.car_model}
                    onChange={(e) => setFormData({ ...formData, car_model: e.target.value })}
                  />
                </div>

              </div>

              <div className="form-group">
                <label className="form-label">Instructor Bio</label>
                <textarea
                  className="form-control"
                  rows="3"
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                />
              </div>

              {editingId && (
                <div className="grid grid-3">
                  {[
                    ['car_make', 'Vehicle make', 100],
                    ['car_year', 'Vehicle year', 4],
                    ['car_rego', 'Vehicle registration', 20],
                  ].map(([field, label, maxLength]) => (
                    <label className="form-group" key={field}>
                      <span className="form-label">{label}</span>
                      <input className="form-control" maxLength={maxLength} value={formData[field]}
                        onChange={(event) => setFormData({ ...formData, [field]: event.target.value })} />
                    </label>
                  ))}
                </div>
              )}

              <fieldset className="card" style={{ padding: '1rem', marginBottom: '1rem' }}>
                <legend style={{ fontWeight: 700 }}>Documents</legend>
                <p className="form-hint">
                  PDF, JPG, PNG or WebP. Maximum 50 MB per file.
                  {editingId && ' Leave a file field blank to keep the existing upload.'}
                </p>
                <div className="grid grid-2">
                  {providerUploads.map(([field, label, accept]) => (
                    <label className="form-group" key={field}>
                      <span className="form-label">{label}</span>
                      <input name={field} type="file" className="form-control" accept={accept} />
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="card" style={{ padding: '1rem', marginBottom: '1rem', minWidth: 0 }}>
                <legend style={{ fontWeight: 700 }}>Photos</legend>
                <p className="form-hint">JPG, PNG or WebP. Maximum 50 MB per file.</p>
                <div className="grid grid-2">
                  {photoUploads.map(([field, label, valueKey]) => (
                    <label className="form-group" key={field}>
                      <span className="form-label">{label}</span>
                      {formData[valueKey] && <img src={formData[valueKey]} alt={`Current ${label.toLowerCase()}`} style={{ display: 'block', width: 96, height: 72, objectFit: 'cover', marginBottom: '0.5rem', borderRadius: 8 }} />}
                      <input name={field} type="file" className="form-control" accept={imageAccept} />
                    </label>
                  ))}
                </div>
                <label className="form-group">
                  <span className="form-label">Learner pass photos (up to six)</span>
                  <input name="gallery_photos[]" type="file" multiple className="form-control" accept={imageAccept} />
                </label>
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                  {formData.booking_gallery.map((photo, index) => (
                    <div key={`${photo}-${index}`}>
                      <img src={photo} alt={`Learner pass photo ${index + 1}`} style={{ display: 'block', width: 96, height: 72, objectFit: 'cover', borderRadius: 8 }} />
                      <button type="button" className="button button-sm button-outline" aria-label={`Remove learner pass photo ${index + 1}`}
                        onClick={() => setFormData((current) => ({ ...current, booking_gallery: current.booking_gallery.filter((_, i) => i !== index) }))}>
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </fieldset>
              <label className="form-group">
                <span className="form-label">Languages (comma-separated)</span>
                <input className="form-control" value={formData.languages} onChange={(e) => setFormData({ ...formData, languages: e.target.value })} />
              </label>
              <label className="form-group">
                <span className="form-label">
                  <input type="checkbox" checked={formData.wwcc_verified}
                    onChange={(event) => setFormData({ ...formData, wwcc_verified: event.target.checked })} />
                  {' '}WWCC verified
                </span>
              </label>
              {locationLoadError && <p role="alert">The full location list could not be loaded.</p>}
              <ProviderLocationPicker
                locations={locations}
                selectedIds={formData.location_ids}
                disabled={saving}
                onSaving={setSavingLocation}
                onChange={(location_ids) => setFormData((current) => ({ ...current, location_ids }))}
                onCreate={(location) => {
                  setLocations((current) => current.some((item) => item.id === location.id) ? current : [...current, location]);
                  setFormData((current) => ({
                    ...current,
                    location_ids: [...new Set([...current.location_ids, location.id])],
                  }));
                }}
              />


              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
                <button type="button" disabled={saving || savingLocation} onClick={() => setModalOpen(false)} className="button button-outline">
                  Cancel
                </button>
                <button type="submit" disabled={saving || savingLocation} className="button button-primary">
                  {saving ? 'Saving...' : `Save ${roleLabel}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
