import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BellRing,
  Bluetooth,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Phone,
  Printer,
  QrCode,
  ShieldCheck,
  Trash2,
  Tv,
  User,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import NewDayResetModal from '../../components/analytics/NewDayResetModal';
import LiveTvQrModal from '../../components/common/LiveTvQrModal';
import OrderReceiptModal from '../../components/orders/OrderReceiptModal';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import { changePassword, updateProfile } from '../../services/auth.service';
import { updateSirenAlertDuration, updateTvSyncInterval } from '../../services/product.service';
import {
  connectBluetoothPrinter,
  disconnectBluetoothPrinter,
  formatReceiptForEscPos,
  getConnectedBluetoothPrinter,
  isBluetoothSupported,
  printEscPosText,
  reconnectSavedBluetoothPrinter,
} from '../../utils/bluetoothPrinter';

export default function CustomerProfilePage() {
  const navigate = useNavigate();
  const { user, updateLocalUser, logout } = useAuth();
  const { tvSyncIntervalSec, sirenAlertDurationSec, refreshShopSettings } = useSocket();
  const { showError, showSuccess } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [syncSecondsInput, setSyncSecondsInput] = useState(String(tvSyncIntervalSec || 30));
  const [savingSync, setSavingSync] = useState(false);
  const [sirenSecondsInput, setSirenSecondsInput] = useState(String(sirenAlertDurationSec || 5));
  const [savingSirenTime, setSavingSirenTime] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState(null);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [mobileSection, setMobileSection] = useState(null); // null | 'profile' | 'password' | 'livetv' | 'printer'
  const btSupported = isBluetoothSupported();
  const [btDevice, setBtDevice] = useState(() => getConnectedBluetoothPrinter());
  const [btConnecting, setBtConnecting] = useState(false);
  const [btTesting, setBtTesting] = useState(false);
  const [btError, setBtError] = useState('');
  const [testReceiptOrder, setTestReceiptOrder] = useState(null);

  useEffect(() => {
    const syncPrinter = (event) => {
      const nextName = event?.detail?.name ?? getConnectedBluetoothPrinter();
      setBtDevice(nextName);
    };
    window.addEventListener('se:bt-printer-changed', syncPrinter);
    reconnectSavedBluetoothPrinter()
      .then((name) => {
        if (name) setBtDevice(name);
      })
      .catch(() => {});
    return () => window.removeEventListener('se:bt-printer-changed', syncPrinter);
  }, []);

  const buildSampleTestOrder = () => ({
    _id: `test-${Date.now()}`,
    billNumber: 'TEST-001',
    collectionCode: 'T01',
    fulfillmentMode: 'walk_in',
    paymentMethod: 'cash',
    createdAt: new Date().toISOString(),
    customerName: 'Test Print',
    items: [{ productName: 'Sample Item', quantity: 1, unitPrice: 25, lineTotal: 25 }],
    subtotalAmount: 25,
    discountAmount: 0,
    totalAmount: 25,
  });

  const handleConnectBluetooth = async () => {
    setBtConnecting(true);
    setBtError('');
    try {
      const name = await connectBluetoothPrinter();
      setBtDevice(name);
      showSuccess(`Bluetooth printer connected: ${name}`);
    } catch (err) {
      const msg = err?.message || 'Could not connect Bluetooth printer.';
      setBtError(msg);
      showError(msg, 'Bluetooth Connection');
    } finally {
      setBtConnecting(false);
    }
  };

  const handleDisconnectBluetooth = () => {
    disconnectBluetoothPrinter();
    setBtDevice(null);
    setBtError('');
    showSuccess('Bluetooth printer disconnected');
  };

  const handleTestBluetoothPrint = async () => {
    setBtTesting(true);
    setBtError('');
    try {
      const sampleOrder = {
        billNumber: 'TEST-001',
        collectionCode: 'T01',
        fulfillmentMode: 'walk_in',
        paymentMethod: 'cash',
        createdAt: new Date().toISOString(),
        customerName: 'Test Print',
        items: [{ productName: 'Sample Item', quantity: 1, lineTotal: 25 }],
        totalAmount: 25,
      };
      const text = formatReceiptForEscPos(sampleOrder, activeTemplate || {});
      await printEscPosText(text);
      setBtDevice(getConnectedBluetoothPrinter());
      showSuccess('Test receipt sent to Bluetooth printer!');
    } catch (err) {
      const msg = err?.message || 'Bluetooth test print failed.';
      setBtError(msg);
      showError(msg, 'Bluetooth Print Failed');
    } finally {
      setBtTesting(false);
    }
  };

  useEffect(() => {
    const loadPublicSettings = () => {
      api
        .get('/settings/public', { params: { t: Date.now() } })
        .then((res) => {
          if (res?.data?.printerTemplate) {
            setActiveTemplate(res.data.printerTemplate);
          }
        })
        .catch(() => {});
    };
    loadPublicSettings();
    const onPwaRefresh = () => {
      loadPublicSettings();
      refreshShopSettings();
    };
    window.addEventListener('se:pwa-refresh', onPwaRefresh);
    return () => window.removeEventListener('se:pwa-refresh', onPwaRefresh);
  }, [refreshShopSettings]);

  useEffect(() => {
    setName(user?.name || '');
    setPhone(user?.phone || '');
  }, [user]);

  useEffect(() => {
    if (Number.isFinite(Number(tvSyncIntervalSec)) && Number(tvSyncIntervalSec) >= 5) {
      setSyncSecondsInput(String(tvSyncIntervalSec));
    }
  }, [tvSyncIntervalSec]);

  useEffect(() => {
    if (Number.isFinite(Number(sirenAlertDurationSec)) && Number(sirenAlertDurationSec) >= 2) {
      setSirenSecondsInput(String(sirenAlertDurationSec));
    }
  }, [sirenAlertDurationSec]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const response = await updateProfile({ name: name.trim(), phone: phone.trim() });
      updateLocalUser(response.data.user);
      showSuccess('Your profile details have been saved.', 'Profile Updated');
    } catch (err) {
      showError(err.message, 'Profile Update Failed');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();

    if (newPassword !== confirmPassword) {
      showError('New password and confirmation do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showSuccess('Password updated successfully.', 'Password Changed');
    } catch (err) {
      showError(err.message, 'Password Change Failed');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveSyncTime = async (e) => {
    e.preventDefault();
    const parsed = Math.round(Number(syncSecondsInput));
    if (!Number.isFinite(parsed) || parsed < 5 || parsed > 3600) {
      showError('Please enter a sync time between 5 and 3600 seconds.', 'Invalid Sync Time');
      return;
    }

    setSavingSync(true);
    try {
      await updateTvSyncInterval({ tvSyncIntervalSec: parsed });
      await refreshShopSettings();
      showSuccess(`Live TV sync time updated to ${parsed} seconds.`, 'Sync Time Updated');
    } catch (err) {
      showError(err.message || 'Unable to update sync time.', 'Update Failed');
    } finally {
      setSavingSync(false);
    }
  };

  const handleSaveSirenDuration = async (e) => {
    e.preventDefault();
    const parsed = Math.round(Number(sirenSecondsInput));
    if (!Number.isFinite(parsed) || parsed < 2 || parsed > 120) {
      showError(
        'Please enter an alert display time between 2 and 120 seconds.',
        'Invalid Alert Time'
      );
      return;
    }

    setSavingSirenTime(true);
    try {
      await updateSirenAlertDuration({ sirenAlertDurationSec: parsed });
      await refreshShopSettings();
      showSuccess(
        `Live TV alert duration updated to ${parsed} seconds.`,
        'Alert Timing Updated'
      );
    } catch (err) {
      showError(err.message || 'Unable to update alert timing.', 'Update Failed');
    } finally {
      setSavingSirenTime(false);
    }
  };

  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Active Account';

  return (
    <DashboardShell
      title="Settings"
      description="Update counter profile, password, and Live TV dashboard sync & alert timings."
    >
      <div className="space-y-6">
        {/* Account Overview Banner */}
        <div
          className={`${
            mobileSection === null ? 'flex' : 'hidden'
          } rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm flex-col sm:flex-row sm:items-center sm:justify-between gap-4`}
        >
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-[#047857] to-[#047857] text-white flex items-center justify-center text-xl font-extrabold shadow-sm overflow-hidden shrink-0">
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user?.name || 'Profile'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                (user?.name || 'C').slice(0, 1).toUpperCase()
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold text-[#0F172A]">{user?.name}</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-[#ECFDF5] text-[#047857] border border-[#047857]/25">
                  Counter Staff
                </span>
              </div>
              <p className="text-xs text-[#475569] mt-0.5 flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#047857]" />
                {user?.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="text-xs text-[#475569] bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-4 py-2.5">
              <span className="block text-[10px] uppercase font-semibold tracking-wider">Member Since</span>
              <span className="font-bold text-[#0F172A]">{memberSince}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login', { replace: true });
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FEF2F2] hover:bg-red-100 border border-[#FECACA] text-xs font-extrabold text-[#DC2626] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Settings Menu Cards (Desktop & Mobile) */}
        {mobileSection === null ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                key: 'profile',
                title: 'Personal Details',
                subtitle: 'Update counter staff name and phone number',
                icon: User,
                iconBg: 'bg-[#ECFDF5] text-[#047857]',
              },
              {
                key: 'password',
                title: 'Update Password',
                subtitle: 'Change your Snack Exchange login password',
                icon: ShieldCheck,
                iconBg: 'bg-[#ECFDF5] text-[#047857]',
              },
              {
                key: 'livetv',
                title: 'Live TV & Display Settings',
                subtitle: 'Sync time, siren time, Public Display TV, QR & reset',
                icon: Tv,
                iconBg: 'bg-[#ECFDF5] text-[#047857]',
              },
              {
                key: 'printer',
                title: 'Bluetooth & Receipt Printer',
                subtitle: btDevice
                  ? `Connected: ${btDevice}`
                  : 'Connect Bluetooth thermal printer & view layout',
                icon: Printer,
                iconBg: 'bg-[#ECFDF5] text-[#047857]',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setMobileSection(item.key)}
                  className="w-full rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] active:scale-[0.99] p-4 shadow-sm flex items-center justify-between gap-3 text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`h-11 w-11 rounded-xl ${item.iconBg} flex items-center justify-center shrink-0`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#0F172A]">{item.title}</p>
                      <p className="text-xs text-[#475569] truncate mt-0.5">{item.subtitle}</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#047857] shrink-0" />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileSection(null)}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-2xl bg-red-600 hover:bg-red-700 text-base font-extrabold text-white shadow-md cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" />
              <span>All Settings</span>
            </button>
          </div>
        )}

        {/* Selected Setting Panel */}
        <div className="grid grid-cols-1 gap-6">
          {/* Edit Profile Form */}
          <form
            onSubmit={handleSaveProfile}
            className={`${
              mobileSection === 'profile' ? 'block' : 'hidden'
            } rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm space-y-4 max-w-2xl`}
          >
            <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
              <User className="h-4 w-4 text-[#047857]" />
              <h3 className="text-base font-bold text-[#0F172A]">Personal Details</h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Full Name</label>
              <div className="relative">
                <User className="h-4 w-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none pl-10 pr-4 py-2.5 text-sm text-[#0F172A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Phone Number</label>
              <div className="relative">
                <Phone className="h-4 w-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none pl-10 pr-4 py-2.5 text-sm text-[#0F172A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Email Address (Read-only)
              </label>
              <input
                type="email"
                value={user?.email || ''}
                disabled
                className="w-full rounded-xl bg-gray-100 border border-[#E2E8F0] px-4 py-2.5 text-sm text-[#475569] cursor-not-allowed"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full rounded-xl bg-gradient-to-r from-[#047857] to-[#047857] hover:brightness-95 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all cursor-pointer disabled:opacity-60"
            >
              {savingProfile ? 'Saving Changes...' : 'Save Profile'}
            </button>
          </form>

          {/* Change Password Form */}
          <form
            onSubmit={handleChangePassword}
            className={`${
              mobileSection === 'password' ? 'block' : 'hidden'
            } rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm space-y-4 max-w-2xl`}
          >
            <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
              <ShieldCheck className="h-4 w-4 text-[#047857]" />
              <h3 className="text-base font-bold text-[#0F172A]">Change Password</h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Current Password
              </label>
              <div className="relative">
                <KeyRound className="h-4 w-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showCurrent ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none pl-10 pr-10 py-2.5 text-sm text-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                New Password
              </label>
              <div className="relative">
                <KeyRound className="h-4 w-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none pl-10 pr-10 py-2.5 text-sm text-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none px-4 py-2.5 text-sm text-[#0F172A]"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="w-full rounded-xl bg-[#0F172A] hover:bg-[#047857] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {savingPassword ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </div>

        {/* Live TV Dashboard Settings */}
        <div
          className={`${
            mobileSection === 'livetv' ? 'block' : 'hidden'
          } rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm space-y-4`}
        >
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <Tv className="h-4 w-4 text-[#047857]" />
            <h3 className="text-base font-bold text-[#0F172A]">Live TV Dashboard Settings</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              onSubmit={handleSaveSyncTime}
              className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-4 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#047857]" />
                <div>
                  <label
                    htmlFor="settings-sync-seconds"
                    className="block text-sm font-bold text-[#0F172A]"
                  >
                    Sync Time (sec)
                  </label>
                  <p className="text-xs text-[#475569]">
                    How often the Live TV dashboard refreshes &amp; rotates (5–3600 sec).
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="settings-sync-seconds"
                  type="number"
                  min={5}
                  max={3600}
                  step={1}
                  value={syncSecondsInput}
                  onChange={(e) => setSyncSecondsInput(e.target.value)}
                  className="flex-1 rounded-xl bg-white border border-[#E2E8F0] focus:border-[#047857] focus:outline-none px-3 py-2 text-sm font-mono font-bold text-[#0F172A]"
                />
                <button
                  type="submit"
                  disabled={savingSync}
                  className="rounded-xl bg-[#047857] hover:brightness-95 px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {savingSync ? 'Saving...' : 'Save Sync Time'}
                </button>
              </div>
            </form>

            <form
              onSubmit={handleSaveSirenDuration}
              className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-4 space-y-3"
            >
              <div className="flex items-center gap-2">
                <BellRing className="h-4 w-4 text-red-500" />
                <div>
                  <label
                    htmlFor="settings-alert-seconds"
                    className="block text-sm font-bold text-[#0F172A]"
                  >
                    Siren / Alert Time (sec)
                  </label>
                  <p className="text-xs text-[#475569]">
                    How long the Live TV price-break siren spotlight stays visible (2–120 sec).
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="settings-alert-seconds"
                  type="number"
                  min={2}
                  max={120}
                  step={1}
                  value={sirenSecondsInput}
                  onChange={(e) => setSirenSecondsInput(e.target.value)}
                  className="flex-1 rounded-xl bg-white border border-[#E2E8F0] focus:border-[#047857] focus:outline-none px-3 py-2 text-sm font-mono font-bold text-[#0F172A]"
                />
                <button
                  type="submit"
                  disabled={savingSirenTime}
                  className="rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {savingSirenTime ? 'Saving...' : 'Save Siren Time'}
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-xl bg-[#F1F5F9] border border-[#047857]/25 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#047857]/15 text-[#047857] flex items-center justify-center shrink-0">
                <Tv className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#0F172A]">Public Display TV</p>
                <p className="text-xs text-[#475569]">
                  Launch the live customer-facing price board &amp; siren display screen.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                to="/tv"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F172A] hover:bg-[#047857] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors"
              >
                <span>Open Public Display TV</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setQrModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#ECFDF5] hover:bg-[#A7F3D0] border border-[#047857]/25 px-3.5 py-2.5 text-xs font-bold text-[#047857] shadow-sm cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>Live TV QR</span>
              </button>
              <button
                type="button"
                onClick={() => setResetModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-600 shadow-sm cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>New Day Reset</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bluetooth Printer & Active Printer Template (Read-Only, Fixed by Shop Owner) */}
        <div
          className={`${
            mobileSection === 'printer' ? 'block' : 'hidden'
          } rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm space-y-5`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <Bluetooth className="h-4 w-4 text-[#047857]" />
              <h3 className="text-base font-bold text-[#0F172A]">
                Bluetooth Thermal Printer
              </h3>
            </div>
            {btDevice ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#047857] border border-[#047857]/30 text-[11px] font-bold">
                Connected: {btDevice}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold">
                Not Connected
              </span>
            )}
          </div>

          {!btSupported && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Web Bluetooth is not supported in this browser. Open this app in Chrome or Edge on Android/Desktop (HTTPS) for direct Bluetooth printing, or use <strong>System / PDF Test Print</strong> below.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            {btSupported && !btDevice && (
              <button
                type="button"
                onClick={handleConnectBluetooth}
                disabled={btConnecting}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-bold shadow-sm transition-all disabled:opacity-60 cursor-pointer"
              >
                <Bluetooth className="h-4 w-4" />
                {btConnecting ? 'Connecting...' : 'Connect Bluetooth Printer'}
              </button>
            )}

            {btSupported && (
              <button
                type="button"
                onClick={handleTestBluetoothPrint}
                disabled={btTesting}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition-all disabled:opacity-60 cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                {btTesting ? 'Printing...' : 'Bluetooth Test Print'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setTestReceiptOrder(buildSampleTestOrder())}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-[#E2E8F0] hover:bg-slate-50 text-[#0F172A] text-xs font-bold transition-all cursor-pointer"
            >
              <Printer className="h-4 w-4 text-[#047857]" />
              System / PDF Test Print
            </button>

            {btSupported && btDevice && (
              <>
                <button
                  type="button"
                  onClick={handleConnectBluetooth}
                  disabled={btConnecting}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-[#E2E8F0] hover:bg-slate-50 text-[#0F172A] text-xs font-bold transition-all disabled:opacity-60 cursor-pointer"
                >
                  Switch Printer
                </button>
                <button
                  type="button"
                  onClick={handleDisconnectBluetooth}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] hover:bg-red-100 text-[#DC2626] text-xs font-bold transition-all cursor-pointer"
                >
                  Disconnect
                </button>
              </>
            )}
          </div>

          {btError && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#DC2626]">
              {btError}
            </div>
          )}

          {activeTemplate && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-b border-[#E2E8F0] py-3">
                <div className="flex items-center gap-2">
                  <Printer className="h-4 w-4 text-[#047857]" />
                  <h3 className="text-base font-bold text-[#0F172A]">
                    Active Receipt Printer Template
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#047857] border border-[#047857]/30 text-[11px] font-bold">
                  <Lock className="h-3 w-3" />
                  Fixed by Shop Owner
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3">
                  <span className="text-[10px] font-bold uppercase text-[#475569]">Template Name</span>
                  <p className="font-bold text-[#0F172A] mt-0.5">{activeTemplate.name || 'Default Counter Receipt'}</p>
                </div>
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3">
                  <span className="text-[10px] font-bold uppercase text-[#475569]">Paper &amp; Alignment</span>
                  <p className="font-bold text-[#0F172A] mt-0.5">
                    {activeTemplate.paperWidth === '58mm' ? '2 inch' : activeTemplate.paperWidth === '80mm' ? '3 inch' : (activeTemplate.paperWidth || '2 inch')} • {activeTemplate.align === 'left' ? 'Left' : 'Center'}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3">
                  <span className="text-[10px] font-bold uppercase text-[#475569]">Header Title</span>
                  <p className="font-bold text-[#0F172A] mt-0.5">{activeTemplate.storeName || 'SNACK EXCHANGE'}</p>
                </div>
              </div>
              {activeTemplate.address && (
                <p className="text-xs text-[#475569]">
                  <span className="font-semibold text-[#0F172A]">Receipt Address:</span> {activeTemplate.address}
                </p>
              )}
            </>
          )}
        </div>
      </div>

      <LiveTvQrModal open={qrModalOpen} onClose={() => setQrModalOpen(false)} />
      <OrderReceiptModal
        isOpen={Boolean(testReceiptOrder)}
        order={testReceiptOrder}
        onClose={() => setTestReceiptOrder(null)}
      />
      <NewDayResetModal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        onCompleted={() => refreshShopSettings()}
      />
    </DashboardShell>
  );
}
