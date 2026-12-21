import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import GoogleIcon from '../../components/common/GoogleIcon';
import ShowcaseVideo from '../../components/common/ShowcaseVideo';
import { requestGoogleAccessToken } from '../../utils/googleAuth';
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
      <rect width="36" height="36" rx="10" fill="#ECFDF5" />
      <path
        d="M21 7.5L18.5 13"
        stroke="#047857"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M11 13H25L23.2 27.5C23.08 28.35 22.35 29 21.5 29H14.5C13.65 29 12.92 28.35 12.8 27.5L11 13Z"
        fill="#047857"
      />
      <rect x="9.5" y="11" width="17" height="2.5" rx="1.25" fill="#047857" />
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

export default function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const { showError, showSuccess } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [showLoginForm, setShowLoginForm] = useState(
    Boolean(location.state?.registeredEmail || location.state?.skipShowcase)
  );

  useEffect(() => {
    if (showLoginForm) return undefined;
    const timer = setTimeout(() => setShowLoginForm(true), 5000);
    return () => clearTimeout(timer);
  }, [showLoginForm]);

  const savedEmail = localStorage.getItem(REMEMBERED_EMAIL_KEY) || '';
  const initialEmail = location.state?.registeredEmail || location.state?.resetEmail || savedEmail;

  const [formData, setFormData] = useState({
    email: initialEmail,
    password: '',
  });
  const [rememberMe, setRememberMe] = useState(Boolean(savedEmail));
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const cleanEmail = formData.email.trim().toLowerCase();
    if (!cleanEmail || !formData.password) {
      showError('Please enter your email address and password.');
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

      showSuccess(`Welcome back, ${user.name}!`, 'Signed In');
      const targetPath = getDashboardPathByRole(user.role);
      const fromPath = location.state?.from?.pathname;
      const shouldUseFrom =
        fromPath && fromPath.startsWith(`/${user.role}`);

      navigate(shouldUseFrom ? fromPath : targetPath, { replace: true });
    } catch (err) {
      showError(err.message, 'Login Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleSubmitting(true);

    try {
      const accessToken = await requestGoogleAccessToken();
      const user = await loginWithGoogle({ accessToken });
      showSuccess(`Welcome, ${user.name}!`, 'Google Sign-In');
      const targetPath = getDashboardPathByRole(user.role);
      const fromPath = location.state?.from?.pathname;
      const shouldUseFrom = fromPath && fromPath.startsWith(`/${user.role}`);
      navigate(shouldUseFrom ? fromPath : targetPath, { replace: true });
    } catch (err) {
      showError(err.message, 'Google Sign-In Failed');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className={styles.pageWrapper}>
      <div className={`${styles.loginCard} ${showLoginForm ? '' : styles.loginCardIntro}`}>
        {/* Left Panel: Full-Background Video Visual Side */}
        <section className={styles.promoPanel} aria-label="Snack Exchange Beverage Showcase">
          <div className={styles.showcaseWrap}>
            <ShowcaseVideo className={styles.showcaseImage} />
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
            <ArrowLeft size={14} className="text-[#047857]" />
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

                <Link
                  to="/forgot-password"
                  state={
                    formData.email.trim()
                      ? { email: formData.email.trim().toLowerCase() }
                      : undefined
                  }
                  className={styles.forgotBtn}
                >
                  Forgot Password?
                </Link>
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
              disabled={submitting || googleSubmitting}
              onClick={handleGoogleSignIn}
              className={styles.googleBtn}
            >
              <GoogleIcon size={18} />
              <span>{googleSubmitting ? 'Connecting to Google...' : 'Continue with Google'}</span>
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
