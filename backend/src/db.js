const { Pool, types } = require('pg');

types.setTypeParser(types.builtins.DATE, value => value);
const pool = new Pool(
    process.env.DATABASE_URL
        ? { connectionString: process.env.DATABASE_URL }
        : undefined
);

module.exports = pool;
