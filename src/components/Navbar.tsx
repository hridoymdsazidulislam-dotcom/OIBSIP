import { LogOut, Menu, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { AppRoute } from '../types';

interface NavbarProps {
  route: AppRoute;
  onNavigate: (route: AppRoute, sectionId?: string) => void;
}

export function Navbar({ route, onNavigate }: NavbarProps) {
  const { user, admin, adminToken, logoutCustomer } = useAuth();
  const { itemCount, setDrawerOpen } = useCart();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLink = (target: AppRoute, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigate(target, sectionId);
  };

  const isVerifiedAdmin = Boolean(admin && adminToken && admin.role === 'admin');

  return (
    <header className="sticky top-0 z-40 bg-[#FFF8F0]/95 backdrop-blur-md border-b border-[#EDE3D8]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleLink('home')}
          className="font-display text-xl font-bold tracking-tight text-[#202020] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#F15A24] transition-colors"
        >
          PIZZA NOVA
        </button>

        {/* Zone 2: Customer Navigation Links (restricted admin console link only shown to verified admins) */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#777777]"
        >
          <button
            type="button"
            onClick={() => handleLink('home')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#202020] ${
              route === 'home' ? 'text-[#F15A24] font-semibold' : ''
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'menu')}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#202020]"
          >
            Menu
          </button>
          <button
            type="button"
            onClick={() => handleLink('builder')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#202020] ${
              route === 'builder' ? 'text-[#F15A24] font-semibold' : ''
            }`}
          >
            Custom Pizza Builder
          </button>

          {user ? (
            <>
              <button
                type="button"
                onClick={() => handleLink('dashboard')}
                className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#202020] ${
                  route === 'dashboard' ? 'text-[#F15A24] font-semibold' : ''
                }`}
              >
                My Orders
              </button>
              <button
                type="button"
                onClick={() => handleLink('profile')}
                className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#202020] ${
                  route === 'profile' ? 'text-[#F15A24] font-semibold' : ''
                }`}
              >
                My Profile
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleLink('login')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#202020] ${
                route === 'login' || route === 'register' ? 'text-[#F15A24] font-semibold' : ''
              }`}
            >
              Sign In
            </button>
          )}

          {isVerifiedAdmin && (
            <button
              type="button"
              onClick={() => handleLink('admin')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#202020] ${
                route === 'admin' ? 'text-[#F15A24] font-semibold' : ''
              }`}
            >
              Admin Console
            </button>
          )}
        </nav>

        {/* Zone 3: Primary Actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F15A24] text-white text-sm font-semibold hover:bg-[#D84915] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>Bag</span>
            <span className="tabular-nums font-mono text-xs opacity-95">({itemCount})</span>
          </button>

          {user && (
            <button
              type="button"
              onClick={() => {
                logoutCustomer();
                handleLink('home');
              }}
              title="Sign Out"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#EDE3D8] text-xs font-medium text-[#777777] hover:text-[#D94B45] hover:border-[#D94B45] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-lg bg-white border border-[#EDE3D8] text-[#202020] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#EDE3D8] bg-[#FFF8F0] px-4 py-4 flex flex-col gap-3 text-sm font-medium text-[#202020]">
          <button
            type="button"
            onClick={() => handleLink('home')}
            className="text-left py-2 border-b border-[#EDE3D8]"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'menu')}
            className="text-left py-2 border-b border-[#EDE3D8]"
          >
            Menu
          </button>
          <button
            type="button"
            onClick={() => handleLink('builder')}
            className="text-left py-2 border-b border-[#EDE3D8]"
          >
            Custom Pizza Builder
          </button>
          {user ? (
            <>
              <button
                type="button"
                onClick={() => handleLink('dashboard')}
                className="text-left py-2 border-b border-[#EDE3D8]"
              >
                My Orders
              </button>
              <button
                type="button"
                onClick={() => handleLink('profile')}
                className="text-left py-2 border-b border-[#EDE3D8]"
              >
                My Profile
              </button>
              <button
                type="button"
                onClick={() => {
                  logoutCustomer();
                  handleLink('home');
                }}
                className="text-left py-2 text-[#D94B45]"
              >
                Sign Out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleLink('login')}
              className="text-left py-2"
            >
              Sign In
            </button>
          )}
          {isVerifiedAdmin && (
            <button
              type="button"
              onClick={() => handleLink('admin')}
              className="text-left py-2 border-t border-[#EDE3D8] text-[#F15A24]"
            >
              Admin Console
            </button>
          )}
        </div>
      )}
    </header>
  );
}
