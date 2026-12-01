import app from '../server/src/app.js';
import { connectDB } from '../server/src/config/db.js';

/**
 * Vercel Serverless handler exposing the Express API for /api/* routes.
 */
export default async function handler(req, res) {
  await connectDB();
  return app(req, res);
}
