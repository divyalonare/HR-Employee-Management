const { Router } = require('express');
const pool = require('../db');
const { choice } = require('./input');

const router = Router();
const localTime = "(date_trunc('second', statement_timestamp() AT TIME ZONE 'Asia/Kolkata'))";

function identity(user) {
    return user.role === 'hr' ? ['hr_id', user.id] : ['employee_id', user.employee_id];
}

router.get('/', async (req, res) => {
    const [column, id] = identity(req.user);
    const { rows: [today] } = await pool.query(`
        SELECT ${localTime}::date::text AS date, row_to_json(a) AS attendance
        FROM (SELECT ${localTime}::date AS day) current_day
        LEFT JOIN public.attendance a ON a.${column} = $1 AND a.attendance_date = current_day.day
    `, [id]);
    res.set('Cache-Control', 'private, no-store').json(today);
});

router.post('/', async (req, res) => {
    const action = choice(req.body?.action, ['clock_in', 'clock_out'], 'action');
    const [column, id] = identity(req.user);

    if (action === 'clock_in') {
        const { rows: [attendance] } = await pool.query(`
            INSERT INTO public.attendance AS a (${column}, attendance_date, check_in_time, status)
            VALUES ($1, ${localTime}::date, ${localTime}::time(0), 'present')
            ON CONFLICT (${column}, attendance_date) DO UPDATE
            SET check_in_time = EXCLUDED.check_in_time, updated_at = now()
            WHERE a.check_in_time IS NULL AND a.check_out_time IS NULL AND a.status IN ('present', 'half_day')
            RETURNING *
        `, [id]);
        if (!attendance) return res.status(409).json({ message: 'Today’s record already has a clock-in or cannot be self-edited.' });
        return res.set('Cache-Control', 'private, no-store').json(attendance);
    }

    const { rows: [attendance] } = await pool.query(`
        UPDATE public.attendance SET check_out_time = ${localTime}::time(0), updated_at = now()
        WHERE ${column} = $1 AND attendance_date = ${localTime}::date
          AND status IN ('present', 'half_day') AND check_in_time <= ${localTime}::time(0)
          AND check_out_time IS NULL
        RETURNING *
    `, [id]);
    if (!attendance) return res.status(409).json({ message: 'Clock in first. Each shift can only be clocked out once.' });
    res.set('Cache-Control', 'private, no-store').json(attendance);
});

module.exports = router;