const { Router } = require('express');
const pool = require('../db');
const authorize = require('../middleware/authorize');
const recordId = require('../record-id');
const { generateCredentials, sendSavedPassword } = require('../credentials');
const { badRequest, text } = require('./input');

const router = Router();
const admin = authorize('admin');

async function readAccount(body = {}) {
    const name = text(body.full_name, 'full_name');
    const email = text(body.email, 'email').toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) badRequest('Invalid email.');
    if (body.is_active !== undefined && typeof body.is_active !== 'boolean') badRequest('is_active must be a boolean.');
    return [name, email, await recordId('department', body.department_id, 'department_id'), body.is_active ?? true];
}

router.get('/', async (req, res) => {
    const { rows } = await pool.query(
        'SELECT u.uid, u.full_name, u.email, u.is_active, ($1::boolean AND u.generated_password_vault IS NOT NULL) AS has_saved_password, d.uid AS department_uid, d.name AS department_name ' +
        'FROM public.users u JOIN public.departments d ON d.id = u.department_id ' +
        'WHERE u.role = \'hr\' AND ($1::boolean OR u.is_active) ORDER BY d.name, u.full_name, u.id',
        [req.user.role === 'admin']
    );
    res.json(rows);
});

async function createHr(client, body) {
    const fields = await readAccount(body);
    const { password, hash, vault } = await generateCredentials();
    const { rows: [account] } = await client.query(
        'INSERT INTO public.users (full_name, email, department_id, is_active, password_hash, generated_password_vault, role) ' +
        'VALUES ($1, $2, $3, $4, $5, $6, \'hr\') RETURNING uid, email', [...fields, hash, vault]
    );
    return { ...account, generated_password: password };
}

router.post('/', async (req, res) => {
    if (req.user.role === 'admin') {
        return res.set('Cache-Control', 'no-store').status(201).json(await createHr(pool, req.body));
    }
    const [full_name, email, department_id, is_active] = await readAccount(req.body);
    const { rows: [request] } = await pool.query(
        'INSERT INTO public.account_requests (requested_by, target_role, department_id, payload) ' +
        'VALUES ($1, \'hr\', $2, $3) RETURNING uid, status',
        [req.user.id, department_id, { full_name, email, department_id, is_active }]
    );
    res.status(202).json(request);
});

router.put('/:id', admin, async (req, res) => {
    const { rows: [account] } = await pool.query(
        'UPDATE public.users SET full_name = $1, email = $2, department_id = $3, is_active = $4, ' +
        'credential_version = credential_version + CASE WHEN is_active AND NOT $4 THEN 1 ELSE 0 END, ' +
        'updated_at = now() WHERE uid = $5::uuid AND role = \'hr\' RETURNING uid, email',
        [...await readAccount(req.body), req.params.id]
    );
    if (!account) return res.status(404).json({ message: 'HR account not found.' });
    res.json(account);
});

router.get('/:id/password', admin, async (req, res) => {
    const { rows: [account] } = await pool.query(
        'SELECT email, password_hash, generated_password_vault FROM public.users WHERE uid = $1::uuid AND role = \'hr\'',
        [req.params.id]
    );
    sendSavedPassword(res, account);
});

router.post('/:id/password', admin, async (req, res) => {
    const { password, hash, vault } = await generateCredentials();
    const { rows: [account] } = await pool.query(
        'UPDATE public.users SET password_hash = $1, generated_password_vault = $3, credential_version = credential_version + 1, updated_at = now() ' +
        'WHERE uid = $2::uuid AND role = \'hr\' RETURNING uid, email', [hash, req.params.id, vault]
    );
    if (!account) return res.status(404).json({ message: 'HR account not found.' });
    res.set('Cache-Control', 'no-store').json({ ...account, generated_password: password });
});

router.delete('/:id', admin, async (req, res) => {
    const { rowCount } = await pool.query('DELETE FROM public.users WHERE uid = $1::uuid AND role = \'hr\'', [req.params.id]);
    if (!rowCount) return res.status(404).json({ message: 'HR account not found.' });
    res.status(204).end();
});

module.exports = router;
module.exports.createHr = createHr;