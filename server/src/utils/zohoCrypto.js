import crypto from 'node:crypto';
import { env } from '../config/env.js';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const KEY_SALT = 'snack-exchange-zoho-token-key-v1';

const deriveEncryptionKey = (secretOverride = '') => {
  const rawSecret =
    String(secretOverride || env.zohoTokenEncryptionKey || env.jwtSecret || '').trim();
  if (!rawSecret) {
    throw new Error(
      'Missing ZOHO_TOKEN_ENCRYPTION_KEY or JWT_SECRET for encrypting Zoho OAuth tokens.'
    );
  }
  return crypto.createHash('sha256').update(`${KEY_SALT}:${rawSecret}`).digest();
};

/**
 * Encrypt a sensitive Zoho OAuth token string for storage at rest in MongoDB.
 */
export const encryptZohoToken = (plainText, secretOverride = '') => {
  const value = String(plainText || '');
  if (!value) return '';

  const key = deriveEncryptionKey(secretOverride);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
};

/**
 * Decrypt an AES-256-GCM stored Zoho OAuth token string.
 */
export const decryptZohoToken = (cipherPayload, secretOverride = '') => {
  const raw = String(cipherPayload || '').trim();
  if (!raw) return '';

  const parts = raw.split(':');
  if (parts.length !== 3) {
    throw new Error('Stored Zoho token payload is malformed.');
  }

  const [ivHex, tagHex, cipherHex] = parts;
  const key = deriveEncryptionKey(secretOverride);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
};
