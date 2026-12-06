import React, { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { api, messageFor } from './api';
import { CredentialsDialog } from './accounts';
import { ProfilePhoto } from './directory';
import { EditForm, Field, human, Page, Result, Status, Table, useNotice, useResource } from './ui';

export function Approvals() {
    const { role } = useOutletContext();
    const request = useResource('/approvals');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [credentials, setCredentials] = useState(null);
    const notify = useNotice();

    async function decide(row, status) {
        setBusy(true);
        setError('');
        try {
            const { data } = await api.put('/approvals/' + row.uid, { status });
            if (data.account) setCredentials(data.account);
            notify('Request ' + status + '.');
            request.reload();
        } catch (failure) { setError(await messageFor(failure)); }
        finally { setBusy(false); }
    }

    return <Page title="Account approvals" description="Track requests and review pending accounts.">
        {error && <p className="error" role="alert">{error}</p>}
        <div className="panel"><Result request={request}>{rows => <Table rows={rows} empty="No account requests yet." columns={[
            ['Name', 'full_name'], ['Email', 'email'], ['Role', row => human(row.target_role)],
            ['Department', 'department_name'], ['Status', row => <Status value={row.status} />],
            ...(role === 'employee' ? [] : [['Decision', row => row.status === 'pending' &&
                (role === 'admin' || row.target_role === 'employee') ? <div className="row-actions">
                    <button disabled={busy} onClick={() => decide(row, 'approved')}>Approve</button>
                    <button disabled={busy} onClick={() => decide(row, 'rejected')}>Reject</button>
                </div> : '—']])
        ]} />}</Result></div>
        {credentials && <CredentialsDialog account={credentials} onClose={() => setCredentials(null)} />}
    </Page>;
}

export function Profile() {
    const { profile } = useOutletContext();
    const [search, setSearch] = useState('');
    const admins = useResource('/profiles/admins', { search });
    const [editing, setEditing] = useState(false);
    const notify = useNotice();
    return <Page title="My profile" description="View your account details and find administrator contacts.">
        <Result request={profile}>{user => <section className="panel profile">
            <div className="profile-heading"><h2>{user.full_name}</h2><button onClick={() => setEditing(true)}>Edit profile</button></div>
            <ProfilePhoto person={user} reload={profile.reload} />
            <dl>{[['Email', user.email], ['Role', human(user.role)], ['Department', user.department_name],
                ['Designation', user.designation], ['Phone', user.phone]].map(([label, value]) =>
                <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
            {user.employee_uid && <Link to={'/employees/' + user.employee_uid}>Open employee record</Link>}
            {editing && <EditForm title="Edit profile" fields={[{ name: 'full_name', label: 'Full name', rules: { required: true } }]}
                initial={{ full_name: user.full_name }} onClose={() => setEditing(false)} onSubmit={async values => {
                    await api.put('/profiles/me', values);
                    setEditing(false);
                    profile.reload();
                    admins.reload();
                    notify('Profile updated.');
                }} />}
        </section>}</Result>
        <section className="panel"><div className="section-head"><h2>Administrator directory</h2></div>
            <div className="filters"><Field name="search" label="Search administrators" value={search} onChange={setSearch} /></div>
            <Result request={admins}>{rows => <Table rows={rows} columns={ [['Administrator', 'full_name'], ['Email', 'email']] } />}</Result>
        </section>
    </Page>;
}