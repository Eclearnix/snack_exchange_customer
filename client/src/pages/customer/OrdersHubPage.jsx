import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Inbox,
  Phone,
  Printer,
  QrCode,
  RefreshCw,
  Trash2,
  User,
  XCircle,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import MenuCardBooklet from '../../components/menu/MenuCardBooklet';
import { MenuCardQrModal } from '../../components/common/LiveTvQrModal';
import OrderReceiptModal from '../../components/orders/OrderReceiptModal';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  deleteIncomingMenuOrder,
  getIncomingMenuOrders,
  respondMenuOrderRequest,
} from '../../services/order.service';
import { formatINR } from '../../utils/currency';

export default function OrdersHubPage() {
  const { socket } = useSocket();
  const { showError, showSuccess } = useToast();
  const [section, setSection] = useState(null); // null | 'menu' | 'incoming'
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [qrOpen, setQrOpen] = useState(false);
  const [printOrder, setPrintOrder] = useState(null);

  const buildPrintableOrder = (order) => ({
    _id: order.billedOrderId || order._id,
    billNumber: order.billNumber || order.requestCode,
    collectionCode: order.requestCode,
    fulfillmentMode: 'walk_in',
    paymentMethod: 'counter_cash',
    createdAt: order.respondedAt || order.createdAt || new Date().toISOString(),
    customerName: order.customerName,
    customerPhone: order.customerPhone || '',
    items: (order.items || []).map((i) => ({
      productName: i.productName,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      lineTotal: i.lineTotal,
    })),
    subtotalAmount: order.totalAmount,
    discountAmount: 0,
    totalAmount: order.totalAmount,
  });

  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const res = await getIncomingMenuOrders();
      setOrders(Array.isArray(res?.data?.orders) ? res.data.orders : []);
    } catch {
      // Keep current list on transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
    const poll = setInterval(() => loadOrders({ silent: true }), 8000);
    return () => clearInterval(poll);
  }, [loadOrders]);

  useEffect(() => {
    if (!socket) return undefined;
    const onCreated = (order) => {
      if (!order?._id) return;
      setOrders((prev) => [order, ...prev.filter((o) => String(o._id) !== String(order._id))]);
    };
    const onUpdated = (order) => {
      if (!order?._id) return;
      setOrders((prev) =>
        prev.map((o) => (String(o._id) === String(order._id) ? order : o))
      );
    };
    const onDeleted = (payload) => {
      if (!payload?._id) return;
      setOrders((prev) => prev.filter((o) => String(o._id) !== String(payload._id)));
    };
    socket.on('menu-order:created', onCreated);
    socket.on('menu-order:updated', onUpdated);
    socket.on('menu-order:deleted', onDeleted);
    return () => {
      socket.off('menu-order:created', onCreated);
      socket.off('menu-order:updated', onUpdated);
      socket.off('menu-order:deleted', onDeleted);
    };
  }, [socket]);

  useEffect(() => {
    const onShellBack = (e) => {
      if (section) {
        e.preventDefault();
        setSection(null);
      }
    };
    window.addEventListener('se:pwa-back', onShellBack);
    return () => window.removeEventListener('se:pwa-back', onShellBack);
  }, [section]);

  const pendingCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );

  const handleRespond = async (order, action) => {
    setBusyId(`${order._id}:${action}`);
    try {
      const res = await respondMenuOrderRequest(order._id, action);
      const updated = res?.data?.orderRequest;
      if (updated) {
        setOrders((prev) =>
          prev.map((o) => (String(o._id) === String(updated._id) ? updated : o))
        );
      }
      showSuccess(
        action === 'accept'
          ? `Order ${order.requestCode} accepted & customer notified.`
          : `Order ${order.requestCode} rejected.`,
        action === 'accept' ? 'Order Confirmed' : 'Order Rejected'
      );
    } catch (err) {
      showError(err.message || 'Could not update order request.');
    } finally {
      setBusyId('');
    }
  };

  const handleDeleteOrder = async (order) => {
    setBusyId(`${order._id}:delete`);
    try {
      await deleteIncomingMenuOrder(order._id);
      setOrders((prev) => prev.filter((o) => String(o._id) !== String(order._id)));
      showSuccess(`Incoming order ${order.requestCode} deleted.`, 'Order Deleted');
    } catch (err) {
      showError(err.message || 'Could not delete incoming order.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <DashboardShell
      title={
        section === 'menu'
          ? 'Menu Card'
          : section === 'incoming'
            ? 'Incoming Orders'
            : 'Orders'
      }
      description={
        section === 'menu'
          ? 'Digital menu booklet displaying categories, Veg & Non-Veg dishes, and live costs.'
          : section === 'incoming'
            ? 'Accept or reject QR menu order requests from customers.'
            : 'Open the digital Menu Card or manage Incoming Orders from QR customers.'
      }
      actions={
        <div className="flex items-center gap-2">
          {section === 'menu' && (
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-xs font-extrabold text-[#065F46] cursor-pointer"
            >
              <QrCode className="h-3.5 w-3.5 text-[#047857]" />
              <span>Menu Card QR</span>
            </button>
          )}
          {section === 'incoming' && (
            <button
              type="button"
              onClick={() => loadOrders()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#0F172A] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#047857] ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}
        </div>
      }
    >
      {!section ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => setSection('menu')}
            className="rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] p-5 text-left shadow-sm transition-all flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <span className="h-12 w-12 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] flex items-center justify-center shrink-0">
                <BookOpen className="h-6 w-6" />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">Menu Card</h2>
                <p className="text-xs text-[#475569] mt-0.5">
                  Browse categories, Veg/Non-Veg dishes, photos &amp; live prices.
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[#047857] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setSection('incoming')}
            className="rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] p-5 text-left shadow-sm transition-all flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <span className="relative h-12 w-12 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] flex items-center justify-center shrink-0">
                <Inbox className="h-6 w-6" />
                {pendingCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold flex items-center justify-center shadow-sm">
                    {pendingCount}
                  </span>
                )}
              </span>
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  Incoming Orders
                </h2>
                <p className="text-xs text-[#475569] mt-0.5">
                  {pendingCount > 0
                    ? `${pendingCount} pending QR order ${pendingCount === 1 ? 'request' : 'requests'}`
                    : 'View and accept or reject QR customer orders.'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[#047857] shrink-0" />
          </button>
        </div>
      ) : section === 'menu' ? (
        <>
          <MenuCardBooklet useShellBack />
          <MenuCardQrModal isOpen={qrOpen} onClose={() => setQrOpen(false)} />
        </>
      ) : (
        <div className="space-y-4">
          {loading && orders.length === 0 ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-32 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse" />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-10 text-center">
              <Inbox className="h-10 w-10 text-[#94A3B8] mx-auto mb-2" />
              <p className="text-sm font-bold text-[#0F172A]">No incoming QR orders yet</p>
              <p className="text-xs text-[#475569] mt-1">
                Orders submitted by customers scanning the Live TV Menu Card QR will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {orders.map((order) => {
                const isPending = order.status === 'pending';
                const isAccepted = order.status === 'accepted';
                return (
                  <div
                    key={order._id}
                    className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono font-extrabold text-[#047857]">
                          {order.requestCode}
                        </span>
                        <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-[#0F172A]">
                          <span className="inline-flex items-center gap-1 font-bold">
                            <User className="h-3.5 w-3.5 text-[#047857]" />
                            {order.customerName}
                          </span>
                          {order.customerPhone && (
                            <span className="inline-flex items-center gap-1 font-mono text-[#475569]">
                              <Phone className="h-3.5 w-3.5 text-[#047857]" />
                              {order.customerPhone}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                          isAccepted
                            ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                            : isPending
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        {order.status}
                      </span>
                    </div>

                    <div className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3 space-y-1.5">
                      {(order.items || []).map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#0F172A]">
                            {item.productName} × {item.quantity}
                          </span>
                          <span className="font-mono font-bold text-[#0F172A]">
                            {formatINR(item.lineTotal)}
                          </span>
                        </div>
                      ))}
                      <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-sm font-extrabold">
                        <span className="text-[#0F172A]">Total</span>
                        <span className="font-mono text-[#047857]">
                          {formatINR(order.totalAmount)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#475569]">
                        <Clock className="h-3 w-3" />
                        {new Date(order.createdAt).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>

                      {isPending ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={Boolean(busyId)}
                            onClick={() => handleRespond(order, 'reject')}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyId)}
                            onClick={() => handleRespond(order, 'accept')}
                            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Accept</span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyId)}
                            onClick={() => handleDeleteOrder(order)}
                            title="Delete incoming order"
                            className="inline-flex items-center justify-center h-8 w-8 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-[#475569]">
                            {isAccepted ? 'Confirmed to customer' : 'Declined'}
                          </span>
                          {isAccepted && (
                            <button
                              type="button"
                              onClick={() => setPrintOrder(buildPrintableOrder(order))}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-extrabold cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>Print</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={Boolean(busyId)}
                            onClick={() => handleDeleteOrder(order)}
                            title="Delete incoming order"
                            className="inline-flex items-center justify-center h-8 w-8 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <OrderReceiptModal
        isOpen={Boolean(printOrder)}
        order={printOrder}
        onClose={() => setPrintOrder(null)}
        autoPrintBluetooth
      />
    </DashboardShell>
  );
}
