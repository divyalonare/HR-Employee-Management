import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, getSession, messageFor, setSession } from './api';
import { Field, NoticeContext } from './ui';
import { Dashboard, Reports } from './overview';
import { Departments, EmployeeProfile, Employees } from './people';
import { Attendance, Leaves } from './time';
import { HrDirectory } from './accounts';
import { Approvals, Profile } from './workspace';
import './styles.css';
import './workspace-theme.css';

const navigation = [
    ['/', 'Dashboard', '⌂'], ['/employees', 'Employees', '♙'], ['/departments', 'Departments', '▤'],
    ['/hr', 'HR directory', '◇'], ['/leaves', 'Leave requests', '▣'], ['/attendance', 'Attendance', '◷'], ['/approvals', 'Account approvals', '✓'], ['/reports', 'Reports', '▥'], ['/profile', 'My profile', '◎']
];

const rolePaths = {
    admin: navigation.map(([path]) => path),
    hr: ['/employees', '/departments', '/hr', '/leaves', '/attendance', '/approvals', '/profile'],
    employee: ['/employees', '/leaves', '/approvals', '/profile']
};
const homeFor = role => rolePaths[role]?.[0] ?? '/';

function Brand() {
    return <Link className="brand" to="/"><span aria-hidden="true">HR</span><strong>HR Administration</strong></Link>;
}

function Login({ session }) {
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
    return <main className="login"><section className="login-card"><Brand /><h1>Sign in</h1>
        <p>Manage employees, attendance, and leave.</p>
        <form onSubmit={signIn}>
            <Field label="Email" name="email" type="email" rules={{ required: true, autoComplete: 'username' }} value={email} onChange={setEmail} />
            <div className="password-field"><Field label="Password" name="password" type={showPassword ? 'text' : 'password'} rules={{ required: true, autoComplete: 'current-password' }} value={password} onChange={setPassword} />
                <button className="password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)}>
                    <span className={showPassword ? 'password-eye password-eye-visible' : 'password-eye'} aria-hidden="true" />
                </button>
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
    </section></main>;
}

function Layout({ session, theme, toggleTheme }) {
    const location = useLocation();
    const navigate = useNavigate();
    const [menu, setMenu] = useState(false);
    if (!session?.token) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
    const role = session.user.role ?? 'admin';
    const allowed = rolePaths[role] ?? [];
    const section = '/' + location.pathname.split('/')[1];
    if (!allowed.includes(section)) return <Navigate to={homeFor(role)} replace />;
    return <div className="layout">
        <aside className={menu ? 'sidebar sidebar-open' : 'sidebar'}><Brand />
            <nav aria-label="Main navigation" id="main-navigation">{navigation.filter(([path]) => allowed.includes(path)).map(([path, title, icon]) =>
                <NavLink key={path} end={path === '/'} to={path} onClick={() => setMenu(false)}>
                    <span aria-hidden="true">{icon}</span>{title}
                </NavLink>)}</nav>
        </aside>
        <div className="workspace"><header className="topbar">
            <button className="menu-button" aria-expanded={menu} aria-controls="main-navigation" onClick={() => setMenu(value => !value)}>Menu</button>
            <div className="account"><button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>{theme === 'dark' ? '☀' : '☾'}</button><Link to="/profile" className="role-label">{role === 'hr' ? 'HR' : role}</Link><span>{session.user.email}</span><button onClick={() => { navigate('/login', { replace: true }); setSession(null); }}>Sign out</button></div>
        </header><main className="content"><Outlet context={{ role }} /></main></div>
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
            <Route path="/login" element={<Login session={session} />} />
            <Route element={<Layout session={session} theme={theme} toggleTheme={toggleTheme} />}>
                <Route index element={<Dashboard />} />
                <Route path="departments" element={<Departments />} />
                <Route path="employees" element={<Employees />} />
                <Route path="employees/:id" element={<EmployeeProfile />} />
                <Route path="hr" element={<HrDirectory />} />
                <Route path="attendance" element={<Attendance />} />
                <Route path="leaves" element={<Leaves />} />
                <Route path="reports" element={<Reports />} />
                <Route path="approvals" element={<Approvals />} />
                <Route path="profile" element={<Profile />} />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
        </Routes>
        {notice && <div className="toast" role="status">{notice}</div>}
    </NoticeContext.Provider>;
}

createRoot(document.getElementById('root')).render(<React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>);
