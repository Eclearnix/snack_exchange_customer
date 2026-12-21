// Web Bluetooth ESC/POS thermal printer helper for 2 inch / 3 inch BLE receipt printers

const STORAGE_KEY = 'se_bt_printer_device';

let activeDevice = null;
let activeCharacteristic = null;
let manualDisconnect = false;
let reconnectPromise = null;

const COMMON_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
];

const emitPrinterChanged = (name = '') => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('se:bt-printer-changed', { detail: { name } }));
  }
};

const savePrinterDevice = (device) => {
  if (typeof localStorage === 'undefined' || !device) return;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        id: device.id || '',
        name: device.name || 'Bluetooth Thermal Printer',
      })
    );
  } catch {
    // ignore storage errors
  }
};

const getSavedPrinterDevice = () => {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && (parsed.id || parsed.name) ? parsed : null;
  } catch {
    return null;
  }
};

const clearSavedPrinterDevice = () => {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
};

export const isBluetoothSupported = () =>
  typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);

export const getConnectedBluetoothPrinter = () =>
  activeDevice?.gatt?.connected ? activeDevice.name || 'Bluetooth Thermal Printer' : '';

export const getSavedBluetoothPrinterName = () => getSavedPrinterDevice()?.name || '';

export const disconnectBluetoothPrinter = () => {
  manualDisconnect = true;
  clearSavedPrinterDevice();
  try {
    if (activeDevice?.gatt?.connected) {
      activeDevice.gatt.disconnect();
    }
  } catch {
    // ignore
  }
  activeDevice = null;
  activeCharacteristic = null;
  emitPrinterChanged('');
};

const connectToBluetoothDevice = async (device) => {
  if (!device?.gatt) {
    throw new Error('Selected Bluetooth device does not support GATT.');
  }
  const server = await device.gatt.connect();
  let writableChar = null;

  for (const serviceUuid of COMMON_PRINTER_SERVICES) {
    try {
      const service = await server.getPrimaryService(serviceUuid);
      const chars = await service.getCharacteristics();
      const found = chars.find(
        (c) => c.properties?.write || c.properties?.writeWithoutResponse
      );
      if (found) {
        writableChar = found;
        break;
      }
    } catch {
      // try next service UUID
    }
  }

  if (!writableChar) {
    try {
      const services = await server.getPrimaryServices();
      for (const service of services) {
        const chars = await service.getCharacteristics();
        const found = chars.find(
          (c) => c.properties?.write || c.properties?.writeWithoutResponse
        );
        if (found) {
          writableChar = found;
          break;
        }
      }
    } catch {
      // ignore
    }
  }

  if (!writableChar) {
    device.gatt.disconnect();
    throw new Error('Connected device does not expose a writable Bluetooth print characteristic.');
  }

  manualDisconnect = false;
  activeDevice = device;
  activeCharacteristic = writableChar;
  savePrinterDevice(device);

  if (!device.__seDisconnectListenerAttached) {
    device.__seDisconnectListenerAttached = true;
    device.addEventListener('gattserverdisconnected', () => {
      activeCharacteristic = null;
      emitPrinterChanged('');
      if (!manualDisconnect && getSavedPrinterDevice()) {
        setTimeout(() => {
          reconnectSavedBluetoothPrinter().catch(() => {});
        }, 1200);
      }
    });
  }

  const printerName = device.name || 'Bluetooth Thermal Printer';
  emitPrinterChanged(printerName);
  return printerName;
};

export const reconnectSavedBluetoothPrinter = async () => {
  if (activeCharacteristic && activeDevice?.gatt?.connected) {
    return activeDevice.name || 'Bluetooth Thermal Printer';
  }
  if (!isBluetoothSupported() || typeof navigator.bluetooth.getDevices !== 'function') {
    return '';
  }
  const saved = getSavedPrinterDevice();
  if (!saved) return '';

  if (reconnectPromise) return reconnectPromise;

  reconnectPromise = (async () => {
    try {
      const devices = await navigator.bluetooth.getDevices();
      const target =
        devices.find((d) => saved.id && d.id === saved.id) ||
        devices.find((d) => saved.name && d.name === saved.name);
      if (!target) return '';
      return await connectToBluetoothDevice(target);
    } catch {
      return '';
    } finally {
      reconnectPromise = null;
    }
  })();

  return reconnectPromise;
};

