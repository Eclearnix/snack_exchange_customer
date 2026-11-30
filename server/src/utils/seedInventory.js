import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Product from '../models/Product.js';
import Inventory from '../models/Inventory.js';

const DEFAULT_INITIAL_STOCK = 50;
const DEFAULT_LOW_THRESHOLD = 10;

const seedInventory = async () => {
  const connected = await connectDB();
  if (!connected) {
    console.error('[SEED] Cannot seed inventory without a valid MONGO_URI connection.');
    process.exit(1);
  }

  try {
    const products = await Product.find({});
    if (products.length === 0) {
      console.warn('[SEED] No products found. Run "npm run seed:products" first.');
      return;
    }

    for (const product of products) {
      const existing = await Inventory.findOne({ productId: product._id });
      if (existing) {
        console.log(`[SEED] Skipped existing inventory for: ${product.name} (available: ${existing.availableStock})`);
        continue;
      }

      await Inventory.create({
        productId: product._id,
        totalStock: DEFAULT_INITIAL_STOCK,
        availableStock: DEFAULT_INITIAL_STOCK,
        reservedStock: 0,
        soldStock: 0,
        damagedStock: 0,
        expiredStock: 0,
        lowStockThreshold: DEFAULT_LOW_THRESHOLD,
        history: [
          {
            type: 'INITIAL_STOCK',
            quantityChange: DEFAULT_INITIAL_STOCK,
            previousAvailable: 0,
            newAvailable: DEFAULT_INITIAL_STOCK,
            reason: 'Initial opening stock for beverage market',
          },
        ],
      });
      console.log(`[SEED] Initialized inventory for ${product.name}: ${DEFAULT_INITIAL_STOCK} bottles`);
    }
  } finally {
    await mongoose.disconnect();
  }
};

seedInventory()
  .then(() => {
    console.log('[SEED] Inventory seeding complete.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('[SEED] Inventory seeding failed:', err.message);
    process.exit(1);
  });
