import { CheckCircle2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { signInWithGooglePopup } from '../services/firebase';
import { AppRoute, UserProfile } from '../types';

interface AuthViewsProps {
  mode: 'login' | 'register' | 'verify-email' | 'forgot-password' | 'reset-password';
  initialToken?: string;
  onNavigate: (route: AppRoute) => void;
}

export function AuthViews({ mode, initialToken = '', onNavigate }: AuthViewsProps) {
  const { setCustomerSession } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [needsVerificationEmail, setNeedsVerificationEmail] = useState<string | null>(null);
  const [resendEmailInput, setResendEmailInput] = useState('');

  useEffect(() => {
    setError('');
    setSuccessMsg('');
    setNeedsVerificationEmail(null);
    if (initialToken) {
      setTokenInput(initialToken);
    }
  }, [mode, initialToken]);

  // Auto-verify if navigated directly with ?token=
  useEffect(() => {
    if (mode === 'verify-email' && initialToken) {
      handleVerifyToken(initialToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, initialToken]);

  const handleVerifyToken = async (tokenToVerify: string) => {
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const data = await apiRequest<{ message: string; token: string; user: UserProfile }>(
        '/api/auth/verify-email',
        {
          method: 'POST',
          body: { token: tokenToVerify },
        }
      );
      setCustomerSession(data.token, data.user);
      setSuccessMsg(data.message);
      setTimeout(() => onNavigate('dashboard'), 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setNeedsVerificationEmail(null);
    setLoading(true);
    try {
      const data = await apiRequest<{
        message: string;
        requiresVerification?: boolean;
      }>('/api/auth/register', {
        method: 'POST',
        body: { name, email, password, phone, address, deliveryAddress: address },
      });
      setSuccessMsg(data.message);
      setNeedsVerificationEmail(email.trim());
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
      if (err?.data?.needsVerification) {
        setNeedsVerificationEmail(email.trim());
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setNeedsVerificationEmail(null);
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setCustomerSession(data.token, data.user);
      onNavigate('dashboard');
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
      if (err?.data?.needsVerification) {
        setNeedsVerificationEmail(email);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setSuccessMsg('');
    setNeedsVerificationEmail(null);
    setGoogleLoading(true);
    try {
      const idToken = await signInWithGooglePopup();
      const data = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/google', {
        method: 'POST',
        body: { idToken },
      });
      setCustomerSession(data.token, data.user);
      onNavigate('dashboard');
    } catch (err: any) {
      const code = typeof err?.code === 'string' ? err.code : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Google sign-in popup was closed before completing.');
      } else if (code === 'auth/popup-blocked') {
        setError('Popup was blocked by your browser. Please allow popups and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleResendVerification = async (targetEmail?: string) => {
    const emailToSend = (targetEmail ?? needsVerificationEmail ?? '').trim();
    if (!emailToSend) return;
    setResending(true);
    setError('');
    setSuccessMsg('');
    try {
      const data = await apiRequest<{ message: string }>('/api/auth/resend-verification', {
        method: 'POST',
        body: { email: emailToSend },
      });
      setSuccessMsg(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend verification email.');
    } finally {
      setResending(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const data = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });
      setSuccessMsg(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset link.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const data = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: { token: tokenInput, newPassword },
      });
      setSuccessMsg(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="py-12 sm:py-16 px-4 sm:px-6">
      <div className="max-w-md mx-auto bg-white border border-[#EDE3D8] rounded-2xl p-7 sm:p-8">
        {mode === 'login' && (
          <>
            <p className="text-xs font-medium uppercase tracking-wider text-[#F15A24] mb-1">
              Customer Portal
            </p>
            <h1 className="font-display text-2xl font-bold text-[#202020] mb-1">
              Sign in to PIZZA NOVA
            </h1>
            <p className="text-sm text-[#777777] mb-6">
              Access your saved delivery address, checkout, and real-time order tracking.
            </p>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-[#202020]">Password</label>
                  <button
                    type="button"
                    onClick={() => onNavigate('forgot-password')}
                    className="text-xs text-[#F15A24] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
              </div>

              {error && (
                <div className="text-xs text-[#D94B45] bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3 space-y-2">
                  <p>{error}</p>
                  {needsVerificationEmail && (
                    <button
                      type="button"
                      disabled={resending}
                      onClick={() => handleResendVerification()}
                      className="font-semibold underline cursor-pointer disabled:opacity-60"
                    >
                      {resending ? 'Sending verification email...' : 'Resend verification email'}
                    </button>
                  )}
                </div>
              )}

              {successMsg && (
                <div className="text-xs text-[#238B57] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-3">
                  <p>{successMsg}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#F15A24] text-white font-semibold text-sm hover:bg-[#D84915] transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#F4EDE3]" />
              <span className="text-xs uppercase tracking-wider text-[#777777]">or</span>
              <div className="h-px flex-1 bg-[#F4EDE3]" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading || googleLoading}
              className="w-full py-2.5 px-4 rounded-lg bg-white border border-[#D6CFC5] text-[#202020] font-medium text-sm hover:bg-[#FFF8F0] transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>{googleLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
            </button>

            <div className="mt-6 pt-5 border-t border-[#F4EDE3] text-center text-sm text-[#777777]">
              New to PIZZA NOVA?{' '}
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="text-[#F15A24] font-semibold hover:underline cursor-pointer"
              >
                Create an account
              </button>
            </div>
          </>
        )}

        {mode === 'register' && (
          <>
            <p className="text-xs font-medium uppercase tracking-wider text-[#F15A24] mb-1">
              Join PIZZA NOVA
            </p>
            <h1 className="font-display text-2xl font-bold text-[#202020] mb-1">
              Create Customer Account
            </h1>
            <p className="text-sm text-[#777777] mb-6">
              Register with email verification to place custom orders and track deliveries live.
            </p>

            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1">
                  Password (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1">
                  Delivery Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Apartment, Street, City"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
              </div>

              {error && (
                <div className="text-xs text-[#D94B45] bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3 space-y-2">
                  <p>{error}</p>
                  {needsVerificationEmail && (
                    <button
                      type="button"
                      disabled={resending}
                      onClick={() => handleResendVerification()}
                      className="font-semibold underline cursor-pointer disabled:opacity-60"
                    >
                      {resending ? 'Sending verification email...' : 'Resend verification email'}
                    </button>
                  )}
                </div>
              )}

              {successMsg && (
                <div className="text-xs text-[#238B57] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-3.5 space-y-2">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{successMsg}</span>
                  </div>
                  {needsVerificationEmail && (
                    <button
                      type="button"
                      disabled={resending}
                      onClick={() => handleResendVerification()}
                      className="font-semibold underline cursor-pointer disabled:opacity-60"
                    >
                      {resending
                        ? 'Sending new verification email...'
                        : "Didn't receive the email? Resend verification link"}
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#F15A24] text-white font-semibold text-sm hover:bg-[#D84915] transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Creating Account...' : 'Create Account'}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#F4EDE3]" />
              <span className="text-xs uppercase tracking-wider text-[#777777]">or</span>
              <div className="h-px flex-1 bg-[#F4EDE3]" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading || googleLoading}
              className="w-full py-2.5 px-4 rounded-lg bg-white border border-[#D6CFC5] text-[#202020] font-medium text-sm hover:bg-[#FFF8F0] transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>{googleLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
            </button>

            <div className="mt-6 pt-5 border-t border-[#F4EDE3] text-center text-sm text-[#777777]">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="text-[#F15A24] font-semibold hover:underline cursor-pointer"
              >
                Sign in
              </button>
            </div>
          </>
        )}

        {mode === 'verify-email' && (
          <div className="space-y-4">
            <ShieldCheck className="w-9 h-9 text-[#F15A24]" />
            <h1 className="font-display text-2xl font-bold text-[#202020]">Email Verification</h1>
            <p className="text-sm text-[#777777]">
              {initialToken
                ? 'Validating your email verification link...'
                : 'Confirm your verification token from the email link to activate your customer account.'}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleVerifyToken(tokenInput);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1">
                  Verification Token
                </label>
                <input
                  type="text"
                  required
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
              </div>

              {error && (
                <p className="text-xs text-[#D94B45] bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3">
                  {error}
                </p>
              )}
              {successMsg && (
                <div className="text-xs text-[#238B57] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-3 space-y-2">
                  <p>{successMsg}</p>
                  <button
                    type="button"
                    onClick={() => onNavigate('dashboard')}
                    className="font-semibold underline cursor-pointer"
                  >
                    Continue to Dashboard
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#F15A24] text-white font-semibold text-sm hover:bg-[#D84915] transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Verifying...' : 'Verify Email'}
              </button>
            </form>

            <div className="pt-4 border-t border-[#F4EDE3] space-y-2.5">
              <p className="text-xs font-medium text-[#777777]">
                Link expired or missing? Request a new verification email:
              </p>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={resendEmailInput}
                  onChange={(e) => setResendEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  className="flex-1 px-3 py-2 text-xs border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
                <button
                  type="button"
                  disabled={resending || !resendEmailInput.trim()}
                  onClick={() => handleResendVerification(resendEmailInput)}
                  className="px-3.5 py-2 rounded-lg bg-[#202020] text-white text-xs font-semibold hover:bg-[#F15A24] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {resending ? 'Sending...' : 'Resend'}
                </button>
              </div>
            </div>
          </div>
        )}

        {mode === 'forgot-password' && (
          <div className="space-y-4">
            <Mail className="w-8 h-8 text-[#F15A24]" />
            <h1 className="font-display text-2xl font-bold text-[#202020]">Reset Your Password</h1>
            <p className="text-sm text-[#777777]">
              Enter your registered email address to receive a time-limited reset link.
            </p>

            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
              </div>

              {error && (
                <p className="text-xs text-[#D94B45] bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3">
                  {error}
                </p>
              )}
              {successMsg && (
                <div className="text-xs text-[#238B57] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-3 space-y-2">
                  <p>{successMsg}</p>
                  <button
                    type="button"
                    onClick={() => onNavigate('reset-password')}
                    className="font-semibold underline cursor-pointer"
                  >
                    Have a reset token? Enter it here
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#202020] text-white font-semibold text-sm hover:bg-[#F15A24] transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
              </button>
            </form>

            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="text-xs text-[#777777] hover:text-[#202020] cursor-pointer"
            >
              Back to Sign In
            </button>
          </div>
        )}

        {mode === 'reset-password' && (
          <div className="space-y-4">
            <KeyRound className="w-8 h-8 text-[#F15A24]" />
            <h1 className="font-display text-2xl font-bold text-[#202020]">Set New Password</h1>
            <p className="text-sm text-[#777777]">
              Paste your email reset token and choose a new password.
            </p>

            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1">Reset Token</label>
                <input
                  type="text"
                  required
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1">
                  New Password (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
              </div>

              {error && (
                <p className="text-xs text-[#D94B45] bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3">
                  {error}
                </p>
              )}
              {successMsg && (
                <div className="text-xs text-[#238B57] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-3 space-y-2">
                  <p>{successMsg}</p>
                  <button
                    type="button"
                    onClick={() => onNavigate('login')}
                    className="font-semibold underline cursor-pointer"
                  >
                    Proceed to Sign In
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#F15A24] text-white font-semibold text-sm hover:bg-[#D84915] transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Updating Password...' : 'Update Password'}
              </button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
}
