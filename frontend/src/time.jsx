import React, { useEffect, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { api, messageFor } from './api';
import {
    activeParams, Cards, clean, DateFilters, displayDate, EditForm, Field, Modal, options,
    Page, recordKey, Result, Status, Table, today, useNotice, useResource
} from './ui';

const attendanceStatuses = options(['present', 'absent', 'half_day', 'leave']);
const leaveStatuses = options(['pending', 'approved', 'rejected']);
const required = { required: true };

export function useEmployeeChoices(enabled = true) {
    const [result, setResult] = useState({ loading: true });
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        async function loadEmployees() {
            try {
                const loadPage = page => api.get('/employees', {
                    params: { page, limit: 100 }, signal: controller.signal
                });
                const { data: first } = await loadPage(1);
                const employees = [...first.data];
                for (let page = 2; page <= first.totalPages; page += 1) {
                    const { data } = await loadPage(page);
                    employees.push(...data.data);
                }
                if (!controller.signal.aborted) setResult({
                    data: employees.map(row => [String(recordKey(row)), row.full_name + ' · ' + row.employee_code])
                });
            } catch (error) {
                const message = await messageFor(error);
                if (!controller.signal.aborted) setResult({ error: message });
            }
        }
        loadEmployees();
        return () => controller.abort();
    }, [revision, enabled]);
    return { ...result, reload: () => { setResult({ loading: true }); setRevision(value => value + 1); } };
}

function EmployeePickerStatus({ request }) {
    if (request.loading) return <p className="callout" role="status">Loading employees…</p>;
    if (request.error) return <p className="error" role="alert">{request.error} <button onClick={request.reload}>Retry</button></p>;
    if (!request.data?.length) return <p className="callout">Add an <Link to="/employees">employee</Link> to create a record.</p>;
    return null;
}

function useHistoryEmployee() {
    const [search, setSearch] = useSearchParams();
    const employee = search.get('employee_id') ?? '';
    return [employee, value => setSearch(value ? { employee_id: value } : {})];
}

function staffParams(value) {
    return value?.startsWith('hr:') ? { hr_id: value.slice(3) } : value ? { employee_id: value } : {};
}

function useStaffChoices(employees, role) {
    const hr = useResource(role === 'admin' ? '/hr' : null);
    const choices = [...(employees.data ?? []), ...(hr.data ?? []).map(row => ['hr:' + row.uid, row.full_name + ' · HR'])];
    return { choices, request: { loading: employees.loading || hr.loading,
        error: employees.error || hr.error, data: choices,
        reload: () => { employees.reload(); hr.reload(); } } };
}

