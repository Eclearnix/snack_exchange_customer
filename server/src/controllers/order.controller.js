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

/**
 * DELETE /api/orders/:id
 */
export const deleteMyOrder = async (req, res, next) => {
  try {
    const order = await orderService.deleteCustomerOrder(req.user._id, req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Bill deleted from billing history',
      data: { orderId: order._id },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/orders
 */
export const deleteAllMyOrders = async (req, res, next) => {
  try {
    const result = await orderService.deleteAllCustomerOrders(req.user._id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'All bills deleted from billing history',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/owner/orders/:id
 */
export const removeOwnerOrder = async (req, res, next) => {
  try {
    const order = await orderService.deleteOwnerOrder(req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Bill deleted from shop billing history',
      data: { orderId: order._id },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/owner/orders
 */
export const removeAllOwnerOrders = async (req, res, next) => {
  try {
    const result = await orderService.deleteAllOwnerOrders();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'All shop bills deleted from billing history',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};
