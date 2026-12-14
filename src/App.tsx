import { ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminLogin } from './components/AdminLogin';
import { AuthViews } from './components/AuthViews';
import { CartDrawer } from './components/CartDrawer';
import { CustomerDashboard } from './components/CustomerDashboard';
import { CustomPizzaBuilder } from './components/CustomPizzaBuilder';
import { Footer } from './components/Footer';
import { Hero } from './components/Hero';
import { MenuSection } from './components/MenuSection';
import { Navbar } from './components/Navbar';
import { PizzaDetailModal } from './components/PizzaDetailModal';
import { TopSellingShowcase } from './components/TopSellingShowcase';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { apiRequest } from './services/api';
import { AppRoute, BuilderOptions, OrderRecord, PizzaItem } from './types';

function resolveRouteFromLocation(): { route: AppRoute; token: string } {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token') || '';

  if (path === '/builder') return { route: 'builder', token };
  if (path === '/login') return { route: 'login', token };
  if (path === '/register') return { route: 'register', token };
  if (path === '/verify-email') return { route: 'verify-email', token };
  if (path === '/forgot-password') return { route: 'forgot-password', token };
  if (path === '/reset-password') return { route: 'reset-password', token };
  if (path === '/dashboard') return { route: 'dashboard', token };
  if (path === '/profile') return { route: 'profile', token };
  if (path === '/admin/login') return { route: 'admin-login', token };
  if (path === '/admin' || path === '/admin/dashboard') return { route: 'admin', token };
  return { route: 'home', token };
}

