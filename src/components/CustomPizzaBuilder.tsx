import { Check, ChevronLeft, ChevronRight, ShoppingBag } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useCart } from '../context/CartContext';
import { BuilderOptions, InventoryItem } from '../types';

interface CustomPizzaBuilderProps {
  options: BuilderOptions;
  loading: boolean;
}

const STEPS = [
  { id: 1, label: '01. Pizza Base' },
  { id: 2, label: '02. Signature Sauce' },
  { id: 3, label: '03. Cheese Selection' },
  { id: 4, label: '04. Fresh Vegetables' },
];

const SAUCE_COLORS: Record<string, string> = {
  'San Marzano Marinara': '#C83E2B',
  'Smoky Hickory BBQ': '#6B2D1B',
  'Roasted Garlic Alfredo': '#F3E9D2',
  'Calabrian Chili Arrabbiata': '#B91C1C',
  'Genovese Basil Pesto': '#4D7C2B',
};

export function CustomPizzaBuilder({ options, loading }: CustomPizzaBuilderProps) {
  const { addCustomPizza } = useCart();
  const [step, setStep] = useState(1);
  const [selectedBase, setSelectedBase] = useState<InventoryItem | null>(null);
  const [selectedSauce, setSelectedSauce] = useState<InventoryItem | null>(null);
  const [selectedCheese, setSelectedCheese] = useState<InventoryItem | null>(null);
  const [selectedVeggies, setSelectedVeggies] = useState<InventoryItem[]>([]);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const bases = useMemo(
    () => (Array.isArray(options?.bases) ? options.bases.filter((b) => Boolean(b?.id)) : []),
    [options?.bases]
  );
  const sauces = useMemo(
    () => (Array.isArray(options?.sauces) ? options.sauces.filter((s) => Boolean(s?.id)) : []),
    [options?.sauces]
  );
  const cheeses = useMemo(
    () => (Array.isArray(options?.cheeses) ? options.cheeses.filter((c) => Boolean(c?.id)) : []),
    [options?.cheeses]
  );
  const vegetables = useMemo(
    () =>
      Array.isArray(options?.vegetables)
        ? options.vegetables.filter((v) => Boolean(v?.id))
        : [],
    [options?.vegetables]
  );

  // Initialize defaults once options load
  useEffect(() => {
    if (!selectedBase && bases.length > 0) {
      setSelectedBase(bases.find((b) => b.stock > 0) || bases[0]);
    }
    if (!selectedSauce && sauces.length > 0) {
      setSelectedSauce(sauces.find((s) => s.stock > 0) || sauces[0]);
    }
    if (!selectedCheese && cheeses.length > 0) {
      setSelectedCheese(cheeses.find((c) => c.stock > 0) || cheeses[0]);
    }
  }, [bases, sauces, cheeses, selectedBase, selectedSauce, selectedCheese]);

  const toggleVegetable = (veg: InventoryItem) => {
    if (!veg?.id || veg.stock <= 0 || !veg.isAvailable) return;
    setSelectedVeggies((prev) =>
      prev.some((v) => v?.id === veg.id)
        ? prev.filter((v) => v?.id !== veg.id)
        : [...prev, veg]
    );
  };

  const basePrice = selectedBase?.price || 0;
  const saucePrice = selectedSauce?.price || 0;
  const cheesePrice = selectedCheese?.price || 0;
  const vegPrice = selectedVeggies.reduce((sum, v) => sum + v.price, 0);
  const totalPizzaPrice = basePrice + saucePrice + cheesePrice + vegPrice;

  const canAdd =
    Boolean(selectedBase && selectedBase.stock > 0) &&
    Boolean(selectedSauce && selectedSauce.stock > 0) &&
    Boolean(selectedCheese && selectedCheese.stock > 0);

  const handleAddCustom = () => {
    if (!selectedBase || !selectedSauce || !selectedCheese || !canAdd) return;
    addCustomPizza({
      base: selectedBase,
      sauce: selectedSauce,
      cheese: selectedCheese,
      vegetables: selectedVeggies,
    });
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1800);
  };

  const renderOptionCard = (
    item: InventoryItem,
    isSelected: boolean,
    onSelect: () => void
  ) => {
    const outOfStock = item.stock <= 0 || !item.isAvailable;
    return (
      <button
        key={item.id}
        type="button"
        disabled={outOfStock}
        onClick={onSelect}
        className={`text-left p-4 rounded-xl border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          isSelected
            ? 'bg-[#FFF3EC] border-[#F15A24]'
            : 'bg-white border-[#EDE3D8] hover:border-[#A8A29E]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-semibold text-[#202020] text-sm sm:text-base">{item.name}</p>
            <p className="text-xs text-[#777777] mt-1 leading-relaxed">{item.description}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="font-mono text-sm font-semibold text-[#202020] tabular-nums">
              ₹{item.price}
            </p>
            {isSelected && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#F15A24] mt-1">
                <Check className="w-3.5 h-3.5" /> Selected
              </span>
            )}
          </div>
        </div>
        <div className="mt-3 pt-2.5 border-t border-[#F4EDE3] flex items-center justify-between text-xs text-[#777777]">
          <span>{outOfStock ? 'Out of Stock' : `In stock: ${item.stock} ${item.unit}`}</span>
        </div>
      </button>
    );
  };

  const sauceHex = selectedSauce ? SAUCE_COLORS[selectedSauce.name] || '#C83E2B' : '#C83E2B';
  const cheeseColor =
    selectedCheese?.name.includes('Cheddar')
      ? '#F5C451'
      : selectedCheese?.name.includes('Vegan')
      ? '#FAF3DD'
      : '#FFF7E0';

  return (
    <section id="builder" className="py-12 sm:py-16">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="mb-8">
          <p className="text-xs font-medium uppercase tracking-wider text-[#F15A24] mb-2">
            Custom Pizza Studio
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#202020] tracking-tight">
            Build Your Own Artisan Pizza
          </h1>
          <p className="text-[#777777] mt-2 text-base">
            Follow four steps to craft your custom pie. All options reflect live kitchen stock.
          </p>
        </div>

        {/* Step Navigation Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 p-1.5 bg-[#F4EDE3] rounded-xl mb-8">
          {STEPS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                step === s.id
                  ? 'bg-[#202020] text-white'
                  : 'text-[#777777] hover:text-[#202020]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="bg-white border border-[#EDE3D8] rounded-2xl p-10 text-center text-[#777777]">
            Loading live kitchen ingredients...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Selection Area */}
            <div className="lg:col-span-7 space-y-6">
              {step === 1 && (
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#202020] mb-1">
                    Step 1: Choose Pizza Base
                  </h2>
                  <p className="text-sm text-[#777777] mb-4">
                    Select one of our five freshly proofed bases.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {bases.map((base) =>
                      renderOptionCard(base, selectedBase?.id === base.id, () =>
                        setSelectedBase(base)
                      )
                    )}
                  </div>
                </div>
              )}

              {step === 2 && (
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#202020] mb-1">
                    Step 2: Choose Sauce
                  </h2>
                  <p className="text-sm text-[#777777] mb-4">
                    Select from five house-simmered sauces.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {sauces.map((sauce) =>
                      renderOptionCard(sauce, selectedSauce?.id === sauce.id, () =>
                        setSelectedSauce(sauce)
                      )
                    )}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#202020] mb-1">
                    Step 3: Choose Cheese
                  </h2>
                  <p className="text-sm text-[#777777] mb-4">
                    Pick your preferred melting cheese profile.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {cheeses.map((cheese) =>
                      renderOptionCard(cheese, selectedCheese?.id === cheese.id, () =>
                        setSelectedCheese(cheese)
                      )
                    )}
                  </div>
                </div>
              )}

              {step === 4 && (
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#202020] mb-1">
                    Step 4: Choose Vegetables
                  </h2>
                  <p className="text-sm text-[#777777] mb-4">
                    Select multiple market-fresh vegetables ({selectedVeggies.length} selected).
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {vegetables.map((veg) =>
                      renderOptionCard(
                        veg,
                        selectedVeggies.some((v) => v?.id === veg.id),
                        () => toggleVegetable(veg)
                      )
                    )}
                  </div>
                </div>
              )}

              {/* Step Controls */}
              <div className="flex items-center justify-between pt-4 border-t border-[#EDE3D8]">
                <button
                  type="button"
                  disabled={step === 1}
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D6CFC5] bg-white text-sm font-medium text-[#202020] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>

                {step < 4 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => Math.min(4, s + 1))}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#202020] text-white text-sm font-medium hover:bg-[#F15A24] transition-colors cursor-pointer"
                  >
                    <span>Next Step</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canAdd}
                    onClick={handleAddCustom}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#F15A24] text-white text-sm font-semibold hover:bg-[#D84915] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>{addedFeedback ? 'Added to Bag' : 'Add Custom Pizza'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Sticky Visual Preview + Live Price Summary */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-[#EDE3D8] rounded-2xl p-6">
              {/* Interactive Custom SVG Pizza Visualizer */}
              <div className="bg-[#FFF8F0] rounded-xl p-5 mb-6 flex items-center justify-center border border-[#F4EDE3]">
                <svg
                  viewBox="0 0 220 220"
                  className="w-48 h-48"
                  aria-label="Live custom pizza visual preview"
                >
                  {/* Stone Board */}
                  <circle cx="110" cy="110" r="102" fill="#292524" />
                  {/* Crust Base */}
                  <circle
                    cx="110"
                    cy="110"
                    r="92"
                    fill={
                      selectedBase?.name.includes('Whole Wheat')
                        ? '#B88753'
                        : selectedBase?.name.includes('Thin')
                        ? '#DFB47A'
                        : '#D69E5C'
                    }
                  />
                  {/* Inner Rim */}
                  <circle
                    cx="110"
                    cy="110"
                    r="80"
                    fill={selectedBase?.name.includes('Cheese Burst') ? '#F5D076' : '#E3B478'}
                  />
                  {/* Sauce Layer */}
                  <circle cx="110" cy="110" r="76" fill={sauceHex} />
                  {/* Cheese Layer */}
                  <circle cx="110" cy="110" r="70" fill={cheeseColor} opacity="0.92" />
                  {/* Melted Cheese Spots */}
                  <circle cx="85" cy="82" r="14" fill="#FFFFFF" opacity="0.35" />
                  <circle cx="135" cy="92" r="12" fill="#FFFFFF" opacity="0.35" />
                  <circle cx="105" cy="138" r="15" fill="#FFFFFF" opacity="0.35" />

                  {/* Dynamic Vegetable Toppings */}
                  {selectedVeggies.map((veg, idx) => {
                    const color = veg.name.includes('Olive')
                      ? '#202020'
                      : veg.name.includes('Pepper')
                      ? '#EF4444'
                      : veg.name.includes('Mushroom')
                      ? '#777777'
                      : veg.name.includes('Jalapeno')
                      ? '#15803D'
                      : veg.name.includes('Corn')
                      ? '#EAB308'
                      : veg.name.includes('Onion')
                      ? '#9333EA'
                      : '#D94B45';
                    const angle1 = (idx * 55 + 20) * (Math.PI / 180);
                    const angle2 = (idx * 55 + 165) * (Math.PI / 180);
                    const angle3 = (idx * 55 + 280) * (Math.PI / 180);
                    return (
                      <g key={veg.id}>
                        <circle
                          cx={110 + Math.cos(angle1) * 34}
                          cy={110 + Math.sin(angle1) * 34}
                          r="6.5"
                          fill={color}
                        />
                        <circle
                          cx={110 + Math.cos(angle2) * 48}
                          cy={110 + Math.sin(angle2) * 48}
                          r="6"
                          fill={color}
                        />
                        <circle
                          cx={110 + Math.cos(angle3) * 24}
                          cy={110 + Math.sin(angle3) * 24}
                          r="5.5"
                          fill={color}
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>

              <h3 className="font-display text-xl font-bold text-[#202020] mb-4">
                Live Order Summary
              </h3>

              <dl className="space-y-3 text-sm border-b border-[#F4EDE3] pb-4 mb-4">
                <div className="flex justify-between gap-4">
                  <dt className="text-[#777777]">
                    Base · <span className="text-[#202020] font-medium">{selectedBase?.name || '—'}</span>
                  </dt>
                  <dd className="font-mono tabular-nums text-[#202020]">₹{basePrice}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#777777]">
                    Sauce · <span className="text-[#202020] font-medium">{selectedSauce?.name || '—'}</span>
                  </dt>
                  <dd className="font-mono tabular-nums text-[#202020]">₹{saucePrice}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#777777]">
                    Cheese · <span className="text-[#202020] font-medium">{selectedCheese?.name || '—'}</span>
                  </dt>
                  <dd className="font-mono tabular-nums text-[#202020]">₹{cheesePrice}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#777777]">
                    Vegetables ({selectedVeggies.length})
                    {selectedVeggies.length > 0 && (
                      <span className="block text-xs text-[#777777] mt-0.5">
                        {selectedVeggies.map((v) => v.name).join(', ')}
                      </span>
                    )}
                  </dt>
                  <dd className="font-mono tabular-nums text-[#202020]">₹{vegPrice}</dd>
                </div>
              </dl>

              <div className="flex items-center justify-between mb-5">
                <span className="text-base font-semibold text-[#202020]">Custom Pizza Total</span>
                <span className="font-mono text-2xl font-bold text-[#F15A24] tabular-nums">
                  ₹{totalPizzaPrice}
                </span>
              </div>

              <button
                type="button"
                disabled={!canAdd}
                onClick={handleAddCustom}
                className="w-full py-3 px-5 rounded-lg bg-[#F15A24] text-white font-semibold text-sm hover:bg-[#D84915] transition-colors cursor-pointer disabled:opacity-50"
              >
                {addedFeedback ? 'Added to Bag' : 'Add Custom Pizza to Bag'}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
