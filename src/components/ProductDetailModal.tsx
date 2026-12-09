import { useState } from 'react';
import { Check, Leaf, Minus, Plus, X } from 'lucide-react';
import { formatInr, type DryFruitProduct } from '../data/catalog';

interface ProductDetailModalProps {
  product: DryFruitProduct | null;
  onClose: () => void;
  onAddToCart: (productId: string, packSize: string, quantity: number) => void;
}

export function ProductDetailModal({
  product,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const [selectedPackIdx, setSelectedPackIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  if (!product) return null;

  const activePack = product.packs[selectedPackIdx] ?? product.packs[0];

  function handleAdd() {
    if (!product || !product.inStock) return;
    onAddToCart(product.id, activePack.size, quantity);
    setAdded(true);
    window.setTimeout(() => {
      setAdded(false);
      onClose();
    }, 650);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-xs flex items-center justify-center p-4 md:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-2 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-4 right-4 z-10 w-10 h-10 rounded-lg bg-white/90 border border-stone-200 flex items-center justify-center text-stone-700 hover:text-stone-950 hover:bg-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="bg-[#f3f1ec] flex items-center justify-center min-h-[280px] md:min-h-full">
          {!imgFailed ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-stone-500 p-8">
              <Leaf className="w-8 h-8 text-[#1b3b2b]" />
              <span className="font-serif text-xl">{product.name}</span>
            </div>
          )}
        </div>

        <div className="p-6 md:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="text-xs text-stone-500 flex items-center gap-2">
              <span>{product.category}</span>
              <span aria-hidden="true">·</span>
              <span>{product.origin}</span>
              <span aria-hidden="true">·</span>
              <span>{product.inStock ? `${product.stockUnits} packs ready` : 'Out of Stock'}</span>
            </div>

            <div>
              <h2 id="pdp-title" className="font-serif text-3xl font-semibold text-stone-900">
                {product.name}
              </h2>
              <p className="text-sm text-stone-500 mt-1">{product.tastingNotes}</p>
            </div>

            <p className="text-sm text-stone-700 leading-relaxed">{product.description}</p>

            <div className="border-t border-b border-stone-200 py-3">
              <p className="text-xs font-medium text-stone-500 mb-2">
                Nutrition Profile (per 100g)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="block text-stone-500">Energy</span>
                  <span className="font-mono tabular-nums font-medium text-stone-900">
                    {product.nutritionPer100g.energy}
                  </span>
                </div>
                <div>
                  <span className="block text-stone-500">Protein</span>
                  <span className="font-mono tabular-nums font-medium text-stone-900">
                    {product.nutritionPer100g.protein}
                  </span>
                </div>
                <div>
                  <span className="block text-stone-500">Healthy Fats</span>
                  <span className="font-mono tabular-nums font-medium text-stone-900">
                    {product.nutritionPer100g.healthyFats}
                  </span>
                </div>
                <div>
                  <span className="block text-stone-500">Fiber</span>
                  <span className="font-mono tabular-nums font-medium text-stone-900">
                    {product.nutritionPer100g.fiber}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1.5">
                <span className="text-xs text-stone-500 block">Pack Weight</span>
                <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-lg">
                  {product.packs.map((pack, idx) => (
                    <button
                      key={pack.size}
                      type="button"
                      onClick={() => setSelectedPackIdx(idx)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        idx === selectedPackIdx
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {pack.size}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-stone-500 block">Quantity</span>
                <div className="flex items-center border border-stone-200 rounded-lg">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-9 h-9 flex items-center justify-center text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-9 text-center font-mono tabular-nums text-sm font-medium">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    className="w-9 h-9 flex items-center justify-center text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div>
                <span className="text-xs text-stone-500 block">Total</span>
                <span className="font-mono tabular-nums text-2xl font-medium text-stone-900">
                  {formatInr(activePack.priceInr * quantity)}
                </span>
              </div>

              <button
                type="button"
                disabled={!product.inStock}
                onClick={handleAdd}
                className="px-6 py-3 rounded-lg bg-[#1b3b2b] text-white text-sm font-medium hover:bg-[#142d21] transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {added ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Added to Bag</span>
                  </>
                ) : (
                  <span>{product.inStock ? 'Add to Shopping Bag' : 'Sold Out'}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
