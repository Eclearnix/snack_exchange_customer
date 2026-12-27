import bcrypt from 'bcryptjs';
import ShopSetting from '../models/ShopSetting.js';
import { withDbRetry } from '../config/db.js';
import { emitShopSettingsUpdated } from '../sockets/socket.js';
import { ApiError } from '../utils/ApiError.js';

export const DEFAULT_TV_SYNC_INTERVAL_SEC = 30;
export const MIN_TV_SYNC_INTERVAL_SEC = 5;
export const MAX_TV_SYNC_INTERVAL_SEC = 3600;

export const DEFAULT_SIREN_ALERT_DURATION_SEC = 5;
export const MIN_SIREN_ALERT_DURATION_SEC = 2;
export const MAX_SIREN_ALERT_DURATION_SEC = 120;

export const DEFAULT_MENU_CARD_DURATION_MIN = 5;
export const MIN_MENU_CARD_DURATION_MIN = 1;
export const MAX_MENU_CARD_DURATION_MIN = 120;

const clampSettingSeconds = (value, fallback, min, max) => {
  const num = Math.round(Number(value));
  if (!Number.isFinite(num) || num <= 0) {
    return fallback;
  }
  return Math.min(max, Math.max(min, num));
};

export const normalizeSyncIntervalSec = (value) =>
  clampSettingSeconds(
    value,
    DEFAULT_TV_SYNC_INTERVAL_SEC,
    MIN_TV_SYNC_INTERVAL_SEC,
    MAX_TV_SYNC_INTERVAL_SEC
  );

export const normalizeSirenAlertDurationSec = (value) =>
  clampSettingSeconds(
    value,
    DEFAULT_SIREN_ALERT_DURATION_SEC,
    MIN_SIREN_ALERT_DURATION_SEC,
    MAX_SIREN_ALERT_DURATION_SEC
  );

export const normalizeMenuCardDurationMin = (value) =>
  clampSettingSeconds(
    value,
    DEFAULT_MENU_CARD_DURATION_MIN,
    MIN_MENU_CARD_DURATION_MIN,
    MAX_MENU_CARD_DURATION_MIN
  );

const emitSettingsPayload = (settings) => {
  emitShopSettingsUpdated({
    allowCounterProductManipulation: Boolean(settings.allowCounterProductManipulation),
    tvSyncIntervalSec: normalizeSyncIntervalSec(settings.tvSyncIntervalSec),
    sirenAlertDurationSec: normalizeSirenAlertDurationSec(settings.sirenAlertDurationSec),
    menuCardDurationMin: normalizeMenuCardDurationMin(settings.menuCardDurationMin),
    advertisements: normalizeAdvertisements(settings.advertisements),
    updatedAt: settings.updatedAt || new Date().toISOString(),
  });
};

/**
 * Retrieve the singleton ShopSetting document (creating defaults only if absent).
 */
