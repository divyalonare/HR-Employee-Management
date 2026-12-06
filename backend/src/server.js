const app = require('./app');

if (!process.env.JWT_SECRET) throw new Error('Set JWT_SECRET in backend/.env.');

const port = Number(process.env.PORT || 3000);
app.listen(port, '127.0.0.1', () => {
    console.log('API listening on http://127.0.0.1:' + port);
});
