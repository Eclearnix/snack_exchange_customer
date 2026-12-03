import { Router } from 'express';
import { z } from 'zod';
import {
  authenticate,
  authorizeRoles,
  requirePrimaryOwner,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { getShopSettings, updateShopSettings } from '../services/shopSetting.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

const router = Router();

const updateSettingsSchema = z.object({
  allowCounterProductManipulation: z.boolean({
    required_error: 'allowCounterProductManipulation boolean is required',
  }),
});

router.use(authenticate);

router.get('/', async (_req, res, next) => {
  try {
    const settings = await getShopSettings();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Shop settings retrieved successfully',
      data: { settings },
    });
  } catch (error) {
    return next(error);
  }
});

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
