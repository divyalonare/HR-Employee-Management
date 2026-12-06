const { Router } = require('express');
const pool = require('../db');
const { choice, text } = require('./input');

const router = Router();
const directory = `
    SELECT e.uid, 'employee' AS role, e.full_name, e.email, e.employee_code,
        d.name AS department_name, e.designation, u.avatar_data
    FROM public.employees e JOIN public.departments d ON d.id = e.department_id
    LEFT JOIN public.users u ON u.employee_id = e.id
    WHERE ($1::integer IS NULL OR e.department_id = $1)
    UNION ALL
    SELECT u.uid, u.role, COALESCE(u.full_name, CASE WHEN u.role = 'admin' THEN 'Administrator' ELSE 'HR' END),
        u.email, NULL, d.name, NULL, u.avatar_data
    FROM public.users u LEFT JOIN public.departments d ON d.id = u.department_id
    WHERE u.role IN ('admin', 'hr') AND (u.is_active OR $2 = 'admin')
`;

function visibility(req) {
    return [req.user.role === 'hr' ? req.user.department_id : null, req.user.role];
}

router.get('/', async (req, res) => {
    const search = text(req.query.search, 'search');
    if (search.length < 2) return res.json([]);
    const { rows } = await pool.query(`
        SELECT uid, role, full_name, email, department_name, designation
        FROM (${directory}) people
        WHERE strpos(lower(full_name), lower($3)) > 0 OR strpos(lower(email), lower($3)) > 0
           OR strpos(lower(employee_code), lower($3)) > 0
        ORDER BY (lower(full_name) = lower($3)) DESC, full_name, uid LIMIT 20
    `, [...visibility(req), search]);
    res.json(rows);
});

router.get('/:role/:uid', async (req, res) => {
    const role = choice(req.params.role, ['admin', 'hr', 'employee'], 'role');
    const { rows: [person] } = await pool.query(
        'SELECT * FROM (' + directory + ') people WHERE role = $3 AND uid = $4::uuid',
        [...visibility(req), role, req.params.uid]
    );
    if (!person) return res.status(404).json({ message: 'Person not found.' });
    res.set('Cache-Control', 'private, no-store').json(person);
});

module.exports = router;