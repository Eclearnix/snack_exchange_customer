import { Printer, Receipt, X } from 'lucide-react';
import { formatINR } from '../../utils/currency';

const STATUS_LABEL = {
  confirmed: 'Confirmed — Preparing',
  ready_for_collection: 'Ready for Pickup',
  completed: 'Collected & Paid',
  cancelled: 'Cancelled',
};

export default function OrderReceiptModal({ isOpen, order, onClose, footerAction = null }) {
  if (!isOpen || !order) return null;

  const customer = order.customerId;
  const createdAt = order.createdAt ? new Date(order.createdAt).toLocaleString('en-IN') : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-market-card border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
        {/* Modal Top Bar (hidden when printing) */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 print:hidden">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-market-green" />
            <h2 className="text-base font-semibold text-market-text">Order Bill / Receipt</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-market-muted hover:text-market-text hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="p-6 max-h-[78vh] overflow-y-auto">
          <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-5 sm:p-6 font-mono text-xs space-y-4">
            {/* Shop Header */}
            <div className="text-center border-b border-dashed border-slate-700 pb-4">
              <p className="text-base font-bold tracking-wide text-market-text font-sans">
                SNACK EXCHANGE
              </p>
              <p className="text-[11px] text-market-muted mt-0.5">
                Demand-Based Beverage Market • Counter Pickup Bill
              </p>
            </div>

            {/* Bill Metadata */}
            <div className="grid grid-cols-2 gap-y-2 text-[11px] border-b border-dashed border-slate-700 pb-4">
              <div>
                <span className="text-market-muted">BILL NO:</span>
                <p className="font-bold text-market-text">{order.billNumber}</p>
              </div>
              <div className="text-right">
                <span className="text-market-muted">PICKUP CODE:</span>
                <p className="font-bold text-market-green text-sm">#{order.collectionCode}</p>
              </div>
              <div>
                <span className="text-market-muted">DATE:</span>
                <p className="text-market-text">{createdAt}</p>
              </div>
              <div className="text-right">
                <span className="text-market-muted">STATUS:</span>
                <p className="text-market-blue font-semibold">
                  {STATUS_LABEL[order.orderStatus] || order.orderStatus}
                </p>
              </div>
              {customer && (
                <div className="col-span-2 pt-1">
                  <span className="text-market-muted">CUSTOMER: </span>
                  <span className="text-market-text">
                    {customer.name} ({customer.phone || customer.email})
                  </span>
                </div>
              )}
            </div>

            {/* Itemized Lines */}
            <div className="border-b border-dashed border-slate-700 pb-4">
              <div className="grid grid-cols-12 text-[10px] uppercase text-market-muted pb-2">
                <span className="col-span-6">Beverage</span>
                <span className="col-span-2 text-center">Qty</span>
                <span className="col-span-2 text-right">Rate</span>
                <span className="col-span-2 text-right">Amt</span>
              </div>

              <div className="space-y-2">
                {(order.items || []).map((item, idx) => (
                  <div key={item.productId || idx} className="grid grid-cols-12 items-center text-market-text">
                    <span className="col-span-6 font-sans font-medium truncate pr-2">
                      {item.productName}
                    </span>
                    <span className="col-span-2 text-center">{item.quantity}</span>
                    <span className="col-span-2 text-right text-market-muted">
                      {formatINR(item.unitPrice)}
                    </span>
                    <span className="col-span-2 text-right font-semibold">
                      {formatINR(item.lineTotal)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-market-muted">
                <span>Total Bottles</span>
                <span>{order.totalQuantity}</span>
              </div>
              <div className="flex justify-between text-market-muted">
                <span>Settlement Mode</span>
                <span>
                  {order.paymentStatus === 'paid' ? 'Paid at Counter' : 'Pay at Shop Counter'}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-market-text pt-2 border-t border-slate-800">
                <span>TOTAL BILL</span>
                <span className="text-market-green">{formatINR(order.totalAmount)}</span>
              </div>
            </div>

            {order.notes && (
              <div className="pt-2 border-t border-dashed border-slate-800 text-[11px] text-market-muted">
                Note: {order.notes}
              </div>
            )}

            <p className="text-center text-[10px] text-market-muted pt-2">
              Show Pickup Code #{order.collectionCode} at the Snack Exchange counter to collect your order.
            </p>
          </div>
        </div>

        {/* Actions Footer */}
        <div className="px-6 py-4 border-t border-slate-800 flex flex-wrap items-center justify-end gap-3 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-market-text cursor-pointer"
          >
            <Printer className="h-4 w-4 text-market-blue" />
            Print / Save PDF Bill
          </button>

          {footerAction}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-market-blue hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
