const jwt = require('jsonwebtoken');
const pool = require('../db');

module.exports = async function authenticate(req, res, next) {
    const bearer = /^Bearer (\S+)$/i.exec(req.get('Authorization') ?? '');
    let id, version;
    try {
        if (bearer) {
            const claims = jwt.verify(bearer[1], process.env.JWT_SECRET, { algorithms: ['HS256'] });
            id = Number(claims.sub);
            version = claims.ver ?? 0;
        }
    } catch {
        return res.status(401).json({ message: 'Invalid or expired token.' });
    }
    if (!Number.isInteger(id) || id < 1 || id > 2147483647 || !Number.isInteger(version)) {
        return res.status(401).json({ message: 'A valid bearer token is required.' });
    }

    const { rows: [user] } = await pool.query(
        "SELECT u.id, u.email, u.role, u.employee_id, u.department_id FROM public.users u LEFT JOIN public.employees e ON e.id = u.employee_id " +
        "WHERE u.id = $1 AND u.credential_version = $2 AND u.is_active AND (e.id IS NULL OR e.status = 'active')",
        [id, version]
    );
    if (!user) return res.status(401).json({ message: 'Account is unavailable or the session was revoked.' });

    req.user = user;
    next();
};