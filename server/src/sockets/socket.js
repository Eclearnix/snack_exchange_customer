import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { isAuthorizedOwnerUser } from '../middleware/auth.middleware.js';
import User from '../models/User.js';
import { verifyAccessToken } from '../utils/jwt.js';

let ioInstance = null;

export const SOCKET_ROOMS = {
  PUBLIC_MARKET: 'market:public',
  CUSTOMERS: 'shop:customers',
  OWNER: 'owner:shop',
  ADMIN: 'admin:platform',
  customerRoom: (userId) => `customer:${userId}`,
};

/**
 * Initialize Socket.IO server with CORS, JWT authentication, and role-based rooms.
 */
export const initSocketServer = (httpServer) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || env.clientUrls.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Socket origin ${origin} not allowed`), false);
      },
      credentials: true,
      methods: ['GET', 'POST'],
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const authToken =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7).trim()
          : '');

      if (!authToken) {
        if (socket.handshake.auth?.channel === 'public_tv') {
          socket.data.user = null;
          socket.data.isPublicTv = true;
          return next();
        }
        return next(new Error('Authentication required for Socket.IO connection.'));
      }

      const decoded = verifyAccessToken(authToken);
      const user = await User.findById(decoded.sub);
      if (!user || user.status !== 'active') {
        return next(new Error('Unauthorized or inactive user account.'));
      }
      if (user.role === 'owner' && !isAuthorizedOwnerUser(user)) {
        return next(new Error('Unauthorized Shop Owner account.'));
      }

      socket.data.user = {
        id: user._id.toString(),
        role: user.role,
        name: user.name,
        isPrimaryOwner: Boolean(user.isPrimaryOwner),
      };
      socket.data.isPublicTv = false;
      return next();
    } catch {
      return next(new Error('Invalid or expired Socket.IO token.'));
    }
  });

  ioInstance.on('connection', (socket) => {
    socket.join(SOCKET_ROOMS.PUBLIC_MARKET);

    const user = socket.data.user;
    if (user) {
      if (user.role === 'customer') {
        socket.join(SOCKET_ROOMS.CUSTOMERS);
        socket.join(SOCKET_ROOMS.customerRoom(user.id));
      } else if (user.role === 'owner') {
        socket.join(SOCKET_ROOMS.OWNER);
        socket.join(SOCKET_ROOMS.CUSTOMERS);
      } else if (user.role === 'admin') {
        socket.join(SOCKET_ROOMS.ADMIN);
        socket.join(SOCKET_ROOMS.OWNER);
        socket.join(SOCKET_ROOMS.CUSTOMERS);
      }
    }

    socket.emit('socketConnected', {
      authenticated: Boolean(user),
      role: user?.role || 'public_tv',
      rooms: Array.from(socket.rooms),
      connectedAt: new Date().toISOString(),
    });
  });

  console.log('[SOCKET] Socket.IO real-time server initialized.');
  return ioInstance;
};

export const getIO = () => ioInstance;

export const emitPriceUpdated = (payload) => {
  if (!ioInstance) return;
  ioInstance
    .to([SOCKET_ROOMS.PUBLIC_MARKET, SOCKET_ROOMS.CUSTOMERS, SOCKET_ROOMS.OWNER, SOCKET_ROOMS.ADMIN])
    .emit('priceUpdated', payload);
};

export const emitPriceBreakTriggered = (payload) => {
  if (!ioInstance) return;
  ioInstance
    .to([SOCKET_ROOMS.PUBLIC_MARKET, SOCKET_ROOMS.CUSTOMERS, SOCKET_ROOMS.OWNER, SOCKET_ROOMS.ADMIN])
    .emit('priceBreakTriggered', payload);
};

export const emitDemandUpdated = (payload) => {
  if (!ioInstance) return;
  ioInstance
    .to([SOCKET_ROOMS.PUBLIC_MARKET, SOCKET_ROOMS.CUSTOMERS, SOCKET_ROOMS.OWNER, SOCKET_ROOMS.ADMIN])
    .emit('demandUpdated', payload);
};

export const emitInventoryUpdated = (inventoryDoc) => {
  if (!ioInstance || !inventoryDoc) return;

  const productId = (inventoryDoc.productId?._id || inventoryDoc.productId)?.toString();
  const productName = inventoryDoc.productId?.name || undefined;
  const availableStock = inventoryDoc.availableStock ?? 0;
  const lowStockThreshold = inventoryDoc.lowStockThreshold ?? 10;
  const piecesSold = (inventoryDoc.soldStock ?? 0) + (inventoryDoc.reservedStock ?? 0);

  const publicPayload = {
    productId,
    productName,
    availableStock,
    lowStockThreshold,
    piecesSold,
    inStock: availableStock > 0,
    isLowStock: availableStock > 0 && availableStock <= lowStockThreshold,
    isOutOfStock: availableStock === 0,
    updatedAt: inventoryDoc.updatedAt || new Date().toISOString(),
  };

  // Public & customer views only receive stock availability status
  ioInstance
    .to([SOCKET_ROOMS.PUBLIC_MARKET, SOCKET_ROOMS.CUSTOMERS])
    .emit('inventoryUpdated', publicPayload);

  // Shop Owner & Admin also receive operational stock breakdown
  ioInstance.to([SOCKET_ROOMS.OWNER, SOCKET_ROOMS.ADMIN]).emit('inventoryUpdated', {
    ...publicPayload,
    totalStock: inventoryDoc.totalStock,
    reservedStock: inventoryDoc.reservedStock,
    soldStock: inventoryDoc.soldStock,
    damagedStock: inventoryDoc.damagedStock,
    expiredStock: inventoryDoc.expiredStock,
  });
};

export const emitNewOrder = (order) => {
  if (!ioInstance || !order) return;
  const customerId = (order.customerId?._id || order.customerId)?.toString();
  const targets = [SOCKET_ROOMS.OWNER, SOCKET_ROOMS.ADMIN];
  if (customerId) {
    targets.push(SOCKET_ROOMS.customerRoom(customerId));
  }
  ioInstance.to(targets).emit('newOrder', { order });
};

export const emitOrderStatusUpdated = (order) => {
  if (!ioInstance || !order) return;
  const customerId = (order.customerId?._id || order.customerId)?.toString();
  const targets = [SOCKET_ROOMS.OWNER, SOCKET_ROOMS.ADMIN];
  if (customerId) {
    targets.push(SOCKET_ROOMS.customerRoom(customerId));
  }
  ioInstance.to(targets).emit('orderStatusUpdated', {
    orderId: order._id,
    billNumber: order.billNumber,
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    collectionStatus: order.collectionStatus,
    order,
  });
};

export const emitOwnerTeamUpdated = (payload = {}) => {
  if (!ioInstance) return;
  ioInstance.to([SOCKET_ROOMS.OWNER, SOCKET_ROOMS.ADMIN]).emit('ownerTeamUpdated', {
    ...payload,
    updatedAt: new Date().toISOString(),
  });
};

export const emitShopSettingsUpdated = (payload = {}) => {
  if (!ioInstance) return;
  ioInstance
    .to([
      SOCKET_ROOMS.PUBLIC_MARKET,
      SOCKET_ROOMS.OWNER,
      SOCKET_ROOMS.ADMIN,
      SOCKET_ROOMS.CUSTOMERS,
    ])
    .emit('shopSettingsUpdated', {
      ...payload,
      updatedAt: payload.updatedAt || new Date().toISOString(),
    });
};

export const emitShopDataReset = (payload = {}) => {
  if (!ioInstance) return;
  ioInstance
    .to([SOCKET_ROOMS.PUBLIC_MARKET, SOCKET_ROOMS.CUSTOMERS, SOCKET_ROOMS.OWNER, SOCKET_ROOMS.ADMIN])
    .emit('shopDataReset', {
      ...payload,
      resetAt: new Date().toISOString(),
    });
};

export const emitLocalInventoryUpdated = (payload = {}) => {
  if (!ioInstance) return;
  ioInstance
    .to([SOCKET_ROOMS.OWNER, SOCKET_ROOMS.ADMIN, SOCKET_ROOMS.CUSTOMERS])
    .emit('localInventoryUpdated', {
      ...payload,
      updatedAt: new Date().toISOString(),
    });
};

export const emitLocalInventoryAlert = (payload = {}) => {
  if (!ioInstance) return;
  ioInstance
    .to([SOCKET_ROOMS.OWNER, SOCKET_ROOMS.ADMIN, SOCKET_ROOMS.CUSTOMERS])
    .emit('localInventoryAlert', {
      ...payload,
      alertedAt: new Date().toISOString(),
    });
};

export const emitProductsUpdated = (payload = {}) => {
  if (!ioInstance) return;
  ioInstance
    .to([
      SOCKET_ROOMS.PUBLIC_MARKET,
      SOCKET_ROOMS.CUSTOMERS,
      SOCKET_ROOMS.OWNER,
      SOCKET_ROOMS.ADMIN,
    ])
    .emit('productsUpdated', {
      ...payload,
      updatedAt: new Date().toISOString(),
    });
};

export const emitMenuOrderCreated = (orderRequest) => {
  if (!ioInstance || !orderRequest) return;
  ioInstance
    .to([SOCKET_ROOMS.CUSTOMERS, SOCKET_ROOMS.OWNER, SOCKET_ROOMS.ADMIN])
    .emit('menu-order:created', orderRequest);
};

export const emitMenuOrderUpdated = (orderRequest) => {
  if (!ioInstance || !orderRequest) return;
  ioInstance
    .to([
      SOCKET_ROOMS.PUBLIC_MARKET,
      SOCKET_ROOMS.CUSTOMERS,
      SOCKET_ROOMS.OWNER,
      SOCKET_ROOMS.ADMIN,
    ])
    .emit('menu-order:updated', orderRequest);
};

export const emitMenuOrderDeleted = (orderId) => {
  if (!ioInstance || !orderId) return;
  ioInstance
    .to([SOCKET_ROOMS.CUSTOMERS, SOCKET_ROOMS.OWNER, SOCKET_ROOMS.ADMIN])
    .emit('menu-order:deleted', { _id: String(orderId) });
};
