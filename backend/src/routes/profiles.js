const { Router } = require('express');
const pool = require('../db');
const { badRequest, text } = require('./input');

const router = Router();
const profile = (includeAvatar = false) => `
    SELECT ${includeAvatar ? 'u.avatar_data,' : ''} u.uid, u.role, u.email, COALESCE(e.full_name, u.full_name, 'Administrator') AS full_name,
           d.name AS department_name, e.uid AS employee_uid, e.designation, e.phone
    FROM public.users u LEFT JOIN public.employees e ON e.id = u.employee_id
    LEFT JOIN public.departments d ON d.id = COALESCE(e.department_id, u.department_id)
`;

router.get('/me', async (req, res) => {
    const { rows: [user] } = await pool.query(profile(true) + ' WHERE u.id = $1', [req.user.id]);
    res.set('Cache-Control', 'private, no-store').json(user);
});

router.put('/me', async (req, res) => {
    const name = text(req.body?.full_name, 'full_name');
    if (req.user.role === 'employee') {
        await pool.query('UPDATE public.employees SET full_name = $1, updated_at = now() WHERE id = $2', [name, req.user.employee_id]);
    } else {
        await pool.query('UPDATE public.users SET full_name = $1, updated_at = now() WHERE id = $2', [name, req.user.id]);
    }
    res.status(204).end();
});

router.put('/me/avatar', async (req, res) => {
    const avatar = req.body?.avatar_data;
    if (avatar !== null) {
        const jpeg = typeof avatar === 'string' && avatar.length <= 65536 &&
            /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(avatar);
        if (!jpeg) badRequest('Upload a JPEG profile photo within the size limit.');
        const bytes = Buffer.from(jpeg[1], 'base64');
        if (bytes.length < 5 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 ||
            bytes.at(-2) !== 255 || bytes.at(-1) !== 217 || bytes.toString('base64') !== jpeg[1]) {
            badRequest('The profile photo is not a valid JPEG.');
        }
    }

    await pool.query('UPDATE public.users SET avatar_data = $1, updated_at = now() WHERE id = $2',
        [avatar, req.user.id]);
    res.status(204).end();
});

router.get('/admins', async (req, res) => {
    const search = text(req.query.search || null, 'search', true);
    const { rows } = await pool.query(profile() + `
        WHERE u.role = 'admin' AND u.is_active
          AND ($1::text IS NULL OR strpos(lower(COALESCE(u.full_name, 'Administrator')), lower($1)) > 0
               OR strpos(lower(u.email), lower($1)) > 0)
        ORDER BY u.full_name, u.id
    `, [search]);
    res.json(rows);
});

module.exports = router;