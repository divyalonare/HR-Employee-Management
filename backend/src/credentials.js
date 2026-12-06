const { randomBytes } = require('node:crypto');
const bcrypt = require('bcrypt');

async function generateCredentials() {
    const password = randomBytes(18).toString('base64url');
    return { password, hash: await bcrypt.hash(password, 12) };
}

module.exports = { generateCredentials };