import ShopSetting from '../models/ShopSetting.js';
import { withDbRetry } from '../config/db.js';
import { emitShopSettingsUpdated } from '../sockets/socket.js';

export const DEFAULT_TV_SYNC_INTERVAL_SEC = 30;
export const MIN_TV_SYNC_INTERVAL_SEC = 5;
export const MAX_TV_SYNC_INTERVAL_SEC = 3600;

export const normalizeSyncIntervalSec = (value) => {
  const num = Math.round(Number(value));
  if (!Number.isFinite(num) || num <= 0) {
    return DEFAULT_TV_SYNC_INTERVAL_SEC;
  }
  return Math.min(MAX_TV_SYNC_INTERVAL_SEC, Math.max(MIN_TV_SYNC_INTERVAL_SEC, num));
};

const emitSettingsPayload = (settings) => {
  emitShopSettingsUpdated({
    allowCounterProductManipulation: Boolean(settings.allowCounterProductManipulation),
    tvSyncIntervalSec: normalizeSyncIntervalSec(settings.tvSyncIntervalSec),
    updatedAt: settings.updatedAt || new Date().toISOString(),
  });
};

/**
 * Retrieve the singleton ShopSetting document (creating defaults if absent).
 */
export const getShopSettings = async () => {
  return withDbRetry(() =>
    ShopSetting.findOneAndUpdate(
      { key: 'global' },
      {
        $setOnInsert: {
          key: 'global',
          allowCounterProductManipulation: false,
          tvSyncIntervalSec: DEFAULT_TV_SYNC_INTERVAL_SEC,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    )
  );
};

/**
 * Update shop-wide permissions controlled by the Primary Shop Owner.
 */
export const updateShopSettings = async (
  { allowCounterProductManipulation, tvSyncIntervalSec },
  userId
) => {
  const setFields = {
    updatedBy: userId || null,
  };
  if (allowCounterProductManipulation !== undefined) {
    setFields.allowCounterProductManipulation = Boolean(allowCounterProductManipulation);
  }
  if (tvSyncIntervalSec !== undefined) {
    setFields.tvSyncIntervalSec = normalizeSyncIntervalSec(tvSyncIntervalSec);
  }

  const settings = await withDbRetry(() =>
    ShopSetting.findOneAndUpdate(
      { key: 'global' },
      {
        $set: setFields,
        $setOnInsert: { key: 'global' },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    )
  );

  emitSettingsPayload(settings);

  return settings;
};

/**
 * Update the TV display sync interval manually (Counter Person / Owner / Admin).
 */
export const updateTvSyncInterval = async ({ tvSyncIntervalSec }, userId) => {
  const normalized = normalizeSyncIntervalSec(tvSyncIntervalSec);
  const settings = await withDbRetry(() =>
    ShopSetting.findOneAndUpdate(
      { key: 'global' },
      {
        $set: {
          tvSyncIntervalSec: normalized,
          updatedBy: userId || null,
        },
        $setOnInsert: {
          key: 'global',
          allowCounterProductManipulation: false,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    )
  );

  emitSettingsPayload(settings);

  return settings;
};
