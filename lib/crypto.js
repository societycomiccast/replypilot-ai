import { randomBytes, createHash, createCipheriv, createDecipheriv, scryptSync, timingSafeEqual } from 'node:crypto';

export const randomSecret = (bytes = 32) => randomBytes(bytes).toString('hex');
export const sha256 = (value) => createHash('sha256').update(String(value)).digest('hex');
export function constantTimeEqual(a, b) {
  const x = Buffer.from(sha256(a), 'hex'), y = Buffer.from(sha256(b), 'hex');
  return timingSafeEqual(x, y);
}
function getKey() {
  const hex = process.env.ENCRYPTION_KEY || '';
  if (!/^[a-fA-F0-9]{64}$/.test(hex)) throw new Error('ENCRYPTION_KEY must be exactly 64 hexadecimal characters.');
  return Buffer.from(hex, 'hex');
}
export function encrypt(plain) {
  if (typeof plain !== 'string' || !plain) throw new Error('Cannot encrypt empty credential.');
  const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return `v1.${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${ciphertext.toString('base64url')}`;
}
export function decrypt(value) {
  const parts = String(value || '').split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('Invalid encrypted credential format.');
  const decipher = createDecipheriv('aes-256-gcm', getKey(), Buffer.from(parts[1], 'base64url'));
  decipher.setAuthTag(Buffer.from(parts[2], 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(parts[3], 'base64url')), decipher.final()]).toString('utf8');
}
export function hashPassword(password, salt = randomSecret(16)) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 200) throw new Error('Password must have 12–200 characters.');
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`;
}
export function checkPassword(password, stored) {
  const [algo, salt, digest] = String(stored || '').split('$');
  if (algo !== 'scrypt' || !/^[0-9a-f]{32}$/.test(salt || '') || !/^[0-9a-f]{128}$/.test(digest || '')) return false;
  try { return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(digest, 'hex')); }
  catch { return false; }
}
export function redactEmail(email) { const [u,d] = String(email).split('@'); return `${u?.slice(0,2)}***@${d || '...'}`; }