function PizzaNovaShell() {
  const { user, admin, adminToken } = useAuth();
  const initial = resolveRouteFromLocation();
  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [routeToken, setRouteToken] = useState<string>(initial.token);
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);
  const [selectedPizza, setSelectedPizza] = useState<PizzaItem | null>(null);

  const [pizzas, setPizzas] = useState<PizzaItem[]>([]);
  const [builderOptions, setBuilderOptions] = useState<BuilderOptions>({
    bases: [],
    sauces: [],
    cheeses: [],
    vegetables: [],
  });
  const [catalogLoading, setCatalogLoading] = useState(true);

  const loadCatalog = useCallback(async () => {
    try {
      const data = await apiRequest<{ pizzas?: PizzaItem[]; builderOptions?: BuilderOptions }>(
        '/api/pizzas/catalog'
      );
      setPizzas(
        Array.isArray(data?.pizzas) ? data.pizzas.filter((p) => Boolean(p?.id)) : []
      );
      setBuilderOptions({
        bases: Array.isArray(data?.builderOptions?.bases)
          ? data.builderOptions.bases.filter((i) => Boolean(i?.id))
          : [],
        sauces: Array.isArray(data?.builderOptions?.sauces)
          ? data.builderOptions.sauces.filter((i) => Boolean(i?.id))
          : [],
        cheeses: Array.isArray(data?.builderOptions?.cheeses)
          ? data.builderOptions.cheeses.filter((i) => Boolean(i?.id))
          : [],
        vegetables: Array.isArray(data?.builderOptions?.vegetables)
          ? data.builderOptions.vegetables.filter((i) => Boolean(i?.id))
          : [],
      });
    } catch {
      // Keep previously loaded catalog state on transient network failure
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    const socket = io({ transports: ['websocket', 'polling'] });
    socket.on('catalog:salesUpdated', () => {
      void loadCatalog();
    });
    return () => {
      socket.disconnect();
    };
  }, [loadCatalog]);

  useEffect(() => {
    const onPopState = () => {
      const resolved = resolveRouteFromLocation();
      setRoute(resolved.route);
      setRouteToken(resolved.token);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextRoute: AppRoute, sectionId?: string) => {
    const pathMap: Record<AppRoute, string> = {
      home: '/',
      builder: '/builder',
      login: '/login',
      register: '/register',
      'verify-email': '/verify-email',
      'forgot-password': '/forgot-password',
      'reset-password': '/reset-password',
      dashboard: '/dashboard',
      profile: '/profile',
      'admin-login': '/admin/login',
      admin: '/admin/dashboard',
    };

    const nextPath = pathMap[nextRoute] || '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute(nextRoute);
    setRouteToken('');

    if (sectionId) {
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOrderCompleted = (order: OrderRecord) => {
    setHighlightedOrderId(order?.id ?? null);
    loadCatalog();
    navigate('dashboard');
  };

  const hasVerifiedAdminSession = Boolean(admin && adminToken && admin.role === 'admin');

  // Strict server-verified admin session guard before rendering AdminDashboard
  if (route === 'admin') {
    if (hasVerifiedAdminSession) {
      return (
        <AdminDashboard onNavigate={(r) => navigate(r)} onCatalogMutated={loadCatalog} />
      );
    }

    // Customer trying to access /admin or /admin/dashboard manually -> 403 Access Denied view
    if (user) {
      return (
        <div className="min-h-screen flex flex-col bg-[#FFF8F0] text-[#202020]">
          <Navbar route={route} onNavigate={navigate} />
          <main className="flex-1 flex items-center justify-center px-4 py-16">
            <div className="max-w-md w-full bg-white border border-[#EDE3D8] rounded-2xl p-8 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#FDF1F0] text-[#D94B45] flex items-center justify-center">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#D94B45]">
                HTTP 403 · Access Denied
              </p>
              <h1 className="font-display text-2xl font-bold text-[#202020]">
                Administrator Authorization Required
              </h1>
              <p className="text-sm text-[#777777]">
                Customer accounts cannot access the PIZZA NOVA Admin Portal or kitchen operations
                dashboard.
              </p>
              <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => navigate('dashboard')}
                  className="px-5 py-2.5 rounded-lg bg-[#F15A24] text-white text-sm font-semibold hover:bg-[#D84915] cursor-pointer"
                >
                  Go to My Orders
                </button>
                <button
                  type="button"
                  onClick={() => navigate('home')}
                  className="px-5 py-2.5 rounded-lg border border-[#EDE3D8] text-sm font-medium text-[#202020] hover:border-[#202020] cursor-pointer"
                >
                  Back to Home
                </button>
              </div>
            </div>
          </main>
          <Footer onNavigate={navigate} />
        </div>
      );
    }

    // Unauthenticated visitor on /admin or /admin/dashboard -> direct to AdminLogin
    return (
      <div className="min-h-screen flex flex-col bg-[#FFF8F0] text-[#202020]">
        <Navbar route="admin-login" onNavigate={navigate} />
        <main className="flex-1">
          <AdminLogin onNavigate={(r) => navigate(r)} />
        </main>
        <Footer onNavigate={navigate} />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF8F0] text-[#202020]">
      <Navbar route={route} onNavigate={navigate} />

      <main className="flex-1">
        {route === 'home' && (
          <>
            <Hero
              onExploreMenu={() =>
                document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' })
              }
              onNavigate={(r) => navigate(r)}
            />
            <TopSellingShowcase
              pizzas={pizzas}
              loading={catalogLoading}
              onSelectPizza={setSelectedPizza}
            />
            <MenuSection
              pizzas={pizzas}
              loading={catalogLoading}
              onOpenBuilder={() => navigate('builder')}
              onSelectPizza={setSelectedPizza}
            />
          </>
        )}

        {route === 'builder' && (
          <CustomPizzaBuilder options={builderOptions} loading={catalogLoading} />
        )}

        {(route === 'login' ||
          route === 'register' ||
          route === 'verify-email' ||
          route === 'forgot-password' ||
          route === 'reset-password') && (
          <AuthViews mode={route} initialToken={routeToken} onNavigate={(r) => navigate(r)} />
        )}

        {(route === 'dashboard' || route === 'profile') && (
          <CustomerDashboard
            onNavigate={(r) => navigate(r)}
            highlightedOrderId={highlightedOrderId}
            initialTab={route === 'profile' ? 'profile' : 'orders'}
          />
        )}

        {route === 'admin-login' && <AdminLogin onNavigate={(r) => navigate(r)} />}
      </main>

      <Footer onNavigate={navigate} />

      <CartDrawer
        onNavigate={(r) => navigate(r)}
        onOrderCompleted={handleOrderCompleted}
      />

      <PizzaDetailModal
        pizza={selectedPizza}
        onClose={() => setSelectedPizza(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <PizzaNovaShell />
      </CartProvider>
    </AuthProvider>
  );
}
