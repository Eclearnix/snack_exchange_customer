import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import MenuOrderRequest from '../models/MenuOrderRequest.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { emitMenuOrderCreated, emitMenuOrderDeleted, emitMenuOrderUpdated } from '../sockets/socket.js';
import {
  getVapidKeys,
  removePushSubscription,
  savePushSubscription,
  sendNewOrderPush,
} from '../services/webPush.service.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';

const router = Router();

const createMenuOrderSchema = z.object({
  customerName: z.string().trim().min(2, 'Please enter your name').max(80),
  customerPhone: z
    .string()
    .trim()
    .max(25)
    .optional()
    .default('')
    .refine((val) => !val || /^[0-9+\-\s()]{7,20}$/.test(val), {
      message: 'Please enter a valid phone number',
    }),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        quantity: z.coerce.number().int().min(1).max(100),
      })
    )
    .min(1, 'Please add at least one item to your order'),
});

const respondSchema = z.object({
  action: z.enum(['accept', 'reject']),
});

const generateRequestCode = () =>
  `MO-${Math.floor(1000 + Math.random() * 9000)}-${Date.now().toString().slice(-3)}`;

// Public: Customer scans Menu Card QR and submits an order request (no inventory mutation)
router.post('/', validateBody(createMenuOrderSchema), async (req, res, next) => {
  try {
    const { customerName, customerPhone, items } = req.body;
    const productIds = items.map((i) => i.productId);
    const products = await Product.find({
      _id: { $in: productIds },
      isActive: { $ne: false },
    }).lean();
    const productMap = new Map(products.map((p) => [String(p._id), p]));

    const resolvedItems = [];
    let totalAmount = 0;

    for (const reqItem of items) {
      const prod = productMap.get(String(reqItem.productId));
      if (!prod) {
        throw new ApiError(400, 'One or more selected products are no longer available.');
      }
      const unitPrice = Math.max(0, Number(prod.currentPrice || 0));
      const lineTotal = Math.round(unitPrice * reqItem.quantity * 100) / 100;
      totalAmount += lineTotal;
      resolvedItems.push({
        productId: prod._id,
        productName: prod.name,
        quantity: reqItem.quantity,
        unitPrice,
        lineTotal,
        category: prod.category || '',
        image: prod.image || '',
      });
    }

    const created = await MenuOrderRequest.create({
      requestCode: generateRequestCode(),
      customerName,
      customerPhone,
      items: resolvedItems,
      totalAmount: Math.round(totalAmount * 100) / 100,
      status: 'pending',
    });

    const plain = created.toJSON();
    emitMenuOrderCreated(plain);
    await sendNewOrderPush(plain);

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Order request sent to the counter!',
      data: { orderRequest: plain },
    });
  } catch (error) {
    return next(error);
  }
});

