import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Product from '../models/Product.js';

export const INITIAL_PRODUCTS = [
  {
    name: 'Mango',
    description:
      'Chilled Alphonso mango beverage crafted from ripe seasonal pulp with vibrant tropical sweetness.',
    image: '/images/mango.svg',
    category: 'Tropical Juices',
    currentPrice: 25,
    minPrice: 25,
    maxPrice: 35,
    status: 'active',
  },
  {
    name: 'Orange',
    description:
      'Crisp Valencia orange refresher packed with natural citrus zest and bright vitamin C balance.',
    image: '/images/orange.svg',
    category: 'Citrus Juices',
    currentPrice: 25,
    minPrice: 25,
    maxPrice: 35,
    status: 'active',
  },
  {
    name: 'Grapes',
    description:
      'Rich black grape cooler pressed for smooth, naturally sweet berry depth and refreshing finish.',
    image: '/images/grapes.svg',
    category: 'Orchard Juices',
    currentPrice: 25,
    minPrice: 25,
    maxPrice: 35,
    status: 'active',
  },
  {
    name: 'Pineapple',
    description:
      'Zesty golden pineapple blend balancing tangy acidity with crisp chilled refreshment.',
    image: '/images/pineapple.svg',
    category: 'Tropical Juices',
    currentPrice: 25,
    minPrice: 25,
    maxPrice: 35,
    status: 'active',
  },
];

const seedProducts = async () => {
  const connected = await connectDB();
  if (!connected) {
    console.error('[SEED] Cannot seed products without a valid MONGO_URI connection.');
    process.exit(1);
  }

  try {
    for (const item of INITIAL_PRODUCTS) {
      const existing = await Product.findOne({ name: item.name });
      if (existing) {
        console.log(`[SEED] Skipped existing product: ${item.name}`);
        continue;
      }

      await Product.create(item);
      console.log(`[SEED] Created product: ${item.name} (₹${item.currentPrice})`);
    }
  } finally {
    await mongoose.disconnect();
  }
};

if (process.argv[1]?.endsWith('seedProducts.js')) {
  seedProducts()
    .then(() => {
      console.log('[SEED] Product seeding complete.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[SEED] Product seeding failed:', err.message);
      process.exit(1);
    });
}
