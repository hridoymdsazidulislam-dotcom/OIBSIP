import { Check, Plus, Search, Star, Utensils } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useCart } from '../context/CartContext';
import { resolvePizzaImage } from '../services/pizzaImages';
import { PizzaItem } from '../types';

interface MenuSectionProps {
  pizzas: PizzaItem[];
  loading: boolean;
  onOpenBuilder: () => void;
  onSelectPizza: (pizza: PizzaItem) => void;
}

const CATEGORIES = ['All', 'Classic', 'Signature', 'Gourmet', 'Spicy'] as const;

export function MenuSection({ pizzas, loading, onOpenBuilder, onSelectPizza }: MenuSectionProps) {
  const { addPresetPizza } = useCart();
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [query, setQuery] = useState('');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [addedId, setAddedId] = useState<string | null>(null);

  const filteredPizzas = useMemo(() => {
    return (Array.isArray(pizzas) ? pizzas : []).filter((pizza) => {
      if (!pizza?.id) return false;
      const matchesCat = selectedCategory === 'All' || pizza.category === selectedCategory;
      const q = query.trim().toLowerCase();
      const matchesQuery =
        !q ||
        (pizza.name || '').toLowerCase().includes(q) ||
        (pizza.description || '').toLowerCase().includes(q) ||
        (pizza.defaultIngredients?.sauceName || '').toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [pizzas, selectedCategory, query]);

  const handleAdd = (pizza: PizzaItem) => {
    addPresetPizza(pizza);
    setAddedId(pizza.id);
    setTimeout(() => {
      setAddedId((prev) => (prev === pizza.id ? null : prev));
    }, 1100);
  };

  return (
    <section id="menu" className="py-16 sm:py-22 bg-[#FFF8F0]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#202020] tracking-tight">
              Signature Pizzas
            </h2>
            <p className="text-[#777777] mt-2 text-base">
              Baked to order with artisan sourdough and fresh ingredients.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search pizzas..."
                aria-label="Search pizzas"
                className="pl-9 pr-4 py-2 text-sm bg-white border border-[#EDE3D8] rounded-xl text-[#202020] placeholder:text-[#777777] focus:outline-none focus:border-[#F15A24] w-full sm:w-56"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#F4EDE3] rounded-xl overflow-x-auto no-scrollbar">
              {CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedCategory === category
                      ? 'bg-[#202020] text-white'
                      : 'text-[#777777] hover:text-[#202020]'
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-[#EDE3D8] overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#F4EDE3]" />
                <div className="p-5 space-y-3">
                  <div className="h-4 bg-[#F4EDE3] rounded w-1/3" />
                  <div className="h-5 bg-[#F4EDE3] rounded w-2/3" />
                  <div className="h-10 bg-[#F4EDE3] rounded w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredPizzas.length === 0 ? (
          <div className="bg-white border border-[#EDE3D8] rounded-2xl p-12 text-center">
            <p className="font-display text-xl font-semibold text-[#202020]">
              No matching pizzas found
            </p>
            <p className="text-sm text-[#777777] mt-2 mb-5">
              Try clearing your filter or create your own pizza in the Custom Builder.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setQuery('');
              }}
              className="px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#F15A24] text-white hover:bg-[#D84915] transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredPizzas.map((pizza) => {
              const justAdded = addedId === pizza.id;
              const imageSrc = resolvePizzaImage(pizza);
              const totalSold = Number(pizza.totalSold) || 0;
              const isBestSeller = Boolean(pizza.isBestSeller && totalSold > 0);
              const hasRealRating =
                typeof pizza.averageRating === 'number' &&
                pizza.averageRating > 0 &&
                (pizza.ratingCount ?? 0) > 0;

              return (
                <article
                  key={pizza.id}
                  className="group bg-white rounded-2xl border border-[#EDE3D8] p-3.5 flex flex-col transition-all duration-300 hover:-translate-y-1 hover:border-[#F15A24]/50 hover:shadow-[0_18px_36px_-18px_rgba(32,32,32,0.18)]"
                >
                  <button
                    type="button"
                    onClick={() => onSelectPizza(pizza)}
                    aria-label={`View ${pizza.name} details`}
                    className="aspect-[4/3] w-full rounded-xl bg-[#202020] overflow-hidden relative cursor-pointer block text-left"
                  >
                    {!brokenImages[pizza.id] ? (
                      <img
                        src={imageSrc}
                        alt={pizza.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [pizza.id]: true }))
                        }
                        className="w-full h-full object-cover contrast-[1.03] saturate-[1.04] transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-[#FFF8F0] p-6">
                        <Utensils className="w-8 h-8 text-[#F15A24] mb-2" />
                        <span className="font-display text-lg">{pizza.name}</span>
                      </div>
                    )}
                  </button>

                  <div className="pt-4 px-1.5 pb-1.5 flex-1 flex flex-col">
                    <div className="flex items-center gap-2 text-xs text-[#777777] mb-1.5">
                      <span>{pizza.category}</span>
                      {isBestSeller && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#E9A23B] font-semibold">
                            <Star className="w-3 h-3 fill-[#E9A23B]" aria-hidden="true" />
                            Best Seller
                          </span>
                        </>
                      )}
                      {hasRealRating && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#202020]">
                            <Star className="w-3 h-3 fill-[#E9A23B] text-[#E9A23B]" aria-hidden="true" />
                            {pizza.averageRating!.toFixed(1)}
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectPizza(pizza)}
                      className="text-left cursor-pointer"
                    >
                      <h3 className="text-lg font-semibold text-[#202020] hover:text-[#F15A24] transition-colors mb-1.5">
                        {pizza.name}
                      </h3>
                    </button>
                    <p className="text-sm text-[#777777] leading-relaxed line-clamp-2 mb-5 flex-1">
                      {pizza.description}
                    </p>

                    <div className="pt-4 border-t border-[#F4EDE3] flex items-center justify-between gap-4">
                      <div>
                        <span className="text-lg font-bold text-[#202020] font-mono tabular-nums">
                          ₹{pizza.price}
                        </span>
                        <p className="text-xs text-[#777777] tabular-nums mt-0.5">
                          {totalSold > 0
                            ? `Sold: ${totalSold} ${totalSold === 1 ? 'time' : 'times'}`
                            : 'No sales yet'}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={pizza.inStock === false}
                        onClick={() => handleAdd(pizza)}
                        className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
                          justAdded
                            ? 'bg-[#238B57] text-white'
                            : 'bg-[#F15A24] text-white hover:bg-[#D84915]'
                        }`}
                      >
                        {justAdded ? (
                          <>
                            <Check className="w-4 h-4" aria-hidden="true" />
                            <span>Added</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-4 h-4" aria-hidden="true" />
                            <span>{pizza.inStock === false ? 'Out of Stock' : 'Add to Cart'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Editorial Custom Builder Callout */}
        <div className="mt-14 rounded-3xl bg-[#202020] text-[#FFF8F0] p-8 sm:p-11 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E9A23B] mb-2">
              Custom Kitchen Studio
            </p>
            <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Craft your own combination from scratch.
            </h3>
            <p className="text-sm sm:text-base text-[#CCCCCC] mt-2">
              Choose your base, sauce, cheese, and market-fresh toppings with live pricing.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenBuilder}
            className="px-6 py-3.5 rounded-xl bg-[#F15A24] text-white font-semibold text-sm hover:bg-[#D84915] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Open Custom Builder
          </button>
        </div>
      </div>
    </section>
  );
}
