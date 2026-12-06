const { Router } = require('express');
const pool = require('../db');
const recordId = require('../record-id');
const { badRequest, text, choice, date, dateRange, leaveStatuses } = require('./input');

const router = Router();
const manage = require('../middleware/authorize')('admin', 'hr');

router.post('/', async (req, res) => {
    const body = req.body ?? {};
    const start = date(body.start_date, 'start_date');
    const end = date(body.end_date, 'end_date');
    if (start > end) badRequest('start_date must be on or before end_date.');

    try {
        const { rows: [record] } = await pool.query(
            'INSERT INTO public.leave_requests (employee_id, leave_type, start_date, end_date, reason) ' +
            'VALUES ($1, $2, $3, $4, $5) RETURNING *', [
                req.user.role === 'employee' ? req.user.employee_id : await recordId('employee', body.employee_id, 'employee_id'),
                choice(body.leave_type, ['casual', 'sick', 'earned'], 'leave_type'),
                start, end, text(body.reason, 'reason')
            ]
        );
        res.status(201).json(record);
    } catch (error) {
        if (error.code !== '23P01') throw error;
        res.status(409).json({ message: 'This employee already has a leave request for overlapping dates.' });
    }
});

router.get('/', async (req, res) => {
    const { employee_id, status } = req.query;
    const [from, to] = dateRange(req.query);
    const { rows } = await pool.query(
        'SELECT l.*, e.full_name, e.employee_code, e.uid AS employee_uid FROM public.leave_requests l ' +
        'JOIN public.employees e ON e.id = l.employee_id ' +
        'WHERE ($1::integer IS NULL OR l.employee_id = $1) AND ($2::text IS NULL OR l.status = $2) ' +
        'AND ($3::date IS NULL OR l.end_date >= $3) AND ($4::date IS NULL OR l.start_date <= $4) ' +
        'ORDER BY l.start_date DESC, l.id DESC', [
            req.user.role === 'employee' ? req.user.employee_id :
                (employee_id === undefined ? null : await recordId('employee', employee_id, 'employee_id')),
            status === undefined ? null : choice(status, leaveStatuses, 'status'), from, to
        ]
    );
    const summary = Object.fromEntries(leaveStatuses.map(value => [value, 0]));
    for (const record of rows) summary[record.status] += 1;
    res.json({ data: rows, summary });
});

router.put('/:id/status', manage, async (req, res) => {
    const id = await recordId('leave', req.params.id);
    const { status, admin_remarks } = req.body ?? {};
    const { rows: [record] } = await pool.query(
        'UPDATE public.leave_requests SET status = $1, admin_remarks = $2, updated_at = now() ' +
        'WHERE id = $3 AND status = \'pending\' RETURNING *', [
            choice(status, ['approved', 'rejected'], 'status'), text(admin_remarks, 'admin_remarks', true), id
        ]
    );
    if (record) return res.json(record);
    const { rowCount } = await pool.query('SELECT 1 FROM public.leave_requests WHERE id = $1', [id]);
    if (!rowCount) return res.status(404).json({ message: 'Leave request not found.' });
    res.status(409).json({ message: 'This leave request has already been decided.' });
});

module.exports = router;
