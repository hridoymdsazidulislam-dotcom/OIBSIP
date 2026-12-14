import { useAuth } from '../context/AuthContext';
import { AppRoute } from '../types';

interface FooterProps {
  onNavigate: (route: AppRoute, sectionId?: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const { user, admin, adminToken } = useAuth();
  const isVerifiedAdmin = Boolean(admin && adminToken && admin.role === 'admin');

  return (
    <footer className="bg-[#202020] text-[#E5DDD2] border-t border-[#323232]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <p className="font-display text-xl font-bold text-white">PIZZA NOVA</p>
          <p className="text-sm text-[#A3A3A3] mt-1">
            Wood-fired artisan pizza, live order tracking, and kitchen operations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-sm">
          <button
            type="button"
            onClick={() => onNavigate('home', 'menu')}
            className="hover:text-[#F15A24] transition-colors cursor-pointer"
          >
            Menu
          </button>
          <button
            type="button"
            onClick={() => onNavigate('builder')}
            className="hover:text-[#F15A24] transition-colors cursor-pointer"
          >
            Custom Builder
          </button>
          <button
            type="button"
            onClick={() => onNavigate(user ? 'dashboard' : 'login')}
            className="hover:text-[#F15A24] transition-colors cursor-pointer"
          >
            {user ? 'My Orders' : 'Customer Portal'}
          </button>
          {user && (
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="hover:text-[#F15A24] transition-colors cursor-pointer"
            >
              My Profile
            </button>
          )}
          {isVerifiedAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="hover:text-white transition-colors cursor-pointer text-[#F15A24]"
            >
              Admin Console
            </button>
          )}
        </div>
      </div>
      <div className="border-t border-[#323232] py-4 px-4 sm:px-6 text-center text-xs text-[#888888]">
        © {new Date().getFullYear()} PIZZA NOVA Kitchen Operations. All rights reserved.
      </div>
    </footer>
  );
}
