import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, LogOut } from 'lucide-react';
import SnackExchangeLogo from '../components/common/SnackExchangeLogo';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { getDashboardPathByRole } from '../utils/roleRedirect';

function CounterPinGate() {
  const { user, verifyCounterPinCode, logout } = useAuth();
  const { showError, showSuccess } = useToast();
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clean = pin.replace(/\D/g, '');
    if (!/^\d{6}$/.test(clean)) {
      setErrorMsg('Please enter the 6-digit Snack Exchange password.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await verifyCounterPinCode(clean);
      showSuccess('Counter access unlocked!', 'Verified');
    } catch (err) {
      const msg = err.message || 'Incorrect 6-digit Snack Exchange password.';
      setErrorMsg(msg);
      showError(msg, 'Verification Failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4FCF5] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E7EB] p-7 shadow-xl space-y-5">
        <div className="flex items-center justify-between">
          <SnackExchangeLogo />
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] hover:text-[#EF4444] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <div className="h-11 w-11 rounded-xl bg-[#EAFCE2] flex items-center justify-center shrink-0">
            <KeyRound className="h-5 w-5 text-[#4CBB17]" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-[#113819]">
              Enter Snack Exchange Password
            </h1>
            <p className="text-xs text-[#6B7280]">
              Signed in as <span className="font-semibold text-[#113819]">{user?.email || user?.name}</span>. Enter the 6-digit password set by the Shop Owner to continue.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="counter-pin-input"
              className="block text-xs font-bold uppercase tracking-wide text-[#6B7280] mb-1.5"
            >
              6-Digit Snack Exchange Password
            </label>
            <div className="relative">
              <input
                id="counter-pin-input"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={6}
                autoFocus
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="••••••"
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] focus:border-[#4CBB17] focus:bg-white focus:outline-none px-4 py-3 pr-11 text-center text-xl font-mono font-extrabold tracking-[0.45em] text-[#113819]"
                required
              />
              <button
                type="button"
                onClick={() => setShowPin((s) => !s)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#113819] cursor-pointer"
                aria-label="Toggle password visibility"
              >
                {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errorMsg && <p className="mt-1.5 text-xs font-semibold text-[#EF4444]">{errorMsg}</p>}
          </div>

          <button
            type="submit"
            disabled={submitting || pin.length !== 6}
            className="w-full rounded-xl bg-[#4CBB17] hover:brightness-95 px-4 py-3 text-sm font-bold text-white shadow-sm transition-all cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Verifying...' : 'Verify & Access Counter'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function ProtectedRoute({ allowedRoles, children }) {
  const { isAuthenticated, loading, user, counterPinRequired } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4FCF5] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-[#6B7280]">
          <div className="h-8 w-8 rounded-full border-2 border-[#4CBB17] border-t-transparent animate-spin" />
          <p className="text-sm font-medium">Verifying session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardPathByRole(user.role)} replace />;
  }

  if (counterPinRequired) {
    return <CounterPinGate />;
  }

  return children;
}
