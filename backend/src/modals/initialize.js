const fs = require('node:fs/promises');
const path = require('node:path');
const { Client } = require('pg');

const tables = ['departments', 'users', 'employees', 'attendance', 'leave_requests', 'account_roles', 'staff_workflows', 'profile_avatars', 'generated_password_vault'];
const client = new Client(
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
        ? { connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL }
        : undefined
);

async function initialize() {
    await client.connect();
    await client.query('BEGIN');
    try {
        for (const table of tables) {
            const sql = await fs.readFile(path.join(__dirname, table + '.sql'), 'utf8');
            await client.query(sql);
        }
        await client.query('COMMIT');
        console.log('Initialized the HR schema.');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    }
}

initialize()
    .catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    })
    .finally(() => client.end());