import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Info, Lock, Mail } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { getDashboardPathByRole } from '../../utils/roleRedirect';
import styles from './LoginPage.module.css';

const REMEMBERED_EMAIL_KEY = 'snack_exchange_remembered_email';

function SnackExchangeLogoIcon() {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill="#F3EEFF" />
      <path
        d="M21 7.5L18.5 13"
        stroke="#6D3FE0"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M11 13H25L23.2 27.5C23.08 28.35 22.35 29 21.5 29H14.5C13.65 29 12.92 28.35 12.8 27.5L11 13Z"
        fill="#6D3FE0"
      />
      <rect x="9.5" y="11" width="17" height="2.5" rx="1.25" fill="#5B2BD6" />
      <path
        d="M13.5 23.5L16.5 20.5L18.8 22.2L22.5 18"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20 18H22.5V20.5"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GoogleLogoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const savedEmail = localStorage.getItem(REMEMBERED_EMAIL_KEY) || '';

  const [formData, setFormData] = useState({
    email: savedEmail,
    password: '',
  });
  const [rememberMe, setRememberMe] = useState(Boolean(savedEmail));
  const [showPassword, setShowPassword] = useState(false);
  const [infoMessage, setInfoMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    const cleanEmail = formData.email.trim().toLowerCase();
    if (!cleanEmail || !formData.password) {
      setError('Please enter your email address and password.');
      return;
    }

    setSubmitting(true);

    try {
      const user = await login({
        email: cleanEmail,
        password: formData.password,
      });

      if (rememberMe) {
        localStorage.setItem(REMEMBERED_EMAIL_KEY, cleanEmail);
      } else {
        localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      }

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
    <div className={styles.pageWrapper}>
      <div className={styles.loginCard}>
        {/* Left Panel: Full-Background Video Visual Side */}
        <section className={styles.promoPanel} aria-label="Snack Exchange Beverage Showcase">
          <div className={styles.showcaseWrap}>
            <video
              src={encodeURI('/images/Beverage_bottles_commercial_anim\u2026_e7f7259e_1080p.mp4')}
              autoPlay
              loop
              muted
              playsInline
              className={styles.showcaseImage}
              aria-label="Snack Exchange beverage market showcase video"
            />
          </div>
          <div className={styles.promoOverlay} aria-hidden="true" />

          <div className={styles.promoContent}>
            <h2 className={styles.promoHeading}>
              Trade Beverages.
              <br />
              Grow Your Portfolio.
            </h2>
            <p className={styles.promoSubtitle}>
              Explore the beverage market, buy and sell shares in real-time.
            </p>
            <div className={styles.promoDivider} />
          </div>
        </section>

        {/* Right Panel: Form Side */}
        <section className={styles.formPanel}>
          <svg
            className={styles.panelCurve}
            viewBox="0 0 48 540"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M48 0C16 110 6 210 18 320C28 410 38 480 48 540H48V0Z"
              fill="#FFFFFF"
            />
          </svg>

          <div className={styles.bottomCornerDecor} aria-hidden="true" />

          <button
            type="button"
            onClick={() => {
              if (window.history.state?.idx > 0) {
                navigate(-1);
                return;
              }
              navigate('/tv');
            }}
            className={styles.backBtn}
          >
            <ArrowLeft size={14} className="text-[#6D3FE0]" />
            <span>Back</span>
          </button>

          <div className={styles.liveBadge}>
            <span className={styles.liveDot} aria-hidden="true" />
            <span>Live Market</span>
          </div>

          <div className={styles.formInner}>
            <div className={styles.brandWrap}>
              <div className={styles.brandRow}>
                <SnackExchangeLogoIcon />
                <div className={styles.brandWordmark}>
                  <span className={styles.brandSnack}>Snack</span>
                  <span className={styles.brandExchange}>Exchange</span>
                </div>
              </div>
              <p className={styles.brandTagline}>Taste the Market. Trade the Trend.</p>
            </div>

            <div className={styles.formHeader}>
              <h1 className={styles.formTitle}>Login</h1>
              <p className={styles.formSubtitle}>Welcome back!</p>
            </div>

            {error && (
              <div className={styles.errorAlert} role="alert">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {infoMessage && (
              <div className={styles.infoAlert} role="status">
                <Info size={15} className="shrink-0 mt-0.5" />
                <span>{infoMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className={styles.form}>
              <div>
                <label htmlFor="email" className={styles.srOnly}>
                  Email Address
                </label>
                <div className={styles.inputWrap}>
                  <Mail size={16} className={styles.inputIcon} />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="Email Address"
                    className={styles.input}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className={styles.srOnly}>
                  Password
                </label>
                <div className={styles.inputWrap}>
                  <Lock size={16} className={styles.inputIcon} />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="Password"
                    className={`${styles.input} ${styles.inputWithToggle}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className={styles.togglePasswordBtn}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className={styles.optionsRow}>
                <label className={styles.rememberLabel}>
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className={styles.checkbox}
                  />
                  <span>Remember me</span>
                </label>

                <button
                  type="button"
                  onClick={() =>
                    setInfoMessage(
                      'Password recovery is not enabled yet. Please contact an administrator to reset your password.'
                    )
                  }
                  className={styles.forgotBtn}
                >
                  Forgot Password?
                </button>
              </div>

              <button type="submit" disabled={submitting} className={styles.submitBtn}>
                {submitting ? (
                  <>
                    <span className={styles.spinner} aria-hidden="true" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <span>Login →</span>
                )}
              </button>
            </form>

            <div className={styles.divider}>or</div>

            <button
              type="button"
              onClick={() =>
                setInfoMessage(
                  'Google Sign-In is not configured in this environment. Please sign in with your email and password.'
                )
              }
              className={styles.googleBtn}
            >
              <GoogleLogoIcon />
              <span>Continue with Google</span>
            </button>

            <p className={styles.registerPrompt}>
              Don&apos;t have an account?{' '}
              <Link to="/register" className={styles.registerLink}>
                Register
              </Link>
            </p>

            <p className={styles.registerPrompt} style={{ marginTop: '8px', fontSize: '11.5px' }}>
              <Link to="/tv" className={styles.registerLink} style={{ fontWeight: 500 }}>
                Open Public Live TV Market Board
              </Link>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
