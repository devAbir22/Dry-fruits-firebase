import { useState } from 'react';
import { Check, Leaf, Plus } from 'lucide-react';
import { formatInr, type DryFruitProduct } from '../data/catalog';

interface ProductCardProps {
  product: DryFruitProduct;
  variant?: 'standard' | 'wide';
  onAddToCart: (productId: string, packSize: string, quantity: number) => void;
  onInspect: (product: DryFruitProduct) => void;
}

export function ProductCard({
  product,
  variant = 'standard',
  onAddToCart,
  onInspect,
}: ProductCardProps) {
  const [selectedPackIdx, setSelectedPackIdx] = useState(0);
  const [justAdded, setJustAdded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const activePack = product.packs[selectedPackIdx] ?? product.packs[0];

  function handleAdd() {
    if (!product.inStock) return;
    onAddToCart(product.id, activePack.size, 1);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  }

  return (
    <article className="group flex flex-col bg-white border border-stone-200/90 rounded-xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <button
        type="button"
        onClick={() => onInspect(product)}
        className={`relative w-full overflow-hidden bg-[#f3f1ec] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1b3b2b] ${
          variant === 'wide' ? 'aspect-[4/3] lg:aspect-[16/11]' : 'aspect-[4/3]'
        }`}
        aria-label={`View details for ${product.name}`}
      >
        {!imgFailed ? (
          <img
            src={product.imageUrl}
            alt={`${product.name} — ${product.origin}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-stone-100 to-stone-200 text-stone-500 p-6">
            <Leaf className="w-6 h-6 text-[#1b3b2b]" />
            <span className="font-serif text-lg text-stone-700 text-center">{product.name}</span>
          </div>
        )}
      </button>

      <div className="flex flex-col flex-1 p-5 gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
            <span className="truncate">
              {product.origin} <span aria-hidden="true">·</span> {product.harvestBatch}
            </span>
            <span className="shrink-0 font-medium text-stone-700">
              {product.inStock ? 'In Stock' : 'Sold Out'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onInspect(product)}
            className="text-left cursor-pointer group/title focus-visible:outline-2 focus-visible:outline-[#1b3b2b] rounded"
          >
            <h3 className="text-lg font-semibold text-stone-900 leading-snug group-hover/title:text-[#1b3b2b] transition-colors">
              {product.name}
            </h3>
          </button>
          <p className="text-sm text-stone-600 line-clamp-1">{product.subtitle}</p>
        </div>

        <div className="mt-auto pt-3 border-t border-stone-100 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-lg">
              {product.packs.map((pack, idx) => (
                <button
                  key={pack.size}
                  type="button"
                  onClick={() => setSelectedPackIdx(idx)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    idx === selectedPackIdx
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {pack.size}
                </button>
              ))}
            </div>

            <span className="font-mono tabular-nums text-base font-medium text-stone-900 shrink-0">
              {formatInr(activePack.priceInr)}
            </span>
          </div>

          <button
            type="button"
            disabled={!product.inStock}
            onClick={handleAdd}
            className={`w-full py-2.5 px-4 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              justAdded
                ? 'bg-stone-900 text-white'
                : 'bg-[#1b3b2b] text-white hover:bg-[#142d21]'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4" />
                <span>Added to Bag</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>{product.inStock ? 'Add to Bag' : 'Out of Stock'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
