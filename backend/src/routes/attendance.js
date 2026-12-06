const { Router } = require('express');
const pool = require('../db');
const recordId = require('../record-id');
const { staffIds } = require('./staff');
const { badRequest, text, choice, date, dateRange, attendanceStatuses } = require('./input');

const router = Router();
const records = "SELECT a.*, COALESCE(e.full_name, h.full_name) AS full_name, e.employee_code, " +
    "e.uid AS employee_uid, h.uid AS hr_uid, CASE WHEN a.hr_id IS NULL THEN 'employee' ELSE 'hr' END AS staff_role " +
    'FROM public.attendance a LEFT JOIN public.employees e ON e.id = a.employee_id ' +
    'LEFT JOIN public.users h ON h.id = a.hr_id';
const department = req => req.user.role === 'hr' ? req.user.department_id : null;

function time(value, field) {
    if (value == null) return null;
    if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)) {
        badRequest(field + ' must use 24-hour HH:MM or HH:MM:SS.');
    }
    return value.length === 5 ? value + ':00' : value;
}

function attendanceValues(body) {
    const checkIn = time(body.check_in_time, 'check_in_time');
    const checkOut = time(body.check_out_time, 'check_out_time');
    if (checkIn && checkOut && checkOut < checkIn) badRequest('Check-out must be at or after check-in.');
    return [date(body.attendance_date, 'attendance_date'), checkIn, checkOut,
        choice(body.status, attendanceStatuses, 'status'), text(body.remarks, 'remarks', true)];
}

router.post('/', async (req, res) => {
    const body = req.body ?? {};
    const [employee, hr] = await staffIds(body);
    if (employee === null && hr === null) badRequest('Choose a staff member.');
    const { rows: [record] } = await pool.query(
        'INSERT INTO public.attendance (employee_id, hr_id, attendance_date, check_in_time, check_out_time, status, remarks) ' +
        'SELECT $1, $2, $3, $4, $5, $6, $7 WHERE $8::integer IS NULL OR EXISTS (' +
        'SELECT 1 FROM public.employees WHERE id = $1 AND department_id = $8) ' +
        'ON CONFLICT DO NOTHING RETURNING *', [employee, hr, ...attendanceValues(body), department(req)]
    );
    if (!record) {
        if (department(req) !== null) {
            const { rowCount } = await pool.query(
                'SELECT 1 FROM public.employees WHERE id = $1 AND department_id = $2', [employee, department(req)]
            );
            if (!rowCount) return res.status(404).json({ message: 'Staff member unavailable.' });
        }
        return res.status(409).json({ message: 'Attendance already exists for this staff member on that date.' });
    }
    res.status(201).json(record);
});

router.get('/', async (req, res) => {
    const { search, date: day } = req.query;
    const [from, to] = dateRange(req.query);
    const [employee, hr] = await staffIds(req.query);
    const { rows } = await pool.query(
        records + ' WHERE ($1::date IS NULL OR a.attendance_date = $1) ' +
        'AND ($2::date IS NULL OR a.attendance_date >= $2) AND ($3::date IS NULL OR a.attendance_date <= $3) ' +
        'AND ($4::integer IS NULL OR a.employee_id = $4) AND ($5::integer IS NULL OR a.hr_id = $5) ' +
        'AND ($6::text IS NULL OR strpos(lower(COALESCE(e.full_name, h.full_name)), lower($6)) > 0 ' +
        'OR strpos(lower(e.employee_code), lower($6)) > 0) AND ($7::integer IS NULL OR e.department_id = $7) ' +
        'ORDER BY a.attendance_date DESC, a.id DESC', [day === undefined ? null : date(day, 'date'), from, to, employee, hr,
            search === undefined || search === '' ? null : text(search, 'search'), department(req)]
    );
    const summary = Object.fromEntries(attendanceStatuses.map(status => [status, 0]));
    for (const record of rows) summary[record.status] += 1;
    res.json({ data: rows, summary });
});

router.get('/:id', async (req, res) => {
    const { rows: [record] } = await pool.query(records +
        ' WHERE a.id = $1 AND ($2::integer IS NULL OR e.department_id = $2)',
        [await recordId('attendance', req.params.id), department(req)]);
    if (!record) return res.status(404).json({ message: 'Attendance record not found.' });
    res.json(record);
});

router.put('/:id', async (req, res) => {
    const { rows: [record] } = await pool.query(
        'UPDATE public.attendance a SET attendance_date=$1, check_in_time=$2, check_out_time=$3, status=$4, remarks=$5, updated_at=now() ' +
        'WHERE a.id=$6 AND ($7::integer IS NULL OR EXISTS (SELECT 1 FROM public.employees e ' +
        'WHERE e.id=a.employee_id AND e.department_id=$7)) RETURNING *',
        [...attendanceValues(req.body ?? {}), await recordId('attendance', req.params.id), department(req)]
    );
    if (!record) return res.status(404).json({ message: 'Attendance record not found.' });
    res.json(record);
});

module.exports = router;