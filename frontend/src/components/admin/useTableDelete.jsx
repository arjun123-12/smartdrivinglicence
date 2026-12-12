import { useState } from 'react';
import { Trash2, AlertCircle, CheckCircle } from 'lucide-react';
import api from '../../services/api';

export default function useTableDelete(rows, resource, reload, { eligible = () => true, loading = false } = {}) {
  const [selection, setSelection] = useState([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const ids = rows.filter(eligible).map((row) => row.id);
  const selected = ids.filter((id) => selection.includes(id));
  const all = ids.length > 0 && selected.length === ids.length;

  const remove = async (targetIds) => {
    if (!targetIds.length || busy || !window.confirm(`Archive ${targetIds.length} selected record(s) from the admin list? The records will stay in the database.`)) return;
    setBusy(true);
    setResult(null);
    let deleted = 0;
    const errors = [];
    try {
      if (resource === 'bookings') {
        const { data } = await api.post('/admin/bookings/bulk-delete', { booking_ids: targetIds }, { skipDemoAuth: true });
        if (data?.status !== 'success') throw new Error('Unexpected deletion response.');
        deleted = data.deleted_count;
      } else {
        for (const id of targetIds) {
          try {
            const { data } = await api.delete(`/admin/${resource}/${id}`, { skipDemoAuth: true });
            if (data?.status !== 'success') throw new Error('Unexpected deletion response.');
            deleted++;
          } catch (error) {
            errors.push(error.response?.data?.message || 'Delete request failed.');
          }
        }
      }
    } catch (error) {
      errors.push(error.response?.data?.message || 'Delete request failed.');
    } finally {
      setSelection([]);
      setResult({ deleted, errors });
      try {
        if (deleted) await reload();
      } finally {
        setBusy(false);
      }
    }
  };

  return {
    toolbar: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '0.85rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
          <button type="button" className="button button-sm button-danger" disabled={busy || loading || !selected.length}
            title={!selected.length ? 'Select at least one row to delete' : 'Delete selected records'}
            onClick={() => remove(selected)}>
            <Trash2 size={14} /> {busy ? 'Deleting…' : `Delete selected (${selected.length})`}
          </button>
        </div>
        {result && (
          <div
            role={result.errors.length ? 'alert' : 'status'}
            className={`alert ${result.errors.length ? 'alert-error' : 'alert-success'}`}
            style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            {result.errors.length ? <AlertCircle size={17} /> : <CheckCircle size={17} />}
            <span>
              {result.deleted > 0 ? `${result.deleted} archived.` : ''}
              {result.errors.length > 0 && `${result.deleted > 0 ? ' ' : ''}${[...new Set(result.errors)].join(' ')}`}
            </span>
          </div>
        )}
      </div>
    ),
    header: (
      <th scope="col">
        <input type="checkbox" aria-label="Select all deletable rows in this table"
          checked={all} disabled={busy || loading || !ids.length} onChange={() => setSelection(all ? [] : ids)} />
      </th>
    ),
    cell: (row) => (
      <td>
        <input type="checkbox" aria-label={`Select record ${row.name || row.payment_reference || row.booking_reference || row.id}`}
          checked={selected.includes(row.id)} disabled={busy || loading || !eligible(row)}
          onChange={(event) => {
            const checked = event.target.checked;
            setSelection((current) => checked ? [...current, row.id] : current.filter((id) => id !== row.id));
          }} />
      </td>
    ),
    isSelected: (id) => selected.includes(id),
    toggle: (id) => {
      setSelection((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    },
    checkbox: (row) => (
      <input type="checkbox" aria-label={`Select record ${row.name || row.payment_reference || row.booking_reference || row.id}`}
        checked={selected.includes(row.id)} disabled={busy || loading || !eligible(row)}
        onChange={(event) => {
          const checked = event.target.checked;
          setSelection((current) => checked ? [...current, row.id] : current.filter((id) => id !== row.id));
        }} />
    ),
    button: (row) => (
      <button type="button" className="button button-sm button-danger"
        aria-label={`Delete ${row.name || row.payment_reference || row.booking_reference || row.id}`}
        title={eligible(row) ? 'Delete record' : 'This record is protected'}
        disabled={busy || loading || !eligible(row)} onClick={() => remove([row.id])}>
        <Trash2 size={14} />
      </button>
    ),
  };
}
