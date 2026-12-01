import app from '../server/src/app.js';
import { connectDB } from '../server/src/config/db.js';

/**
 * Vercel Serverless handler exposing the Express API for /api and /api/* routes.
 */
export default async function handler(req, res) {
  // Prevent express.json() from hanging if Vercel runtime pre-parsed the body stream
  if (req.body !== undefined && req._body === undefined) {
    req._body = true;
  }

  if (req.url && !req.url.startsWith('/api') && !req.url.startsWith('/uploads')) {
    req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
  }

  await connectDB();
  return app(req, res);
}
