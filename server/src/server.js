import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { startPricingJob } from './jobs/pricing.job.js';
import { initSocketServer } from './sockets/socket.js';

const startServer = async () => {
  await connectDB();

  const server = http.createServer(app);
  initSocketServer(server);

  server.listen(env.port, () => {
    console.log(`[SERVER] Snack Exchange API running on http://localhost:${env.port} (${env.nodeEnv})`);
    startPricingJob();
  });
};

startServer();
