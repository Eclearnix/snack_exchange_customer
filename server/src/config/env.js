import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverEnvPath = path.resolve(__dirname, '../../.env');

dotenv.config({ path: serverEnvPath });

const parsePositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const parseOrigins = (raw) => {
  const list = (raw || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  for (const vercelHost of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (vercelHost) {
      const origin = `https://${vercelHost.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
      if (!list.includes(origin)) {
        list.push(origin);
      }
    }
  }

  return list.length > 0 ? list : ['http://localhost:5173'];
};

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtSecret = (process.env.JWT_SECRET || '').trim();

if (!jwtSecret && nodeEnv === 'production') {
  throw new Error('JWT_SECRET environment variable must be defined in production.');
}

const ownerPortalUrl = (process.env.OWNER_PORTAL_URL || 'http://localhost:5174').trim().replace(/\/+$/, '');
const clientUrls = parseOrigins(process.env.CLIENT_URL);
if (/^https?:\/\//i.test(ownerPortalUrl) && !clientUrls.includes(ownerPortalUrl)) {
  clientUrls.push(ownerPortalUrl);
}

export const env = {
  port: parsePositiveInt(process.env.PORT, 5000),
  nodeEnv,
  mongoUri: (process.env.MONGO_URI || '').trim(),
  clientUrl: clientUrls[0],
  clientUrls,
  rateLimitWindowMs: parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  rateLimitMax: parsePositiveInt(process.env.RATE_LIMIT_MAX, 100),
  jwtSecret,
  jwtExpiresIn: (process.env.JWT_EXPIRES_IN || '7d').trim(),
  googleClientId: (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim(),
  primaryOwnerEmail: (process.env.PRIMARY_OWNER_EMAIL || 'cloudnotify.apps@gmail.com')
    .trim()
    .toLowerCase(),
  ownerPortalUrl,
  gmailUser: (process.env.GMAIL_USER || process.env.SMTP_USER || '').trim(),
  gmailAppPassword: (process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS || '')
    .replace(/\s+/g, '')
    .trim(),
  smtpHost: (process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
  smtpPort: parsePositiveInt(process.env.SMTP_PORT, 465),
  zohoClientId: (process.env.ZOHO_CLIENT_ID || '').trim(),
  zohoClientSecret: (process.env.ZOHO_CLIENT_SECRET || '').trim(),
  zohoRedirectUri: (process.env.ZOHO_REDIRECT_URI || '').trim(),
  zohoAccountsUrl: (process.env.ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.in')
    .trim()
    .replace(/\/+$/, ''),
  zohoApiBaseUrl: (process.env.ZOHO_API_BASE_URL || '').trim().replace(/\/+$/, ''),
  zohoOrganizationId: (process.env.ZOHO_ORGANIZATION_ID || '').trim(),
  zohoScopes: (
    process.env.ZOHO_SCOPES || 'ZohoPOSAPI.FullAccess.all,ZohoPOS.organizations.READ'
  ).trim(),
  zohoTokenEncryptionKey: (process.env.ZOHO_TOKEN_ENCRYPTION_KEY || '').trim(),
};
