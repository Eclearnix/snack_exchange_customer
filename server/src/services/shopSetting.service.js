import ShopSetting from '../models/ShopSetting.js';
import { emitShopSettingsUpdated } from '../sockets/socket.js';

/**
 * Retrieve the singleton ShopSetting document (creating defaults if absent).
 */
export const getShopSettings = async () => {
  return ShopSetting.findOneAndUpdate(
    { key: 'global' },
    {
      $setOnInsert: {
        key: 'global',
        allowCounterProductManipulation: false,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

/**
 * Update shop-wide permissions controlled by the Primary Shop Owner.
 */
export const updateShopSettings = async ({ allowCounterProductManipulation }, userId) => {
  const settings = await ShopSetting.findOneAndUpdate(
    { key: 'global' },
    {
      $set: {
        ...(allowCounterProductManipulation !== undefined
          ? { allowCounterProductManipulation: Boolean(allowCounterProductManipulation) }
          : {}),
        updatedBy: userId || null,
      },
      $setOnInsert: { key: 'global' },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  emitShopSettingsUpdated({
    allowCounterProductManipulation: Boolean(settings.allowCounterProductManipulation),
    updatedAt: settings.updatedAt || new Date().toISOString(),
  });

  return settings;
};
