const { randomBytes, createCipheriv, createDecipheriv } = require('node:crypto');
const bcrypt = require('bcrypt');

function vaultKey() {
    const key = process.env.PASSWORD_VAULT_KEY ?? '';
    if (!/^[0-9a-f]{64}$/i.test(key)) throw new Error('Configure PASSWORD_VAULT_KEY with 32 bytes in hex.');
    return Buffer.from(key, 'hex');
}

async function generateCredentials() {
    const password = randomBytes(18).toString('base64url');
    const hash = await bcrypt.hash(password, 12);
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', vaultKey(), nonce);
    cipher.setAAD(Buffer.from(hash));
    const ciphertext = Buffer.concat([cipher.update(password, 'utf8'), cipher.final()]);
    const vault = Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString('base64url');
    return { password, hash, vault };
}

function sendSavedPassword(res, account) {
    if (!account?.generated_password_vault) {
        return res.status(404).json({ message: 'No saved password. Generate a replacement first.' });
    }
    const blob = Buffer.from(account.generated_password_vault, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', vaultKey(), blob.subarray(0, 12));
    decipher.setAuthTag(blob.subarray(12, 28));
    decipher.setAAD(Buffer.from(account.password_hash));
    const password = Buffer.concat([decipher.update(blob.subarray(28)), decipher.final()]).toString('utf8');
    res.set('Cache-Control', 'private, no-store').json({ email: account.email, generated_password: password });
}

module.exports = { generateCredentials, sendSavedPassword };