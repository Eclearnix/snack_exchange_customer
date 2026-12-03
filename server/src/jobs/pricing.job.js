import cron from 'node-cron';
import { connectDB, getDbStatus, isTransientTlsOrNetworkError } from '../config/db.js';
import { evaluateAllActiveProducts } from '../services/pricing.service.js';

let pricingCronTask = null;

/**
 * Start the scheduled demand & dynamic pricing evaluation job (every 1 minute).
 */
export const startPricingJob = () => {
  if (pricingCronTask) {
    return pricingCronTask;
  }

  pricingCronTask = cron.schedule('* * * * *', async () => {
    const dbStatus = getDbStatus();
    if (!dbStatus.connected) {
      return;
    }

    try {
      const results = await evaluateAllActiveProducts();
      const changedCount = results.filter((r) => r.changed).length;
      if (changedCount > 0) {
        console.log(`[CRON][PRICING] Adjusted prices for ${changedCount} product(s).`);
      }
    } catch (error) {
      if (isTransientTlsOrNetworkError(error)) {
        console.warn('[CRON][PRICING] Atlas connection interrupted; triggering reconnect...');
        connectDB({ force: true }).catch(() => {});
        return;
      }
      console.error('[CRON][PRICING] Evaluation failed:', error.message);
    }
  });

  console.log('[CRON] Dynamic pricing evaluation scheduler started (every 1m).');
  return pricingCronTask;
};

export const stopPricingJob = () => {
  if (pricingCronTask) {
    pricingCronTask.stop();
    pricingCronTask = null;
  }
};
