import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import {
  FLAT_SHIPPING_FEE_INR,
  FREE_SHIPPING_THRESHOLD_INR,
  TAX_RATE,
  formatInr,
  roundCurrency,
  type DryFruitProduct,
} from '../data/catalog';
import type { CartItem } from '../services/storeDb';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  products: DryFruitProduct[];
  onClose: () => void;
  onUpdateQuantity: (productId: string, packSize: string, quantity: number) => void;
  onRemoveItem: (productId: string, packSize: string) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  isOpen,
  items,
  products,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
}: CartDrawerProps) {
  if (!isOpen) return null;

  const productMap = new Map(products.map((p) => [p.id, p]));

  const detailedItems = items
    .map((item) => {
      const product = productMap.get(item.productId);
      if (!product) return null;
      const pack = product.packs.find((p) => p.size === item.packSize) ?? product.packs[0];
      return {
        ...item,
        product,
        unitPrice: pack.priceInr,
        lineTotal: roundCurrency(pack.priceInr * item.quantity),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotal = roundCurrency(detailedItems.reduce((acc, item) => acc + item.lineTotal, 0));
  const shippingFee =
    detailedItems.length === 0
      ? 0
      : subtotal >= FREE_SHIPPING_THRESHOLD_INR
        ? 0
        : FLAT_SHIPPING_FEE_INR;
  const tax = Math.round(subtotal * TAX_RATE);
  const total = roundCurrency(subtotal + shippingFee + tax);
  const remainingForFreeShipping = Math.max(0, roundCurrency(FREE_SHIPPING_THRESHOLD_INR - subtotal));
  const progressPct = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD_INR) * 100));

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md bg-white h-full flex flex-col border-l border-stone-200 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-stone-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#1b3b2b]" />
            <h2 className="font-serif text-2xl font-semibold text-stone-900">Shopping Bag</h2>
            <span className="font-mono tabular-nums text-xs text-stone-500">
              ({detailedItems.reduce((sum, i) => sum + i.quantity, 0)})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="w-9 h-9 rounded-lg border border-stone-200 flex items-center justify-center text-stone-600 hover:text-stone-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3.5 bg-[#f7f6f2] border-b border-stone-200 space-y-2">
          <p className="text-xs text-stone-700">
            {remainingForFreeShipping === 0 && detailedItems.length > 0 ? (
              <span>Complimentary cold-chain shipping unlocked</span>
            ) : (
              <span>
                Add{' '}
                <strong className="font-mono tabular-nums font-medium">
                  {formatInr(remainingForFreeShipping)}
                </strong>{' '}
                more for free cold-chain shipping
              </span>
            )}
          </p>
          <div className="w-full h-1.5 bg-stone-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#1b3b2b] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {detailedItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-3 py-12">
              <div className="w-12 h-12 rounded-full bg-stone-100 flex items-center justify-center text-stone-500">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <p className="font-serif text-xl text-stone-900">Your bag is empty</p>
              <p className="text-sm text-stone-500 max-w-xs">
                Explore our single-origin Kashmiri almonds, Iranian pistachios, and heirloom gift
                boxes to begin your order.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 px-5 py-2.5 rounded-lg bg-[#1b3b2b] text-white text-sm font-medium hover:bg-[#142d21] transition-colors cursor-pointer whitespace-nowrap"
              >
                Browse Harvest
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-stone-200">
              {detailedItems.map((item) => (
                <li key={`${item.productId}:${item.packSize}`} className="py-4 flex gap-4">
                  <img
                    src={item.product.imageUrl}
                    alt={item.product.name}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-lg object-cover bg-stone-100 shrink-0"
                  />
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-stone-900 truncate">
                          {item.product.name}
                        </h3>
                        <p className="text-xs text-stone-500">
                          {item.packSize} <span aria-hidden="true">·</span>{' '}
                          {formatInr(item.unitPrice)} each
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${item.product.name}`}
                        onClick={() => onRemoveItem(item.productId, item.packSize)}
                        className="text-stone-400 hover:text-red-700 p-1 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <div className="flex items-center border border-stone-200 rounded-md">
                        <button
                          type="button"
                          aria-label="Decrease item quantity"
                          onClick={() =>
                            onUpdateQuantity(item.productId, item.packSize, item.quantity - 1)
                          }
                          className="w-7 h-7 flex items-center justify-center text-stone-600 hover:text-stone-900 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-8 text-center font-mono tabular-nums text-xs font-medium text-stone-900">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase item quantity"
                          onClick={() =>
                            onUpdateQuantity(item.productId, item.packSize, item.quantity + 1)
                          }
                          className="w-7 h-7 flex items-center justify-center text-stone-600 hover:text-stone-900 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <span className="font-mono tabular-nums text-sm font-medium text-stone-900">
                        {formatInr(item.lineTotal)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {detailedItems.length > 0 && (
          <div className="px-6 py-5 border-t border-stone-200 bg-[#fafaf8] space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between text-stone-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatInr(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-stone-600">
                <span>Cold-chain shipping</span>
                <span className="font-mono tabular-nums">
                  {shippingFee === 0 ? 'Free' : formatInr(shippingFee)}
                </span>
              </div>
              <div className="flex items-center justify-between text-stone-600">
                <span>GST (5%)</span>
                <span className="font-mono tabular-nums">{formatInr(tax)}</span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-stone-200 text-base font-semibold text-stone-900">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatInr(total)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCheckout}
              className="w-full py-3 px-5 rounded-lg bg-[#1b3b2b] text-white text-sm font-medium hover:bg-[#142d21] transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span>Proceed to Payment Gateway</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
