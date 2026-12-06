const { Router } = require('express');
const pool = require('../db');
const recordId = require('../record-id');
const { staffIds } = require('./staff');
const { badRequest, text, choice, date, dateRange, leaveStatuses } = require('./input');
const manage = require('../middleware/authorize')('admin', 'hr');

const router = Router();
const hrScope = user => user.role === 'hr' ? user.department_id : null;

router.post('/', async (req, res) => {
    const body = req.body ?? {};
    const start = date(body.start_date, 'start_date');
    const end = date(body.end_date, 'end_date');
    if (start > end) badRequest('start_date must be on or before end_date.');
    const { user } = req;
    const [employee, hr] = user.role === 'employee' ? [user.employee_id, null]
        : user.role === 'hr' && body.employee_id == null ? [null, user.id] : await staffIds(body);
    if (employee === null && hr === null) badRequest('Choose a staff member.');

    try {
        const { rows: [record] } = await pool.query(`
            INSERT INTO public.leave_requests (employee_id, hr_id, leave_type, start_date, end_date, reason)
            SELECT $1, $2, $3, $4, $5, $6
            WHERE $7::integer IS NULL OR $2::integer = $8::integer
               OR EXISTS (SELECT 1 FROM public.employees WHERE id = $1 AND department_id = $7)
            RETURNING *
        `, [employee, hr, choice(body.leave_type, ['casual', 'sick', 'earned'], 'leave_type'),
            start, end, text(body.reason, 'reason'), hrScope(user), user.id]);
        if (!record) return res.status(404).json({ message: 'Staff member unavailable.' });
        res.status(201).json(record);
    } catch (error) {
        if (error.code !== '23P01') throw error;
        res.status(409).json({ message: 'This staff member already has overlapping leave.' });
    }
});

router.get('/', async (req, res) => {
    const { user } = req;
    const [employee, hr] = user.role === 'employee' ? [user.employee_id, null] : await staffIds(req.query);
    const [from, to] = dateRange(req.query);
    const status = req.query.status === undefined ? null : choice(req.query.status, leaveStatuses, 'status');
    const { rows } = await pool.query(`
        SELECT l.*, COALESCE(e.full_name, h.full_name) AS full_name, e.employee_code,
               e.uid AS employee_uid, h.uid AS hr_uid,
               CASE WHEN l.hr_id IS NULL THEN 'employee' ELSE 'hr' END AS staff_role,
               GREATEST(0, LEAST(l.end_date, COALESCE($4, l.end_date)) -
                 GREATEST(l.start_date, COALESCE($3, l.start_date)) + 1) AS days_in_range
        FROM public.leave_requests l LEFT JOIN public.employees e ON e.id = l.employee_id
          LEFT JOIN public.users h ON h.id = l.hr_id
        WHERE ($1::integer IS NULL OR l.employee_id = $1)
          AND ($2::integer IS NULL OR l.hr_id = $2)
          AND ($3::date IS NULL OR l.end_date >= $3) AND ($4::date IS NULL OR l.start_date <= $4)
          AND ($5::text IS NULL OR l.status = $5)
          AND ($6::integer IS NULL OR e.department_id = $6 OR l.hr_id = $7)
        ORDER BY l.start_date DESC, l.id DESC
    `, [employee, hr, from, to, status, hrScope(user), user.id]);
    const summary = Object.fromEntries(leaveStatuses.map(value => [value, 0]));
    for (const record of rows) summary[record.status] += 1;
    res.json({ data: rows, summary });
});

router.put('/:id', manage, async (req, res) => {
    const id = await recordId('leave', req.params.id);
    const body = req.body ?? {};
    const start = date(body.start_date, 'start_date');
    const end = date(body.end_date, 'end_date');
    if (start > end) badRequest('start_date must be on or before end_date.');

    const { rows: [record] } = await pool.query(`
        UPDATE public.leave_requests l SET leave_type = $1, start_date = $2, end_date = $3,
            reason = $4, updated_at = now()
        WHERE l.id = $5 AND l.status = 'pending' AND ($6::integer IS NULL OR EXISTS (
            SELECT 1 FROM public.employees e WHERE e.id = l.employee_id AND e.department_id = $6))
        RETURNING *
    `, [choice(body.leave_type, ['casual', 'sick', 'earned'], 'leave_type'), start, end,
        text(body.reason, 'reason'), id, hrScope(req.user)]);
    if (!record) return res.status(404).json({ message: 'Pending leave request not found.' });
    res.json(record);
});

router.put('/:id/status', manage, async (req, res) => {
    const id = await recordId('leave', req.params.id);
    const { status, admin_remarks } = req.body ?? {};
    const { rows: [record] } = await pool.query(`
        UPDATE public.leave_requests l SET status = $1, admin_remarks = $2, updated_at = now()
        WHERE l.id = $3 AND l.status = 'pending'
          AND ($4::integer IS NULL OR EXISTS (
              SELECT 1 FROM public.employees e WHERE e.id = l.employee_id AND e.department_id = $4))
        RETURNING *
    `, [choice(status, ['approved', 'rejected'], 'status'), text(admin_remarks, 'admin_remarks', true),
        id, hrScope(req.user)]);
    if (record) return res.json(record);
    const { rowCount } = await pool.query(`
        SELECT 1 FROM public.leave_requests l LEFT JOIN public.employees e ON e.id = l.employee_id
        WHERE l.id = $1 AND ($2::integer IS NULL OR e.department_id = $2)
    `, [id, hrScope(req.user)]);
    if (!rowCount) return res.status(404).json({ message: 'Leave request not found.' });
    res.status(409).json({ message: 'This leave request has already been decided.' });
});

module.exports = router;