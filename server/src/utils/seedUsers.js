import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import User from '../models/User.js';

const seedAccounts = [
  {
    name: 'Snack Exchange Admin',
    email: process.env.SEED_ADMIN_EMAIL || 'admin@snackexchange.local',
    phone: '+91 90000 00001',
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin@1234',
    role: 'admin',
  },
  {
    name: 'Shop Owner',
    email: process.env.SEED_OWNER_EMAIL || env.primaryOwnerEmail || 'cloudnotify.apps@gmail.com',
    phone: '+91 90000 00002',
    password: process.env.SEED_OWNER_PASSWORD || 'Owner@1234',
    role: 'owner',
    isPrimaryOwner: true,
    ownerInviteAccepted: true,
  },
  {
    name: 'Demo Customer',
    email: process.env.SEED_CUSTOMER_EMAIL || 'customer@snackexchange.local',
    phone: '+91 90000 00003',
    password: process.env.SEED_CUSTOMER_PASSWORD || 'Customer@1234',
    role: 'customer',
  },
];

const runSeed = async () => {
  if (env.nodeEnv === 'production') {
    console.error('[SEED] Refusing to run default user seeder in production.');
    process.exit(1);
  }

  const connected = await connectDB();
  if (!connected) {
    console.error('[SEED] Cannot seed users without a valid MONGO_URI connection.');
    process.exit(1);
  }

  try {
    for (const account of seedAccounts) {
      const existing = await User.findOne({ email: account.email });
      if (existing) {
        console.log(`[SEED] Skipped existing ${account.role}: ${account.email}`);
        continue;
      }

      await User.create({
        ...account,
        status: 'active',
      });
      console.log(`[SEED] Created ${account.role}: ${account.email}`);
    }
  } finally {
    await mongoose.disconnect();
  }
};

runSeed()
  .then(() => {
    console.log('[SEED] Done.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('[SEED] Failed:', err.message);
    process.exit(1);
  });
