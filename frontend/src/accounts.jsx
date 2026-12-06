import React, { useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { api, messageFor } from './api';
import { ConfirmDelete, EditForm, Field, Modal, Page, recordKey, Result, Status, Table, useNotice, useResource } from './ui';

export function CredentialsDialog({ account, onClose }) {
    const [copied, setCopied] = useState(false);
    return <Modal title="Generated sign-in password" onClose={onClose}>
        <p>Share this password privately. Admins can view or replace it from the Password column.</p>
        <dl><dt>Email</dt><dd>{account.email}</dd><dt>Password</dt><dd><code className="generated-secret">{account.generated_password}</code></dd></dl>
        <div className="dialog-actions">
            <button onClick={async () => {
                try { await navigator.clipboard.writeText(account.generated_password); setCopied(true); }
                catch { setCopied(false); }
            }}>{copied ? 'Copied' : 'Copy password'}</button>
            <button className="primary" onClick={onClose}>Done</button>
        </div>
    </Modal>;
}

export function PasswordCell({ row, collection, onReveal, reload }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const endpoint = '/' + collection + '/' + recordKey(row) + '/password';

    async function request(reset) {
        if (reset && row.has_saved_password &&
            !window.confirm('Replace the password and sign this person out of all sessions?')) return;
        if (reset && row.has_login !== false && !row.has_saved_password &&
            !window.confirm('Generate a new password and sign this person out of any existing sessions?')) return;
        setBusy(true);
        setError('');
        try {
            const { data } = reset ? await api.post(endpoint) : await api.get(endpoint);
            onReveal(data);
            if (reset) reload();
        } catch (failure) {
            setError(await messageFor(failure));
        } finally { setBusy(false); }
    }

    return <div className="password-actions">
        <div className="row-actions">
            {row.has_saved_password && <button disabled={busy} aria-label={'View password for ' + row.full_name}
                onClick={() => request(false)}>View</button>}
            <button disabled={busy} aria-label={(row.has_saved_password ? 'Reset' : 'Generate') + ' password for ' + row.full_name}
                onClick={() => request(true)}>{row.has_saved_password ? 'Reset' : 'Generate'}</button>
        </div>
        {error && <span className="password-action-error" role="alert">{error}</span>}
    </div>;
}

export function HrDirectory() {
    const { role } = useOutletContext();
    const admin = role === 'admin';
    const directory = useResource('/hr');
    const departments = useResource('/departments', { catalog: true });
    const [query] = useSearchParams();
    const [search, setSearch] = useState('');
    const [department, setDepartment] = useState(query.get('department') ?? '');
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [credentials, setCredentials] = useState(null);
    const notify = useNotice();
    const choices = (departments.data ?? []).map(department => [recordKey(department), department.name]);
    const fields = [
        { name: 'full_name', label: 'Full name', rules: { required: true } },
        { name: 'email', label: 'Email', type: 'email', rules: { required: true } },
        { name: 'department_id', label: 'Department', choices: [['', 'Choose a department'], ...choices], rules: { required: true } },
        { name: 'is_active', label: 'Status', choices: [['true', 'Active'], ['false', 'Inactive']] }
    ];
    return <Page title="HR directory" description="Find HR contacts across departments."
        action={<button className="primary" disabled={!choices.length} onClick={() => setEditing({})}>{admin ? 'Add HR account' : 'Request new HR account'}</button>}>
        {admin && departments.data && !choices.length && <p className="callout">Create a department before adding an HR account.</p>}
        {admin && departments.error && <p className="error" role="alert">{departments.error} <button onClick={departments.reload}>Retry</button></p>}
        <div className="panel"><div className="filters">
            <Field name="search" label="Search HR" value={search} onChange={setSearch} />
            <Field name="department" label="Department" value={department} onChange={setDepartment} choices={ [
                ['', 'All departments'], ...new Map((directory.data ?? []).map(row => [row.department_uid, row.department_name]))] } />
        </div><Result request={directory}>{rows => <Table rows={rows.filter(row =>
            (!department || row.department_uid === department) &&
            (row.full_name + ' ' + row.email).toLowerCase().includes(search.trim().toLowerCase())
        )} empty="No HR accounts to display." columns={[
            ['Name', 'full_name'], ['Email', 'email'], ['Department', 'department_name'],
            ['Status', row => <Status value={row.is_active ? 'active' : 'inactive'} />],
            ...(admin ? [
                ['Password', row => <PasswordCell row={row} collection="hr" onReveal={setCredentials} reload={directory.reload} />],
                ['Actions', row => <div className="row-actions">
                    <button onClick={() => setEditing(row)}>Edit</button>
                    <button onClick={() => setDeleting(row)}>Delete</button>
                </div>]
            ] : [])
        ]} />}</Result></div>
        {editing && <EditForm title={editing.uid ? 'Edit HR account' : 'Add HR account'} fields={fields}
            initial={{ ...editing, department_id: editing.department_uid, is_active: String(editing.is_active ?? true) }}
            onClose={() => setEditing(null)} onSubmit={async values => {
                const payload = { ...values, is_active: values.is_active === 'true' };
                if (editing.uid) await api.put('/hr/' + editing.uid, payload);
                else { const { data } = await api.post('/hr', payload); if (data.generated_password) setCredentials(data); }
                setEditing(null);
                notify(editing.uid ? 'HR account updated.' : admin ? 'HR account created.' : 'HR account request submitted for approval.');
                directory.reload();
            }} />}
        {deleting && <ConfirmDelete label={deleting.full_name} onClose={() => setDeleting(null)} onDelete={async () => {
            await api.delete('/hr/' + deleting.uid);
            setDeleting(null);
            directory.reload();
            notify('HR account deleted.');
        }} />}
        {credentials && <CredentialsDialog account={credentials} onClose={() => setCredentials(null)} />}
    </Page>;
}