export const connectBluetoothPrinter = async () => {
  if (!isBluetoothSupported()) {
    throw new Error(
      'Web Bluetooth is not supported in this browser. Use Chrome/Edge on desktop or Android, or use Print / Save PDF.'
    );
  }

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: COMMON_PRINTER_SERVICES,
  });

  return connectToBluetoothDevice(device);
};

export const printEscPosText = async (text) => {
  if (!activeCharacteristic || !activeDevice?.gatt?.connected) {
    await reconnectSavedBluetoothPrinter();
  }
  if (!activeCharacteristic || !activeDevice?.gatt?.connected) {
    await connectBluetoothPrinter();
  }
  const encoder = new TextEncoder();
  const payload = new Uint8Array([
    0x1b, 0x40,
    ...encoder.encode(`${text}\n\n\n\n`),
    0x1d, 0x56, 0x01,
  ]);

  const chunkSize = 100;
  for (let i = 0; i < payload.length; i += chunkSize) {
    const chunk = payload.slice(i, i + chunkSize);
    if (activeCharacteristic.properties?.writeWithoutResponse) {
      await activeCharacteristic.writeValueWithoutResponse(chunk);
    } else {
      await activeCharacteristic.writeValue(chunk);
    }
  }
};

export const formatReceiptForEscPos = (order, template = {}) => {
  const width = template.paperWidth === '2 inch' || template.paperWidth === '58mm' ? 32 : 42;
  const line = '-'.repeat(width);
  const center = (s = '') => {
    const clean = String(s).trim();
    if (clean.length >= width) return clean;
    const pad = Math.floor((width - clean.length) / 2);
    return ' '.repeat(pad) + clean;
  };
  const pair = (left = '', right = '') => {
    const l = String(left);
    const r = String(right);
    const space = Math.max(1, width - l.length - r.length);
    return l + ' '.repeat(space) + r;
  };

  const rows = [
    center(template.storeName || 'SNACK EXCHANGE'),
    ...(template.address ? [center(template.address)] : []),
    ...(template.phone ? [center(`Ph: ${template.phone}`)] : []),
    ...(template.gstin ? [center(`GSTIN: ${template.gstin}`)] : []),
    ...(template.headerNote ? [center(template.headerNote)] : []),
    line,
    pair(`Bill: ${order.billNumber || ''}`, template.showToken !== false && order.collectionCode ? `#${order.collectionCode}` : ''),
    `Date: ${order.createdAt ? new Date(order.createdAt).toLocaleString('en-IN') : new Date().toLocaleString('en-IN')}`,
    ...(template.showMode !== false
      ? [`Mode: ${order.fulfillmentMode === 'online_delivery' ? 'Online Delivery' : 'Walk-in'}`]
      : []),
    ...(template.showPayment !== false
      ? [`Pay: ${String(order.paymentMethod || 'cash').toUpperCase()}`]
      : []),
    ...(template.showCustomer !== false && order.customerName
      ? [`Cust: ${order.customerName}`]
      : []),
    line,
    pair('ITEM', 'QTY   AMT'),
    line,
    ...(order.items || []).map((item) =>
      pair(
        String(item.productName || '').slice(0, width - 12),
        `${item.quantity}  Rs.${item.lineTotal}`
      )
    ),
    line,
    pair('TOTAL', `Rs.${order.totalAmount || 0}`),
    line,
    center(template.footerNote || 'Thank you for buying from Snack Exchange!'),
  ];

  return rows.filter(Boolean).join('\n');
};
