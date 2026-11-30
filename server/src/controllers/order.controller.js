import * as orderService from '../services/order.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * POST /api/orders
 */
export const createOrder = async (req, res, next) => {
  try {
    const order = await orderService.createCustomerOrder(req.user._id, req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Order confirmed and bill generated successfully',
      data: { order },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/orders/my-orders
 */
export const getMyOrders = async (req, res, next) => {
  try {
    const orders = await orderService.getCustomerOrders(req.user._id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Customer orders retrieved successfully',
      data: {
        count: orders.length,
        orders,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/orders/:id
 */
export const getMyOrderById = async (req, res, next) => {
  try {
    const order = await orderService.getCustomerOrderById(req.user._id, req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Order bill retrieved successfully',
      data: { order },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/orders/:id/cancel
 */
export const cancelMyOrder = async (req, res, next) => {
  try {
    const order = await orderService.cancelCustomerOrder(
      req.user._id,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Order cancelled and reserved stock released',
      data: { order },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/owner/orders
 */
export const listOwnerOrders = async (req, res, next) => {
  try {
    const orders = await orderService.getOwnerOrders({
      status: req.query.status || '',
    });
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Shop orders retrieved successfully',
      data: {
        count: orders.length,
        orders,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/owner/orders/:id/status
 */
export const changeOwnerOrderStatus = async (req, res, next) => {
  try {
    const order = await orderService.updateOwnerOrderStatus(
      req.params.id,
      req.body,
      req.user._id
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: `Order status updated to ${order.orderStatus}`,
      data: { order },
    });
  } catch (error) {
    return next(error);
  }
};
