import React, { useState } from 'react';
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { api, messageFor } from './api';
import { CredentialsDialog } from './accounts';
import {
    activeParams, clean, ConfirmDelete, displayDate, EditForm, Field, human, options,
    Page, recordKey, Result, Status, Table, useNotice, useResource
} from './ui';

const statuses = options(['active', 'inactive']);
const required = { required: true };
const departmentFields = [
    { name: 'name', label: 'Department name', rules: required },
    { name: 'status', label: 'Status', choices: statuses },
    { name: 'description', label: 'Description', type: 'textarea' }
];

function RowActions({ row, label, onEdit, onDelete }) {
    return <div className="row-actions">
        <button aria-label={'Edit ' + label} onClick={() => onEdit(row)}>Edit</button>
        {onDelete && <button aria-label={'Delete ' + label} onClick={() => onDelete(row)}>Delete</button>}
    </div>;
}

export function Departments() {
    const { role } = useOutletContext();
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const departments = useResource('/departments', { search });
    const notify = useNotice();

    async function save(values) {
        const payload = clean(values);
        if (editing.id) await api.put('/departments/' + recordKey(editing), payload);
        else await api.post('/departments', payload);
        notify(editing.id ? 'Department updated.' : 'Department added.');
        setEditing(null);
        departments.reload();
    }

    return <Page title="Departments" description="Manage teams and see employee counts."
        action={role === 'admin' && <button className="primary" onClick={() => setEditing({ status: 'active' })}>Add department</button>}>
        <div className="panel">
            <div className="filters"><Field name="search" label="Search by name" placeholder="e.g. Engineering" value={search} onChange={setSearch} /></div>
            <Result request={departments}>{rows => <Table rows={rows} columns={[
                ['Department', 'name'], ['Description', 'description'], ['Employees', row => <Link to={'/employees?department=' + recordKey(row)}>{row.employee_count}</Link>],
                ['HR accounts', row => <Link to={'/hr?department=' + recordKey(row)}>{row.hr_count}</Link>],
                ['Status', row => <Status value={row.status} />], ['Created', row => displayDate(row.created_at)],
                ...(role === 'admin' ? [['Actions', row => <RowActions row={row} label={row.name} onEdit={setEditing} onDelete={setDeleting} />]] : [])
            ]} />}</Result>
        </div>
        {editing && <EditForm title={editing.id ? 'Edit department' : 'Add department'} fields={departmentFields}
            initial={Object.fromEntries(departmentFields.map(({ name }) => [name, editing[name]]))}
            validate={values => !values.name?.trim() && 'Enter a department name.'}
            onClose={() => setEditing(null)} onSubmit={save} />}
        {deleting && <ConfirmDelete label={deleting.name} onClose={() => setDeleting(null)} onDelete={async () => {
            await api.delete('/departments/' + recordKey(deleting));
            setDeleting(null);
            notify('Department deleted.');
            departments.reload();
        }} />}
    </Page>;
}

function employeeFields(departments) {
    return [
        { name: 'employee_code', label: 'Employee ID', rules: required },
        { name: 'full_name', label: 'Full name', rules: required },
        { name: 'email', label: 'Email', type: 'email', rules: required },
        { name: 'phone', label: 'Phone', type: 'tel' },
        { name: 'gender', label: 'Gender' },
        { name: 'date_of_birth', label: 'Date of birth', type: 'date' },
        { name: 'date_of_joining', label: 'Date of joining', type: 'date', rules: required },
        { name: 'department_id', label: 'Department', choices: [['', 'Choose a department'], ...departments], rules: required },
        { name: 'designation', label: 'Designation', rules: required },
        { name: 'salary', label: 'Salary', type: 'number', rules: { ...required, min: 0, max: 9999999999.99, step: 0.01 } },
        { name: 'status', label: 'Status', choices: statuses },
        { name: 'address', label: 'Address', type: 'textarea' }
    ];
}

