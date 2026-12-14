import { Printer, Receipt, X } from 'lucide-react';
import { formatINR } from '../../utils/currency';

const STATUS_LABEL = {
  confirmed: 'Confirmed — Preparing',
  ready_for_collection: 'Ready for Pickup',
  completed: 'Paid & Completed',
  cancelled: 'Cancelled',
};

export default function OrderReceiptModal({ isOpen, order, onClose, footerAction = null }) {
  if (!isOpen || !order) return null;

  const counterUser = order.customerId;
  const createdAt = order.createdAt ? new Date(order.createdAt).toLocaleString('en-IN') : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#113819]/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-white border border-[#E5E7EB] rounded-2xl shadow-2xl overflow-hidden">
        {/* Modal Top Bar (hidden when printing) */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E7EB] bg-[#F4FCF5] print:hidden">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-[#4CBB17]" />
            <h2 className="text-base font-bold text-[#113819]">Counter Bill / Receipt</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#113819] hover:bg-gray-200/60 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="p-6 max-h-[78vh] overflow-y-auto bg-white">
          <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-5 sm:p-6 font-mono text-xs space-y-4">
            {/* Shop Header */}
            <div className="text-center border-b border-dashed border-gray-300 pb-4">
              <p className="text-base font-extrabold tracking-wide text-[#113819] font-sans">
                SNACK <span className="text-[#4CBB17]">EXCHANGE</span>
              </p>
              <p className="text-[11px] text-[#6B7280] mt-0.5">
                Demand-Based Beverage Market • Counter POS Bill
              </p>
            </div>

            {/* Bill Metadata */}
            <div className="grid grid-cols-2 gap-y-2 text-[11px] border-b border-dashed border-gray-300 pb-4">
              <div>
                <span className="text-[#6B7280]">BILL NO:</span>
                <p className="font-bold text-[#113819]">{order.billNumber}</p>
              </div>
              <div className="text-right">
                <span className="text-[#6B7280]">TOKEN NO:</span>
                <p className="font-extrabold text-[#4CBB17] text-sm">#{order.collectionCode}</p>
              </div>
              <div>
                <span className="text-[#6B7280]">DATE:</span>
                <p className="text-[#113819]">{createdAt}</p>
              </div>
              <div className="text-right">
                <span className="text-[#6B7280]">STATUS:</span>
                <p className="text-[#4CBB17] font-semibold">
                  {STATUS_LABEL[order.orderStatus] || order.orderStatus}
                </p>
              </div>
              <div>
                <span className="text-[#6B7280]">MODE:</span>
                <p className="text-[#113819] font-semibold">
                  {order.fulfillmentMode === 'online_delivery' ? 'Online Delivery' : 'Walk-in Customer'}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[#6B7280]">PAYMENT:</span>
                <p className="text-[#113819] font-bold uppercase">
                  {order.paymentMethod === 'upi'
                    ? 'UPI'
                    : order.paymentMethod === 'card'
                      ? 'Card'
                      : 'Cash'}
                </p>
              </div>
              {order.customerName && (
                <div className="col-span-2 pt-1">
                  <span className="text-[#6B7280]">CUSTOMER: </span>
                  <span className="text-[#113819] font-semibold">
                    {order.customerName}
                    {order.customerPhone ? ` (${order.customerPhone})` : ''}
                  </span>
                </div>
              )}
              {counterUser && (
                <div className="col-span-2 pt-1">
                  <span className="text-[#6B7280]">BILLED BY: </span>
                  <span className="text-[#113819] font-semibold">
                    {counterUser.name} ({counterUser.phone || counterUser.email})
                  </span>
                </div>
              )}
            </div>

            {/* Itemized Lines */}
            <div className="border-b border-dashed border-gray-300 pb-4">
              <div className="grid grid-cols-12 text-[10px] uppercase text-[#6B7280] pb-2">
                <span className="col-span-6">Beverage</span>
                <span className="col-span-2 text-center">Qty</span>
                <span className="col-span-2 text-right">Rate</span>
                <span className="col-span-2 text-right">Amt</span>
              </div>

              <div className="space-y-2">
                {(order.items || []).map((item, idx) => (
                  <div key={item.productId || idx} className="grid grid-cols-12 items-center text-[#113819]">
                    <span className="col-span-6 font-sans font-semibold truncate pr-2">
                      {item.productName}
                    </span>
                    <span className="col-span-2 text-center">{item.quantity}</span>
                    <span className="col-span-2 text-right text-[#6B7280]">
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
              <div className="flex justify-between text-[#6B7280]">
                <span>Total Bottles</span>
                <span>{order.totalQuantity}</span>
              </div>
              <div className="flex justify-between text-[#6B7280]">
                <span>Settlement Mode</span>
                <span>
                  {order.paymentStatus === 'paid' ? 'Paid at Counter' : 'Pay at Shop Counter'}
                </span>
              </div>
              <div className="flex justify-between text-base font-extrabold text-[#113819] pt-2 border-t border-gray-200">
                <span>TOTAL BILL</span>
                <span className="text-[#4CBB17]">{formatINR(order.totalAmount)}</span>
              </div>
            </div>

            {order.notes && (
              <div className="pt-2 border-t border-dashed border-gray-200 text-[11px] text-[#6B7280]">
                Note: {order.notes}
              </div>
            )}

            <p className="text-center text-[10px] text-[#6B7280] pt-2">
              Thank you for buying from Snack Exchange • Counter Bill #{order.billNumber}
            </p>
          </div>
        </div>

        {/* Actions Footer */}
        <div className="px-6 py-4 border-t border-[#E5E7EB] bg-[#F4FCF5] flex flex-wrap items-center justify-end gap-3 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E5E7EB] text-xs font-semibold text-[#113819] cursor-pointer"
          >
            <Printer className="h-4 w-4 text-[#4CBB17]" />
            Print / Save PDF Bill
          </button>

          {footerAction}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#4CBB17] to-[#4CBB17] hover:brightness-95 text-xs font-bold text-[#113819] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
