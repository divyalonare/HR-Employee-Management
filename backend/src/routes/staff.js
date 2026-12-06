const pool = require('../db');
const recordId = require('../record-id');
const { badRequest, integer } = require('./input');

async function staffIds(input) {
    if (input.employee_id != null && input.hr_id != null) badRequest('Choose one staff member.');
    if (input.employee_id != null) return [await recordId('employee', input.employee_id, 'employee_id'), null];
    if (input.hr_id == null) return [null, null];
    const value = input.hr_id;
    const { rows: [hr] } = typeof value === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)
        ? await pool.query("SELECT id FROM public.users WHERE role = 'hr' AND uid = $1", [value])
        : await pool.query("SELECT id FROM public.users WHERE role = 'hr' AND id = $1", [integer(value, 'hr_id')]);
    if (!hr) throw Object.assign(new Error('HR account not found.'), { status: 404 });
    return [null, hr.id];
}

module.exports = { staffIds };