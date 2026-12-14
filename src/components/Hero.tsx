import { ArrowRight, Flame, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AppRoute } from '../types';

interface HeroProps {
  onExploreMenu: () => void;
  onNavigate: (route: AppRoute) => void;
}

const HERO_IMAGE_SRC = '/src/assets/images/hero_artisan_pizza_1796892872890.jpg';

export function Hero({ onExploreMenu, onNavigate }: HeroProps) {
  const [imgError, setImgError] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  return (
    <>
      <section className="pt-10 pb-14 sm:pt-16 sm:pb-20 border-b border-[#EDE3D8] bg-[#FFF8F0]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
            {/* Left Editorial Column */}
            <div className="lg:col-span-6 flex flex-col justify-center py-2 animate-nova-fade-up">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-[#F15A24] mb-5">
                <Flame className="w-3.5 h-3.5 text-[#F15A24]" aria-hidden="true" />
                <span>Wood-Fired Kitchen</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight text-[#202020] leading-[1.06] text-balance mb-5">
                Stone-baked pizza, crafted to order.
              </h1>

              <p className="text-base sm:text-lg text-[#777777] leading-relaxed max-w-lg mb-9">
                Chef-curated sourdough pies and custom creations, baked at 850°F and tracked live to
                your door.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onExploreMenu}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#F15A24] text-white font-semibold text-sm hover:bg-[#D84915] transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
                >
                  <span>Explore Menu</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('builder')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-[#D8CEC2] bg-white text-[#202020] font-semibold text-sm hover:border-[#202020] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Build Custom Pizza</span>
                </button>
              </div>
            </div>

            {/* Right Media Column */}
            <div className="lg:col-span-6 animate-nova-hero-reveal">
              <button
                type="button"
                onClick={() => {
                  if (!imgError) setLightboxOpen(true);
                }}
                aria-label="Enlarge wood-fired artisan pizza photograph"
                className="group relative block w-full h-full min-h-[300px] sm:min-h-[380px] lg:min-h-[440px] rounded-3xl overflow-hidden bg-[#202020] border border-[#EDE3D8] shadow-[0_24px_60px_-24px_rgba(32,32,32,0.28)] cursor-pointer text-left"
              >
                {!imgError ? (
                  <img
                    src={HERO_IMAGE_SRC}
                    alt="Wood-fired artisan sourdough Margherita pizza baked on dark stone"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover contrast-[1.03] saturate-[1.05] transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-[#FFF8F0] bg-[#202020]">
                    <Flame className="w-12 h-12 text-[#F15A24] mb-3" />
                    <p className="font-display text-2xl font-semibold">PIZZA NOVA</p>
                    <p className="text-sm text-[#A3A3A3] mt-1">850°F Wood-Fired Deck</p>
                  </div>
                )}
              </button>
            </div>
          </div>

          {/* Clean 4-Column Proof Strip */}
          <div className="mt-12 pt-9 border-t border-[#EDE3D8] grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
            <div>
              <p className="font-mono text-lg font-semibold text-[#202020] tabular-nums">48 Hours</p>
              <p className="text-sm text-[#777777] mt-1">Cold-fermented dough</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-[#202020] tabular-nums">850°F Deck</p>
              <p className="text-sm text-[#777777] mt-1">90-second stone bake</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-[#202020] tabular-nums">Live Sync</p>
              <p className="text-sm text-[#777777] mt-1">Real-time kitchen tracking</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-[#202020] tabular-nums">
                Free Delivery
              </p>
              <p className="text-sm text-[#777777] mt-1">On orders ₹599 and up</p>
            </div>
          </div>
        </div>
      </section>

      {lightboxOpen && !imgError && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Wood-fired artisan sourdough Margherita pizza"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative max-w-3xl w-full rounded-3xl overflow-hidden bg-[#202020] border border-[#EDE3D8]/25 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={HERO_IMAGE_SRC}
              alt="Wood-fired artisan sourdough Margherita pizza baked on dark stone"
              className="w-full max-h-[82vh] object-cover"
            />
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close photograph"
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/95 text-[#202020] hover:bg-[#F15A24] hover:text-white transition-colors flex items-center justify-center shadow-md cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
