import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Product from '../models/Product.js';
import { ensurePriceConfigForProduct } from '../services/pricing.service.js';

const seedPricing = async () => {
  const connected = await connectDB();
  if (!connected) {
    console.error('[SEED] Cannot seed pricing without a valid MONGO_URI connection.');
    process.exit(1);
  }

  try {
    const products = await Product.find({});
    if (products.length === 0) {
      console.warn('[SEED] No products found. Run "npm run seed:products" first.');
      return;
    }

    for (const product of products) {
      await ensurePriceConfigForProduct(product);
      console.log(`[SEED] PriceConfig & initial history ready for: ${product.name} (₹${product.currentPrice})`);
    }
  } finally {
    await mongoose.disconnect();
  }
};

seedPricing()
  .then(() => {
    console.log('[SEED] Pricing seeding complete.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('[SEED] Pricing seeding failed:', err.message);
    process.exit(1);
  });
