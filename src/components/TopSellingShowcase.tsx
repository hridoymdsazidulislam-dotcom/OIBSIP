import { Award, Check, ChevronLeft, ChevronRight, Plus, Star, Utensils } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCart } from '../context/CartContext';
import { resolvePizzaImage } from '../services/pizzaImages';
import { PizzaItem } from '../types';

interface TopSellingShowcaseProps {
  pizzas: PizzaItem[];
  loading: boolean;
  onSelectPizza: (pizza: PizzaItem) => void;
}

export function TopSellingShowcase({ pizzas, loading, onSelectPizza }: TopSellingShowcaseProps) {
  const { addPresetPizza } = useCart();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const virtualScrollRef = useRef(0);
  const manualPauseUntilRef = useRef(0);

  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isTouching, setIsTouching] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [addedId, setAddedId] = useState<string | null>(null);

  // Sort strictly by real units sold (highest first), falling back deterministically when 0
  const topSelling = useMemo(() => {
    const valid = (Array.isArray(pizzas) ? pizzas : []).filter((p) => Boolean(p?.id));
    const ordered = [...valid].sort((a, b) => {
      const soldDiff = (b.totalSold ?? 0) - (a.totalSold ?? 0);
      if (soldDiff !== 0) return soldDiff;
      const revDiff = (b.totalRevenue ?? 0) - (a.totalRevenue ?? 0);
      if (revDiff !== 0) return revDiff;
      return a.name.localeCompare(b.name);
    });
    return ordered.slice(0, 6);
  }, [pizzas]);

  const carouselItems = useMemo(() => {
    if (topSelling.length === 0) return [];
    return [...topSelling, ...topSelling];
  }, [topSelling]);

  useEffect(() => {
    if (topSelling.length === 0) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(now - lastTime, 48);
      lastTime = now;

      const el = trackRef.current;
      const isPaused = isHovered || isFocused || isTouching || now < manualPauseUntilRef.current;

      if (el && !isPaused) {
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > 0) {
          if (Math.abs(el.scrollLeft - virtualScrollRef.current) > 3) {
            virtualScrollRef.current = el.scrollLeft;
          }
          virtualScrollRef.current += dt * 0.044;
          if (virtualScrollRef.current >= halfWidth) {
            virtualScrollRef.current -= halfWidth;
          }
          el.scrollLeft = virtualScrollRef.current;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [topSelling.length, isHovered, isFocused, isTouching]);

  const handleStep = (direction: 'prev' | 'next') => {
    const el = trackRef.current;
    if (!el) return;

    const firstCard = el.querySelector<HTMLElement>('[data-carousel-card="true"]');
    const stepDistance = firstCard ? firstCard.offsetWidth + 24 : 384;
    const halfWidth = el.scrollWidth / 2;

    manualPauseUntilRef.current = performance.now() + 2600;

    if (halfWidth > 0) {
      if (direction === 'prev' && el.scrollLeft < stepDistance) {
        el.scrollLeft += halfWidth;
        virtualScrollRef.current = el.scrollLeft;
      } else if (direction === 'next' && el.scrollLeft >= halfWidth) {
        el.scrollLeft -= halfWidth;
        virtualScrollRef.current = el.scrollLeft;
      }
    }

    el.scrollBy({
      left: direction === 'next' ? stepDistance : -stepDistance,
      behavior: 'smooth',
    });
  };

  const handleAddToCart = (pizza: PizzaItem) => {
    addPresetPizza(pizza);
    setAddedId(pizza.id);
    setTimeout(() => {
      setAddedId((prev) => (prev === pizza.id ? null : prev));
    }, 1200);
  };

  if (loading) {
    return (
      <section className="py-16 sm:py-20 border-b border-[#EDE3D8] bg-[#FFF8F0]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
          <div className="h-8 w-56 bg-[#EDE3D8] rounded mb-8 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="bg-white border border-[#EDE3D8] rounded-2xl h-88 animate-pulse"
              />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (topSelling.length === 0) return null;

  return (
    <section
      aria-label="Top selling pizzas"
      className="py-16 sm:py-20 border-b border-[#EDE3D8] bg-[#FFF8F0] overflow-x-hidden"
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E9A23B] mb-2">
              <Star className="w-3.5 h-3.5 fill-[#E9A23B] text-[#E9A23B]" aria-hidden="true" />
              <span>Verified Order Favorites</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#202020] tracking-tight">
              Top Selling Pizzas
            </h2>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleStep('prev')}
              aria-label="Previous pizza"
              className="w-11 h-11 rounded-full bg-white border border-[#EDE3D8] text-[#202020] hover:border-[#F15A24] hover:text-[#F15A24] transition-colors flex items-center justify-center cursor-pointer shadow-xs"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleStep('next')}
              aria-label="Next pizza"
              className="w-11 h-11 rounded-full bg-white border border-[#EDE3D8] text-[#202020] hover:border-[#F15A24] hover:text-[#F15A24] transition-colors flex items-center justify-center cursor-pointer shadow-xs"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Touch-friendly, hover-pausing horizontal carousel */}
        <div
          className="carousel-wrapper relative"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onFocusCapture={() => setIsFocused(true)}
          onBlurCapture={() => setIsFocused(false)}
        >
          <div
            ref={trackRef}
            onTouchStart={() => setIsTouching(true)}
            onTouchEnd={() => {
              manualPauseUntilRef.current = performance.now() + 1800;
              setIsTouching(false);
            }}
            onTouchCancel={() => setIsTouching(false)}
            className="flex gap-6 overflow-x-auto no-scrollbar py-4 touch-pan-x"
          >
            {carouselItems.map((pizza, idx) => {
              const isDuplicate = idx >= topSelling.length;
              const justAdded = addedId === pizza.id;
              const imageSrc = resolvePizzaImage(pizza);
              const totalSold = Number(pizza.totalSold) || 0;
              const hasRealRating =
                typeof pizza.averageRating === 'number' &&
                pizza.averageRating > 0 &&
                (pizza.ratingCount ?? 0) > 0;
              const isBestSeller = Boolean(pizza.isBestSeller && totalSold > 0);

              return (
                <article
                  key={`${pizza.id}-${idx}`}
                  data-carousel-card={idx === 0 ? 'true' : undefined}
                  aria-hidden={isDuplicate ? 'true' : undefined}
                  style={{ animationDelay: `${(idx % 6) * 0.45}s` }}
                  className="group w-[290px] sm:w-[360px] shrink-0 bg-white border border-[#EDE3D8] rounded-2xl p-3.5 flex flex-col shadow-[0_10px_28px_-16px_rgba(32,32,32,0.16)] hover:shadow-[0_20px_40px_-16px_rgba(32,32,32,0.22)] hover:border-[#F15A24]/50 transition-all duration-300 animate-nova-float"
                >
                  <button
                    type="button"
                    tabIndex={isDuplicate ? -1 : 0}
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
                        className="w-full h-full object-cover contrast-[1.03] saturate-[1.04] transition-transform duration-500 ease-out group-hover:scale-[1.07]"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-[#FFF8F0] p-6">
                        <Utensils className="w-8 h-8 text-[#F15A24] mb-2" />
                        <span className="font-display text-lg">{pizza.name}</span>
                      </div>
                    )}
                  </button>

                  <div className="pt-4 px-1 pb-1 flex flex-col flex-1 justify-between gap-3">
                    <div>
                      {(isBestSeller || hasRealRating) && (
                        <div className="flex items-center gap-2 text-xs mb-1.5">
                          {isBestSeller && (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#E9A23B]">
                              <Award className="w-3.5 h-3.5" aria-hidden="true" />
                              Best Seller
                            </span>
                          )}
                          {isBestSeller && hasRealRating && (
                            <span aria-hidden="true" className="text-[#D8CEC2]">
                              ·
                            </span>
                          )}
                          {hasRealRating && (
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums font-medium text-[#202020]">
                              <Star
                                className="w-3.5 h-3.5 fill-[#E9A23B] text-[#E9A23B]"
                                aria-hidden="true"
                              />
                              {pizza.averageRating!.toFixed(1)} ({pizza.ratingCount})
                            </span>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        tabIndex={isDuplicate ? -1 : 0}
                        onClick={() => onSelectPizza(pizza)}
                        className="text-left w-full cursor-pointer"
                      >
                        <h3 className="text-base sm:text-lg font-semibold text-[#202020] hover:text-[#F15A24] transition-colors truncate">
                          {pizza.name}
                        </h3>
                      </button>

                      <div className="mt-1.5 flex items-end justify-between gap-3">
                        <div>
                          <p className="font-mono text-lg font-bold text-[#202020] tabular-nums">
                            ₹{pizza.price}
                          </p>
                          <p className="text-xs font-medium text-[#777777] tabular-nums mt-0.5">
                            {totalSold > 0
                              ? `Sold: ${totalSold} ${totalSold === 1 ? 'time' : 'times'}`
                              : 'No sales yet'}
                          </p>
                        </div>

                        <button
                          type="button"
                          tabIndex={isDuplicate ? -1 : 0}
                          disabled={pizza.inStock === false}
                          onClick={() => handleAddToCart(pizza)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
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
                              <span>
                                {pizza.inStock === false ? 'Out of Stock' : 'Add to Cart'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
