const { Router } = require('express');
const pool = require('../db');
const recordId = require('../record-id');
const { badRequest, text, choice, date, dateRange, attendanceStatuses } = require('./input');

const router = Router();
const records = 'SELECT a.*, e.full_name, e.employee_code, e.uid AS employee_uid FROM public.attendance a ' +
    'JOIN public.employees e ON e.id = a.employee_id';

function time(value, field) {
    if (value == null) return null;
    if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)) {
        badRequest(field + ' must use 24-hour HH:MM or HH:MM:SS.');
    }
    return value;
}

router.post('/', async (req, res) => {
    const body = req.body ?? {};
    try {
        const { rows: [record] } = await pool.query(
            'INSERT INTO public.attendance (employee_id, attendance_date, check_in_time, check_out_time, status, remarks) ' +
            'VALUES ($1, $2, $3, $4, $5, $6) RETURNING *', [
                await recordId('employee', body.employee_id, 'employee_id'), date(body.attendance_date, 'attendance_date'),
                time(body.check_in_time, 'check_in_time'), time(body.check_out_time, 'check_out_time'),
                choice(body.status, attendanceStatuses, 'status'), text(body.remarks, 'remarks', true)
            ]
        );
        res.status(201).json(record);
    } catch (error) {
        if (error.code !== '23505') throw error;
        res.status(409).json({ message: 'Attendance already exists for this employee on that date.' });
    }
});

router.get('/', async (req, res) => {
    const { search, employee_id, date: day } = req.query;
    const [from, to] = dateRange(req.query);
    const { rows } = await pool.query(
        records + ' WHERE ($1::date IS NULL OR a.attendance_date = $1) ' +
        'AND ($2::date IS NULL OR a.attendance_date >= $2) AND ($3::date IS NULL OR a.attendance_date <= $3) ' +
        'AND ($4::integer IS NULL OR a.employee_id = $4) ' +
        'AND ($5::text IS NULL OR strpos(lower(e.full_name), lower($5)) > 0 OR strpos(lower(e.employee_code), lower($5)) > 0) ' +
        'ORDER BY a.attendance_date DESC, a.id DESC', [
            day === undefined ? null : date(day, 'date'), from, to,
            employee_id === undefined ? null : await recordId('employee', employee_id, 'employee_id'),
            search === undefined || search === '' ? null : text(search, 'search')
        ]
    );
    const summary = Object.fromEntries(attendanceStatuses.map(status => [status, 0]));
    for (const record of rows) summary[record.status] += 1;
    res.json({ data: rows, summary });
});

router.get('/:id', async (req, res) => {
    const { rows: [record] } = await pool.query(records + ' WHERE a.id = $1', [await recordId('attendance', req.params.id)]);
    if (!record) return res.status(404).json({ message: 'Attendance record not found.' });
    res.json(record);
});

module.exports = router;
