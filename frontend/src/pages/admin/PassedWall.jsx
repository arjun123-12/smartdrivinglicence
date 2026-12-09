import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import defaults from '../../services/passedWallDefaults';

const endpoint = '/admin/passed-wall';
const options = { skipDemoAuth: true };
const sectionFields = [
  ['eyebrow', 'Eyebrow', 100],
  ['title', 'Heading', 150, true],
  ['highlightWord', 'Highlighted words', 100],
  ['subtitle', 'Subtitle', 500],
];
const learnerFields = [
  ['name', 'Name', 100, true],
  ['suburb', 'Suburb', 100],
  ['badge', 'Pass badge text', 50],
  ['feedback', 'Feedback', 500],
  ['image', 'Photo URL', 1000],
];

function TextField({ field, values, onChange }) {
  const [key, label, limit, required] = field;
  const Input = key === 'feedback' || key === 'subtitle' ? 'textarea' : 'input';
  return (
    <label className="form-group" style={{ display: 'block' }}>
      <span className="form-label">{label}</span>
      <Input className="form-control" maxLength={limit} required={required}
        value={values[key] ?? ''} onChange={(event) => onChange(key, event.target.value)} />
    </label>
  );
}

export default function PassedWallAdmin() {
  const [section, setSection] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    api.get(endpoint, { ...options, signal: controller.signal })
      .then(({ data }) => setSection(data.data ?? defaults))
      .catch(() => {
        if (!controller.signal.aborted) setNotice({ error: true, text: 'Could not load Passed Wall. Refresh to try again.' });
      });
    return () => controller.abort();
  }, []);

  const changeSection = (key, value) => setSection((current) => ({ ...current, [key]: value }));
  const changeLearner = (id, key, value) => setSection((current) => ({
    ...current,
    learners: current.learners.map((learner) => learner.id === id ? { ...learner, [key]: value } : learner),
  }));

  const moveLearner = (index, offset) => {
    const learners = [...section.learners];
    const [learner] = learners.splice(index, 1);
    learners.splice(index + offset, 0, learner);
    changeSection('learners', learners);
  };

  const save = async (event) => {
    event.preventDefault();
    const form = new FormData();
    const learners = section.learners.map(({ photo, ...learner }, index) => {
      if (photo) form.append('photos[' + index + ']', photo);
      return learner;
    });
    form.append('content', JSON.stringify({ ...section, learners }));
    setSaving(true);
    setNotice(null);
    try {
      const { data } = await api.post(endpoint, form, {
        ...options,
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSection(data.data);
      setNotice({ text: 'Passed Wall saved.' });
    } catch (error) {
      const response = error.response?.data;
      const validation = Object.values(response?.errors ?? {}).flat().join(' ');
      setNotice({ error: true, text: validation || response?.message || 'Could not save Passed Wall. Try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h1>Passed Wall</h1>
      {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
      {section && (
        <form onSubmit={save}>
          <fieldset disabled={saving} style={{ border: 0, padding: 0, minWidth: 0 }}>
            <label className="form-group" style={{ display: 'block' }}>
              <input type="checkbox" checked={section.enabled} onChange={(event) => changeSection('enabled', event.target.checked)} /> Show section on homepage
            </label>
            {sectionFields.map((field) => <TextField key={field[0]} field={field} values={section} onChange={changeSection} />)}
            <h2>Learner cards</h2>
            {section.learners.map((learner, index) => (
              <fieldset key={learner.id} className="card" style={{ padding: '1rem', marginBottom: '1rem', minWidth: 0 }}>
                <legend>{learner.name || 'New learner'}</legend>
                {learner.image && <img src={learner.image} alt="" width="96" height="96" style={{ objectFit: 'cover' }} />}
                {learnerFields.map((field) => <TextField key={field[0]} field={field} values={learner} onChange={(key, value) => changeLearner(learner.id, key, value)} />)}
                <label className="form-group" style={{ display: 'block' }}>
                  <span className="form-label">Upload photo (JPG, PNG or WebP, up to 5 MB)</span>
                  <input key={learner.image} type="file" className="form-control" accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => changeLearner(learner.id, 'photo', event.target.files[0])} />
                </label>
                <label className="form-group" style={{ display: 'block' }}>
                  <input type="checkbox" checked={learner.active} onChange={(event) => changeLearner(learner.id, 'active', event.target.checked)} /> Show this learner
                </label>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button className="button button-outline" type="button" disabled={index === 0} onClick={() => moveLearner(index, -1)}>Move up</button>
                  <button className="button button-outline" type="button" disabled={index === section.learners.length - 1} onClick={() => moveLearner(index, 1)}>Move down</button>
                  <button className="button button-outline" type="button" onClick={() => changeSection('learners', section.learners.filter(({ id }) => id !== learner.id))}>Remove</button>
                </div>
              </fieldset>
            ))}
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button className="button button-outline" type="button" disabled={section.learners.length >= 20}
                onClick={() => changeSection('learners', [...section.learners, { id: crypto.randomUUID(), name: '', suburb: '', badge: '', feedback: '', image: '', active: true }])}>Add learner</button>
              <button className="button button-primary" type="submit">{saving ? 'Saving…' : 'Save changes'}</button>
            </div>
          </fieldset>
        </form>
      )}
    </div>
  );
}
