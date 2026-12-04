import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RotateCcw,
} from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout';
import * as authService from '../../services/auth.service';
import { useToast } from '../../hooks/useToast';

const STEPS = [
  { id: 'email', label: 'Email' },
  { id: 'code', label: 'Verify Code' },
  { id: 'password', label: 'New Password' },
];

export default function ForgotPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { showError, showInfo, showSuccess } = useToast();

  const initialEmail = location.state?.email || '';
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [devCodeHint, setDevCodeHint] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const cleanEmail = email.trim().toLowerCase();

  const handleRequestCode = async (e) => {
    e?.preventDefault();
    if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      showError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    setDevCodeHint('');
    try {
      const response = await authService.forgotPassword({ email: cleanEmail });
      const data = response?.data || {};
      if (data.devCode) {
        setDevCodeHint(data.devCode);
        showInfo(
          `SMTP is not configured locally. Use dev code ${data.devCode}.`,
          'Local Dev Code'
        );
      } else {
        showSuccess(
          'If an account exists for that email, we sent a 6-digit verification code.',
          'Code Sent'
        );
      }
      setStep('code');
      setResendCooldown(45);
    } catch (err) {
      showError(err.message || 'Unable to send verification code.', 'Request Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0 || resending || submitting) return;
    setResending(true);
    setDevCodeHint('');
    try {
      const response = await authService.forgotPassword({ email: cleanEmail });
      const data = response?.data || {};
      if (data.devCode) {
        setDevCodeHint(data.devCode);
        showInfo(
          `SMTP is not configured locally. Use dev code ${data.devCode}.`,
          'New Dev Code'
        );
      } else {
        showSuccess('A fresh 6-digit verification code has been sent.', 'Code Resent');
      }
      setCode('');
      setResendCooldown(45);
    } catch (err) {
      showError(err.message || 'Failed to resend verification code.', 'Resend Failed');
    } finally {
      setResending(false);
    }
  };

  const handleVerifyCode = async (e) => {
    e.preventDefault();
    const trimmedCode = code.trim();
    if (!/^\d{6}$/.test(trimmedCode)) {
      showError('Please enter the 6-digit numeric verification code.');
      return;
    }

    setSubmitting(true);
    try {
      await authService.verifyResetCode({
        email: cleanEmail,
        code: trimmedCode,
      });
      showSuccess('Code verified. Choose a new password.', 'Verified');
      setStep('password');
    } catch (err) {
      showError(err.message || 'Invalid or expired verification code.', 'Verification Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await authService.resetPassword({
        email: cleanEmail,
        code: code.trim(),
        newPassword,
      });
      showSuccess('Your password has been reset. Please log in.', 'Password Updated');
      navigate('/login', {
        replace: true,
        state: { resetEmail: cleanEmail },
      });
    } catch (err) {
      showError(err.message || 'Unable to reset password.', 'Reset Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] focus:bg-white focus:border-[#6D3FE0] focus:ring-2 focus:ring-[#6D3FE0]/15 focus:outline-none pl-10 pr-3.5 py-2.5 text-sm text-[#1E1B4B] placeholder:text-gray-400 transition-all';

  const currentStepIndex = STEPS.findIndex((item) => item.id === step);

  const subtitleByStep = {
    email: 'Enter your account email and we will send you a 6-digit verification code.',
    code: `Enter the 6-digit code sent to ${cleanEmail || 'your email'}.`,
    password: 'Create a strong new password for your Snack Exchange account.',
  };

  return (
    <AuthLayout title="Reset Password" subtitle={subtitleByStep[step]}>
      {/* Step indicator */}
      <div className="flex items-center justify-between gap-2 mb-5">
        {STEPS.map((item, idx) => {
          const isCompleted = idx < currentStepIndex;
          const isCurrent = idx === currentStepIndex;
          return (
            <div key={item.id} className="flex-1 flex flex-col items-center gap-1">
              <div
                className={`h-1.5 w-full rounded-full transition-colors ${
                  isCompleted || isCurrent ? 'bg-[#6D3FE0]' : 'bg-gray-200'
                }`}
              />
              <span
                className={`text-[11px] font-semibold ${
                  isCurrent
                    ? 'text-[#6D3FE0]'
                    : isCompleted
                      ? 'text-[#1E1B4B]'
                      : 'text-gray-400'
                }`}
              >
                {item.label}
              </span>
            </div>
          );
        })}
      </div>

      {step === 'email' && (
        <form onSubmit={handleRequestCode} className="space-y-4">
          <div>
            <label htmlFor="reset-email" className="sr-only">
              Email Address
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reset-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email Address"
                className={inputClass}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#5B2BD6] to-[#7C4DFF] hover:from-[#5224C8] hover:to-[#6D3FE0] text-white font-semibold text-sm shadow-lg shadow-[#6D3FE0]/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                <span>Sending code...</span>
              </>
            ) : (
              <>
                <span>Send Verification Code</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      )}

      {step === 'code' && (
        <form onSubmit={handleVerifyCode} className="space-y-4">
          {devCodeHint && (
            <div className="rounded-xl bg-[#F3EEFF] border border-[#6D3FE0]/25 px-3.5 py-2.5 text-xs text-[#1E1B4B]">
              Local SMTP is not configured. Use verification code:{' '}
              <span className="font-mono font-bold text-[#5B2BD6] tracking-widest">
                {devCodeHint}
              </span>
            </div>
          )}

          <div>
            <label htmlFor="reset-code" className="sr-only">
              6-Digit Verification Code
            </label>
            <div className="relative">
              <KeyRound className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reset-code"
                name="code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit code"
                className={`${inputClass} tracking-[0.3em] font-mono font-semibold`}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#5B2BD6] to-[#7C4DFF] hover:from-[#5224C8] hover:to-[#6D3FE0] text-white font-semibold text-sm shadow-lg shadow-[#6D3FE0]/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                <span>Verifying code...</span>
              </>
            ) : (
              <>
                <span>Verify Code</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          <div className="flex items-center justify-between text-xs pt-1">
            <button
              type="button"
              onClick={() => {
                setStep('email');
                setCode('');
                setDevCodeHint('');
              }}
              className="text-[#6B7280] hover:text-[#1E1B4B] font-medium cursor-pointer"
            >
              Change email
            </button>

            <button
              type="button"
              disabled={resendCooldown > 0 || resending}
              onClick={handleResendCode}
              className="inline-flex items-center gap-1 font-semibold text-[#6D3FE0] hover:text-[#5B2BD6] disabled:text-gray-400 disabled:cursor-not-allowed cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>
                {resending
                  ? 'Resending...'
                  : resendCooldown > 0
                    ? `Resend in ${resendCooldown}s`
                    : 'Resend code'}
              </span>
            </button>
          </div>
        </form>
      )}

      {step === 'password' && (
        <form onSubmit={handleResetPassword} className="space-y-3.5">
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>Code verified for {cleanEmail}</span>
          </div>

          <div>
            <label htmlFor="new-password" className="sr-only">
              New Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="new-password"
                name="newPassword"
                type={showNewPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New Password (min 6 chars)"
                className={`${inputClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#1E1B4B] cursor-pointer"
                aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
              >
                {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="confirm-new-password" className="sr-only">
              Confirm New Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="confirm-new-password"
                name="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm New Password"
                className={`${inputClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#1E1B4B] cursor-pointer"
                aria-label={
                  showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                }
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#5B2BD6] to-[#7C4DFF] hover:from-[#5224C8] hover:to-[#6D3FE0] text-white font-semibold text-sm shadow-lg shadow-[#6D3FE0]/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                <span>Updating password...</span>
              </>
            ) : (
              <>
                <span>Reset Password</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      )}

      <p className="text-center text-xs text-[#6B7280] mt-5">
        Remembered your password?{' '}
        <Link to="/login" className="font-semibold text-[#6D3FE0] hover:text-[#5B2BD6]">
          Back to Login
        </Link>
      </p>
    </AuthLayout>
  );
}
