import app from '../server/src/app.js';
import { connectDB } from '../server/src/config/db.js';

/**
 * Reconstruct the original Express path from Vercel's /api rewrite query params.
 */
const restoreRewrittenUrl = (rawUrl = '/') => {
  const parsed = new URL(rawUrl, 'http://localhost');
  const vercelPath = parsed.searchParams.get('__vercel_path');
  const vercelUploads = parsed.searchParams.get('__vercel_uploads');

  if (vercelPath !== null) {
    parsed.searchParams.delete('__vercel_path');
    const qs = parsed.searchParams.toString();
    return `/api/${vercelPath.replace(/^\/+/, '')}${qs ? `?${qs}` : ''}`;
  }

  if (vercelUploads !== null) {
    parsed.searchParams.delete('__vercel_uploads');
    const qs = parsed.searchParams.toString();
    return `/uploads/${vercelUploads.replace(/^\/+/, '')}${qs ? `?${qs}` : ''}`;
  }

  if (!parsed.pathname.startsWith('/api') && !parsed.pathname.startsWith('/uploads')) {
    const qs = parsed.searchParams.toString();
    return `/api${parsed.pathname.startsWith('/') ? '' : '/'}${parsed.pathname}${qs ? `?${qs}` : ''}`;
  }

  return rawUrl;
};

/**
 * Vercel Serverless handler exposing the Express API for all /api/* and /uploads/* routes.
 */
export default async function handler(req, res) {
  // Prevent express.json() from stalling if Vercel runtime pre-parsed req.body
  if (req.body !== undefined && req._body === undefined) {
    req._body = true;
  }

  req.url = restoreRewrittenUrl(req.url);

  const needsDatabase =
    req.method !== 'OPTIONS' &&
    req.url.startsWith('/api') &&
    !req.url.startsWith('/api/health');

  if (needsDatabase) {
    await connectDB();
  }
  return app(req, res);
}
