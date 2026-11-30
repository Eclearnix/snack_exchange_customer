import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Lock, Mail } from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout';
import { useAuth } from '../../hooks/useAuth';
import { getDashboardPathByRole } from '../../utils/roleRedirect';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [formData, setFormData] = useState({
    email: '',
    password: '',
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
    setSubmitting(true);

    try {
      const user = await login(formData);
      const targetPath = getDashboardPathByRole(user.role);
      const fromPath = location.state?.from?.pathname;
      const shouldUseFrom =
        fromPath && fromPath.startsWith(`/${user.role}`);

      navigate(shouldUseFrom ? fromPath : targetPath, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in to your account"
      subtitle="Access your Snack Exchange customer market terminal."
    >
      {error && (
        <div className="mb-5 flex items-start gap-2.5 rounded-lg bg-market-red/10 border border-market-red/30 p-3.5 text-sm text-red-300">
          <AlertCircle className="h-4 w-4 text-market-red shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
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
              placeholder="you@example.com"
              className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none pl-10 pr-3.5 py-2.5 text-sm text-market-text placeholder:text-slate-500"
            />
          </div>
        </div>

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
              autoComplete="current-password"
              value={formData.password}
              onChange={handleChange}
              placeholder="Enter your password"
              className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none pl-10 pr-3.5 py-2.5 text-sm text-market-text placeholder:text-slate-500"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-market-blue hover:bg-blue-500 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
        >
          {submitting ? 'Signing in...' : 'Sign In'}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-market-muted">
        New customer on Snack Exchange?{' '}
        <Link to="/register" className="text-market-blue hover:underline font-medium">
          Create an account
        </Link>
      </p>

      <div className="mt-4 pt-4 border-t border-slate-800 text-center">
        <Link to="/tv" className="text-xs text-market-muted hover:text-market-text underline">
          Open Public Live TV Market Board
        </Link>
      </div>
    </AuthLayout>
  );
}
