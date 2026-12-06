const pool = require('../db');

function readDepartment(body, defaultStatus) {
    const { name, description = null, status = defaultStatus } = body ?? {};

    if (
        typeof name !== 'string' ||
        name.trim() === '' ||
        (description !== null && typeof description !== 'string') ||
        !['active', 'inactive'].includes(status)
    ) {
        return null;
    }

    return { name: name.trim(), description, status };
}

async function list(req, res) {
    if (req.query.catalog === 'true') {
        const { rows } = await pool.query('SELECT id, uid, name FROM public.departments ORDER BY name, id');
        return res.json(rows);
    }
    const search = req.query.search ?? '';

    if (typeof search !== 'string') {
        return res.status(400).json({ message: 'Search must be a string.' });
    }

    const { rows } = await pool.query(`
        SELECT d.*, COUNT(e.id)::int AS employee_count,
               (SELECT count(*)::int FROM public.users u WHERE u.role = 'hr' AND u.department_id = d.id) AS hr_count
        FROM public.departments AS d
        LEFT JOIN public.employees AS e ON e.department_id = d.id
        WHERE strpos(lower(d.name), lower($1)) > 0 AND ($2::integer IS NULL OR d.id = $2)
        GROUP BY d.id
        ORDER BY d.name, d.id
    `, [search.trim(), req.user.role === 'hr' ? req.user.department_id : null]);

    res.json(rows);
}

async function create(req, res, next) {
    const department = readDepartment(req.body, 'active');

    if (!department) {
        return res.status(400).json({ message: 'Invalid department data.' });
    }

    try {
        const { rows } = await pool.query(`
            INSERT INTO public.departments (name, description, status)
            VALUES ($1, $2, $3)
            RETURNING *
        `, [department.name, department.description, department.status]);

        res.status(201).json(rows[0]);
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({ message: 'Department name already exists.' });
        }

        next(error);
    }
}

async function update(req, res, next) {
    const department = readDepartment(req.body);

    if (!department) {
        return res.status(400).json({ message: 'A valid name and status are required.' });
    }

    try {
        const { rows } = await pool.query(`
            UPDATE public.departments
            SET name = $1, description = $2, status = $3, updated_at = now()
            WHERE id = $4
            RETURNING *
        `, [department.name, department.description, department.status, req.departmentId]);

        if (rows.length === 0) {
            return res.status(404).json({ message: 'Department not found.' });
        }

        res.json(rows[0]);
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({ message: 'Department name already exists.' });
        }

        next(error);
    }
}

async function remove(req, res, next) {
    try {
        const { rowCount } = await pool.query(`
            DELETE FROM public.departments
            WHERE id = $1
        `, [req.departmentId]);

        if (rowCount === 0) {
            return res.status(404).json({ message: 'Department not found.' });
        }

        res.status(204).end();
    } catch (error) {
        if (['23503', '23001'].includes(error.code)) {
            return res.status(409).json({
                message: error.constraint === 'users_department_id_fkey'
                    ? 'Move HR accounts to another department before deleting this one.'
                    : 'Move employees to another department before deleting this one.'
            });
        }

        next(error);
    }
}

module.exports = { list, create, update, remove };