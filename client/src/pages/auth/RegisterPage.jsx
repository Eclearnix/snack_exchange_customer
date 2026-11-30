import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Lock, Mail, Phone, User } from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout';
import { useAuth } from '../../hooks/useAuth';
import { getDashboardPathByRole } from '../../utils/roleRedirect';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await register({
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        password: formData.password,
      });
      navigate(getDashboardPathByRole(user.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create Customer Account"
      subtitle="Join Snack Exchange to track live beverage prices and place orders."
    >
      {error && (
        <div className="mb-5 flex items-start gap-2.5 rounded-lg bg-market-red/10 border border-market-red/30 p-3.5 text-sm text-red-300">
          <AlertCircle className="h-4 w-4 text-market-red shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="name" className="block text-xs font-medium text-market-muted mb-1.5">
            Full Name
          </label>
          <div className="relative">
            <User className="h-4 w-4 text-market-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="name"
              name="name"
              type="text"
              required
              minLength={2}
              value={formData.name}
              onChange={handleChange}
              placeholder="Aarav Sharma"
              className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none pl-10 pr-3.5 py-2.5 text-sm text-market-text placeholder:text-slate-500"
            />
          </div>
        </div>

        <div>
          <label htmlFor="email" className="block text-xs font-medium text-market-muted mb-1.5">
            Email Address
          </label>
          <div className="relative">
            <Mail className="h-4 w-4 text-market-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="aarav@example.com"
              className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none pl-10 pr-3.5 py-2.5 text-sm text-market-text placeholder:text-slate-500"
            />
          </div>
        </div>

        <div>
          <label htmlFor="phone" className="block text-xs font-medium text-market-muted mb-1.5">
            Phone Number
          </label>
          <div className="relative">
            <Phone className="h-4 w-4 text-market-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="phone"
              name="phone"
              type="tel"
              required
              value={formData.phone}
              onChange={handleChange}
              placeholder="+91 98765 43210"
              className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none pl-10 pr-3.5 py-2.5 text-sm text-market-text placeholder:text-slate-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="password" className="block text-xs font-medium text-market-muted mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-market-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Min 6 chars"
                className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none pl-10 pr-3.5 py-2.5 text-sm text-market-text placeholder:text-slate-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="block text-xs font-medium text-market-muted mb-1.5"
            >
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-market-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={formData.confirmPassword}
                onChange={handleChange}
                placeholder="Repeat password"
                className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none pl-10 pr-3.5 py-2.5 text-sm text-market-text placeholder:text-slate-500"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-market-green hover:bg-green-500 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
        >
          {submitting ? 'Creating Account...' : 'Create Customer Account'}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-market-muted">
        Already have an account?{' '}
        <Link to="/login" className="text-market-blue hover:underline font-medium">
          Sign in instead
        </Link>
      </p>
    </AuthLayout>
  );
}
