import { useState } from 'react';
import type { User } from 'firebase/auth';
import { LogIn, LogOut, Package, RefreshCw, Shield, X } from 'lucide-react';
import { formatInr, type DryFruitProduct } from '../data/catalog';
import {
  ADMIN_EMAIL,
  type OrderStatus,
  type ProductOverride,
  type StoreOrder,
} from '../services/storeDb';

interface OrdersAndAdminPanelProps {
  isOpen: boolean;
  user: User | null;
  authReady: boolean;
  customerOrders: StoreOrder[];
  adminOrders: StoreOrder[];
  products: DryFruitProduct[];
  loadingOrders: boolean;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRefreshOrders: () => Promise<void>;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onSaveProductOverride: (override: ProductOverride) => Promise<void>;
}

const ORDER_STEPS: OrderStatus[] = ['paid', 'preparing', 'shipped', 'delivered'];

function formatOrderDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function statusLabel(status: OrderStatus): string {
  switch (status) {
    case 'paid':
      return 'Payment Verified';
    case 'preparing':
      return 'Packing Harvest';
    case 'shipped':
      return 'In Cold-Chain Transit';
    case 'delivered':
      return 'Delivered';
    case 'cancelled':
      return 'Cancelled';
  }
}

export function OrdersAndAdminPanel({
  isOpen,
  user,
  authReady,
  customerOrders,
  adminOrders,
  products,
  loadingOrders,
  onClose,
  onSignIn,
  onSignOut,
  onRefreshOrders,
  onUpdateOrderStatus,
  onSaveProductOverride,
}: OrdersAndAdminPanelProps) {
  const isAdmin = Boolean(user?.email && user.email === ADMIN_EMAIL && user.emailVerified);
  const [activeTab, setActiveTab] = useState<'my_orders' | 'owner_studio'>('my_orders');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [stockDrafts, setStockDrafts] = useState<Record<string, { stockUnits: number; basePriceInr: number; inStock: boolean }>>({});

  if (!isOpen) return null;

  async function handleStatusChange(orderId: string, nextStatus: OrderStatus) {
    setBusyId(orderId);
    try {
      await onUpdateOrderStatus(orderId, nextStatus);
    } finally {
      setBusyId(null);
    }
  }

  async function handleProductSave(product: DryFruitProduct) {
    const draft = stockDrafts[product.id];
    const stockUnits = draft?.stockUnits ?? product.stockUnits;
    const basePriceInr = draft?.basePriceInr ?? product.packs[0].priceInr;
    const inStock = draft?.inStock ?? product.inStock;
    setBusyId(product.id);
    try {
      await onSaveProductOverride({
        id: product.id,
        name: product.name,
        category: product.category,
        origin: product.origin,
        inStock,
        stockUnits,
        basePriceInr,
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-xs flex items-center justify-center p-4 md:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Orders and Store Account"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white border border-stone-200 rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-stone-200 bg-[#fafaf8] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Package className="w-5 h-5 text-[#1b3b2b] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-serif text-2xl font-semibold text-stone-900 truncate">
                Orders &amp; Store Account
              </h2>
              <p className="text-xs text-stone-500 truncate">
                {user
                  ? `Signed in as ${user.displayName || user.email}`
                  : 'Sign in with Google to sync orders and saved addresses across devices'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {authReady && !user && (
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 rounded-lg bg-[#1b3b2b] text-white text-xs font-medium hover:bg-[#142d21] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In with Google</span>
              </button>
            )}
            {user && (
              <button
                type="button"
                onClick={onSignOut}
                className="px-3 py-2 rounded-lg border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close orders panel"
              className="w-9 h-9 rounded-lg border border-stone-200 flex items-center justify-center text-stone-600 hover:text-stone-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-6 py-3 border-b border-stone-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('my_orders')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'my_orders'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Order History ({customerOrders.length})
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('owner_studio')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'owner_studio'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Shield className="w-3.5 h-3.5 text-[#1b3b2b]" />
                <span>Owner Fulfillment &amp; Inventory</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onRefreshOrders}
            disabled={loadingOrders}
            className="text-xs font-medium text-stone-600 hover:text-stone-900 flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingOrders ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'my_orders' ? (
            customerOrders.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <p className="font-serif text-2xl text-stone-900">No orders placed yet</p>
                <p className="text-sm text-stone-500 max-w-md mx-auto">
                  Orders placed from your shopping bag appear here with live tracking and
                  downloadable gateway receipts.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {customerOrders.map((order) => {
                  const stepIdx = ORDER_STEPS.indexOf(order.status);
                  const canCustomerCancel =
                    Boolean(user) &&
                    order.userId === user?.uid &&
                    (order.status === 'paid' || order.status === 'preparing');

                  return (
                    <article
                      key={order.id}
                      className="border border-stone-200 rounded-xl p-5 space-y-4 bg-white"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-100">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 text-xs text-stone-500">
                            <span className="font-mono font-medium text-stone-900">
                              {order.orderNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatOrderDate(order.createdAtIso)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{order.paymentSummary}</span>
                          </div>
                          <p className="text-sm font-medium text-stone-900">
                            {statusLabel(order.status)}
                          </p>
                        </div>

                        <div className="flex items-center gap-4">
                          <span className="font-mono tabular-nums text-base font-semibold text-stone-900">
                            {formatInr(order.total)}
                          </span>
                          {canCustomerCancel && (
                            <button
                              type="button"
                              disabled={busyId === order.id}
                              onClick={() => handleStatusChange(order.id, 'cancelled')}
                              className="px-3 py-1.5 rounded-md border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              Cancel Order
                            </button>
                          )}
                        </div>
                      </div>

                      {order.status !== 'cancelled' && (
                        <div className="grid grid-cols-4 gap-2 text-xs">
                          {ORDER_STEPS.map((st, idx) => (
                            <div key={st} className="space-y-1.5">
                              <div
                                className={`h-1.5 rounded-full ${
                                  idx <= stepIdx ? 'bg-[#1b3b2b]' : 'bg-stone-200'
                                }`}
                              />
                              <span
                                className={`block truncate ${
                                  idx <= stepIdx ? 'font-medium text-stone-900' : 'text-stone-400'
                                }`}
                              >
                                {statusLabel(st)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="text-xs text-stone-600 flex flex-wrap gap-x-4 gap-y-1">
                        {order.items.map((item) => (
                          <span key={`${item.productId}:${item.packSize}`}>
                            {item.quantity}× {item.name} ({item.packSize})
                          </span>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-8">
              <section className="space-y-3">
                <h3 className="text-sm font-semibold text-stone-900">
                  Customer Orders Fulfillment ({adminOrders.length})
                </h3>
                {adminOrders.length === 0 ? (
                  <p className="text-sm text-stone-500">No cloud orders recorded yet.</p>
                ) : (
                  <div className="space-y-3">
                    {adminOrders.map((order) => (
                      <div
                        key={order.id}
                        className="border border-stone-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-stone-900">
                              {order.orderNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-stone-800">{order.customerName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums font-medium">
                              {formatInr(order.total)}
                            </span>
                          </div>
                          <p className="text-stone-500">{order.shippingAddress}</p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            aria-label={`Order status for ${order.orderNumber}`}
                            value={order.status}
                            disabled={busyId === order.id}
                            onChange={(e) =>
                              handleStatusChange(order.id, e.target.value as OrderStatus)
                            }
                            className="px-3 py-1.5 text-xs border border-stone-300 rounded-md bg-white text-stone-900"
                          >
                            <option value="paid">Payment Verified</option>
                            <option value="preparing">Packing Harvest</option>
                            <option value="shipped">Shipped</option>
                            <option value="delivered">Delivered</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-3 pt-4 border-t border-stone-200">
                <h3 className="text-sm font-semibold text-stone-900">
                  Catalog Inventory &amp; Base Pricing
                </h3>
                <div className="space-y-3">
                  {products.map((product) => {
                    const draft = stockDrafts[product.id] ?? {
                      stockUnits: product.stockUnits,
                      basePriceInr: product.packs[0].priceInr,
                      inStock: product.inStock,
                    };
                    return (
                      <div
                        key={product.id}
                        className="border border-stone-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                      >
                        <div className="min-w-[180px]">
                          <p className="font-medium text-stone-900 text-sm">{product.name}</p>
                          <p className="text-stone-500">{product.origin}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <label className="flex items-center gap-1.5 text-stone-700">
                            <span>Stock</span>
                            <input
                              type="number"
                              min={0}
                              max={9999}
                              value={draft.stockUnits}
                              onChange={(e) =>
                                setStockDrafts((prev) => ({
                                  ...prev,
                                  [product.id]: {
                                    ...draft,
                                    stockUnits: Number(e.target.value),
                                  },
                                }))
                              }
                              className="w-20 px-2 py-1 border border-stone-300 rounded font-mono tabular-nums"
                            />
                          </label>

                          <label className="flex items-center gap-1.5 text-stone-700">
                            <span>Base ₹</span>
                            <input
                              type="number"
                              min={1}
                              step="10"
                              value={draft.basePriceInr}
                              onChange={(e) =>
                                setStockDrafts((prev) => ({
                                  ...prev,
                                  [product.id]: {
                                    ...draft,
                                    basePriceInr: Number(e.target.value),
                                  },
                                }))
                              }
                              className="w-20 px-2 py-1 border border-stone-300 rounded font-mono tabular-nums"
                            />
                          </label>

                          <label className="flex items-center gap-1.5 text-stone-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draft.inStock}
                              onChange={(e) =>
                                setStockDrafts((prev) => ({
                                  ...prev,
                                  [product.id]: {
                                    ...draft,
                                    inStock: e.target.checked,
                                  },
                                }))
                              }
                              className="accent-[#1b3b2b]"
                            />
                            <span>Available</span>
                          </label>

                          <button
                            type="button"
                            disabled={busyId === product.id}
                            onClick={() => handleProductSave(product)}
                            className="px-3 py-1.5 rounded-md bg-[#1b3b2b] text-white font-medium hover:bg-[#142d21] cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            {busyId === product.id ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
