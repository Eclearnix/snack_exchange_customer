import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Receipt,
  RefreshCw,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import OrderReceiptModal from '../../components/orders/OrderReceiptModal';
import { cancelMyOrder, getMyOrders } from '../../services/order.service';
import { formatINR } from '../../utils/currency';

const ORDER_BADGE = {
  confirmed: 'bg-market-blue/15 text-market-blue border-market-blue/30',
  ready_for_collection: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  completed: 'bg-market-green/15 text-market-green border-market-green/30',
  cancelled: 'bg-market-red/15 text-market-red border-market-red/30',
};

const ORDER_TEXT = {
  confirmed: 'Confirmed — Preparing',
  ready_for_collection: 'Ready for Pickup',
  completed: 'Collected & Paid',
  cancelled: 'Cancelled',
};

export default function MyOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [selectedBill, setSelectedBill] = useState(null);

  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const response = await getMyOrders();
      setOrders(response.data.orders || []);
    } catch (err) {
      if (!silent) {
        setError(err.message);
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadOrders();
    const poll = setInterval(() => loadOrders({ silent: true }), 12000);
    return () => clearInterval(poll);
  }, [loadOrders]);

  const handleCancelOrder = async (order) => {
    setBusyId(order._id);
    setError('');
    try {
      await cancelMyOrder(order._id, 'Cancelled by customer');
      await loadOrders();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <DashboardShell
      title="My Orders & Purchase History"
      description="Track physical shop collection codes, inspect historical bills, or cancel pending orders."
      actions={
        <button
          type="button"
          onClick={() => loadOrders()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-market-text cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Orders
        </button>
      }
    >
      {error && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl bg-market-red/10 border border-market-red/30 p-4 text-sm text-red-300">
          <AlertCircle className="h-4 w-4 text-market-red shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((s) => (
            <div
              key={s}
              className="h-36 rounded-xl bg-market-card border border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-market-card border border-slate-800 rounded-xl p-12 text-center">
          <ShoppingBag className="h-10 w-10 text-market-muted mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-market-text">No orders yet</h2>
          <p className="text-sm text-market-muted mt-1">
            Explore the beverage market and place your first order to generate a shop collection bill.
          </p>
          <Link
            to="/customer/dashboard"
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-market-blue hover:bg-blue-500 text-xs font-semibold text-white"
          >
            Browse Beverages
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const canCancel =
              order.orderStatus === 'confirmed' ||
              order.orderStatus === 'ready_for_collection';

            return (
              <div
                key={order._id}
                className="bg-market-card border border-slate-800 rounded-xl p-5 sm:p-6 shadow-lg"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-800">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono font-bold text-sm text-market-text">
                        {order.billNumber}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                          ORDER_BADGE[order.orderStatus] || ORDER_BADGE.confirmed
                        }`}
                      >
                        {order.orderStatus === 'completed' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : order.orderStatus === 'cancelled' ? (
                          <XCircle className="h-3.5 w-3.5" />
                        ) : (
                          <Clock className="h-3.5 w-3.5" />
                        )}
                        {ORDER_TEXT[order.orderStatus] || order.orderStatus}
                      </span>
                      {order.orderStatus !== 'cancelled' && (
                        <span className="px-2.5 py-0.5 rounded bg-market-bg border border-slate-700 font-mono text-xs text-market-green">
                          Pickup #{order.collectionCode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-market-muted mt-1">
                      Placed on {new Date(order.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-xs text-market-muted">Locked Bill Total</p>
                    <p className="text-2xl font-bold font-mono text-market-text">
                      {formatINR(order.totalAmount)}
                    </p>
                  </div>
                </div>

                {/* Snapshot Line Items */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-4">
                  {(order.items || []).map((item, idx) => (
                    <div
                      key={item.productId || idx}
                      className="rounded-lg bg-market-bg/80 border border-slate-800 px-3.5 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-semibold text-market-text">{item.productName}</p>
                        <p className="text-market-muted font-mono">
                          {item.quantity} × {formatINR(item.unitPrice)}
                        </p>
                      </div>
                      <p className="font-mono font-bold text-market-text">
                        {formatINR(item.lineTotal)}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-end gap-2.5 mt-4 pt-4 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setSelectedBill(order)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-market-text cursor-pointer"
                  >
                    <Receipt className="h-3.5 w-3.5 text-market-blue" />
                    View Bill / Receipt
                  </button>

                  {canCancel && (
                    <button
                      type="button"
                      disabled={busyId === order._id}
                      onClick={() => handleCancelOrder(order)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-market-red/10 hover:bg-market-red/20 border border-market-red/30 text-xs font-semibold text-market-red cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {busyId === order._id ? 'Cancelling...' : 'Cancel Order'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <OrderReceiptModal
        isOpen={Boolean(selectedBill)}
        order={selectedBill}
        onClose={() => setSelectedBill(null)}
      />
    </DashboardShell>
  );
}
