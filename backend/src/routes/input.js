function badRequest(message) {
    throw Object.assign(new Error(message), { status: 400 });
}

function text(value, field, optional = false) {
    if (optional && (value === undefined || value === null)) return null;
    if (typeof value !== 'string' || !value.trim() || value.includes('\0')) {
        badRequest(field + ' must be a non-empty string.');
    }
    return value.trim();
}

function integer(value, field, max = 2147483647) {
    if (!['string', 'number'].includes(typeof value) || !/^[1-9]\d*$/.test(String(value)) || Number(value) > max) {
        badRequest(field + ' must be a positive integer (maximum ' + max + ').');
    }
    return Number(value);
}

function choice(value, choices, field) {
    if (!choices.includes(value)) badRequest(field + ' must be one of ' + choices.join(', ') + '.');
    return value;
}

function date(value, field) {
    if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) ||
        value.startsWith('0000') || !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().slice(0, 10) !== value) {
        badRequest(field + ' must be a valid YYYY-MM-DD date.');
    }
    return value;
}

function dateRange(query) {
    const from = query.from === undefined ? null : date(query.from, 'from');
    const to = query.to === undefined ? null : date(query.to, 'to');
    if (from && to && from > to) badRequest('from must be on or before to.');
    return [from, to];
}

const employeeStatuses = ['active', 'inactive'];
const attendanceStatuses = ['present', 'absent', 'half_day', 'leave'];
const leaveStatuses = ['pending', 'approved', 'rejected'];

module.exports = { badRequest, text, integer, choice, date, dateRange, employeeStatuses, attendanceStatuses, leaveStatuses };
