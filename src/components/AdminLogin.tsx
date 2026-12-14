import { Eye, EyeOff, Lock, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { AdminProfile, AppRoute } from '../types';

interface AdminLoginProps {
  onNavigate: (route: AppRoute) => void;
}

export function AdminLogin({ onNavigate }: AdminLoginProps) {
  const { admin, adminToken, setAdminSession, logoutCustomer } = useAuth();
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [name, setName] = useState('Kitchen Administrator');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (admin && adminToken && admin.role === 'admin') {
      onNavigate('admin');
      return;
    }
    apiRequest<{ needsSetup: boolean }>('/api/admin/status')
      .then((res) => setNeedsSetup(Boolean(res?.needsSetup)))
      .catch(() => setNeedsSetup(false));
  }, [admin, adminToken, onNavigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid administrator email address.');
      return;
    }
    if (password.length < 6) {
      setError('Administrator password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const payload = needsSetup
        ? { name: name.trim() || 'Kitchen Administrator', email: cleanEmail, password }
        : { email: cleanEmail, password };
      const data = await apiRequest<{ token: string; admin: AdminProfile }>(endpoint, {
        method: 'POST',
        body: payload,
      });

      if (!data?.token || data?.admin?.role !== 'admin') {
        throw new Error('Administrator authorization rejected by server.');
      }

      // Isolate admin session from any active customer session
      logoutCustomer();
      setAdminSession(data.token, data.admin);
      onNavigate('admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="py-12 sm:py-16 px-4 sm:px-6">
      <div className="max-w-md mx-auto bg-[#202020] text-[#FFF8F0] border border-[#323232] rounded-2xl p-7 sm:p-8">
        <div className="flex items-center gap-2 text-[#F15A24] text-xs font-medium uppercase tracking-wider mb-2">
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>PIZZA NOVA Operations · Restricted Access</span>
        </div>

        {needsSetup === null ? (
          <p className="text-sm text-[#B8B0A8] py-6">Verifying administrator configuration...</p>
        ) : needsSetup ? (
          <>
            <h1 className="font-display text-2xl font-bold text-white mb-1">
              First-Run Admin Setup
            </h1>
            <p className="text-sm text-[#B8B0A8] mb-6">
              No administrator account is provisioned yet. Configure the primary administrator
              credentials to lock this setup route.
            </p>
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold text-white mb-1">
              Administrator Sign In
            </h1>
            <p className="text-sm text-[#B8B0A8] mb-6">
              Authorized kitchen operations personnel only. Customer accounts cannot access this
              portal.
            </p>
          </>
        )}

        {needsSetup !== null && (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {needsSetup && (
              <div>
                <label
                  htmlFor="admin-name"
                  className="block text-xs font-medium text-[#E5DDD5] mb-1"
                >
                  Administrator Name
                </label>
                <input
                  id="admin-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#2C2C2C] border border-[#3D3D3D] rounded-lg text-white focus:outline-none focus:border-[#F15A24]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="admin-email"
                className="block text-xs font-medium text-[#E5DDD5] mb-1"
              >
                Admin Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="username"
                placeholder="Enter administrator email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#2C2C2C] border border-[#3D3D3D] rounded-lg text-white focus:outline-none focus:border-[#F15A24]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-medium text-[#E5DDD5] mb-1"
              >
                Admin Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="current-password"
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 pr-10 text-sm bg-[#2C2C2C] border border-[#3D3D3D] rounded-lg text-white focus:outline-none focus:border-[#F15A24]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B8B0A8] hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 text-xs text-[#FFF8F0] bg-[#D94B45]/20 border border-[#D94B45] rounded-lg p-3"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#D94B45]" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#F15A24] text-white font-semibold text-sm hover:bg-[#D84915] transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading
                ? 'Authenticating...'
                : needsSetup
                ? 'Create & Claim Admin Account'
                : 'Sign In to Admin Console'}
            </button>
          </form>
        )}

        <div className="mt-6 pt-5 border-t border-[#323232] flex items-center justify-between text-xs text-[#B8B0A8]">
          <span>Role-based JWT authorization</span>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="text-white hover:text-[#F15A24] hover:underline cursor-pointer transition-colors"
          >
            Back to Storefront
          </button>
        </div>
      </div>
    </section>
  );
}
