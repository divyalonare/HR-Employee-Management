import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, messageFor } from './api';
import { human, Modal, Page, Result, today, useNotice, useResource } from './ui';

export function Avatar({ person, large = false }) {
    const name = person?.full_name || person?.email || 'Account';
    const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]?.toUpperCase()).join('');
    return <span className={large ? 'avatar avatar-large' : 'avatar'} aria-hidden="true">
        {person?.avatar_data ? <img src={person.avatar_data} alt="" /> : initials}
    </span>;
}

function PeopleSearch({ onClose }) {
    const [query, setQuery] = useState('');
    const [search, setSearch] = useState('');
    const input = useRef(null);
    useEffect(() => {
        const frame = requestAnimationFrame(() => input.current?.focus());
        return () => cancelAnimationFrame(frame);
    }, []);
    useEffect(() => {
        const timer = setTimeout(() => setSearch(query.trim()), 180);
        return () => clearTimeout(timer);
    }, [query]);
    const result = useResource(search.length >= 2 ? '/directory' : null, { search });
    return <Modal title="Search people" onClose={onClose}>
        <label className="field">Name, email, or employee ID
            <input ref={input} type="search" value={query} onChange={event => setQuery(event.target.value)}
                onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); onClose(); } }}
                placeholder="Search employees, HR, and admins" autoComplete="off" />
        </label>
        {query.trim().length < 2 ? <p className="state">Enter at least two characters.</p>
            : search !== query.trim() ? <p className="state" role="status">Searching…</p>
                : <Result request={result}>{rows => rows.length ? <ul className="people-results">
                    {rows.map(person => <li key={person.role + person.uid}><Link to={'/directory/' + person.role + '/' + person.uid} onClick={onClose}>
                        <Avatar person={person} /><span><strong>{person.full_name}</strong><small>{person.department_name || person.email}</small></span>
                        <span className="person-role">{person.role === 'hr' ? 'HR' : human(person.role)}</span>
                    </Link></li>)}
                </ul> : <p className="state">No matching people found.</p>}</Result>}
    </Modal>;
}

export function WorkspaceControls({ session, profile, theme, toggleTheme, profileOpen, toggleProfile }) {
    const [searching, setSearching] = useState(false);
     const trigger = useRef(null);
    const person = profile.data ?? session.user;
    function closeSearch() {
        setSearching(false);
        requestAnimationFrame(() => trigger.current?.focus());
    }
    useEffect(() => {
        function shortcut(event) {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                if (!searching && !trigger.current?.closest('[inert]')) setSearching(true);
            }
        }
        document.addEventListener('keydown', shortcut);
        return () => document.removeEventListener('keydown', shortcut);
    }, [searching]);
    return <div className="workspace-controls">
        <button ref={trigger} className="search-trigger" onClick={() => setSearching(true)} aria-label="Search people">
            <span className="search-icon" aria-hidden="true" /><span>Search people</span><kbd aria-hidden="true">Ctrl K</kbd>
        </button>
        <button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>{theme === 'dark' ? '☀' : '☾'}</button>
        <button className="avatar-trigger" type="button" onClick={toggleProfile} aria-label="My profile panel"
            aria-expanded={profileOpen} aria-controls={profileOpen ? 'profile-panel' : undefined} title="My profile">
            <Avatar person={person} />
        </button>
        {searching && <PeopleSearch onClose={closeSearch} />}
    </div>;
}

