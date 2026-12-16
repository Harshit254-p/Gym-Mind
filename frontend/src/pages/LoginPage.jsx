import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { user, login, register } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/dashboard';

  const [mode, setMode] = useState(
    searchParams.get('mode') === 'signup' ? 'signup' : 'login'
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (user) {
      navigate(redirectTo, { replace: true });
    }
  }, [user, navigate, redirectTo]);

  useEffect(() => {
    const paramMode = searchParams.get('mode');
    if (paramMode === 'signup' || paramMode === 'login') {
      setMode(paramMode);
    }
  }, [searchParams]);

  const isSignup = mode === 'signup';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (isSignup) {
      if (!fullName.trim()) {
        setError('Full name is required.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      if (isSignup) {
        await register(fullName.trim(), email.trim(), password);
        setSuccess('Account created! Redirecting...');
      } else {
        await login(email.trim(), password);
        setSuccess('Signed in! Redirecting...');
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="relative min-h-screen flex items-center justify-center px-4 py-8 overflow-hidden bg-surface">
      <div className="fixed inset-0 z-0 bg-surface-dim">
        <video
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
          className="w-full h-full object-cover opacity-45"
        >
          <source src="/assets/gymmind-background.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-gradient-to-br from-surface/80 via-surface/50 to-surface/85" />
      </div>

      <section className="relative z-10 w-full max-w-md bg-surface-container-low/95 backdrop-blur-xl border border-outline-variant rounded-xl p-8 shadow-2xl">
        <div className="flex flex-col items-center text-center mb-6">
          <img
            src="/assets/gymmind-nav-logo.jpg"
            alt="Gymmind logo"
            className="h-16 w-auto object-contain mb-4"
            style={{ mixBlendMode: 'screen' }}
          />
          <h1 className="font-headline text-headline-md text-on-surface">
            {isSignup ? 'Create Your Account' : 'Welcome Back'}
          </h1>
          <p className="font-body text-body-sm text-on-surface-variant mt-1">
            {isSignup
              ? 'Start your personalized 30-day AI fitness journey'
              : 'Sign in with your email and password'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          {isSignup && (
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md uppercase text-on-surface-variant">
                Full Name
              </span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Harshit Pandya"
                maxLength={100}
                required
                className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>
          )}

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md uppercase text-on-surface-variant">
              Email
            </span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
              className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md uppercase text-on-surface-variant">
              Password
            </span>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                minLength={8}
                maxLength={128}
                required
                className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 pr-11 text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
              <button
                type="button"
                aria-label={showPass ? 'Hide password' : 'Show password'}
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-title-md">
                  {showPass ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </label>

          {isSignup && (
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md uppercase text-on-surface-variant">
                Confirm Password
              </span>
              <div className="relative">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 pr-11 text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={showConfirm ? 'Hide password' : 'Show password'}
                  onClick={() => setShowConfirm((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-title-md">
                    {showConfirm ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </label>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60 transition-opacity mt-1"
          >
            {busy
              ? isSignup
                ? 'Creating Account...'
                : 'Signing In...'
              : isSignup
              ? 'Create Account'
              : 'Log In'}
          </button>

          {error && (
            <div className="rounded bg-error-container/70 border border-error/40 px-3.5 py-2 font-body text-body-sm text-on-error-container text-center">
              {error}
            </div>
          )}
          {success && (
            <div className="rounded bg-success-container/70 border border-success/40 px-3.5 py-2 font-body text-body-sm text-on-success-container text-center">
              {success}
            </div>
          )}
        </form>

        <div className="mt-6 text-center flex flex-col gap-2">
          <p className="font-body text-body-sm text-on-surface-variant">
            {isSignup ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button
              type="button"
              onClick={() => {
                setMode(isSignup ? 'login' : 'signup');
                setError('');
                setSuccess('');
              }}
              className="font-label text-label-md text-accent-text hover:underline"
            >
              {isSignup ? 'Log in' : 'Sign up'}
            </button>
          </p>
          <Link to="/" className="font-body text-body-sm text-on-surface-variant hover:text-on-surface">
            ← Back to Home
          </Link>
        </div>
      </section>
    </main>
  );
}
