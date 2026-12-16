import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Trash2,
  XCircle,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import OrderReceiptModal from '../../components/orders/OrderReceiptModal';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import { cancelMyOrder, deleteAllMyOrders, deleteMyOrder, getMyOrders } from '../../services/order.service';
import { formatINR } from '../../utils/currency';

const ORDER_BADGE = {
  confirmed: 'bg-[#EAFCE2] text-[#4CBB17] border-[#4CBB17]/25',
  ready_for_collection: 'bg-amber-50 text-amber-700 border-amber-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
};

const ORDER_TEXT = {
  confirmed: 'Confirmed — Preparing',
  ready_for_collection: 'Ready for Pickup',
  completed: 'Paid & Completed',
  cancelled: 'Cancelled',
};

export default function MyOrdersPage() {
  const { socket, connected: socketConnected } = useSocket();
  const { showError, showInfo, showSuccess } = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [deletingAll, setDeletingAll] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState(null); // { kind: 'single', order } | { kind: 'all' }
  const [selectedBill, setSelectedBill] = useState(null);

  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const response = await getMyOrders();
      setOrders(response.data.orders || []);
    } catch (err) {
      if (!silent) {
        showError(err.message, 'Failed to Load Orders');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [showError]);

  useEffect(() => {
    loadOrders();
    const onPwaRefresh = () => loadOrders({ silent: true });
    window.addEventListener('se:pwa-refresh', onPwaRefresh);
    if (socketConnected) {
      return () => window.removeEventListener('se:pwa-refresh', onPwaRefresh);
    }
    const poll = setInterval(() => loadOrders({ silent: true }), 20000);
    return () => {
      clearInterval(poll);
      window.removeEventListener('se:pwa-refresh', onPwaRefresh);
    };
  }, [loadOrders, socketConnected]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleNewOrder = ({ order }) => {
      if (!order) return;
      setOrders((prev) =>
        prev.some((o) => o._id === order._id) ? prev : [order, ...prev]
      );
    };

    const handleOrderStatus = ({ order }) => {
      if (!order) return;
      setOrders((prev) =>
        prev.map((o) => (o._id === order._id ? order : o))
      );
      setSelectedBill((prev) => (prev && prev._id === order._id ? order : prev));
      showInfo(
        `Bill #${order.billNumber}: ${ORDER_TEXT[order.orderStatus] || order.orderStatus}`,
        'Order Status Updated'
      );
    };

    const handleReset = () => {
      loadOrders({ silent: true });
    };

    socket.on('newOrder', handleNewOrder);
    socket.on('orderStatusUpdated', handleOrderStatus);
    socket.on('shopDataReset', handleReset);

    return () => {
      socket.off('newOrder', handleNewOrder);
      socket.off('orderStatusUpdated', handleOrderStatus);
      socket.off('shopDataReset', handleReset);
    };
  }, [socket, showInfo, loadOrders]);

  const handleCancelOrder = async (order) => {
    setBusyId(order._id);
    try {
      await cancelMyOrder(order._id, 'Cancelled by customer');
      showSuccess('Order cancelled and reserved bottles returned to stock.', 'Order Cancelled');
      await loadOrders();
    } catch (err) {
      showError(err.message, 'Cancel Failed');
    } finally {
      setBusyId('');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteDialog) return;
    if (deleteDialog.kind === 'single') {
      const order = deleteDialog.order;
      setBusyId(order._id);
      try {
        await deleteMyOrder(order._id);
        setOrders((prev) => prev.filter((o) => o._id !== order._id));
        showSuccess(`Deleted bill ${order.billNumber || ''}.`, 'Bill Deleted');
        setDeleteDialog(null);
      } catch (err) {
        showError(err.message || 'Unable to delete bill.', 'Delete Failed');
      } finally {
        setBusyId('');
      }
    } else {
      setDeletingAll(true);
      try {
        await deleteAllMyOrders();
        setOrders([]);
        showSuccess('All bills deleted from billing history.', 'Bills Cleared');
        setDeleteDialog(null);
      } catch (err) {
        showError(err.message || 'Unable to delete all bills.', 'Delete Failed');
      } finally {
        setDeletingAll(false);
      }
    }
  };

  return (
    <DashboardShell
      title="Counter Bill History"
      description="Inspect generated counter bills, reprint receipts, and review completed sales."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {orders.length > 0 && (
            <button
              type="button"
              disabled={deletingAll}
              onClick={() => setDeleteDialog({ kind: 'all' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-bold text-red-600 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{deletingAll ? 'Deleting...' : 'Delete All Bills'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => loadOrders()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E5E7EB] text-xs font-semibold text-[#113819] shadow-sm cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#4CBB17] ${loading ? 'animate-spin' : ''}`} />
            Refresh Bills
          </button>
        </div>
      }
    >
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((s) => (
            <div
              key={s}
              className="h-36 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-12 text-center shadow-sm">
          <ShoppingBag className="h-10 w-10 text-[#4CBB17] mx-auto mb-3" />
          <h2 className="text-lg font-bold text-[#113819]">No bills generated yet</h2>
          <p className="text-sm text-[#6B7280] mt-1">
            Adjust beverage counts on the counter billing screen and click BUY NOW to generate your first bill.
          </p>
          <Link
            to="/customer/dashboard"
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#4CBB17] to-[#4CBB17] hover:brightness-95 text-xs font-bold text-[#113819] shadow-md shadow-[#4CBB17]/20"
          >
            Open Counter Billing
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
                className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 shadow-sm"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#E5E7EB]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono font-bold text-sm text-[#113819]">
                        {order.billNumber}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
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
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#EAFCE2] border border-[#4CBB17]/25 font-mono text-xs font-bold text-[#4CBB17]">
                          Token #{order.collectionCode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6B7280] mt-1">
                      Placed on {new Date(order.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-xs text-[#6B7280]">Locked Bill Total</p>
                    <p className="text-2xl font-extrabold font-mono text-[#113819]">
                      {formatINR(order.totalAmount)}
                    </p>
                  </div>
                </div>

                {/* Snapshot Line Items */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-4">
                  {(order.items || []).map((item, idx) => (
                    <div
                      key={item.productId || idx}
                      className="rounded-xl bg-[#F4FCF5] border border-[#E5E7EB] px-3.5 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-bold text-[#113819]">{item.productName}</p>
                        <p className="text-[#6B7280] font-mono">
                          {item.quantity} × {formatINR(item.unitPrice)}
                        </p>
                      </div>
                      <p className="font-mono font-bold text-[#113819]">
                        {formatINR(item.lineTotal)}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-end gap-2.5 mt-4 pt-4 border-t border-[#E5E7EB]">
                  <button
                    type="button"
                    onClick={() => setSelectedBill(order)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAFCE2] hover:bg-[#E9DFFE] border border-[#4CBB17]/20 text-xs font-semibold text-[#4CBB17] cursor-pointer"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    View Bill / Receipt
                  </button>

                  {canCancel && (
                    <button
                      type="button"
                      disabled={busyId === order._id}
                      onClick={() => handleCancelOrder(order)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-semibold text-red-600 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {busyId === order._id ? 'Cancelling...' : 'Cancel Order'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyId === order._id}
                    onClick={() => setDeleteDialog({ kind: 'single', order })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-red-50 border border-red-200 text-xs font-semibold text-red-600 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {busyId === order._id ? 'Deleting...' : 'Delete Bill'}
                  </button>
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

      {deleteDialog && (
        <div className="fixed inset-0 z-50 bg-[#113819]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden">
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                  <Trash2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#113819]">
                    {deleteDialog.kind === 'all'
                      ? 'Delete All Bills?'
                      : `Delete Bill ${deleteDialog.order?.billNumber || ''}?`}
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-1 leading-relaxed">
                    {deleteDialog.kind === 'all'
                      ? `This will permanently remove all ${orders.length} bills from Counter Billing History.`
                      : 'This will permanently remove this bill from Counter Billing History.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  disabled={Boolean(busyId) || deletingAll}
                  onClick={() => setDeleteDialog(null)}
                  className="px-4 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs font-bold text-[#113819] hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyId) || deletingAll}
                  onClick={handleConfirmDelete}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    {Boolean(busyId) || deletingAll
                      ? 'Deleting...'
                      : deleteDialog.kind === 'all'
                        ? 'Yes, Delete All'
                        : 'Yes, Delete Bill'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
