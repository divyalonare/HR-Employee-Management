const { Router } = require('express');
const pool = require('../db');
const { dateRange } = require('./input');

const router = Router();

router.get('/dashboard', async (req, res) => {
    const { rows: [dashboard] } = await pool.query(`
        SELECT
            (SELECT count(*)::int FROM public.employees) AS total_employees,
            (SELECT count(*)::int FROM public.departments) AS total_departments,
            (SELECT count(*)::int FROM public.attendance
             WHERE attendance_date = (now() AT TIME ZONE 'Asia/Kolkata')::date
               AND employee_id IS NOT NULL AND status = 'present') AS present_today,
            (SELECT count(*)::int FROM public.leave_requests WHERE status = 'pending') AS pending_leaves,
            COALESCE((SELECT jsonb_agg(to_jsonb(recent) ORDER BY recent.created_at DESC, recent.id DESC)
             FROM (SELECT id, uid, employee_code, full_name, created_at FROM public.employees
                   ORDER BY created_at DESC, id DESC LIMIT 5) recent), '[]'::jsonb) AS recent_employees
    `);
    res.json(dashboard);
});

router.get('/reports/summary', async (req, res) => {
    const range = dateRange(req.query);
    const [departments, employees, attendance, leaves, joining] = await Promise.all([
        pool.query(`
            SELECT d.id AS department_id, d.uid AS department_uid, d.name, count(e.id)::int AS employee_count
            FROM public.departments d LEFT JOIN public.employees e ON e.department_id = d.id
            GROUP BY d.id ORDER BY d.name, d.id
        `),
        pool.query(`
            SELECT count(*) FILTER (WHERE status = 'active')::int AS active,
                   count(*) FILTER (WHERE status = 'inactive')::int AS inactive FROM public.employees
        `),
        pool.query(`
            SELECT attendance_date, status, count(*)::int AS count FROM public.attendance
            WHERE ($1::date IS NULL OR attendance_date >= $1) AND ($2::date IS NULL OR attendance_date <= $2)
            GROUP BY attendance_date, status ORDER BY attendance_date DESC, status
        `, range),
        pool.query(`
            SELECT count(*) FILTER (WHERE status = 'pending')::int AS pending,
                   count(*) FILTER (WHERE status = 'approved')::int AS approved,
                   count(*) FILTER (WHERE status = 'rejected')::int AS rejected
            FROM public.leave_requests
            WHERE ($1::date IS NULL OR end_date >= $1) AND ($2::date IS NULL OR start_date <= $2)
        `, range),
        pool.query(`
            SELECT id, uid, employee_code, full_name, department_id, date_of_joining
            FROM public.employees
            WHERE ($1::date IS NULL OR date_of_joining >= $1) AND ($2::date IS NULL OR date_of_joining <= $2)
            ORDER BY date_of_joining DESC, id DESC
        `, range)
    ]);

    res.json({
        employees_by_department: departments.rows,
        employee_status: employees.rows[0],
        daily_attendance: attendance.rows,
        leave_status: leaves.rows[0],
        employee_joining_records: joining.rows
    });
});

function csvCell(value) {
    let cell = String(value ?? '');
    if (/^(?:\s*[=+\-@]|[\t\r\n])/.test(cell)) cell = "'" + cell;
    return '"' + cell.replaceAll('"', '""') + '"';
}

router.get('/reports/employees.csv', async (req, res) => {
    const { rows, fields } = await pool.query(`
        SELECT e.employee_code, e.full_name, e.email, e.phone, e.gender,
               to_char(e.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
               to_char(e.date_of_joining, 'YYYY-MM-DD') AS date_of_joining,
               d.name AS department, e.designation, e.salary, e.status, e.address
        FROM public.employees e JOIN public.departments d ON d.id = e.department_id
        WHERE ($1::date IS NULL OR e.date_of_joining >= $1)
          AND ($2::date IS NULL OR e.date_of_joining <= $2)
        ORDER BY e.employee_code
    `, dateRange(req.query));
    const columns = fields.map(field => field.name);
    const csv = [columns.join(','), ...rows.map(row => columns.map(column => csvCell(row[column])).join(','))]
        .join('\r\n') + '\r\n';
    res.attachment('employees.csv').send(csv);
});

module.exports = router;
