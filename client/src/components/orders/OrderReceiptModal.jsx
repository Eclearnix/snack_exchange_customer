import { useEffect, useRef, useState } from 'react';
import { Bluetooth, Printer, Receipt, X } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import {
  formatReceiptForEscPos,
  getConnectedBluetoothPrinter,
  isBluetoothSupported,
  printEscPosText,
} from '../../utils/bluetoothPrinter';
import { formatINR } from '../../utils/currency';

const DEFAULT_RECEIPT_TEMPLATE = {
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
};

const STATUS_LABEL = {
  confirmed: 'Confirmed — Preparing',
  ready_for_collection: 'Ready for Pickup',
  completed: 'Paid & Completed',
  cancelled: 'Cancelled',
};

export default function OrderReceiptModal({
  isOpen,
  order,
  onClose,
  footerAction = null,
  autoPrintBluetooth = false,
}) {
  const { showError, showSuccess } = useToast();
  const [template, setTemplate] = useState(DEFAULT_RECEIPT_TEMPLATE);
  const [btPrinting, setBtPrinting] = useState(false);
  const autoPrintedOrderRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !order) return;
    let cancelled = false;
    api
      .get('/settings/public', { params: { t: Date.now() } })
      .then((res) => {
        if (cancelled) return;
        const resolved = res?.data?.printerTemplate
          ? { ...DEFAULT_RECEIPT_TEMPLATE, ...res.data.printerTemplate }
          : DEFAULT_RECEIPT_TEMPLATE;
        setTemplate(resolved);
        return resolved;
      })
      .catch(() => DEFAULT_RECEIPT_TEMPLATE)
      .then(async (resolvedTemplate) => {
        if (
          cancelled ||
          !autoPrintBluetooth ||
          !getConnectedBluetoothPrinter() ||
          autoPrintedOrderRef.current === (order._id || order.billNumber)
        ) {
          return;
        }
        autoPrintedOrderRef.current = order._id || order.billNumber;
        setBtPrinting(true);
        try {
          const escPosText = formatReceiptForEscPos(order, resolvedTemplate || DEFAULT_RECEIPT_TEMPLATE);
          await printEscPosText(escPosText);
          const dev = getConnectedBluetoothPrinter();
          showSuccess(`Receipt printed directly to ${dev || 'Bluetooth Printer'}.`, 'Auto-Printed');
        } catch (err) {
          showError(err?.message || 'Auto Bluetooth print failed. Tap Print via Bluetooth to retry.');
        } finally {
          if (!cancelled) setBtPrinting(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, order, autoPrintBluetooth, showError, showSuccess]);

  if (!isOpen || !order) return null;

  const counterUser = order.customerId;
  const createdAt = order.createdAt ? new Date(order.createdAt).toLocaleString('en-IN') : '';

  const handleBluetoothPrint = async () => {
    setBtPrinting(true);
    try {
      const escPosText = formatReceiptForEscPos(order, template);
      await printEscPosText(escPosText);
      const dev = getConnectedBluetoothPrinter();
      showSuccess(`Receipt sent to ${dev || 'Bluetooth Printer'}.`, 'Printed');
    } catch (err) {
      showError(err.message || 'Could not print via Bluetooth.', 'Bluetooth Print Failed');
    } finally {
      setBtPrinting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl overflow-hidden">
        {/* Modal Top Bar (hidden when printing) */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0] bg-[#F1F5F9] print:hidden">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-[#047857]" />
            <h2 className="text-base font-bold text-[#0F172A]">Counter Bill / Receipt</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-gray-200/60 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Printable Receipt Body (Fixed Owner Template) */}
        <div className="p-6 max-h-[78vh] overflow-y-auto bg-white">
          <div
            className={`mx-auto rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-5 sm:p-6 font-mono space-y-4 ${
              template.fontSize === 'sm' ? 'text-[10px]' : template.fontSize === 'lg' ? 'text-sm' : 'text-xs'
            } ${template.paperWidth === '2 inch' || template.paperWidth === '58mm' ? 'max-w-[260px]' : 'w-full'}`}
          >
            {/* Shop Header */}
            <div
              className={`${template.align === 'left' ? 'text-left' : 'text-center'} ${
                template.showDividers !== false ? 'border-b border-dashed border-gray-300 pb-4' : 'pb-2'
              }`}
            >
              <p className="text-base font-extrabold tracking-wide text-[#0F172A] font-sans">
                {template.storeName === 'SNACK EXCHANGE' ? (
                  <>
                    SNACK <span className="text-[#047857]">EXCHANGE</span>
                  </>
                ) : (
                  template.storeName
                )}
              </p>
              {template.address && (
                <p className="text-[11px] text-[#4B5563] mt-1 leading-relaxed">
                  {template.address}
                </p>
              )}
              {(template.phone || template.gstin) && (
                <p className="text-[10px] text-[#475569] mt-0.5">
                  {[template.phone ? `Ph: ${template.phone}` : '', template.gstin ? `GSTIN: ${template.gstin}` : '']
                    .filter(Boolean)
                    .join(' • ')}
                </p>
              )}
              {template.headerNote && (
                <p className="text-[10px] text-[#475569] mt-0.5">{template.headerNote}</p>
              )}
            </div>

            {/* Bill Metadata */}
            <div className="grid grid-cols-2 gap-y-2 text-[11px] border-b border-dashed border-gray-300 pb-4">
              <div>
                <span className="text-[#475569]">BILL NO:</span>
                <p className="font-bold text-[#0F172A]">{order.billNumber}</p>
              </div>
              {template.showToken && (
                <div className="text-right">
                  <span className="text-[#475569]">{template.tokenLabel || 'TOKEN NO'}:</span>
                  <p className="font-extrabold text-[#047857] text-sm">#{order.collectionCode}</p>
                </div>
              )}
              {template.showDate !== false && (
                <div>
                  <span className="text-[#475569]">DATE:</span>
                  <p className="text-[#0F172A]">{createdAt}</p>
                </div>
              )}
              <div className="text-right">
                <span className="text-[#475569]">STATUS:</span>
                <p className="text-[#047857] font-semibold">
                  {STATUS_LABEL[order.orderStatus] || order.orderStatus}
                </p>
              </div>
              {template.showMode && (
                <div>
                  <span className="text-[#475569]">MODE:</span>
                  <p className="text-[#0F172A] font-semibold">
                    {order.fulfillmentMode === 'online_delivery' ? 'Online Delivery' : 'Walk-in Customer'}
                  </p>
                </div>
              )}
              {template.showPayment && (
                <div className={template.showMode ? 'text-right' : ''}>
                  <span className="text-[#475569]">PAYMENT:</span>
                  <p className="text-[#0F172A] font-bold uppercase">
                    {order.paymentMethod === 'upi'
                      ? 'UPI'
                      : order.paymentMethod === 'card'
                        ? 'Card'
                        : 'Cash'}
                  </p>
                </div>
              )}
              {template.showCustomer && order.customerName && (
                <div className="col-span-2 pt-1">
                  <span className="text-[#475569]">CUSTOMER: </span>
                  <span className="text-[#0F172A] font-semibold">
                    {order.customerName}
                    {order.customerPhone ? ` (${order.customerPhone})` : ''}
                  </span>
                </div>
              )}
              {template.showBilledBy && counterUser && (
                <div className="col-span-2 pt-1">
                  <span className="text-[#475569]">BILLED BY: </span>
                  <span className="text-[#0F172A] font-semibold">
                    {counterUser.name} ({counterUser.phone || counterUser.email})
                  </span>
                </div>
              )}
            </div>

            {/* Itemized Lines */}
            <div
              className={
                template.showDividers !== false ? 'border-b border-dashed border-gray-300 pb-4' : 'pb-2'
              }
            >
              <div className="grid grid-cols-12 text-[10px] uppercase text-[#475569] pb-2">
                <span className="col-span-6">{template.itemLabel || 'Item'}</span>
                <span className="col-span-2 text-center">{template.qtyLabel || 'Qty'}</span>
                <span className="col-span-2 text-right">{template.rateLabel || 'Rate'}</span>
                <span className="col-span-2 text-right">{template.amountLabel || 'Amt'}</span>
              </div>

              <div className="space-y-2">
                {(order.items || []).map((item, idx) => (
                  <div key={item.productId || idx} className="grid grid-cols-12 items-center text-[#0F172A]">
                    <span className="col-span-6 font-sans font-semibold truncate pr-2">
                      {item.productName}
                    </span>
                    <span className="col-span-2 text-center">{item.quantity}</span>
                    <span className="col-span-2 text-right text-[#475569]">
                      {formatINR(item.unitPrice)}
                    </span>
                    <span className="col-span-2 text-right font-bold">
                      {formatINR(item.lineTotal)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="space-y-1.5">
              {template.showTotalQty !== false && (
                <div className="flex justify-between text-[#475569]">
                  <span>Total Qty</span>
                  <span>{order.totalQuantity}</span>
                </div>
              )}
              {template.showSettlement !== false && (
                <div className="flex justify-between text-[#475569]">
                  <span>Settlement Mode</span>
                  <span>
                    {order.paymentStatus === 'paid' ? 'Paid at Counter' : 'Pay at Shop Counter'}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold text-[#0F172A] pt-2 border-t border-gray-200">
                <span>{template.totalLabel || 'TOTAL BILL'}</span>
                <span className="text-[#047857]">{formatINR(order.totalAmount)}</span>
              </div>
            </div>

            {order.notes && (
              <div className="pt-2 border-t border-dashed border-gray-200 text-[11px] text-[#475569]">
                Note: {order.notes}
              </div>
            )}

            <p className="text-center text-[10px] text-[#475569] pt-2">
              {template.footerNote || 'Thank you for buying from Snack Exchange!'} • Bill #{order.billNumber}
            </p>
          </div>
        </div>

        {/* Actions Footer */}
        <div className="px-6 py-4 border-t border-[#E2E8F0] bg-[#F1F5F9] flex flex-wrap items-center justify-end gap-3 print:hidden">
          {isBluetoothSupported() && (
            <button
              type="button"
              disabled={btPrinting}
              onClick={handleBluetoothPrint}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] cursor-pointer disabled:opacity-60"
            >
              <Bluetooth className="h-4 w-4 text-blue-600" />
              {btPrinting ? 'Printing...' : 'Print via Bluetooth'}
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] cursor-pointer"
          >
            <Printer className="h-4 w-4 text-[#047857]" />
            Print / Save PDF Bill
          </button>

          {footerAction}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#047857] to-[#047857] hover:brightness-95 text-xs font-bold text-white cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
