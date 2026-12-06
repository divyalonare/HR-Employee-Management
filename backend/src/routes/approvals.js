const { Router } = require('express');
const pool = require('../db');
const { createEmployee } = require('./employees');
const { createHr } = require('./hr');
const { choice } = require('./input');

const router = Router();
const access = `(r.requested_by = $1 OR $2 = 'admin' OR
    ($2 = 'hr' AND r.target_role = 'employee' AND r.department_id = $3))`;

router.get('/', async (req, res) => {
    const { rows } = await pool.query(`
        SELECT r.uid, r.target_role, r.payload->>'full_name' AS full_name, r.payload->>'email' AS email,
               r.status, r.created_at, d.name AS department_name, r.requested_by = $1 AS own
        FROM public.account_requests r LEFT JOIN public.departments d ON d.id = r.department_id
        WHERE ${access} ORDER BY (r.status = 'pending') DESC, r.created_at DESC
    `, [req.user.id, req.user.role, req.user.department_id]);
    res.json(rows);
});

router.put('/:uid', async (req, res) => {
    const status = choice(req.body?.status, ['approved', 'rejected'], 'status');
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows: [request] } = await client.query(`
            SELECT r.* FROM public.account_requests r WHERE r.uid = $4 AND ${access}
            AND ($2 = 'admin' OR ($2 = 'hr' AND r.target_role = 'employee' AND r.department_id = $3))
            FOR UPDATE
        `, [req.user.id, req.user.role, req.user.department_id, req.params.uid]);
        if (!request || request.status !== 'pending') {
            await client.query('ROLLBACK');
            return res.status(request ? 409 : 404).json({ message: request ? 'Request already decided.' : 'Approval request unavailable.' });
        }
        let account;
        if (status === 'approved') {
            account = request.target_role === 'employee'
                ? await createEmployee(client, request.payload) : await createHr(client, request.payload);
        }
        await client.query('UPDATE public.account_requests SET status = $1, decided_by = $2, decided_at = now() WHERE uid = $3',
            [status, req.user.id, request.uid]);
        await client.query('COMMIT');
        res.set('Cache-Control', 'no-store').json({ status, account });
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally { client.release(); }
});

module.exports = router;