function RecordDetails({ uid, onClose }) {
    const request = useResource('/attendance/' + uid);
    return <Modal title="Attendance details" onClose={onClose}>
        <Result request={request}>{row => <dl className="detail-grid">
            {[['Employee', row.full_name], ['Employee ID', row.employee_code], ['Date', displayDate(row.attendance_date)],
                ['Status', <Status value={row.status} />], ['Check-in', row.check_in_time], ['Check-out', row.check_out_time],
                ['Remarks', row.remarks]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}
        </dl>}</Result>
    </Modal>;
}

export function Attendance() {
    const { role } = useOutletContext();
    const [query] = useSearchParams();
    const [employee, setEmployee] = useHistoryEmployee();
    const requestedDate = query.get('date');
    const [filters, setFilters] = useState(() => ({
        date: requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : employee ? '' : today(),
        from: '', to: '', search: ''
    }));
    const [creating, setCreating] = useState(false);
    const [details, setDetails] = useState(null);
    const [editing, setEditing] = useState(null);
    const employees = useEmployeeChoices();
    const staff = useStaffChoices(employees, role);
    const request = useResource('/attendance', activeParams({ ...filters, ...staffParams(employee) }));
    const notify = useNotice();
    const { choices } = staff;
    const fields = [
        { name: 'employee_id', label: 'Staff member', choices: [['', 'Choose a staff member'], ...choices], rules: required },
        { name: 'attendance_date', label: 'Date', type: 'date', rules: required },
        { name: 'status', label: 'Status', choices: attendanceStatuses },
        { name: 'check_in_time', label: 'Check-in', type: 'time' },
        { name: 'check_out_time', label: 'Check-out', type: 'time' },
        { name: 'remarks', label: 'Remarks', type: 'textarea' }
    ];
    return <Page title="Attendance" description="Mark daily attendance and review employee history."
        action={<button className="primary" disabled={!choices.length} onClick={() => setCreating(true)}>Mark attendance</button>}>
        <EmployeePickerStatus request={staff.request} />
        <div className="panel"><div className="filters">
            <Field name="date" label="Attendance date" type="date" value={filters.date} onChange={value => setFilters(old => ({ ...old, date: value, from: '', to: '' }))} />
            <DateFilters filters={filters} setFilters={update => setFilters(old => ({ ...update(old), date: '' }))} />
            <Field name="employee_id" label="Employee" choices={ [['', 'All employees'], ...choices] } value={employee} onChange={setEmployee} />
            <Field name="search" label="Search" placeholder="Employee name or ID" value={filters.search} onChange={value => setFilters(old => ({ ...old, search: value }))} />
            <button onClick={() => { setEmployee(''); setFilters({ date: '', from: '', to: '', search: '' }); }}>Clear filters</button>
        </div>
        <Result request={request}>{({ data, summary }) => <>
            <Cards entries={attendanceStatuses.map(([key, label]) => [label, summary[key]])} />
            <Table rows={data} columns={[
                ['Employee', 'full_name'], ['Employee ID', 'employee_code'], ['Date', row => displayDate(row.attendance_date)],
                ['Check-in', 'check_in_time'], ['Check-out', 'check_out_time'], ['Status', row => <Status value={row.status} />],
                ['Actions', row => <div className="row-actions"><button onClick={() => setDetails(recordKey(row))}>View</button>
                    <button onClick={() => setEditing(row)}>Edit</button></div>]
            ]} />
        </>}</Result></div>
        {details && <RecordDetails uid={details} onClose={() => setDetails(null)} />}
        {editing && <EditForm title="Edit attendance" fields={fields.slice(1)} initial={editing}
            onClose={() => setEditing(null)} onSubmit={async values => {
                await api.put('/attendance/' + recordKey(editing), clean(values));
                setEditing(null);
                notify('Attendance updated.');
                request.reload();
            }} />}
        {creating && <EditForm title="Mark attendance" fields={fields}
            initial={{ employee_id: employee, attendance_date: filters.date || today(), status: 'present' }}
            validate={values => values.check_out_time && values.check_in_time && values.check_out_time < values.check_in_time
                ? 'Check-out must be at or after check-in.' : undefined}
            onClose={() => setCreating(false)} onSubmit={async values => {
                const { employee_id, ...rest } = clean(values);
                await api.post('/attendance', { ...rest, ...staffParams(employee_id) });
                setCreating(false);
                notify('Attendance recorded.');
                request.reload();
            }} />}
    </Page>;
}

function StaffActivity({ work, leave }) {
    const worked = work.present + work.half_day * 0.5;
    const approved = leave.filter(row => row.status === 'approved').reduce((days, row) => days + row.days_in_range, 0);
    const max = Math.max(worked, approved, 1);
    return <section className="chart activity-chart">
        <h2>Staff activity</h2>
        <ul>{[['Recorded working days', worked], ['Approved leave days', approved]].map(([label, value]) =>
            <li key={label}><span>{label}</span><div className="track" aria-hidden="true">
                <div style={{ width: (value / max * 100) + '%' }} /></div><strong>{value}</strong></li>)}</ul>
        <p>Working days use attendance records. Half days count as 0.5.</p>
    </section>;
}

export function Leaves() {
    const { role } = useOutletContext();
    const selfService = role === 'employee';
    const [employee, setEmployee] = useHistoryEmployee();
    const [filters, setFilters] = useState({ status: '', from: '', to: '' });
    const [creating, setCreating] = useState(false);
    const [decision, setDecision] = useState(null);
    const [editing, setEditing] = useState(null);
    const employees = useEmployeeChoices(!selfService);
    const staff = useStaffChoices(employees, role);
    const staffFilter = staffParams(employee);
    const request = useResource('/leaves', activeParams({ ...filters, ...staffFilter }));
    const statsParams = activeParams({ from: filters.from, to: filters.to, ...staffFilter });
    const attendance = useResource(role === 'admin' && employee ? '/attendance' : null, statsParams);
    const leaveStats = useResource(role === 'admin' && employee ? '/leaves' : null, statsParams);
    const notify = useNotice();
    const { choices } = staff;
    const fields = [
        { name: 'employee_id', label: 'Staff member', choices: [['', 'Choose a staff member'], ...choices], rules: required },
        { name: 'leave_type', label: 'Leave type', choices: options(['casual', 'sick', 'earned']) },
        { name: 'start_date', label: 'Start date', type: 'date', rules: required },
        { name: 'end_date', label: 'End date', type: 'date', rules: required },
        { name: 'reason', label: 'Reason', type: 'textarea', rules: required }
    ];
    if (role === 'hr') fields[0].choices = [['self', 'Myself (HR)'], ...choices];

    return <Page title={selfService ? 'My leave' : 'Leave requests'} description={selfService ? 'Submit a request and track its decision.' : 'Submit leave on behalf of staff and review decisions.'}
        action={<button className="primary" disabled={role === 'admin' && !choices.length} onClick={() => setCreating(true)}>New leave request</button>}>
        {role === 'admin' && <EmployeePickerStatus request={staff.request} />}
        <div className="panel"><div className="filters">
            {!selfService && <Field name="employee_id" label="Staff member" choices={ [['', 'All staff'], ...choices] } value={employee} onChange={setEmployee} />}
            <Field name="status" label="Status" choices={ [['', 'All statuses'], ...leaveStatuses] } value={filters.status} onChange={value => setFilters(old => ({ ...old, status: value }))} />
            <DateFilters filters={filters} setFilters={setFilters} />
        </div>
        {role === 'admin' && employee && <Result request={attendance}>{work =>
            <Result request={leaveStats}>{leave => <StaffActivity work={work.summary} leave={leave.data} />}</Result>
        }</Result>}
        <Result request={request}>{({ data, summary }) => <>
            <Cards entries={leaveStatuses.map(([key, label]) => [label, summary[key]])} />
            <Table rows={data} columns={[
                ['Staff member', 'full_name'], ['Role', row => <Status value={row.staff_role} />], ['Type', row => <Status value={row.leave_type} />],
                ['Start', row => displayDate(row.start_date)], ['End', row => displayDate(row.end_date)],
                ['Days', 'leave_days'], ['Reason', 'reason'], ['Status', row => <Status value={row.status} />],
                ['Admin remarks', 'admin_remarks'],
                ['Actions', row => !selfService && row.status === 'pending' && (role === 'admin' || row.staff_role === 'employee') ? <div className="row-actions">
                    <button onClick={() => setEditing(row)}>Edit</button>
                    <button onClick={() => setDecision({ row, status: 'approved' })}>Approve</button>
                    <button onClick={() => setDecision({ row, status: 'rejected' })}>Reject</button>
                </div> : '—']
            ]} />
        </>}</Result></div>
        {creating && <EditForm title="New leave request" fields={selfService ? fields.slice(1) : fields} initial={{ employee_id: employee || (role === 'hr' ? 'self' : ''), leave_type: 'casual' }}
            validate={values => values.start_date > values.end_date ? 'End date must be on or after start date.'
                : !values.reason?.trim() ? 'Enter a reason for the request.' : undefined}
            onClose={() => setCreating(false)} onSubmit={async values => {
                const { employee_id, ...rest } = clean(values);
                await api.post('/leaves', { ...rest, ...staffParams(employee_id === 'self' ? '' : employee_id) });
                setCreating(false);
                notify('Leave request submitted.');
                request.reload();
                leaveStats.reload();
            }} />}
        {editing && <EditForm title="Edit leave request" fields={fields.slice(1)} initial={editing}
            validate={values => values.start_date > values.end_date ? 'End date must be on or after start date.' : undefined}
            onClose={() => setEditing(null)} onSubmit={async values => {
                await api.put('/leaves/' + recordKey(editing), clean(values));
                setEditing(null);
                notify('Leave request updated.');
                request.reload();
                leaveStats.reload();
            }} />}
        {decision && <EditForm title={decision.status === 'approved' ? 'Approve leave' : 'Reject leave'}
            fields={[{ name: 'admin_remarks', label: 'Admin remarks', type: 'textarea' }]} initial={{}}
            onClose={() => setDecision(null)} onSubmit={async values => {
                await api.put('/leaves/' + recordKey(decision.row) + '/status', { ...clean(values), status: decision.status });
                notify('Leave request ' + decision.status + '.');
                setDecision(null);
                request.reload();
                leaveStats.reload();
            }} />}
    </Page>;
}