// Counter / Owner: Get VAPID public key for background Web Push notifications
router.get(
  '/push/vapid-public-key',
  authenticate,
  authorizeRoles('customer', 'owner', 'admin'),
  async (req, res, next) => {
    try {
      const { publicKey } = await getVapidKeys();
      return sendSuccess(res, {
        statusCode: 200,
        message: 'VAPID public key retrieved',
        data: { publicKey },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// Counter / Owner: Save browser PushSubscription for closed-app notifications
router.post(
  '/push/subscribe',
  authenticate,
  authorizeRoles('customer', 'owner', 'admin'),
  async (req, res, next) => {
    try {
      const saved = await savePushSubscription({
        userId: req.user?.userId,
        role: req.user?.role,
        subscription: req.body?.subscription,
        userAgent: req.headers['user-agent'] || '',
      });
      return sendSuccess(res, {
        statusCode: 200,
        message: 'Push subscription saved',
        data: { subscribed: Boolean(saved) },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// Counter / Owner: Remove browser PushSubscription
router.post(
  '/push/unsubscribe',
  authenticate,
  authorizeRoles('customer', 'owner', 'admin'),
  async (req, res, next) => {
    try {
      await removePushSubscription(req.body?.endpoint);
      return sendSuccess(res, {
        statusCode: 200,
        message: 'Push subscription removed',
        data: { unsubscribed: true },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// Public: Customer checks live status of their submitted order request
router.get('/:id/status', async (req, res, next) => {
  try {
    const order = await MenuOrderRequest.findById(req.params.id)
      .select('_id requestCode status customerName customerPhone items totalAmount billNumber respondedAt createdAt')
      .lean();
    if (!order) {
      throw new ApiError(404, 'Order request not found.');
    }
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Order request status retrieved',
      data: { orderRequest: order },
    });
  } catch (error) {
    return next(error);
  }
});

// Protected: Counter person / Owner views incoming menu order requests
router.get(
  '/',
  authenticate,
  authorizeRoles('customer', 'owner', 'admin'),
  async (_req, res, next) => {
    try {
      const orders = await MenuOrderRequest.find({})
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
      return sendSuccess(res, {
        statusCode: 200,
        message: 'Incoming menu orders retrieved',
        data: { orders },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// Protected: Counter person / Owner accepts or rejects an incoming menu order request
router.patch(
  '/:id/respond',
  authenticate,
  authorizeRoles('customer', 'owner', 'admin'),
  validateBody(respondSchema),
  async (req, res, next) => {
    try {
      const { action } = req.body;
      const nextStatus = action === 'accept' ? 'accepted' : 'rejected';

      const existing = await MenuOrderRequest.findById(req.params.id).lean();
      if (!existing) {
        throw new ApiError(404, 'Order request not found.');
      }

      let billedOrder = null;
      const updateSet = {
        status: nextStatus,
        respondedAt: new Date(),
      };

      if (nextStatus === 'accepted' && !existing.billedOrderId) {
        const totalQuantity = (existing.items || []).reduce(
          (sum, item) => sum + Number(item.quantity || 0),
          0
        );
        const billNumber = `SE-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
        const createdOrder = await Order.create({
          billNumber,
          collectionCode: existing.requestCode,
          customerId: req.user._id,
          customerName: existing.customerName,
          customerPhone: existing.customerPhone || '',
          items: (existing.items || []).map((item) => ({
            productId: item.productId,
            productName: item.productName,
            category: item.category || 'Menu Items',
            quantity: Number(item.quantity || 1),
            unitPrice: Math.max(1, Number(item.unitPrice || 1)),
            lineTotal: Math.max(1, Number(item.lineTotal || 1)),
          })),
          totalQuantity: Math.max(1, totalQuantity),
          totalAmount: Math.max(1, Number(existing.totalAmount || 1)),
          orderStatus: 'completed',
          paymentStatus: 'paid',
          collectionStatus: 'collected',
          paymentMethod: 'counter_cash',
          fulfillmentMode: 'walk_in',
        });
        billedOrder = createdOrder.toJSON();
        updateSet.billedOrderId = createdOrder._id;
        updateSet.billNumber = createdOrder.billNumber;
      }

      const updated = await MenuOrderRequest.findByIdAndUpdate(
        req.params.id,
        { $set: updateSet },
        { new: true }
      ).lean();

      emitMenuOrderUpdated(updated);

      return sendSuccess(res, {
        statusCode: 200,
        message:
          nextStatus === 'accepted'
            ? `Order ${updated.requestCode} accepted & saved to Billing History!`
            : `Order ${updated.requestCode} rejected.`,
        data: { orderRequest: updated, billedOrder },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// Protected: Delete an individual incoming menu order request to free storage
router.delete(
  '/:id',
  authenticate,
  authorizeRoles('customer', 'owner', 'admin'),
  async (req, res, next) => {
    try {
      const deleted = await MenuOrderRequest.findByIdAndDelete(req.params.id).lean();
      if (!deleted) {
        throw new ApiError(404, 'Incoming order request not found.');
      }
      emitMenuOrderDeleted(deleted._id);
      return sendSuccess(res, {
        statusCode: 200,
        message: `Incoming order ${deleted.requestCode} deleted.`,
        data: { deletedId: String(deleted._id) },
      });
    } catch (error) {
      return next(error);
    }
  }
);

export default router;
