const { Router } = require('express');
const pool = require('../db');
const authorize = require('../middleware/authorize');
const admin = authorize('admin');
const { generateCredentials, sendSavedPassword } = require('../credentials');
const recordId = require('../record-id');
const { badRequest, text, integer, choice, date, employeeStatuses } = require('./input');

const router = Router();
const fields = [
    'employee_code', 'full_name', 'email', 'phone', 'gender', 'date_of_birth',
    'date_of_joining', 'department_id', 'designation', 'salary', 'status', 'address'
];
const sortable = ['id', 'employee_code', 'full_name', 'email', 'designation', 'date_of_joining', 'created_at', 'salary'];

const directoryFields = 'e.id, e.uid, e.employee_code, e.full_name, e.email, e.gender, ' +
    'e.date_of_joining, e.department_id, e.designation, e.status, e.created_at, e.updated_at';
const departmentFields = ', d.name AS department_name, d.uid AS department_uid';
const signInFields = ', EXISTS (SELECT 1 FROM public.users u WHERE u.employee_id = e.id) AS has_login' +
    ', EXISTS (SELECT 1 FROM public.users u WHERE u.employee_id = e.id AND u.generated_password_vault IS NOT NULL) AS has_saved_password';
const directorySort = sortable.filter(field => field !== 'salary');

async function employeeValues(body = {}) {
    const email = text(body.email, 'email').toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) badRequest('Invalid email.');
    const birthDate = body.date_of_birth == null ? null : date(body.date_of_birth, 'date_of_birth');
    const joiningDate = date(body.date_of_joining, 'date_of_joining');
    if (birthDate && birthDate > joiningDate) badRequest('Birth date must be on or before joining date.');

    const salary = body.salary;
    if (!['number', 'string'].includes(typeof salary) || !/^\d{1,10}(?:\.\d{1,2})?$/.test(String(salary))) {
        badRequest('Salary must be a non-negative decimal with up to two fractional digits.');
    }

    return [
        text(body.employee_code, 'employee_code'), text(body.full_name, 'full_name'), email,
        text(body.phone, 'phone', true), text(body.gender, 'gender', true), birthDate,
        joiningDate, await recordId('department', body.department_id, 'department_id'), text(body.designation, 'designation'),
        salary, choice(body.status ?? 'active', employeeStatuses, 'status'), text(body.address, 'address', true)
    ];
}

router.get('/', async (req, res) => {
    const { search, department_id, designation, status, sort = 'full_name', order = 'asc' } = req.query;
    const page = integer(req.query.page ?? '1', 'page');
    const limit = integer(req.query.limit ?? '20', 'limit', 100);
    const isEmployee = req.user.role === 'employee';
    const sortColumn = choice(sort, isEmployee ? directorySort : sortable, 'sort');
    const sortOrder = choice(order, ['asc', 'desc'], 'order');
    const values = [
        search === undefined || search === '' ? null : text(search, 'search'),
        department_id === undefined ? null : await recordId('department', department_id, 'department_id'),
        designation === undefined ? null : text(designation, 'designation'),
        status === undefined ? null : choice(status, employeeStatuses, 'status'),
        req.user.role === 'hr' ? req.user.department_id : null
    ];
    const from = 'FROM public.employees e JOIN public.departments d ON d.id = e.department_id ' +
        'WHERE ($1::text IS NULL OR strpos(lower(e.full_name), lower($1)) > 0 ' +
        'OR strpos(lower(e.email), lower($1)) > 0 OR strpos(lower(e.employee_code), lower($1)) > 0) ' +
        'AND ($2::integer IS NULL OR e.department_id = $2) ' +
        'AND ($3::text IS NULL OR lower(e.designation) = lower($3)) ' +
        'AND ($4::text IS NULL OR e.status = $4) AND ($5::integer IS NULL OR e.department_id = $5)';
    const ordering = 'e.' + sortColumn + ' ' + sortOrder + ', e.id';
    const { rows: [result] } = await pool.query(
        'SELECT (SELECT count(*)::int ' + from + ') AS total, ' +
        'COALESCE((SELECT jsonb_agg(to_jsonb(p)) FROM (' +
        'SELECT ' + (isEmployee ? directoryFields : 'e.*' + signInFields) + departmentFields + ' ' + from +
        ' ORDER BY ' + ordering + ' LIMIT $6 OFFSET $7) p), \'[]\'::jsonb) AS data',
        [...values, limit, (page - 1) * limit]
    );
    res.set('Cache-Control', 'private, no-store').json({ ...result, page, limit, totalPages: Math.ceil(result.total / limit) });
});

