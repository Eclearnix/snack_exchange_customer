import { Router } from 'express';
import { z } from 'zod';
import {
  authenticate,
  authorizeRoles,
  requirePrimaryOwner,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  formatSafeShopSettings,
  getShopSettings,
  MAX_SIREN_ALERT_DURATION_SEC,
  MAX_TV_SYNC_INTERVAL_SEC,
  MIN_SIREN_ALERT_DURATION_SEC,
  MIN_TV_SYNC_INTERVAL_SEC,
  normalizeAdvertisements,
  normalizePrinterTemplate,
  normalizeSirenAlertDurationSec,
  normalizeMenuCardDurationMin,
  normalizeSyncIntervalSec,
  updateAdvertisementsSettings,
  updateCounterAccessPin,
  updateMenuCardDuration,
  updatePrinterTemplateSettings,
  updateShopSettings,
  updateSirenAlertDuration,
  updateTvSyncInterval,
} from '../services/shopSetting.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

const router = Router();

const syncIntervalSchema = z.object({
  tvSyncIntervalSec: z.coerce
    .number({
      required_error: 'Sync time in seconds is required',
      invalid_type_error: 'Sync time must be a number',
    })
    .int('Sync time must be a whole number of seconds')
    .min(MIN_TV_SYNC_INTERVAL_SEC, `Sync time must be at least ${MIN_TV_SYNC_INTERVAL_SEC} seconds`)
    .max(MAX_TV_SYNC_INTERVAL_SEC, `Sync time cannot exceed ${MAX_TV_SYNC_INTERVAL_SEC} seconds`),
});

const sirenDurationSchema = z.object({
  sirenAlertDurationSec: z.coerce
    .number({
      required_error: 'Siren alert duration in seconds is required',
      invalid_type_error: 'Siren alert duration must be a number',
    })
    .int('Siren alert duration must be a whole number of seconds')
    .min(
      MIN_SIREN_ALERT_DURATION_SEC,
      `Siren alert duration must be at least ${MIN_SIREN_ALERT_DURATION_SEC} seconds`
    )
    .max(
      MAX_SIREN_ALERT_DURATION_SEC,
      `Siren alert duration cannot exceed ${MAX_SIREN_ALERT_DURATION_SEC} seconds`
    ),
});

const menuCardDurationSchema = z.object({
  menuCardDurationMin: z.coerce
    .number({ invalid_type_error: 'menuCardDurationMin must be a number' })
    .min(1, 'Minimum Menu Card timing is 1 minute')
    .max(120, 'Maximum Menu Card timing is 120 minutes'),
});

const updateSettingsSchema = z.object({
  allowCounterProductManipulation: z.boolean({
    required_error: 'allowCounterProductManipulation boolean is required',
  }),
  tvSyncIntervalSec: syncIntervalSchema.shape.tvSyncIntervalSec.optional(),
  sirenAlertDurationSec: sirenDurationSchema.shape.sirenAlertDurationSec.optional(),
  menuCardDurationMin: menuCardDurationSchema.shape.menuCardDurationMin.optional(),
});

const counterPinSchema = z.object({
  pin: z
    .string({ required_error: '6-digit Snack Exchange password is required' })
    .trim()
    .regex(/^\d{6}$/, 'Snack Exchange password must be exactly 6 digits'),
});

router.get('/public', async (_req, res, next) => {
  try {
    const settings = await getShopSettings();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Public shop settings retrieved successfully',
      data: {
        tvSyncIntervalSec: normalizeSyncIntervalSec(settings?.tvSyncIntervalSec),
        sirenAlertDurationSec: normalizeSirenAlertDurationSec(settings?.sirenAlertDurationSec),
        menuCardDurationMin: normalizeMenuCardDurationMin(settings?.menuCardDurationMin),
        advertisements: normalizeAdvertisements(settings?.advertisements),
        printerTemplate: normalizePrinterTemplate(settings?.printerTemplate),
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.use(authenticate);

router.get('/', async (_req, res, next) => {
  try {
    const settings = await getShopSettings();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Shop settings retrieved successfully',
      data: { settings: formatSafeShopSettings(settings) },
    });
  } catch (error) {
    return next(error);
  }
});

router.put(
  '/counter-pin',
  authorizeRoles('owner', 'admin'),
  requirePrimaryOwner,
  validateBody(counterPinSchema),
  async (req, res, next) => {
    try {
      const settings = await updateCounterAccessPin(req.body.pin, req.user._id);
      return sendSuccess(res, {
        statusCode: 200,
        message: '6-digit Snack Exchange counter password saved.',
        data: { settings },
      });
    } catch (error) {
      return next(error);
    }
  }
);

router.patch(
  '/sync-interval',
  authorizeRoles('customer', 'owner', 'admin'),
  validateBody(syncIntervalSchema),
  async (req, res, next) => {
    try {
      const settings = await updateTvSyncInterval(req.body, req.user._id);
      return sendSuccess(res, {
        statusCode: 200,
        message: `TV display sync time updated to ${settings.tvSyncIntervalSec} seconds.`,
        data: { settings },
      });
    } catch (error) {
      return next(error);
    }
  }
);

router.patch(
  '/siren-duration',
  authorizeRoles('customer', 'owner', 'admin'),
  validateBody(sirenDurationSchema),
  async (req, res, next) => {
    try {
      const settings = await updateSirenAlertDuration(req.body, req.user._id);
      return sendSuccess(res, {
        statusCode: 200,
        message: `Siren price-break display time updated to ${settings.sirenAlertDurationSec} seconds.`,
        data: { settings },
      });
    } catch (error) {
      return next(error);
    }
  }
);

router.patch(
  '/menu-card-timings',
  authorizeRoles('owner', 'admin'),
  requirePrimaryOwner,
  validateBody(menuCardDurationSchema),
  async (req, res, next) => {
    try {
      const settings = await updateMenuCardDuration(req.body, req.user._id);
      return sendSuccess(res, {
        statusCode: 200,
        message: `Menu Card session timing updated to ${settings.menuCardDurationMin} minute(s).`,
        data: { settings },
      });
    } catch (error) {
      return next(error);
    }
  }
);

router.put(
  '/printer-template',
  authorizeRoles('owner', 'admin'),
  requirePrimaryOwner,
  async (req, res, next) => {
    try {
      const settings = await updatePrinterTemplateSettings(req.body, req.user._id);
      return sendSuccess(res, {
        statusCode: 200,
        message: 'Printer template and device settings saved.',
        data: { settings },
      });
    } catch (error) {
      return next(error);
    }
  }
);

router.put(
  '/advertisements',
  authorizeRoles('owner', 'admin'),
  requirePrimaryOwner,
  async (req, res, next) => {
    try {
      const settings = await updateAdvertisementsSettings(req.body, req.user._id);
      return sendSuccess(res, {
        statusCode: 200,
        message: 'Menu Card advertisements saved successfully.',
        data: { settings },
      });
    } catch (error) {
      return next(error);
    }
  }
);

router.patch(
  '/',
  authorizeRoles('owner', 'admin'),
  requirePrimaryOwner,
  validateBody(updateSettingsSchema),
  async (req, res, next) => {
    try {
      const settings = await updateShopSettings(req.body, req.user._id);
      return sendSuccess(res, {
        statusCode: 200,
        message: settings.allowCounterProductManipulation
          ? 'Counter Person product manipulation enabled.'
          : 'Counter Person product manipulation disabled.',
        data: { settings },
      });
    } catch (error) {
      return next(error);
    }
  }
);

export default router;
