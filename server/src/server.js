import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';

const startServer = async () => {
  await connectDB();

  const server = http.createServer(app);

  server.listen(env.port, () => {
    console.log(`[SERVER] Snack Exchange API running on http://localhost:${env.port} (${env.nodeEnv})`);
  });
};

startServer();
