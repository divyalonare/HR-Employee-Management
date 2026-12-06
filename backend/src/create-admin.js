const bcrypt = require('bcrypt');
const pool = require('./db');

async function main() {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;

    if (!email || !password || password.length < 12 ||
        Buffer.byteLength(password, 'utf8') > 72) {
        throw new Error('Provide an email and a password of at least 12 characters and at most 72 UTF-8 bytes.');
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const { rows } = await pool.query(`
        INSERT INTO public.users (email, password_hash)
        VALUES ($1, $2)
        RETURNING id, email
    `, [email, passwordHash]);

    console.log('Admin created', rows[0]);
}

main()
    .catch((error) => {
        console.error(error.code === '23505' ? 'Admin email already exists.' : error.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());