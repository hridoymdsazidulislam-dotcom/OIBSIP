import { Award, Check, Clock, Plus, Star, Utensils, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCart } from '../context/CartContext';
import { resolvePizzaImage } from '../services/pizzaImages';
import { PizzaItem } from '../types';

interface PizzaDetailModalProps {
  pizza: PizzaItem | null;
  onClose: () => void;
}

export function PizzaDetailModal({ pizza, onClose }: PizzaDetailModalProps) {
  const { addPresetPizza } = useCart();
  const [broken, setBroken] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    setBroken(false);
    setJustAdded(false);
  }, [pizza?.id]);

  useEffect(() => {
    if (!pizza) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pizza, onClose]);

  if (!pizza) return null;

  const imageSrc = resolvePizzaImage(pizza);
  const totalSold = Number(pizza.totalSold) || 0;
  const isBestSeller = Boolean(pizza.isBestSeller && totalSold > 0);
  const hasRealRating =
    typeof pizza.averageRating === 'number' &&
    pizza.averageRating > 0 &&
    (pizza.ratingCount ?? 0) > 0;
  const veggies = Array.isArray(pizza.defaultIngredients?.vegetableNames)
    ? pizza.defaultIngredients.vegetableNames
    : [];

  const handleAdd = () => {
    addPresetPizza(pizza);
    setJustAdded(true);
    setTimeout(() => {
      setJustAdded(false);
      onClose();
    }, 350);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={pizza.name}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#FFF8F0] border border-[#EDE3D8] rounded-3xl overflow-hidden shadow-2xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative aspect-[16/10] bg-[#202020] overflow-hidden">
          {!broken ? (
            <img
              src={imageSrc}
              alt={pizza.name}
              referrerPolicy="no-referrer"
              onError={() => setBroken(true)}
              className="w-full h-full object-cover contrast-[1.03] saturate-[1.05]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-[#FFF8F0] p-8">
              <Utensils className="w-10 h-10 text-[#F15A24] mb-2" />
              <span className="font-display text-xl">{pizza.name}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close pizza preview"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/95 text-[#202020] hover:bg-[#F15A24] hover:text-white transition-colors flex items-center justify-center shadow-md cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-5 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#777777]">
              <span className="font-semibold uppercase tracking-wider text-[#F15A24]">
                {pizza.category}
              </span>
              {isBestSeller && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#E9A23B]">
                    <Award className="w-3.5 h-3.5" aria-hidden="true" />
                    Best Seller
                  </span>
                </>
              )}
              {hasRealRating && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#202020] font-medium">
                    <Star className="w-3.5 h-3.5 fill-[#E9A23B] text-[#E9A23B]" aria-hidden="true" />
                    {pizza.averageRating!.toFixed(1)} ({pizza.ratingCount})
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                {pizza.prepTimeMinutes} mins
              </span>
            </div>

            <span className="text-xs font-medium text-[#777777] tabular-nums">
              {totalSold > 0 ? `Sold: ${totalSold} ${totalSold === 1 ? 'time' : 'times'}` : 'No sales yet'}
            </span>
          </div>

          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#202020]">
              {pizza.name}
            </h2>
            <p className="text-sm sm:text-base text-[#777777] leading-relaxed mt-2">
              {pizza.description}
            </p>
          </div>

          <div className="bg-[#FFF8F0] border border-[#EDE3D8] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="uppercase tracking-wider text-[#777777] block">Base</span>
              <span className="font-semibold text-[#202020] mt-0.5 block">
                {pizza.defaultIngredients?.baseName || 'Artisan Dough'}
              </span>
            </div>
            <div>
              <span className="uppercase tracking-wider text-[#777777] block">Sauce</span>
              <span className="font-semibold text-[#202020] mt-0.5 block">
                {pizza.defaultIngredients?.sauceName || 'House Marinara'}
              </span>
            </div>
            <div>
              <span className="uppercase tracking-wider text-[#777777] block">Cheese</span>
              <span className="font-semibold text-[#202020] mt-0.5 block">
                {pizza.defaultIngredients?.cheeseName || 'Mozzarella'}
              </span>
            </div>
            <div>
              <span className="uppercase tracking-wider text-[#777777] block">Toppings</span>
              <span className="font-semibold text-[#202020] mt-0.5 block">
                {veggies.length > 0 ? veggies.join(', ') : 'Classic Finish'}
              </span>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-[#F4EDE3]">
            <div>
              <p className="text-xs text-[#777777]">Price</p>
              <p className="font-mono text-2xl font-bold text-[#202020] tabular-nums">
                ₹{pizza.price}
              </p>
            </div>

            <button
              type="button"
              disabled={pizza.inStock === false}
              onClick={handleAdd}
              className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                justAdded
                  ? 'bg-[#238B57] text-white'
                  : 'bg-[#F15A24] text-white hover:bg-[#D84915]'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Added to Bag</span>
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
      </div>
    </div>
  );
}
