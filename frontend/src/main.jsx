import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, getSession, messageFor, setSession } from './api';
import { Field, NoticeContext, useResource } from './ui';
import { DirectoryProfile, ProfileRail, WorkspaceControls } from './directory';
import { Dashboard, Reports } from './overview';
import { Departments, EmployeeProfile, Employees } from './people';
import { Attendance, Leaves } from './time';
import { MyAttendance } from './my-attendance';
import { HrDirectory } from './accounts';
import { Approvals, Profile } from './workspace';
import './styles.css';
import './workspace-theme.css';

const navigation = [
    ['/', 'Dashboard', '⌂'], ['/employees', 'Employees', '♙'], ['/departments', 'Departments', '▤'],
    ['/hr', 'HR directory', '◇'], ['/leaves', 'Leave requests', '▣'], ['/attendance', 'Attendance', '◷'], ['/my-attendance', 'My attendance', '◷'], ['/approvals', 'Account approvals', '✓'], ['/reports', 'Reports', '▥'], ['/profile', 'My profile', '◎']
];

const rolePaths = {
    admin: navigation.map(([path]) => path).filter(path => path !== '/my-attendance'),
    hr: ['/employees', '/departments', '/hr', '/leaves', '/attendance', '/my-attendance', '/approvals', '/profile'],
    employee: ['/employees', '/leaves', '/my-attendance', '/approvals', '/profile']
};
const homeFor = role => rolePaths[role]?.[0] ?? '/';

function Brand() {
    return <Link className="brand" to="/"><span aria-hidden="true">HR</span><strong>HR Administration</strong></Link>;
}

function Login({ session, theme, toggleTheme }) {
    const location = useLocation();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    if (session) return <Navigate to={location.state?.from || homeFor(session.user.role)} replace />;
    async function signIn(event) {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
            const { data } = await api.post('/auth/login', { email, password });
            setSession(data);
        } catch (failure) {
            setError(await messageFor(failure));
        } finally {
            setBusy(false);
        }
    }
    return <main className="login">
        <button className="theme-toggle login-theme-toggle" type="button" onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>{theme === 'dark' ? '☀' : '☾'}</button>
        <section className="login-card">
        <header className="login-header"><Brand /></header>
        <div className="login-content"><div className="login-copy">
            <h1>Your people, in one place.</h1>
            <p>Manage employees, attendance, and leave from your HR workspace.</p>
        </div>
        <form onSubmit={signIn}><h2>Sign in</h2>
            <Field label="Email" name="email" type="email" rules={{ required: true, autoComplete: 'username' }} value={email} onChange={setEmail} />
            <div className="password-field"><Field label="Password" name="password" type={showPassword ? 'text' : 'password'} rules={{ required: true, autoComplete: 'current-password' }} value={password} onChange={setPassword} />
                <button className="password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)}>
                    <span className={showPassword ? 'password-eye password-eye-visible' : 'password-eye'} aria-hidden="true" />
                </button>
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form></div>
    </section></main>;
}

function Layout({ session, theme, toggleTheme }) {
    const location = useLocation();
    const navigate = useNavigate();
    const [menu, setMenu] = useState(false);
    const [rail, setRail] = useState(null);
    const [docked, setDocked] = useState(() => window.matchMedia('(min-width: 1080px)').matches);
    useEffect(() => {
        const query = window.matchMedia('(min-width: 1080px)');
        const resize = () => setDocked(query.matches);
        query.addEventListener('change', resize);
        return () => query.removeEventListener('change', resize);
    }, []);
    const profile = useResource(session?.token ? '/profiles/me' : null, { account: session?.user.uid });
    if (!session?.token) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
    const role = session.user.role ?? 'admin';
    const allowed = rolePaths[role] ?? [];
    const section = '/' + location.pathname.split('/')[1];
    if (section !== '/directory' && !allowed.includes(section)) return <Navigate to={homeFor(role)} replace />;
    const profileOpen = rail?.path === location.pathname ? rail.open : docked && location.pathname === '/';
    const setProfileOpen = open => setRail({ path: location.pathname, open });
    function signOut() {
        navigate('/login', { replace: true });
        setSession(null);
    }
    return <div className="layout">
        <aside className={menu ? 'sidebar sidebar-open' : 'sidebar'}><Brand />
            <nav aria-label="Main navigation" id="main-navigation">{navigation.filter(([path]) => allowed.includes(path)).map(([path, title, icon]) =>
                <NavLink key={path} end={path === '/'} to={path} onClick={() => setMenu(false)}>
                    <span aria-hidden="true">{icon}</span>{title}
                </NavLink>)}</nav>
        </aside>
        <div className={profileOpen && docked ? 'workspace workspace-with-profile' : 'workspace'}><header className="topbar">
            <button className="menu-button" aria-expanded={menu} aria-controls="main-navigation" onClick={() => setMenu(value => !value)}>Menu</button>
            <WorkspaceControls session={session} profile={profile} theme={theme} toggleTheme={toggleTheme}
                profileOpen={profileOpen} toggleProfile={() => setProfileOpen(!profileOpen)} />
        </header><main className="content"><Outlet context={{ role, profile }} /></main>
        {profileOpen && <ProfileRail profile={profile} showAttendance={role === 'admin' && location.pathname === '/'} docked={docked} onClose={() => setProfileOpen(false)} signOut={signOut} />}
        </div>
    </div>;
}

function App() {
    const [session, updateSession] = useState(getSession);
    const [notice, setNotice] = useState('');
    const [theme, setTheme] = useState(() => localStorage.getItem('hr-theme') === 'dark' ? 'dark' : 'light');
    useEffect(() => {
        document.documentElement.dataset.theme = theme;
        localStorage.setItem('hr-theme', theme);
    }, [theme]);
    const toggleTheme = () => setTheme(value => value === 'dark' ? 'light' : 'dark');
    useEffect(() => {
        const sync = () => { updateSession(getSession()); setNotice(''); };
        window.addEventListener('hr-session', sync);
        return () => window.removeEventListener('hr-session', sync);
    }, []);
    useEffect(() => {
        if (!notice) return;
        const timer = setTimeout(() => setNotice(''), 4500);
        return () => clearTimeout(timer);
    }, [notice]);
    return <NoticeContext.Provider value={setNotice}>
        <Routes>
            <Route path="/login" element={<Login session={session} theme={theme} toggleTheme={toggleTheme} />} />
            <Route element={<Layout session={session} theme={theme} toggleTheme={toggleTheme} />}>
                <Route index element={<Dashboard />} />
                <Route path="departments" element={<Departments />} />
                <Route path="employees" element={<Employees />} />
                <Route path="employees/:id" element={<EmployeeProfile />} />
                <Route path="hr" element={<HrDirectory />} />
                <Route path="attendance" element={<Attendance />} />
                <Route path="my-attendance" element={<MyAttendance />} />
                <Route path="leaves" element={<Leaves />} />
                <Route path="reports" element={<Reports />} />
                <Route path="approvals" element={<Approvals />} />
                <Route path="profile" element={<Profile />} />
                <Route path="directory/:role/:uid" element={<DirectoryProfile />} />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
        </Routes>
        {notice && <div className="toast" role="status">{notice}</div>}
    </NoticeContext.Provider>;
}

createRoot(document.getElementById('root')).render(<React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>);
