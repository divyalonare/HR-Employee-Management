import React, { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { api, messageFor } from './api';

export const NoticeContext = createContext(null);
export const useNotice = () => useContext(NoticeContext);

export function useResource(path, params = {}) {
    const [revision, setRevision] = useState(0);
    const key = JSON.stringify(params);
    const requestKey = JSON.stringify([path, key, revision]);
    const [result, setResult] = useState({});
    useEffect(() => {
        if (!path) return;
        const controller = new AbortController();
        api.get(path, { params: JSON.parse(key), signal: controller.signal })
            .then(({ data }) => {
                if (!controller.signal.aborted) setResult({ requestKey, data });
            })
            .catch(async error => {
                const message = await messageFor(error);
                if (!controller.signal.aborted) setResult({ requestKey, error: message });
            });
        return () => controller.abort();
    }, [path, key, requestKey]);

    return {
        ...(result.requestKey === requestKey ? result : { loading: Boolean(path) }),
        reload: () => setRevision(value => value + 1)
    };
}

export function Result({ request, children }) {
    if (request.loading) return <p className="state" role="status"><span className="spinner" />Loading…</p>;
    if (request.error) return <div className="state" role="alert">{request.error} <button onClick={request.reload}>Retry</button></div>;
    return request.data == null ? null : children(request.data);
}

export function Page({ title, description, action, children }) {
    return <section><header className="page-header"><div><h1>{title}</h1>
        {description && <p>{description}</p>}</div>{action}</header>{children}</section>;
}

export const human = value => String(value ?? '').replaceAll('_', ' ').replace(/\b\w/g, char => char.toUpperCase());
export const options = values => values.map(value => [value, human(value)]);
export const recordKey = row => row.uid ?? row.id;
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const displayDate = value => value ? String(value).slice(0, 10) : '—';

export function Status({ value }) {
    return <span className={'status status-' + value}>{human(value)}</span>;
}

export function Table({ columns, rows, empty = 'No records match your filters.' }) {
    if (!rows.length) return <p className="state">{empty}</p>;
    return <div className="table-wrap"><table><thead><tr>{columns.map(([title]) => <th key={title} scope="col">{title}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={recordKey(row)}>{columns.map(([title, read]) =>
            <td key={title}>{typeof read === 'function' ? read(row) : row[read] ?? '—'}</td>)}</tr>)}</tbody></table></div>;
}

export function Cards({ entries }) {
    return <div className="cards">{entries.map(([label, value]) =>
        <article className="metric" key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>;
}

export function Field({ name, label, type = 'text', choices, rules, value, onChange, placeholder }) {
    const labelId = useId();
    const common = { name, 'aria-labelledby': labelId, value: value ?? '', onChange: event => onChange(event.target.value), ...rules };
    return <label className="field"><span id={labelId}>{label}</span>
        {choices ? <select {...common}>{choices.map(([value, label]) =>
            <option key={value} value={value}>{label}</option>)}</select>
            : type === 'textarea' ? <textarea {...common} rows="3" placeholder={placeholder} />
                : <input {...common} type={type} placeholder={placeholder} />}</label>;
}

export function Modal({ title, onClose, busy, children }) {
    const ref = useRef(null);
    useEffect(() => { const dialog = ref.current; dialog.showModal(); return () => dialog.close(); }, []);
    return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={event => {
        event.preventDefault();
        if (!busy) onClose();
    }}><div className="dialog-head"><h2 id="dialog-title">{title}</h2>
        <button type="button" aria-label="Close dialog" onClick={onClose} disabled={busy}>×</button></div>{children}</dialog>;
}

export function EditForm({ title, fields, initial, onClose, onSubmit, submitLabel = 'Save', validate }) {
    const [values, setValues] = useState(initial);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function submit(event) {
        event.preventDefault();
        const validationError = validate?.(values);
        if (validationError) return setError(validationError);
        setBusy(true);
        setError('');
        try { await onSubmit(values); } catch (failure) { setError(await messageFor(failure)); }
        finally { setBusy(false); }
    }
    return <Modal title={title} onClose={onClose} busy={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">{fields.map(field => <Field key={field.name} {...field} value={values[field.name]}
                onChange={value => setValues(previous => ({ ...previous, [field.name]: value }))} />)}</div>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="dialog-actions">
                <button type="button" onClick={onClose} disabled={busy}>Cancel</button>
                <button className="primary" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
            </div>
        </form>
    </Modal>;
}

export function ConfirmDelete({ label, onClose, onDelete }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function remove() {
        setError('');
        setBusy(true);
        try { await onDelete(); } catch (failure) { setError(await messageFor(failure)); }
        finally { setBusy(false); }
    }
    return <Modal title={'Delete ' + label + '?'} onClose={onClose} busy={busy}>
        <p>This permanently removes the record.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions"><button onClick={onClose} disabled={busy}>Cancel</button>
            <button className="danger" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Delete'}</button></div>
    </Modal>;
}

export function DateFilters({ filters, setFilters }) {
    return <>{[['from', 'From'], ['to', 'To']].map(([key, label]) => <Field key={key} name={key} label={label} type="date"
        value={filters[key]} onChange={value => setFilters(old => ({ ...old, [key]: value }))} />)}</>;
}

export function clean(values) {
    return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value === '' ? null : value]));
}

export function activeParams(filters) {
    return Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''));
}