router.get('/:id', async (req, res) => {
    const id = await recordId('employee', req.params.id);
    const canViewPrivate = req.user.role !== 'employee' || id === req.user.employee_id;
    const fields = canViewPrivate ? 'e.*' : directoryFields;
    const accountFields = req.user.role === 'employee' ? '' : signInFields;
    const { rows: [employee] } = await pool.query(
        'SELECT ' + fields + departmentFields + accountFields + ' FROM public.employees e ' +
        'JOIN public.departments d ON d.id = e.department_id WHERE e.id = $1 AND ($2::integer IS NULL OR e.department_id = $2)',
        [id, req.user.role === 'hr' ? req.user.department_id : null]
    );
    if (!employee) return res.status(404).json({ message: 'Employee not found.' });
    res.set('Cache-Control', 'private, no-store').json(employee);
});

async function createEmployee(client, body) {
    const placeholders = fields.map((_, index) => '$' + (index + 1));
    const values = await employeeValues(body);
    const { password, hash, vault } = await generateCredentials();
    const { rows: [employee] } = await client.query(
        'WITH employee AS (INSERT INTO public.employees (' + fields.join(', ') + ') VALUES (' +
        placeholders.join(', ') + ') RETURNING *), account AS (' +
        'INSERT INTO public.users (email, password_hash, generated_password_vault, role, employee_id) ' +
        'SELECT email, $13, $14, \'employee\', id FROM employee RETURNING employee_id) ' +
        'SELECT employee.* FROM employee JOIN account ON account.employee_id = employee.id', [...values, hash, vault]
    );
    return { ...employee, generated_password: password };
}

router.post('/', async (req, res) => {
    if (req.user.role === 'admin') {
        return res.set('Cache-Control', 'no-store').status(201).json(await createEmployee(pool, req.body));
    }
    if (req.user.role === 'hr') return res.status(403).json({ message: 'Only admins can create employee accounts directly.' });
    const values = await employeeValues(req.body);
    const payload = Object.fromEntries(fields.map((field, i) => [field, values[i]]));
    const { rows: [request] } = await pool.query(
        'INSERT INTO public.account_requests (requested_by, target_role, department_id, payload) ' +
        'VALUES ($1, \'employee\', $2, $3) RETURNING uid, status', [req.user.id, payload.department_id, payload]
    );
    res.status(202).json(request);
});

router.put('/:id', authorize('admin', 'hr'), async (req, res) => {
    const assignments = fields.map((field, index) => field + ' = $' + (index + 1));
    const { rows: [employee] } = await pool.query(
        'WITH employee AS (UPDATE public.employees SET ' + assignments.join(', ') +
        ', updated_at = now() WHERE id = $13 AND ($15::integer IS NULL OR (department_id = $15 AND $8 = $15)) RETURNING *), account AS (' +
        'UPDATE public.users u SET email = CASE WHEN $14::boolean THEN e.email ELSE u.email END, ' +
        'credential_version = u.credential_version + CASE WHEN e.status = \'inactive\' THEN 1 ELSE 0 END, ' +
        'updated_at = now() FROM employee e WHERE u.employee_id = e.id ' +
        'AND (e.status = \'inactive\' OR ($14::boolean AND u.email IS DISTINCT FROM e.email))) ' +
        'SELECT * FROM employee',
        [...await employeeValues(req.body), await recordId('employee', req.params.id), req.user.role === 'admin',
            req.user.role === 'hr' ? req.user.department_id : null]
    );
    if (!employee) return res.status(404).json({ message: 'Employee not found.' });
    res.json(employee);
});

router.get('/:id/password', admin, async (req, res) => {
    const id = await recordId('employee', req.params.id);
    const { rows: [account] } = await pool.query(
        'SELECT email, password_hash, generated_password_vault FROM public.users WHERE employee_id = $1', [id]
    );
    sendSavedPassword(res, account);
});

router.post('/:id/password', admin, async (req, res) => {
    const id = await recordId('employee', req.params.id);
    const { password, hash, vault } = await generateCredentials();
    const { rows: [account] } = await pool.query(
        'INSERT INTO public.users (email, password_hash, generated_password_vault, role, employee_id) ' +
        'SELECT email, $1, $3, \'employee\', id FROM public.employees WHERE id = $2 ' +
        'ON CONFLICT (employee_id) DO UPDATE SET password_hash = EXCLUDED.password_hash, ' +
        'generated_password_vault = EXCLUDED.generated_password_vault, ' +
        'credential_version = users.credential_version + 1, updated_at = now() RETURNING email',
        [hash, id, vault]
    );
    if (!account) return res.status(404).json({ message: 'Employee not found.' });
    res.set('Cache-Control', 'no-store').json({ ...account, generated_password: password });
});

router.delete('/:id', admin, async (req, res) => {
    try {
        const { rowCount } = await pool.query('DELETE FROM public.employees WHERE id = $1', [
            await recordId('employee', req.params.id)
        ]);
        if (!rowCount) return res.status(404).json({ message: 'Employee not found.' });
        res.status(204).end();
    } catch (error) {
        if (!['23503', '23001'].includes(error.code)) throw error;
        res.status(409).json({ message: 'Employee has attendance or leave history. Set the employee status to inactive.' });
    }
});

module.exports = router;
module.exports.createEmployee = createEmployee;
