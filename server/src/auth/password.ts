import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEY_LEN = 64;

/**
 * Hash a password with scrypt and a random per-password salt.
 * Stored format is "salt:derivedKey", both hex.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, KEY_LEN)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

/** Verify a password against a stored "salt:derivedKey" string in constant time. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const derived = (await scryptAsync(password, salt, KEY_LEN)) as Buffer;
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}
