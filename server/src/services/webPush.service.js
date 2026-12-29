import { createRequire } from 'node:module';
import PushSubscription from '../models/PushSubscription.js';
import PushVapidKey from '../models/PushVapidKey.js';

const require = createRequire(import.meta.url);
const webpush = require('web-push');

let cachedVapidKeys = null;

export const getVapidKeys = async () => {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate };
  }

  if (cachedVapidKeys) {
    return cachedVapidKeys;
  }

  let doc = await PushVapidKey.findOne({ singletonKey: 'default' }).lean();
  if (!doc) {
    const generated = webpush.generateVAPIDKeys();
    try {
      doc = await PushVapidKey.create({
        singletonKey: 'default',
        publicKey: generated.publicKey,
        privateKey: generated.privateKey,
      });
    } catch {
      doc = await PushVapidKey.findOne({ singletonKey: 'default' }).lean();
    }
  }

  cachedVapidKeys = {
    publicKey: doc.publicKey,
    privateKey: doc.privateKey,
  };
  return cachedVapidKeys;
};

export const savePushSubscription = async ({ userId, role, subscription, userAgent = '' }) => {
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return null;
  }

  return PushSubscription.findOneAndUpdate(
    { endpoint: subscription.endpoint },
    {
      $set: {
        userId: userId || null,
        role: role || 'customer',
        keys: {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
        },
        userAgent: String(userAgent || '').slice(0, 200),
      },
    },
    { upsert: true, new: true }
  );
};

export const removePushSubscription = async (endpoint) => {
  if (!endpoint) return;
  await PushSubscription.deleteOne({ endpoint });
};

export const sendNewOrderPush = async (order) => {
  try {
    const subscriptions = await PushSubscription.find({}).lean();
    if (!subscriptions.length) return;

    const { publicKey, privateKey } = await getVapidKeys();
    const subject = process.env.VAPID_SUBJECT || 'mailto:support@snackexchange.in';
    webpush.setVapidDetails(subject, publicKey, privateKey);

    const itemCount = (order.items || []).reduce((sum, i) => sum + Number(i.quantity || 1), 0);
    const total = Math.round(Number(order.totalAmount || 0) * 100) / 100;
    const payload = JSON.stringify({
      title: `New QR Order • ${order.requestCode}`,
      body: `${order.customerName} • ${itemCount} item${itemCount === 1 ? '' : 's'} • ₹${total}. Tap to view & accept.`,
      tag: `qr-order-${order._id}`,
      url: '/customer/orders-hub',
      orderId: String(order._id),
      requestCode: order.requestCode,
    });

    await Promise.all(
      subscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: sub.keys,
            },
            payload
          );
        } catch (err) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await PushSubscription.deleteOne({ _id: sub._id }).catch(() => {});
          }
        }
      })
    );
  } catch {
    // Never fail order creation if Web Push delivery errors
  }
};
