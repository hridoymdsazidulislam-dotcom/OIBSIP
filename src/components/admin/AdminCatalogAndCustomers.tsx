import {
  CheckCircle2,
  CreditCard,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Pizza,
  Plus,
  Search,
  Star,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { apiRequest } from '../../services/api';
import {
  AdminCustomerRecord,
  AdminPaymentRecord,
  AdminPaymentSummary,
  InventoryItem,
  PizzaItem,
} from '../../types';

/* -------------------------------------------------------------------------- */
/* 3. CUSTOMER MANAGEMENT                                                     */
/* -------------------------------------------------------------------------- */
export function CustomersPanel({ customers }: { customers: AdminCustomerRecord[] }) {
  const [search, setSearch] = useState('');
  const [filterVerified, setFilterVerified] = useState<'all' | 'verified' | 'pending'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      const verOk =
        filterVerified === 'all' ||
        (filterVerified === 'verified' ? c.isVerified : !c.isVerified);
      const textOk =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.deliveryAddress || '').toLowerCase().includes(q);
      return verOk && textOk;
    });
  }, [customers, search, filterVerified]);

  const verifiedCount = customers.filter((c) => c.isVerified).length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
          <p className="text-xs font-medium text-[#777777]">Registered Customers</p>
          <p className="font-mono text-2xl font-bold text-[#202020] tabular-nums mt-1.5">
            {customers.length}
          </p>
        </div>
        <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
          <p className="text-xs font-medium text-[#777777]">Verified Emails</p>
          <p className="font-mono text-2xl font-bold text-[#238B57] tabular-nums mt-1.5">
            {verifiedCount}
          </p>
        </div>
        <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
          <p className="text-xs font-medium text-[#777777]">Total Ordering Customers</p>
          <p className="font-mono text-2xl font-bold text-[#202020] tabular-nums mt-1.5">
            {customers.filter((c) => c.orderCount > 0).length}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'verified', 'pending'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilterVerified(mode)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium capitalize cursor-pointer whitespace-nowrap transition-colors ${
                filterVerified === mode
                  ? 'bg-[#202020] text-white'
                  : 'bg-white border border-[#EDE3D8] text-[#777777] hover:text-[#202020]'
              }`}
            >
              {mode === 'all'
                ? 'All Customers'
                : mode === 'verified'
                ? 'Verified'
                : 'Unverified'}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, phone..."
            className="pl-9 pr-3 py-2 text-xs bg-white border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24] w-full sm:w-64"
          />
        </div>
      </div>

      <div className="bg-white border border-[#EDE3D8] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#777777]">
            <Users className="w-7 h-7 mx-auto mb-2 text-[#777777]" />
            No registered customers match this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FFF8F0] text-xs text-[#777777] border-b border-[#F4EDE3]">
                <tr>
                  <th className="py-3 px-4 font-medium">Customer</th>
                  <th className="py-3 px-4 font-medium">Contact & Address</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Orders</th>
                  <th className="py-3 px-4 font-medium text-right">Total Spent</th>
                  <th className="py-3 px-4 font-medium text-right">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4EDE3]">
                {filtered.map((cust) => (
                  <tr key={cust.id} className="hover:bg-[#FFF8F0]">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[#202020]">{cust.name}</p>
                      <p className="text-xs text-[#777777] inline-flex items-center gap-1 mt-0.5">
                        <Mail className="w-3 h-3" />
                        <span>{cust.email}</span>
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#777777] max-w-xs">
                      <p className="inline-flex items-center gap-1 text-[#202020]">
                        <Phone className="w-3 h-3 text-[#777777]" />
                        <span>{cust.phone || 'Not provided'}</span>
                      </p>
                      <p className="flex items-start gap-1 text-[#777777] mt-0.5">
                        <MapPin className="w-3 h-3 shrink-0 mt-0.5" />
                        <span className="truncate">{cust.deliveryAddress || 'No saved address'}</span>
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium">
                      {cust.isVerified ? (
                        <span className="inline-flex items-center gap-1 text-[#238B57]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#E9A23B]">
                          <XCircle className="w-3.5 h-3.5" />
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#202020]">
                      {cust.orderCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#202020]">
                      ₹{cust.totalSpent.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4 text-right text-xs text-[#777777]">
                      {new Date(cust.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. PIZZA MENU MANAGEMENT                                                   */
/* -------------------------------------------------------------------------- */
interface PizzaMenuPanelProps {
  adminToken: string;
  pizzas: PizzaItem[];
  inventory: InventoryItem[];
  onRefresh: () => void;
  onCatalogMutated: () => void;
  onNotify: (msg: string) => void;
}

const PIZZA_CATEGORIES: PizzaItem['category'][] = ['Classic', 'Signature', 'Gourmet', 'Spicy'];

export function PizzaMenuPanel({
  adminToken,
  pizzas,
  inventory,
  onRefresh,
  onCatalogMutated,
  onNotify,
}: PizzaMenuPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | PizzaItem['category']>('all');
  const [search, setSearch] = useState('');
  const [editingPizza, setEditingPizza] = useState<PizzaItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const bases = inventory.filter((i) => i.category === 'base');
  const sauces = inventory.filter((i) => i.category === 'sauce');
  const cheeses = inventory.filter((i) => i.category === 'cheese');

  const [form, setForm] = useState({
    name: '',
    category: 'Signature' as PizzaItem['category'],
    description: '',
    price: 399,
    prepTimeMinutes: 20,
    image: '/src/assets/images/pizza_margherita_1796892872909.jpg',
    isPopular: false,
    isAvailable: true,
    baseName: bases[0]?.name || 'Classic Hand-Tossed',
    sauceName: sauces[0]?.name || 'San Marzano Marinara',
    cheeseName: cheeses[0]?.name || 'Fresh Buffalo Mozzarella',
    vegetableNamesText: '',
  });

  const filteredPizzas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pizzas.filter((p) => {
      const catOk = categoryFilter === 'all' || p.category === categoryFilter;
      const textOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return catOk && textOk;
    });
  }, [pizzas, categoryFilter, search]);

  const openCreate = () => {
    setEditingPizza(null);
    setFormError('');
    setForm({
      name: '',
      category: 'Signature',
      description: '',
      price: 399,
      prepTimeMinutes: 20,
      image: '/src/assets/images/pizza_margherita_1796892872909.jpg',
      isPopular: false,
      isAvailable: true,
      baseName: bases[0]?.name || 'Classic Hand-Tossed',
      sauceName: sauces[0]?.name || 'San Marzano Marinara',
      cheeseName: cheeses[0]?.name || 'Fresh Buffalo Mozzarella',
      vegetableNamesText: '',
    });
    setShowForm(true);
  };

  const openEdit = (p: PizzaItem) => {
    setEditingPizza(p);
    setFormError('');
    setForm({
      name: p.name,
      category: p.category,
      description: p.description,
      price: p.price,
      prepTimeMinutes: p.prepTimeMinutes,
      image: p.image,
      isPopular: p.isPopular,
      isAvailable: p.isAvailable,
      baseName: p.defaultIngredients?.baseName || bases[0]?.name || 'Classic Hand-Tossed',
      sauceName: p.defaultIngredients?.sauceName || sauces[0]?.name || 'San Marzano Marinara',
      cheeseName: p.defaultIngredients?.cheeseName || cheeses[0]?.name || 'Fresh Buffalo Mozzarella',
      vegetableNamesText: (p.defaultIngredients?.vegetableNames || []).join(', '),
    });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim(),
        price: Number(form.price),
        prepTimeMinutes: Number(form.prepTimeMinutes),
        image: form.image.trim(),
        isPopular: form.isPopular,
        isAvailable: form.isAvailable,
        defaultIngredients: {
          baseName: form.baseName,
          sauceName: form.sauceName,
          cheeseName: form.cheeseName,
          vegetableNames: form.vegetableNamesText
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean),
        },
      };

      if (editingPizza) {
        await apiRequest(`/api/admin/pizzas/${editingPizza.id}`, {
          method: 'PATCH',
          token: adminToken,
          body: payload,
        });
        onNotify(`Updated menu pizza "${payload.name}".`);
      } else {
        await apiRequest('/api/admin/pizzas', {
          method: 'POST',
          token: adminToken,
          body: payload,
        });
        onNotify(`Added "${payload.name}" to signature menu.`);
      }
      setShowForm(false);
      setEditingPizza(null);
      onCatalogMutated();
      onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save pizza.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (pizza: PizzaItem, field: 'isAvailable' | 'isPopular') => {
    try {
      await apiRequest(`/api/admin/pizzas/${pizza.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { [field]: !pizza[field] },
      });
      onNotify(`Updated "${pizza.name}".`);
      onCatalogMutated();
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDelete = async (pizza: PizzaItem) => {
    try {
      await apiRequest(`/api/admin/pizzas/${pizza.id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      onNotify(`Removed "${pizza.name}" from menu.`);
      onCatalogMutated();
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete pizza.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', ...PIZZA_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                categoryFilter === cat
                  ? 'bg-[#202020] text-white'
                  : 'bg-white border border-[#EDE3D8] text-[#777777] hover:text-[#202020]'
              }`}
            >
              {cat === 'all' ? 'All Pizzas' : cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search menu..."
              className="pl-9 pr-3 py-2 text-xs bg-white border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
            />
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F15A24] text-white text-xs font-semibold hover:bg-[#D84915] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Pizza</span>
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#F15A24] rounded-xl p-6 space-y-4"
        >
          <h3 className="font-display text-lg font-bold text-[#202020]">
            {editingPizza ? `Edit ${editingPizza.name}` : 'Create Signature Pizza'}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#202020] mb-1">Pizza Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202020] mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as PizzaItem['category'] })
                }
                className="w-full px-3 py-2 text-sm border border-[#EDE3D8] rounded-lg bg-white focus:outline-none focus:border-[#F15A24]"
              >
                {PIZZA_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202020] mb-1">Price (₹)</label>
              <input
                type="number"
                min={1}
                required
                value={form.price}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202020] mb-1">
                Prep Time (mins)
              </label>
              <input
                type="number"
                min={5}
                max={120}
                required
                value={form.prepTimeMinutes}
                onChange={(e) => setForm({ ...form, prepTimeMinutes: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#202020] mb-1">Description</label>
              <input
                type="text"
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#202020] mb-1">Image Path / URL</label>
              <input
                type="text"
                value={form.image}
                onChange={(e) => setForm({ ...form, image: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#202020] mb-1">Default Base</label>
              <input
                type="text"
                value={form.baseName}
                onChange={(e) => setForm({ ...form, baseName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202020] mb-1">Default Sauce</label>
              <input
                type="text"
                value={form.sauceName}
                onChange={(e) => setForm({ ...form, sauceName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202020] mb-1">Default Cheese</label>
              <input
                type="text"
                value={form.cheeseName}
                onChange={(e) => setForm({ ...form, cheeseName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202020] mb-1">
                Toppings (comma separated)
              </label>
              <input
                type="text"
                value={form.vegetableNamesText}
                onChange={(e) => setForm({ ...form, vegetableNamesText: e.target.value })}
                placeholder="Roasted Bell Peppers, Black Olives"
                className="w-full px-3 py-2 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-[#202020] cursor-pointer">
              <input
                type="checkbox"
                checked={form.isAvailable}
                onChange={(e) => setForm({ ...form, isAvailable: e.target.checked })}
                className="w-4 h-4 accent-[#F15A24]"
              />
              <span>Visible on Storefront Menu</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-[#202020] cursor-pointer">
              <input
                type="checkbox"
                checked={form.isPopular}
                onChange={(e) => setForm({ ...form, isPopular: e.target.checked })}
                className="w-4 h-4 accent-[#F15A24]"
              />
              <span>Featured / Popular Pick</span>
            </label>
          </div>

          {formError && (
            <p className="text-xs text-[#D94B45] bg-[#FDF2F2] border border-[#F5C2C0] rounded-lg p-3">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingPizza(null);
              }}
              className="px-4 py-2 rounded-lg border border-[#EDE3D8] text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#F15A24] hover:bg-[#D84915] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 transition-colors"
            >
              {saving ? 'Saving...' : 'Save Pizza'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-[#EDE3D8] rounded-xl overflow-hidden">
        {filteredPizzas.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#777777]">
            <Pizza className="w-7 h-7 mx-auto mb-2 text-[#777777]" />
            No pizzas match this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FFF8F0] text-xs text-[#777777] border-b border-[#F4EDE3]">
                <tr>
                  <th className="py-3 px-4 font-medium">Pizza</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium text-right">Price</th>
                  <th className="py-3 px-4 font-medium text-right">Prep</th>
                  <th className="py-3 px-4 font-medium">Storefront</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4EDE3]">
                {filteredPizzas.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FFF8F0]">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={p.image || '/src/assets/images/pizza_margherita_1796892872909.jpg'}
                          alt={p.name}
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (!img.dataset.fallbackApplied) {
                              img.dataset.fallbackApplied = '1';
                              img.src = '/src/assets/images/pizza_margherita_1796892872909.jpg';
                            }
                          }}
                          className="w-10 h-10 rounded-lg object-cover bg-[#FFF8F0] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-[#202020] flex items-center gap-1.5">
                            <span>{p.name}</span>
                            {p.isPopular && (
                              <Star className="w-3.5 h-3.5 text-[#E9A23B] fill-[#E9A23B]" />
                            )}
                          </p>
                          <p className="text-xs text-[#777777] truncate max-w-xs">
                            {p.description}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#777777]">{p.category}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      ₹{p.price}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#777777]">
                      {p.prepTimeMinutes}m
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleToggle(p, 'isAvailable')}
                        className={`text-xs font-semibold cursor-pointer ${
                          p.isAvailable ? 'text-[#238B57]' : 'text-[#D94B45]'
                        }`}
                      >
                        {p.isAvailable ? 'Available' : 'Hidden'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggle(p, 'isPopular')}
                          title="Toggle Popular"
                          className={`p-1.5 cursor-pointer ${
                            p.isPopular ? 'text-[#E9A23B]' : 'text-[#777777] hover:text-[#202020]'
                          }`}
                        >
                          <Star className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          aria-label={`Edit ${p.name}`}
                          className="p-1.5 text-[#777777] hover:text-[#202020] cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          aria-label={`Delete ${p.name}`}
                          className="p-1.5 text-[#777777] hover:text-[#D94B45] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. PAYMENT MANAGEMENT                                                      */
/* -------------------------------------------------------------------------- */
export function PaymentsPanel({
  payments,
  summary,
}: {
  payments: AdminPaymentRecord[];
  summary: AdminPaymentSummary;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'failed'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      const stOk = statusFilter === 'all' || p.status === statusFilter;
      const textOk =
        !q ||
        p.orderNumber.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.customerEmail.toLowerCase().includes(q) ||
        p.razorpayPaymentId.toLowerCase().includes(q);
      return stOk && textOk;
    });
  }, [payments, search, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
          <p className="text-xs font-medium text-[#777777]">Verified Volume</p>
          <p className="font-mono text-2xl font-bold text-[#202020] tabular-nums mt-1.5">
            ₹{summary.totalRevenue.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
          <p className="text-xs font-medium text-[#777777]">GST Collected (5%)</p>
          <p className="font-mono text-2xl font-bold text-[#202020] tabular-nums mt-1.5">
            ₹{summary.totalTaxCollected.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
          <p className="text-xs font-medium text-[#777777]">Paid Transactions</p>
          <p className="font-mono text-2xl font-bold text-[#238B57] tabular-nums mt-1.5">
            {summary.paidCount}
          </p>
        </div>
        <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
          <p className="text-xs font-medium text-[#777777]">Pending / Failed</p>
          <p className="font-mono text-2xl font-bold text-[#777777] tabular-nums mt-1.5">
            {summary.pendingCount + summary.failedCount}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'paid', 'pending', 'failed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium capitalize cursor-pointer whitespace-nowrap transition-colors ${
                statusFilter === st
                  ? 'bg-[#202020] text-white'
                  : 'bg-white border border-[#EDE3D8] text-[#777777] hover:text-[#202020]'
              }`}
            >
              {st === 'all' ? 'All Payments' : st}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order # or Razorpay ID..."
            className="pl-9 pr-3 py-2 text-xs bg-white border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24] w-full sm:w-64"
          />
        </div>
      </div>

      <div className="bg-white border border-[#EDE3D8] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#777777]">
            <CreditCard className="w-7 h-7 mx-auto mb-2 text-[#777777]" />
            No payment transactions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FFF8F0] text-xs text-[#777777] border-b border-[#F4EDE3]">
                <tr>
                  <th className="py-3 px-4 font-medium">Order</th>
                  <th className="py-3 px-4 font-medium">Customer</th>
                  <th className="py-3 px-4 font-medium">Razorpay Payment ID</th>
                  <th className="py-3 px-4 font-medium">Gateway Status</th>
                  <th className="py-3 px-4 font-medium text-right">Tax</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4EDE3]">
                {filtered.map((p) => (
                  <tr key={p.orderId} className="hover:bg-[#FFF8F0]">
                    <td className="py-3.5 px-4">
                      <p className="font-mono font-semibold text-[#202020]">{p.orderNumber}</p>
                      <p className="text-xs text-[#777777]">
                        {new Date(p.createdAt).toLocaleString()}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[#202020]">{p.customerName}</p>
                      <p className="text-xs text-[#777777]">{p.customerEmail}</p>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#777777]">
                      {p.razorpayPaymentId || p.razorpayOrderId || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold uppercase">
                      <span
                        className={
                          p.status === 'paid'
                            ? 'text-[#238B57]'
                            : p.status === 'failed'
                            ? 'text-[#D94B45]'
                            : 'text-[#E9A23B]'
                        }
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#777777]">
                      ₹{p.tax}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#202020]">
                      ₹{p.amount.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