export function Employees() {
    const { role } = useOutletContext();
    const admin = role === 'admin';
    const [credentials, setCredentials] = useState(null);
    const [resetError, setResetError] = useState('');
    const [resetting, setResetting] = useState(false);
    const [query] = useSearchParams();
    const [filters, setFilters] = useState({ search: '', department_id: query.get('department') ?? '', designation: '', status: '', sort: 'full_name', order: 'asc', page: 1 });
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const departments = useResource('/departments');
    const employees = useResource('/employees', activeParams(filters));
    const notify = useNotice();
    const choices = (departments.data || []).map(row => [String(recordKey(row)), row.name]);
    const fields = employeeFields(choices);

    function filter(name, value) {
        setFilters(previous => ({ ...previous, [name]: value, ...(name === 'page' ? {} : { page: 1 }) }));
    }

    async function save(values) {
        if (editing.id) await api.put('/employees/' + recordKey(editing), clean(values));
        else {
            const { data } = await api.post('/employees', clean(values));
            if (data.generated_password) setCredentials(data);
        }
        notify(editing.id ? 'Employee updated.' : admin ? 'Employee added.' : 'Employee request submitted for approval.');
        setEditing(null);
        employees.reload();
    }

    return <Page title="Employees" description="Browse staff records and manage employee profiles."
        action={role !== 'hr' && <button className="primary" disabled={!choices.length} onClick={() => setEditing({ status: 'active' })}>{admin ? 'Add employee' : 'Request new employee'}</button>}>
        {resetError && <p className="error" role="alert">{resetError}</p>}
        {credentials && <CredentialsDialog account={credentials} onClose={() => setCredentials(null)} />}
        {departments.error && <p className="error" role="alert">{departments.error} <button onClick={departments.reload}>Retry</button></p>}
        {departments.data && !choices.length && <p className="callout">Create a <Link to="/departments">department</Link> before adding employees.</p>}
        <div className="panel">
            <div className="filters">
                <Field name="search" label="Search" placeholder="Name, email, or employee ID" value={filters.search} onChange={value => filter('search', value)} />
                <Field name="department_id" label="Department" choices={ [['', 'All departments'], ...choices] } value={filters.department_id} onChange={value => filter('department_id', value)} />
                <Field name="designation" label="Designation" value={filters.designation} onChange={value => filter('designation', value)} />
                <Field name="status" label="Status" choices={ [['', 'All statuses'], ...statuses] } value={filters.status} onChange={value => filter('status', value)} />
                <Field name="sort" label="Sort by" choices={ [['full_name', 'Name'], ['employee_code', 'Employee ID'], ['email', 'Email'], ['designation', 'Designation'], ['date_of_joining', 'Joining date'], ['created_at', 'Created date'], ['salary', 'Salary']] } value={filters.sort} onChange={value => filter('sort', value)} />
                <Field name="order" label="Order" choices={ [['asc', 'Ascending'], ['desc', 'Descending']] } value={filters.order} onChange={value => filter('order', value)} />
            </div>
            <Result request={employees}>{result => <>
                <Table rows={result.data} columns={[
                    ['Employee', row => <Link to={'/employees/' + recordKey(row)}>{row.full_name}</Link>],
                    ['Employee ID', 'employee_code'], ['Email', 'email'], ['Department', 'department_name'], ['Designation', 'designation'],
                    ['Status', row => <Status value={row.status} />],
                    ...(admin ? [['Sign-in', row => row.has_login ? 'Enabled' : 'Not set up']] : []),
                    ['Actions', row => <div className="row-actions"><RowActions row={row} label={row.full_name} onEdit={setEditing} onDelete={role !== 'hr' ? setDeleting : undefined} />
                        {admin && <button disabled={resetting} onClick={async () => {
                            if (!window.confirm('Generate a new password and revoke this employee’s existing sessions?')) return;
                            setResetting(true);
                            setResetError('');
                            try {
                                const { data } = await api.post('/employees/' + recordKey(row) + '/password');
                                if (data.generated_password) setCredentials(data);
                            } catch (error) { setResetError(await messageFor(error)); }
                            finally { setResetting(false); }
                        }}>Generate password</button>}</div>]
                ]} />
                <div className="pagination"><span>{result.total} {result.total === 1 ? 'employee' : 'employees'} · Page {filters.page} of {Math.max(result.totalPages, 1)}</span>
                    <button disabled={filters.page === 1} onClick={() => filter('page', filters.page - 1)}>Previous</button>
                    <button disabled={filters.page >= result.totalPages} onClick={() => filter('page', filters.page + 1)}>Next</button></div>
            </>}</Result>
        </div>
        {editing && <EditForm title={editing.id ? 'Edit employee' : 'Add employee'} fields={fields}
            initial={{ ...Object.fromEntries(fields.map(({ name }) => [name, editing[name]])), department_id: editing.department_uid ?? editing.department_id }}
            validate={values => {
                if (!values.full_name?.trim() || !values.employee_code?.trim() || !values.designation?.trim()) return 'Enter the name, employee ID, and designation.';
                if (values.date_of_birth && values.date_of_birth > values.date_of_joining) return 'Birth date must be on or before joining date.';
            }}
            onClose={() => setEditing(null)} onSubmit={save} />}
        {deleting && <ConfirmDelete label={deleting.full_name} onClose={() => setDeleting(null)} onDelete={async () => {
            await api.delete('/employees/' + recordKey(deleting));
            setDeleting(null);
            notify('Employee deleted.');
            if (employees.data?.data.length === 1 && filters.page > 1) filter('page', filters.page - 1);
            else employees.reload();
        }} />}
    </Page>;
}

export function EmployeeProfile() {
    const { role } = useOutletContext();
    const { id } = useParams();
    const profile = useResource('/employees/' + encodeURIComponent(id));
    const labels = {
        employee_code: 'Employee ID', full_name: 'Full name', email: 'Email', phone: 'Phone',
        gender: 'Gender', date_of_birth: 'Birth date', date_of_joining: 'Joining date', department_name: 'Department',
        designation: 'Designation', salary: 'Salary', status: 'Status', address: 'Address'
    };
    return <Result request={profile}>{employee => <Page title={employee.full_name} description={employee.employee_code + ' · ' + employee.designation}
        action={<Link className="button" to="/employees">All employees</Link>}>
        <div className="panel profile"><h2>Employee details</h2><dl>{Object.entries(labels).map(([key, label]) =>
            <div key={key}><dt>{label}</dt><dd>{key === 'status' ? human(employee[key]) : key.startsWith('date_') ? displayDate(employee[key]) : employee[key] ?? '—'}</dd></div>)}</dl></div>
        <div className="profile-links">
            {role !== 'employee' && <Link className="button" to={'/attendance?employee_id=' + recordKey(employee)}>Attendance history</Link>}
            {role !== 'employee' && <Link className="button" to={'/leaves?employee_id=' + recordKey(employee)}>Leave history</Link>}
        </div>
    </Page>}</Result>;
}
