import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Lock, Mail, Phone, User } from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout';
import GoogleIcon from '../../components/common/GoogleIcon';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { requestGoogleAccessToken } from '../../utils/googleAuth';
import { getDashboardPathByRole } from '../../utils/roleRedirect';

export default function RegisterPage() {
  const { register, loginWithGoogle, logout } = useAuth();
  const { showError, showSuccess } = useToast();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const cleanName = formData.name.trim();
    const cleanEmail = formData.email.trim().toLowerCase();
    const cleanPhone = formData.phone.trim();

    if (cleanName.length < 2) {
      showError('Name must be at least 2 characters.');
      return;
    }

    if (!/^[0-9+\-\s()]{7,20}$/.test(cleanPhone)) {
      showError('Please enter a valid phone number (7–20 digits).');
      return;
    }

    if (formData.password.length < 6) {
      showError('Password must be at least 6 characters.');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      showError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await register({
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        password: formData.password,
      });
      showSuccess(
        `Account created for ${user.name}! Please sign in manually or with Google.`,
        'Registration Complete'
      );
      navigate('/login', {
        replace: true,
        state: { registeredEmail: cleanEmail, skipShowcase: true },
      });
    } catch (err) {
      showError(err.message, 'Registration Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setGoogleSubmitting(true);
    try {
      const accessToken = await requestGoogleAccessToken();
      const user = await loginWithGoogle({ accessToken });
      logout();
      showSuccess(
        `Account created for ${user.name}! Please sign in manually or with Google.`,
        'Registration Complete'
      );
      navigate('/login', {
        replace: true,
        state: { registeredEmail: user.email || '', skipShowcase: true },
      });
    } catch (err) {
      showError(err.message, 'Google Sign-Up Failed');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const inputClass =
    'w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:bg-white focus:border-[#047857] focus:ring-2 focus:ring-[#047857]/15 focus:outline-none pl-10 pr-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-gray-400 transition-all';

  return (
    <AuthLayout
      title="Create Account"
      subtitle="Join Snack Exchange to track live beverage prices and order."
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label htmlFor="name" className="sr-only">
            Full Name
          </label>
          <div className="relative">
            <User className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="name"
              name="name"
              type="text"
              required
              minLength={2}
              value={formData.name}
              onChange={handleChange}
              placeholder="Full Name"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="email" className="sr-only">
            Email Address
          </label>
          <div className="relative">
            <Mail className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="Email Address"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="phone" className="sr-only">
            Phone Number
          </label>
          <div className="relative">
            <Phone className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="phone"
              name="phone"
              type="tel"
              required
              value={formData.phone}
              onChange={handleChange}
              placeholder="Phone Number (+91 ...)"
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="password" className="sr-only">
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Password (min 6)"
                className={`${inputClass} pr-9`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#047857] cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="confirmPassword" className="sr-only">
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="confirmPassword"
                name="confirmPassword"
                type={showConfirm ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={formData.confirmPassword}
                onChange={handleChange}
                placeholder="Confirm"
                className={`${inputClass} pr-9`}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#047857] cursor-pointer"
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || googleSubmitting}
          className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#047857] to-[#047857] hover:brightness-95 disabled:opacity-60 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#047857]/25 transition-all cursor-pointer"
        >
          {submitting ? 'Creating Account...' : 'Register'}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </button>
      </form>

      <div className="my-4 flex items-center gap-3 text-[11px] uppercase tracking-wider text-gray-400">
        <span className="h-px flex-1 bg-gray-200" />
        <span>or</span>
        <span className="h-px flex-1 bg-gray-200" />
      </div>

      <button
        type="button"
        disabled={submitting || googleSubmitting}
        onClick={handleGoogleSignUp}
        className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-white hover:bg-gray-50 border border-[#E2E8F0] px-4 py-2.5 text-sm font-semibold text-[#0F172A] shadow-sm transition-colors cursor-pointer disabled:opacity-60"
      >
        <GoogleIcon size={18} />
        <span>{googleSubmitting ? 'Connecting to Google...' : 'Continue with Google'}</span>
      </button>

      <p className="mt-5 text-center text-xs text-[#475569]">
        Already have an account?{' '}
        <Link to="/login" className="text-[#047857] hover:text-[#047857] hover:underline font-bold">
          Login
        </Link>
      </p>

      <p className="mt-2 text-center text-[11.5px]">
        <Link to="/tv" className="text-[#047857] hover:underline font-medium">
          Open Public Live TV Market Board
        </Link>
      </p>
    </AuthLayout>
  );
}