export function ProfileRail({ profile, onClose, signOut, docked, showAttendance }) {
    const attendance = useResource(showAttendance ? '/attendance' : null, { date: today() });
    const content = <div className="profile-rail-content">
        <Result request={profile}>{person => <>
            <ProfilePhoto person={person} reload={profile.reload} />
            <div className="profile-rail-identity">
                <h2>{person.full_name}</h2>
                <p>{person.designation || (person.role === 'hr' ? 'Human resources' : human(person.role))}</p>
            </div>
            <dl className="profile-rail-details">
                <div><dt>Email</dt><dd>{person.email}</dd></div>
                {person.department_name && <div><dt>Department</dt><dd>{person.department_name}</dd></div>}
                {person.phone && <div><dt>Phone</dt><dd>{person.phone}</dd></div>}
            </dl>
            <Link className="button profile-rail-link" to="/profile" onClick={onClose}>Open full profile</Link>
        </>}</Result>
        <button className="profile-rail-signout" onClick={signOut}>Sign out</button>
        {showAttendance && <section className="rail-attendance">
            <h2>Today's attendance</h2>
            <Result request={attendance}>{({ summary }) => {
                const total = Object.values(summary).reduce((sum, value) => sum + value, 0);
                return <dl>{Object.entries(summary).map(([status, value]) => <div key={status}>
                    <dt>{human(status)}</dt>
                    <dd><meter aria-label={human(status)} value={value} max={Math.max(total, 1)} /><strong>{value}</strong></dd>
                </div>)}</dl>;
            }}</Result>
            <Link className="button" to="/attendance" onClick={onClose}>Manage attendance</Link>
        </section>}
    </div>;
    if (!docked) return <Modal title="My profile" onClose={onClose}><div id="profile-panel">{content}</div></Modal>;
    return <aside className="profile-rail" id="profile-panel" aria-labelledby="profile-panel-title" tabIndex={0}>
        <div className="profile-rail-header"><h2 id="profile-panel-title">My profile</h2>
            <button type="button" onClick={onClose} aria-label="Close profile panel">×</button>
        </div>
        {content}
    </aside>;
}

export function DirectoryProfile() {
    const { role, uid } = useParams();
    const person = useResource('/directory/' + encodeURIComponent(role) + '/' + encodeURIComponent(uid));
    return <Result request={person}>{data => <Page title={data.full_name} description={data.role === 'hr' ? 'HR' : human(data.role)}>
        <section className="panel profile">
            <Avatar person={data} large />
            <dl>{[['Email', data.email], ['Department', data.department_name], ['Designation', data.designation],
                ['Employee ID', data.employee_code]].filter(([, value]) => value).map(([label, value]) =>
                <div key={label}><dt>{label}</dt><dd>{label === 'Email' ? <a href={'mailto:' + value}>{value}</a> : value}</dd></div>)}</dl>
            {data.role === 'employee' && <Link to={'/employees/' + data.uid}>View employee record</Link>}
        </section>
    </Page>}</Result>;
}

async function preparePhoto(file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        throw new Error('Choose a JPEG, PNG, or WebP image.');
    }
    if (file.size > 8 * 1024 * 1024) throw new Error('Choose a photo under 8 MB.');
    let bitmap;
    try { bitmap = await createImageBitmap(file); }
    catch { throw new Error('This image could not be opened. Try a different photo.'); }
    try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 192;
        const context = canvas.getContext('2d');
        const size = Math.min(bitmap.width, bitmap.height);
        context.fillStyle = '#dedbd5';
        context.fillRect(0, 0, 192, 192);
        context.drawImage(bitmap, (bitmap.width - size) / 2, (bitmap.height - size) / 2, size, size, 0, 0, 192, 192);
        const avatar = canvas.toDataURL('image/jpeg', 0.83);
        if (avatar.length > 65536) throw new Error('Choose a photo with less detail.');
        return avatar;
    } finally { bitmap.close(); }
}

export function ProfilePhoto({ person, reload }) {
    const input = useRef(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const notify = useNotice();
    async function save(file) {
        setBusy(true);
        setError('');
        try {
            const avatar_data = file ? await preparePhoto(file) : null;
            await api.put('/profiles/me/avatar', { avatar_data });
            reload();
            notify(file ? 'Profile photo updated.' : 'Profile photo removed.');
        } catch (failure) {
            setError(failure.isAxiosError ? await messageFor(failure) : failure.message);
        } finally { setBusy(false); }
    }
    return <div className="profile-photo">
        <Avatar person={person} large />
        <div className="photo-actions">
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Profile photo" onChange={event => {
                const file = event.target.files[0];
                event.target.value = '';
                if (file) save(file);
            }} />
            <button type="button" disabled={busy} onClick={() => input.current?.click()}>
                {busy ? 'Saving photo…' : person.avatar_data ? 'Change photo' : 'Upload photo'}
            </button>
            {person.avatar_data && <button type="button" disabled={busy} onClick={() => save(null)}>Remove photo</button>}
            {error && <p className="error" role="alert">{error}</p>}
        </div>
    </div>;
}