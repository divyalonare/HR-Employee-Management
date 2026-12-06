const express = require('express');
const authenticate = require('./middleware/authenticate');
const authorize = require('./middleware/authorize');

const app = express();
app.use(express.json());
app.use('/api/auth', require('./routes/auth'));
app.use('/api', authenticate);
app.use('/api/hr', authorize('admin', 'hr'), require('./routes/hr'));
app.use('/api/departments', require('./routes/departments'));
app.use('/api/profiles', require('./routes/profiles'));
app.use('/api/directory', require('./routes/directory'));
app.use('/api/approvals', require('./routes/approvals'));
app.use('/api/employees', require('./routes/employees'));
app.use('/api/attendance/me', authorize('hr', 'employee'), require('./routes/my-attendance'));
app.use('/api/attendance', authorize('admin', 'hr'), require('./routes/attendance'));
app.use('/api/leaves', require('./routes/leaves'));
app.use(['/api/dashboard', '/api/reports'], authorize('admin'));
app.use('/api', require('./routes/reports'));

app.use((req, res) => res.status(404).json({ message: 'Route not found.' }));
app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') {
        return res.status(400).json({ message: 'Invalid JSON body.' });
    }
    if (error.type === 'entity.too.large') {
        return res.status(413).json({ message: 'Request body is too large.' });
    }
    if (error.code === '23505' || error.code === '23P01' || error.code === '23503') {
        return res.status(409).json({ message: 'The request conflicts with existing records.' });
    }
    if (error.code === '23514' || error.code === '22021' || error.code === '22P02') {
        return res.status(400).json({ message: 'Invalid record data.' });
    }
    if (error.status === 400 || error.status === 404) return res.status(error.status).json({ message: error.message });
    console.error(error);
    res.status(500).json({ message: 'Internal server error.' });
});

module.exports = app;
