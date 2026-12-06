const pool = require('./db');
const { integer } = require('./routes/input');

const tables = {
    department: 'departments',
    employee: 'employees',
    attendance: 'attendance',
    leave: 'leave_requests'
};

module.exports = async function recordId(resource, value, field = 'id') {
    if (typeof value !== 'string' || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value)) {
        return integer(value, field);
    }

    const { rows: [record] } = await pool.query(
        'SELECT id FROM public.' + tables[resource] + ' WHERE uid = $1', [value]
    );
    if (!record) throw Object.assign(new Error('Record not found for ' + field + '.'), { status: 404 });
    return record.id;
};