export const getShopSettings = async () => {
  return withDbRetry(async () => {
    const existing = await ShopSetting.findOne({ key: 'global' }).lean();
    if (existing) {
      return existing;
    }

    return ShopSetting.findOneAndUpdate(
      { key: 'global' },
      {
        $setOnInsert: {
          key: 'global',
          allowCounterProductManipulation: false,
          tvSyncIntervalSec: DEFAULT_TV_SYNC_INTERVAL_SEC,
          sirenAlertDurationSec: DEFAULT_SIREN_ALERT_DURATION_SEC,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  });
};

/**
 * Update shop-wide permissions controlled by the Primary Shop Owner.
 */
export const updateShopSettings = async (
  { allowCounterProductManipulation, tvSyncIntervalSec, sirenAlertDurationSec, menuCardDurationMin },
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
  if (sirenAlertDurationSec !== undefined) {
    setFields.sirenAlertDurationSec = normalizeSirenAlertDurationSec(sirenAlertDurationSec);
  }
  if (menuCardDurationMin !== undefined) {
    setFields.menuCardDurationMin = normalizeMenuCardDurationMin(menuCardDurationMin);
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

const updateTimingField = async ({ fieldName, value, setOnInsertDefaults }, userId) => {
  const settings = await withDbRetry(() =>
    ShopSetting.findOneAndUpdate(
      { key: 'global' },
      {
        $set: {
          [fieldName]: value,
          updatedBy: userId || null,
        },
        $setOnInsert: {
          key: 'global',
          allowCounterProductManipulation: false,
          ...setOnInsertDefaults,
        },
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
export const updateTvSyncInterval = async ({ tvSyncIntervalSec }, userId) =>
  updateTimingField(
    {
      fieldName: 'tvSyncIntervalSec',
      value: normalizeSyncIntervalSec(tvSyncIntervalSec),
      setOnInsertDefaults: { sirenAlertDurationSec: DEFAULT_SIREN_ALERT_DURATION_SEC },
    },
    userId
  );

/**
 * Update the siren price-break alert display duration manually (Counter Person / Owner / Admin).
 */
export const updateSirenAlertDuration = async ({ sirenAlertDurationSec }, userId) =>
  updateTimingField(
    {
      fieldName: 'sirenAlertDurationSec',
      value: normalizeSirenAlertDurationSec(sirenAlertDurationSec),
      setOnInsertDefaults: { tvSyncIntervalSec: DEFAULT_TV_SYNC_INTERVAL_SEC },
    },
    userId
  );

export const updateMenuCardDuration = async ({ menuCardDurationMin }, userId) =>
  updateTimingField(
    {
      fieldName: 'menuCardDurationMin',
      value: normalizeMenuCardDurationMin(menuCardDurationMin),
      setOnInsertDefaults: {
        tvSyncIntervalSec: DEFAULT_TV_SYNC_INTERVAL_SEC,
        sirenAlertDurationSec: DEFAULT_SIREN_ALERT_DURATION_SEC,
      },
    },
    userId
  );

export const DEFAULT_PRINTER_TEMPLATE = {
  id: 'default',
  name: 'Default Counter Receipt',
  storeName: 'SNACK EXCHANGE',
  address: 'Snack Exchange, Meena food court, Thudiyalur Main road, Saravanampatty',
  phone: '',
  gstin: '',
  headerNote: '',
  footerNote: 'Thank you for buying from Snack Exchange!',
  paperWidth: '2 inch',
  align: 'center',
  fontSize: 'md',
  itemLabel: 'Item',
  qtyLabel: 'Qty',
  rateLabel: 'Rate',
  amountLabel: 'Amt',
  totalLabel: 'TOTAL BILL',
  tokenLabel: 'TOKEN NO',
  showToken: true,
  showDate: true,
  showMode: true,
  showPayment: true,
  showCustomer: true,
  showBilledBy: true,
  showTotalQty: true,
  showSettlement: true,
  showDividers: true,
  printerDeviceName: '',
};

export const normalizePrinterTemplate = (raw = {}) => {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    id: String(src.id || 'default').trim() || 'default',
    name: String(src.name || 'Default Counter Receipt').trim() || 'Default Counter Receipt',
    storeName: String(src.storeName ?? DEFAULT_PRINTER_TEMPLATE.storeName).trim() || DEFAULT_PRINTER_TEMPLATE.storeName,
    address: String(src.address ?? DEFAULT_PRINTER_TEMPLATE.address).trim(),
    phone: String(src.phone ?? '').trim(),
    gstin: String(src.gstin ?? '').trim(),
    headerNote: String(src.headerNote ?? '').trim(),
    footerNote: String(src.footerNote ?? DEFAULT_PRINTER_TEMPLATE.footerNote).trim(),
    paperWidth:
      src.paperWidth === '3 inch' || src.paperWidth === '80mm' ? '3 inch' : '2 inch',
    align: src.align === 'left' ? 'left' : 'center',
    fontSize: ['sm', 'md', 'lg'].includes(src.fontSize) ? src.fontSize : 'md',
    itemLabel: String(src.itemLabel || 'Item').trim() || 'Item',
    qtyLabel: String(src.qtyLabel || 'Qty').trim() || 'Qty',
    rateLabel: String(src.rateLabel || 'Rate').trim() || 'Rate',
    amountLabel: String(src.amountLabel || 'Amt').trim() || 'Amt',
    totalLabel: String(src.totalLabel || 'TOTAL BILL').trim() || 'TOTAL BILL',
    tokenLabel: String(src.tokenLabel || 'TOKEN NO').trim() || 'TOKEN NO',
    showToken: src.showToken !== undefined ? Boolean(src.showToken) : true,
    showDate: src.showDate !== undefined ? Boolean(src.showDate) : true,
    showMode: src.showMode !== undefined ? Boolean(src.showMode) : true,
    showPayment: src.showPayment !== undefined ? Boolean(src.showPayment) : true,
    showCustomer: src.showCustomer !== undefined ? Boolean(src.showCustomer) : true,
    showBilledBy: src.showBilledBy !== undefined ? Boolean(src.showBilledBy) : true,
    showTotalQty: src.showTotalQty !== undefined ? Boolean(src.showTotalQty) : true,
    showSettlement: src.showSettlement !== undefined ? Boolean(src.showSettlement) : true,
    showDividers: src.showDividers !== undefined ? Boolean(src.showDividers) : true,
    printerDeviceName: String(src.printerDeviceName ?? '').trim(),
  };
};

export const normalizeAdvertisements = (raw = {}) => {
  const src = raw && typeof raw === 'object' ? raw : {};
  const mode = src.mode === 'video' ? 'video' : 'images';
  const images = Array.isArray(src.images)
    ? src.images.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 5)
    : [];
  const video = String(src.video || '').trim();
  const slideIntervalSec = clampSettingSeconds(src.slideIntervalSec, 4, 2, 60);
  return { mode, images, video, slideIntervalSec };
};

export const formatSafeShopSettings = (settings) => {
  if (!settings) return null;
  const plain = typeof settings.toJSON === 'function' ? settings.toJSON() : { ...settings };
  const counterPinEnabled = Boolean(plain.counterAccessPinHash);
  delete plain.counterAccessPinHash;
  const activeTemplate = normalizePrinterTemplate(plain.printerTemplate);
  const rawList = Array.isArray(plain.printerTemplates) && plain.printerTemplates.length > 0
    ? plain.printerTemplates.map((t) => normalizePrinterTemplate(t))
    : [activeTemplate];
  return {
    ...plain,
    counterPinEnabled,
    menuCardDurationMin: normalizeMenuCardDurationMin(plain.menuCardDurationMin),
    advertisements: normalizeAdvertisements(plain.advertisements),
    printerTemplate: activeTemplate,
    printerTemplates: rawList,
    activePrinterTemplateId: String(plain.activePrinterTemplateId || activeTemplate.id || 'default'),
  };
};

export const updateAdvertisementsSettings = async (payload, userId) => {
  const advertisements = normalizeAdvertisements(payload);
  const settings = await withDbRetry(() =>
    ShopSetting.findOneAndUpdate(
      { key: 'global' },
      {
        $set: {
          advertisements,
          updatedBy: userId || null,
        },
        $setOnInsert: {
          key: 'global',
          allowCounterProductManipulation: false,
          tvSyncIntervalSec: DEFAULT_TV_SYNC_INTERVAL_SEC,
          sirenAlertDurationSec: DEFAULT_SIREN_ALERT_DURATION_SEC,
          menuCardDurationMin: DEFAULT_MENU_CARD_DURATION_MIN,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    )
  );
  emitSettingsPayload(settings);
  return formatSafeShopSettings(settings);
};

export const updatePrinterTemplateSettings = async (payload, userId) => {
  const hasBatch = Array.isArray(payload?.printerTemplates);
  const normalizedList = hasBatch
    ? payload.printerTemplates.map((t) => normalizePrinterTemplate(t))
    : null;
  const activeId = String(
    payload?.activePrinterTemplateId || payload?.printerTemplate?.id || payload?.id || 'default'
  );
  const activeCandidate = hasBatch
    ? normalizedList.find((t) => t.id === activeId) || normalizedList[0] || DEFAULT_PRINTER_TEMPLATE
    : normalizePrinterTemplate(payload?.printerTemplate || payload);

  const settings = await withDbRetry(() =>
    ShopSetting.findOneAndUpdate(
      { key: 'global' },
      {
        $set: {
          printerTemplate: activeCandidate,
          printerTemplates: hasBatch ? normalizedList : [activeCandidate],
          activePrinterTemplateId: activeCandidate.id,
          updatedBy: userId || null,
        },
        $setOnInsert: {
          key: 'global',
          allowCounterProductManipulation: false,
          tvSyncIntervalSec: DEFAULT_TV_SYNC_INTERVAL_SEC,
          sirenAlertDurationSec: DEFAULT_SIREN_ALERT_DURATION_SEC,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    )
  );

  emitSettingsPayload(settings);
  return formatSafeShopSettings(settings);
};

export const updateCounterAccessPin = async (pin, userId) => {
  const cleanPin = String(pin || '').trim();
  if (!/^\d{6}$/.test(cleanPin)) {
    throw new ApiError(400, 'Snack Exchange password must be exactly 6 digits.');
  }

  const hash = await bcrypt.hash(cleanPin, 10);
  const now = new Date();
  const settings = await withDbRetry(() =>
    ShopSetting.findOneAndUpdate(
      { key: 'global' },
      {
        $set: {
          counterAccessPinHash: hash,
          counterAccessPinUpdatedAt: now,
          updatedBy: userId || null,
        },
        $setOnInsert: {
          key: 'global',
          allowCounterProductManipulation: false,
          tvSyncIntervalSec: DEFAULT_TV_SYNC_INTERVAL_SEC,
          sirenAlertDurationSec: DEFAULT_SIREN_ALERT_DURATION_SEC,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    )
  );

  return formatSafeShopSettings(settings);
};

export const verifyCounterAccessPin = async (pin) => {
  const settings = await getShopSettings();
  const hash = settings?.counterAccessPinHash || '';
  if (!hash) {
    return { enabled: false, valid: true, updatedAt: null };
  }
  const cleanPin = String(pin || '').trim();
  if (!/^\d{6}$/.test(cleanPin)) {
    return { enabled: true, valid: false, updatedAt: settings.counterAccessPinUpdatedAt || null };
  }
  const valid = await bcrypt.compare(cleanPin, hash);
  return { enabled: true, valid, updatedAt: settings.counterAccessPinUpdatedAt || null };
};
