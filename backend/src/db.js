const { Pool, types } = require('pg');

types.setTypeParser(types.builtins.DATE, value => value);
const pool = new Pool();

module.exports = pool;
