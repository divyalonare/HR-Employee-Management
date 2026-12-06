import React, { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { api, messageFor } from './api';
import { activeParams, Cards, DateFilters, displayDate, Field, human, Page, recordKey, Result, Status, Table, useNotice, useResource } from './ui';
import { useEmployeeChoices } from './time';
import { AttendanceCalendar } from './calendar';

function formatTimestamp(value) {
    return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(value));
}

function DashboardCharts() {
    const request = useResource('/reports/summary');
    return <Result request={request}>{data => {
        const entries = data.employees_by_department.map(row => [row.name, row.employee_count]);
        const { active, inactive } = data.employee_status;
        const total = active + inactive;
        const share = total ? Math.round(active / total * 100) : 0;
        return <div className="dashboard-charts">
            <Chart title="Department headcount" items={entries} />
            <section className="panel workforce-chart">
                <h2>Workforce status</h2>
                <div className="workforce-content">
                    <div className="workforce-ring" style={{ '--share': share + '%' }}>
                        <div><strong>{total}</strong><span>Employees</span></div>
                    </div>
                    <dl><div><dt>Active</dt><dd>{active}</dd></div><div><dt>Inactive</dt><dd>{inactive}</dd></div></dl>
                </div>
            </section>
        </div>;
    }}</Result>;
}

export function Dashboard() {
    const request = useResource('/dashboard');
    const { profile } = useOutletContext();
    const name = profile.data?.full_name?.trim().split(/\s+/)[0];
    return <Page title={name ? 'Welcome back, ' + name : 'Dashboard'}
        action={<time className="dashboard-date">{formatTimestamp(new Date())}</time>}>
        <Result request={request}>{data => <>
            <div className="dashboard-metrics"><Cards entries={[
                ['Total employees', data.total_employees], ['Departments', data.total_departments],
                ['Present today · IST', data.present_today], ['Pending leave', data.pending_leaves]
            ]} /></div>
            <section className="panel dashboard-recent"><div className="section-head"><h2>Recently added employees</h2><Link to="/employees">View all employees</Link></div>
                <Table rows={data.recent_employees} empty="No employees have been added yet." columns={[
                    ['Employee', row => <Link to={'/employees/' + recordKey(row)}>{row.full_name}</Link>],
                    ['Employee ID', 'employee_code'], ['Added', row => formatTimestamp(row.created_at)]
                ]} />
            </section>
        </>}</Result>
        <AttendanceCalendar />
        <DashboardCharts />
    </Page>;
}

function Chart({ title, items }) {
    const max = Math.max(1, ...items.map(([, value]) => value));
    return <section className="panel chart"><h2>{title}</h2>
        {!items.length && <p className="state">No data available.</p>}
        <ul>{items.map(([label, value]) => <li key={label}><span>{label}</span>
            <div className="track" aria-hidden="true"><div style={{ width: (100 * value / max) + '%' }} /></div>
            <strong>{value}</strong></li>)}</ul>
    </section>;
}

export function Reports() {
    const [filters, setFilters] = useState({ from: '', to: '' });
    const [employee, setEmployee] = useState('');
    const [downloading, setDownloading] = useState(false);
    const [error, setError] = useState('');
    const params = activeParams(filters);
    const request = useResource('/reports/summary', params);
    const employees = useEmployeeChoices();
    const history = useResource(employee ? '/attendance' : null, { ...params, employee_id: employee });
    const notify = useNotice();

    async function exportCsv() {
        setDownloading(true);
        setError('');
        try {
            const { data } = await api.get('/reports/employees.csv', { params, responseType: 'blob' });
            const url = URL.createObjectURL(data);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'employees.csv';
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            notify('Employee CSV downloaded.');
        } catch (failure) {
            setError(await messageFor(failure));
        } finally { setDownloading(false); }
    }

    return <Page title="Reports" description="Review employee distribution, attendance, leave, and joining records."
        action={<button className="primary" onClick={exportCsv} disabled={downloading}>{downloading ? 'Exporting…' : 'Export employees CSV'}</button>}>
        <div className="panel"><div className="filters"><DateFilters filters={filters} setFilters={setFilters} />
            <button onClick={() => setFilters({ from: '', to: '' })}>Clear dates</button></div></div>
        {error && <p className="error" role="alert">{error}</p>}
        <Result request={request}>{data => <>
            <div className="chart-grid">
                <Chart title="Employees by department" items={data.employees_by_department.map(row => [row.name, row.employee_count])} />
                <Chart title="Employee status" items={Object.entries(data.employee_status).map(([label, value]) => [human(label), value])} />
                <Chart title="Leave requests" items={Object.entries(data.leave_status).map(([label, value]) => [human(label), value])} />
                <Chart title="Attendance totals" items={Object.entries(data.daily_attendance.reduce((totals, row) => {
                    totals[row.status] = (totals[row.status] || 0) + row.count;
                    return totals;
                }, {})).map(([label, value]) => [human(label), value])} />
            </div>
            <section className="panel"><div className="section-head"><h2>Daily attendance summary</h2></div>
                <Table rows={data.daily_attendance.map(row => ({ ...row, id: row.attendance_date + row.status }))} columns={[
                    ['Date', row => displayDate(row.attendance_date)], ['Status', row => <Status value={row.status} />], ['Count', 'count']
                ]} /></section>
            <section className="panel"><div className="section-head"><h2>Employee joining records</h2></div>
                <Table rows={data.employee_joining_records} columns={[
                    ['Employee', row => <Link to={'/employees/' + recordKey(row)}>{row.full_name}</Link>],
                    ['Employee ID', 'employee_code'], ['Joined', row => displayDate(row.date_of_joining)]
                ]} /></section>
        </>}</Result>
        <section className="panel"><div className="section-head"><h2>Employee attendance history</h2></div>
            <div className="filters"><Field name="employee_id" label="Employee" value={employee} onChange={setEmployee}
                choices={ [['', employees.loading ? 'Loading employees…' : 'Choose an employee'], ...(employees.data ?? [])] } /></div>
            {employees.error && <p className="error" role="alert">{employees.error} <button onClick={employees.reload}>Retry</button></p>}
            <Result request={history}>{data => <Table rows={data.data} columns={[
                ['Date', row => displayDate(row.attendance_date)], ['Status', row => <Status value={row.status} />],
                ['Check-in', 'check_in_time'], ['Check-out', 'check_out_time'], ['Remarks', 'remarks']
            ]} />}</Result>
        </section>
    </Page>;
}
