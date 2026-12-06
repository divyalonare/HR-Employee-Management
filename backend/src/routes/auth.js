const { Router } = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../db');

const router = Router();

router.post('/login', async (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' ||
        !password || Buffer.byteLength(password, 'utf8') > 72) {
        return res.status(400).json({ message: 'Email and password are required.' });
    }

    const { rows: [user] } = await pool.query(`
        SELECT u.id, u.uid, u.email, u.role, u.credential_version, u.password_hash
        FROM public.users u LEFT JOIN public.employees e ON e.id = u.employee_id
        WHERE lower(u.email) = lower($1) AND u.is_active AND (e.id IS NULL OR e.status = 'active')
    `, [email.trim()]);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({ message: 'Invalid credentials.' });
    }

    const token = jwt.sign({ ver: user.credential_version }, process.env.JWT_SECRET, {
        algorithm: 'HS256', subject: String(user.id), expiresIn: '1h'
    });
    res.set('Cache-Control', 'no-store').json({
        token, user: { id: user.id, uid: user.uid, email: user.email, role: user.role }
    });
});

module.exports = router;