import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { ArrowRight, Leaf, Search, ShoppingBag, X } from 'lucide-react';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutDrawer } from './components/CheckoutDrawer';
import { OrdersAndAdminPanel } from './components/OrdersAndAdminPanel';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import {
  CATALOG_PRODUCTS,
  FLAT_SHIPPING_FEE_INR,
  FREE_SHIPPING_THRESHOLD_INR,
  TAX_RATE,
  computeOrderQuote,
  formatInr,
  type DryFruitProduct,
  type ProductCategory,
} from './data/catalog';
import { auth, googleProvider } from './lib/firebase';
import {
  ADMIN_EMAIL,
  ensureUserDocument,
  fetchAllAdminOrders,
  fetchCustomerOrders,
  fetchProductOverrides,
  loadCloudCart,
  loadPrivateShippingProfile,
  saveCloudCart,
  savePrivateShippingProfile,
  saveProductOverride,
  saveVerifiedOrderToFirestore,
  updateOrderStatus,
  type CartItem,
  type OrderStatus,
  type PaymentMethod,
  type ProductOverride,
  type ShippingProfile,
  type StoreOrder,
} from './services/storeDb';

const HERO_IMAGE_URL = '/src/assets/images/hero_dryfruit_collection_1796826717590.jpg';
const LOCAL_CART_KEY = 'walnut_harvest_cart_v1';
const LOCAL_ORDERS_KEY = 'walnut_harvest_guest_orders_v1';

type CategoryFilter = 'all' | ProductCategory;

function readLocalCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (i): i is CartItem =>
        Boolean(i) &&
        typeof i.productId === 'string' &&
        typeof i.packSize === 'string' &&
        typeof i.quantity === 'number' &&
        i.quantity >= 1,
    );
  } catch {
    return [];
  }
}

function readLocalOrders(): StoreOrder[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoreOrder[]) : [];
  } catch {
    return [];
  }
}

function mergeCartItems(primary: CartItem[], secondary: CartItem[]): CartItem[] {
  const merged = new Map<string, CartItem>();
  for (const item of [...primary, ...secondary]) {
    const key = `${item.productId}:${item.packSize}`;
    const existing = merged.get(key);
    if (existing) {
      merged.set(key, {
        ...existing,
        quantity: Math.min(50, existing.quantity + item.quantity),
      });
    } else {
      merged.set(key, { ...item });
    }
  }
  return Array.from(merged.values()).slice(0, 30);
}

export default function App() {
  const [bannerVisible, setBannerVisible] = useState(true);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [savedShipping, setSavedShipping] = useState<ShippingProfile | null>(null);

  const [cartItems, setCartItems] = useState<CartItem[]>(() => readLocalCart());
  const [guestOrders, setGuestOrders] = useState<StoreOrder[]>(() => readLocalOrders());
  const [cloudOrders, setCloudOrders] = useState<StoreOrder[]>([]);
  const [adminOrders, setAdminOrders] = useState<StoreOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const [productOverrides, setProductOverrides] = useState<Map<string, ProductOverride>>(new Map());
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [inspectedProduct, setInspectedProduct] = useState<DryFruitProduct | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [stripeReceipt, setStripeReceipt] = useState<StoreOrder | null>(null);

  const [gatewayConfig, setGatewayConfig] = useState<{
    stripeEnabled: boolean;
    supportedMethods: PaymentMethod[];
    freeShippingThresholdInr: number;
    shippingFlatRateInr: number;
    taxRate: number;
  }>({
    stripeEnabled: false,
    supportedMethods: ['card', 'upi', 'cod'],
    freeShippingThresholdInr: FREE_SHIPPING_THRESHOLD_INR,
    shippingFlatRateInr: FLAT_SHIPPING_FEE_INR,
    taxRate: TAX_RATE,
  });

  const products = useMemo<DryFruitProduct[]>(() => {
    if (productOverrides.size === 0) return CATALOG_PRODUCTS;
    return CATALOG_PRODUCTS.map((product) => {
      const override = productOverrides.get(product.id);
      if (!override) return product;
      const ratio =
        product.packs[0].priceInr > 0 ? override.basePriceInr / product.packs[0].priceInr : 1;
      return {
        ...product,
        inStock: override.inStock,
        stockUnits: override.stockUnits,
        packs: product.packs.map((pack, idx) => ({
          ...pack,
          priceInr:
            idx === 0
              ? override.basePriceInr
              : Math.round(pack.priceInr * ratio),
        })),
      };
    });
  }, [productOverrides]);

  useEffect(() => {
    fetch('/api/gateway/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setGatewayConfig(data);
      })
      .catch(() => {
        // Keep defaults
      });

    fetchProductOverrides()
      .then((map) => {
        if (map.size > 0) setProductOverrides(map);
      })
      .catch(() => {
        // Public fallback to static catalog
      });
  }, []);

  const refreshOrders = useCallback(async (activeUser: User | null) => {
    if (!activeUser) return;
    setLoadingOrders(true);
    try {
      const mine = await fetchCustomerOrders(activeUser.uid);
      setCloudOrders(mine);
      if (activeUser.email === ADMIN_EMAIL && activeUser.emailVerified) {
        const all = await fetchAllAdminOrders();
        setAdminOrders(all);
      }
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setCloudOrders([]);
        setAdminOrders([]);
        setSavedShipping(null);
        return;
      }

      try {
        await ensureUserDocument(nextUser);
        const [profile, cloudCart] = await Promise.all([
          loadPrivateShippingProfile(nextUser.uid),
          loadCloudCart(nextUser.uid),
        ]);
        setSavedShipping(profile);

        if (cloudCart && cloudCart.length > 0) {
          setCartItems((localCurrent) => {
            const combined = mergeCartItems(cloudCart, localCurrent);
            window.localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(combined));
            void saveCloudCart(nextUser.uid, combined);
            return combined;
          });
        }
        await refreshOrders(nextUser);
      } catch (err) {
        console.error('Failed to sync signed-in user state:', err);
      }
    });

    return unsubscribe;
  }, [refreshOrders]);

  // Handle Stripe Checkout return redirect
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('stripe_session_id');
    if (!sessionId) return;

    const pendingRaw = window.localStorage.getItem('walnut_pending_stripe_order');
    if (!pendingRaw) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/payments/verify-stripe-session?session_id=${encodeURIComponent(sessionId)}`,
        );
        const verification = (await res.json()) as {
          verified?: boolean;
          paymentReference?: string;
        };
        if (!res.ok || !verification.verified || cancelled) return;

        const pending = JSON.parse(pendingRaw) as {
          items: CartItem[];
          shipping: ShippingProfile;
        };
        const quote = computeOrderQuote(pending.items, products);
        const orderNumber = `WH-${sessionId.slice(-6).toUpperCase()}`;
        const shippingAddress = `${pending.shipping.addressLine1}, ${pending.shipping.city} ${pending.shipping.postalCode}, ${pending.shipping.country}`;

        const orderDraft: Omit<StoreOrder, 'id' | 'createdAtIso'> = {
          orderNumber,
          userId: auth.currentUser?.uid || 'guest',
          customerName: pending.shipping.fullName,
          customerEmail: pending.shipping.email,
          customerPhone: pending.shipping.phone,
          shippingAddress,
          items: quote.items,
          subtotal: quote.subtotal,
          shippingFee: quote.shippingFee,
          tax: quote.tax,
          total: quote.total,
          currency: 'INR',
          paymentMethod: 'stripe_checkout',
          paymentReference: verification.paymentReference || sessionId,
          paymentSummary: 'Stripe Checkout',
          paymentStatus: 'captured',
          status: 'paid',
        };

        let finalOrder: StoreOrder;
        if (auth.currentUser) {
          finalOrder = await saveVerifiedOrderToFirestore(auth.currentUser, orderDraft);
          setCloudOrders((prev) => [finalOrder, ...prev]);
        } else {
          finalOrder = {
            ...orderDraft,
            id: orderNumber,
            createdAtIso: new Date().toISOString(),
          };
          setGuestOrders((prev) => {
            const next = [finalOrder, ...prev];
            window.localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
            return next;
          });
        }

        window.localStorage.removeItem('walnut_pending_stripe_order');
        setCartItems([]);
        window.localStorage.setItem(LOCAL_CART_KEY, JSON.stringify([]));
        if (auth.currentUser) {
          void saveCloudCart(auth.currentUser.uid, []);
        }

        setStripeReceipt(finalOrder);
        setCheckoutOpen(true);
        window.history.replaceState({}, '', window.location.pathname);
      } catch (err) {
        console.error('Stripe verification error:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [products]);

  const persistCart = useCallback(
    (nextItems: CartItem[]) => {
      setCartItems(nextItems);
      window.localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(nextItems));
      if (user) {
        void saveCloudCart(user.uid, nextItems);
      }
    },
    [user],
  );

  function handleAddToCart(productId: string, packSize: string, quantity: number) {
    const existingIdx = cartItems.findIndex(
      (i) => i.productId === productId && i.packSize === packSize,
    );
    if (existingIdx >= 0) {
      const updated = cartItems.map((item, idx) =>
        idx === existingIdx
          ? { ...item, quantity: Math.min(50, item.quantity + quantity) }
          : item,
      );
      persistCart(updated);
    } else {
      persistCart([...cartItems, { productId, packSize, quantity }]);
    }
  }

  function handleUpdateQuantity(productId: string, packSize: string, nextQty: number) {
    if (nextQty <= 0) {
      handleRemoveItem(productId, packSize);
      return;
    }
    const updated = cartItems.map((item) =>
      item.productId === productId && item.packSize === packSize
        ? { ...item, quantity: Math.min(50, nextQty) }
        : item,
    );
    persistCart(updated);
  }

  function handleRemoveItem(productId: string, packSize: string) {
    persistCart(
      cartItems.filter((i) => !(i.productId === productId && i.packSize === packSize)),
    );
  }

  async function handleOrderCompleted(
    orderDraft: Omit<StoreOrder, 'id' | 'createdAtIso'>,
  ): Promise<StoreOrder> {
    let saved: StoreOrder;
    if (user) {
      saved = await saveVerifiedOrderToFirestore(user, orderDraft);
      setCloudOrders((prev) => [saved, ...prev]);
      if (user.email === ADMIN_EMAIL && user.emailVerified) {
        setAdminOrders((prev) => [saved, ...prev]);
      }
    } else {
      saved = {
        ...orderDraft,
        id: orderDraft.orderNumber,
        createdAtIso: new Date().toISOString(),
      };
      setGuestOrders((prev) => {
        const next = [saved, ...prev].slice(0, 20);
        window.localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
        return next;
      });
    }

    persistCart([]);
    return saved;
  }

  async function handleSignIn() {
    await signInWithPopup(auth, googleProvider);
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  async function handleUpdateOrderStatus(orderId: string, status: OrderStatus) {
    await updateOrderStatus(orderId, status);
    setCloudOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
    setAdminOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
  }

  async function handleSaveProductOverride(override: ProductOverride) {
    await saveProductOverride(override);
    setProductOverrides((prev) => {
      const next = new Map(prev);
      next.set(override.id, override);
      return next;
    });
  }

  const totalBagCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const isFiltered = categoryFilter !== 'all' || searchQuery.trim().length > 0;

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCat = categoryFilter === 'all' || p.category === categoryFilter;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.origin.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [products, categoryFilter, searchQuery]);

  const featuredProducts = useMemo(() => products.filter((p) => p.featured), [products]);
  const reserveProducts = useMemo(() => products.filter((p) => !p.featured), [products]);

  const displayedOrders = useMemo(() => {
    if (!user) return guestOrders;
    const seen = new Set(cloudOrders.map((o) => o.orderNumber));
    return [...cloudOrders, ...guestOrders.filter((g) => !seen.has(g.orderNumber))];
  }, [user, cloudOrders, guestOrders]);

  return (
    <div className="min-h-screen flex flex-col bg-[#fafaf8] text-stone-900">
      {/* Slim Dismissible Announcement Strip */}
      {bannerVisible && (
        <div className="h-9 bg-[#1b3b2b] text-stone-100 text-xs px-4 sm:px-8 flex items-center justify-between">
          <span className="w-6 shrink-0" aria-hidden="true" />
          <p className="truncate text-center">
            Complimentary cold-chain shipping on orders over {formatInr(FREE_SHIPPING_THRESHOLD_INR)}{' '}
            · Single-origin autumn harvest
          </p>
          <button
            type="button"
            onClick={() => setBannerVisible(false)}
            aria-label="Dismiss announcement"
            className="w-6 h-6 flex items-center justify-center text-stone-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Bar Contract: 3 Zones Separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-[#fafaf8]/95 backdrop-blur-sm border-b border-stone-200">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            className="font-serif text-2xl font-semibold tracking-tight text-stone-900 whitespace-nowrap shrink-0"
          >
            The Walnut Harvest
          </a>

          {/* Zone 2: 4 Concise Single-Line Nav Links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600"
          >
            <a
              href="#harvest"
              className="hover:text-stone-900 transition-colors whitespace-nowrap shrink-0"
            >
              Harvest
            </a>
            <a
              href="#gifting"
              className="hover:text-stone-900 transition-colors whitespace-nowrap shrink-0"
            >
              Gifting
            </a>
            <a
              href="#craft"
              className="hover:text-stone-900 transition-colors whitespace-nowrap shrink-0"
            >
              Craft
            </a>
            <button
              type="button"
              onClick={() => setOrdersOpen(true)}
              className="hover:text-stone-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Orders
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#1b3b2b] text-white text-sm font-medium hover:bg-[#142d21] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Bag</span>
              <span className="font-mono tabular-nums text-xs text-stone-200">
                ({totalBagCount})
              </span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Section 1: Storefront Hero */}
        <section className="max-w-[1200px] mx-auto px-4 sm:px-8 pt-10 pb-14 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-medium text-stone-500">
                  Direct Orchard Sourcing <span aria-hidden="true">·</span> Vacuum-Sealed Within 48h
                </p>
                <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] tracking-tight text-stone-900 [text-wrap:balance]">
                  Sun-Cured Orchards, Sealed at Peak Harvest
                </h1>
                <p className="text-base text-stone-600 leading-relaxed max-w-md">
                  Unbleached Kashmiri Mamra almonds, emerald Iranian pistachios, and heirloom
                  Medjool dates shipped cold-chain from harvest to table.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <a
                  href="#harvest"
                  className="px-6 py-3 rounded-lg bg-[#1b3b2b] text-white text-sm font-medium hover:bg-[#142d21] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <span>Shop the Harvest</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="#gifting"
                  className="px-5 py-3 rounded-lg border border-stone-300 text-sm font-medium text-stone-800 hover:bg-stone-100 transition-colors whitespace-nowrap"
                >
                  Explore Gift Boxes
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="w-full h-full min-h-[280px] lg:min-h-[420px] rounded-xl overflow-hidden bg-[#eeece6] border border-stone-200">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE_URL}
                    alt="Stone bowls filled with Kashmiri almonds, Iranian pistachios, Medjool dates, whole cashews, and golden dried figs"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-10 text-stone-500 gap-3">
                    <Leaf className="w-8 h-8 text-[#1b3b2b]" />
                    <span className="font-serif text-2xl text-stone-800">
                      The Walnut Harvest — Autumn Selection
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-Column Provenance Strip */}
          <div className="mt-10 pt-8 border-t border-stone-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-sm font-semibold text-stone-900">Single-Origin Lots</p>
              <p className="text-xs text-stone-500 mt-0.5">
                Traceable to Pampore, Rafsanjan &amp; Konkan orchards
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-stone-900">Unbleached &amp; Raw</p>
              <p className="text-xs text-stone-500 mt-0.5">
                Zero sulfur curing, glazes, or artificial oils
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-stone-900">Cold-Chain Freshness</p>
              <p className="text-xs text-stone-500 mt-0.5">
                Nitrogen-flushed packs lock natural oils
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-stone-900">Free Delivery Over ₹2,500</p>
              <p className="text-xs text-stone-500 mt-0.5">
                Card, UPI Instant Pay, Stripe &amp; Cash on Delivery
              </p>
            </div>
          </div>
        </section>

        {/* Section 2: Featured Harvest Collection */}
        <section id="harvest" className="max-w-[1200px] mx-auto px-4 sm:px-8 py-12 border-t border-stone-200">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-stone-500">Current Harvest</p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-stone-900 [text-wrap:balance]">
                Signature Nuts &amp; Sun-Cured Fruit
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg overflow-x-auto">
                {(['all', 'Nuts', 'Dates & Figs', 'Gift Boxes'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {cat === 'all' ? 'All Harvests' : cat}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search origin or nut..."
                  aria-label="Search dry fruits"
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-stone-200 rounded-lg w-48 focus:outline-none focus:border-[#1b3b2b]"
                />
              </div>
            </div>
          </div>

          {isFiltered ? (
            filteredProducts.length === 0 ? (
              <div className="py-16 text-center bg-white border border-stone-200 rounded-xl space-y-3">
                <p className="font-serif text-2xl text-stone-900">No matching harvests found</p>
                <p className="text-sm text-stone-500">
                  Try clearing your search or switching back to all categories.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter('all');
                    setSearchQuery('');
                  }}
                  className="px-4 py-2 rounded-lg bg-[#1b3b2b] text-white text-xs font-medium cursor-pointer"
                >
                  Show All Harvests
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onAddToCart={handleAddToCart}
                    onInspect={setInspectedProduct}
                  />
                ))}
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
              {featuredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onAddToCart={handleAddToCart}
                  onInspect={setInspectedProduct}
                />
              ))}
            </div>
          )}
        </section>

        {/* Section 3: Secondary Collection — Reserve & Gifting */}
        {!isFiltered && (
          <section
            id="gifting"
            className="max-w-[1200px] mx-auto px-4 sm:px-8 py-12 border-t border-stone-200"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-stone-500">Reserve &amp; Keepsake Chests</p>
                <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-stone-900 [text-wrap:balance]">
                  Estate Cashews &amp; Heritage Gift Boxes
                </h2>
              </div>
              <p className="text-sm text-stone-600 max-w-sm">
                Presented in solid walnut keepsake boxes or bulk reserve packs for festive gifting
                and corporate tables.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {reserveProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  variant="wide"
                  onAddToCart={handleAddToCart}
                  onInspect={setInspectedProduct}
                />
              ))}
            </div>
          </section>
        )}

        {/* Section 4: Orchard Craft & Social Proof */}
        <section
          id="craft"
          className="max-w-[1200px] mx-auto px-4 sm:px-8 py-14 border-t border-stone-200"
        >
          <div className="bg-white border border-stone-200 rounded-xl p-8 md:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <p className="text-xs font-medium text-stone-500">Orchard Standards</p>
              <h2 className="font-serif text-3xl font-semibold text-stone-900 [text-wrap:balance]">
                From High-Altitude Groves Straight to Cold Storage
              </h2>
              <p className="text-sm text-stone-600 leading-relaxed max-w-2xl">
                Conventional dry fruits sit in uncooled warehouses for up to nine months before
                reaching shelves. We partner directly with family-run estates, moisture-test every
                lot below 4.5%, and seal orders to demand within 48 hours of dispatch.
              </p>
              <div className="grid grid-cols-3 gap-6 pt-3 border-t border-stone-100">
                <div>
                  <span className="font-mono tabular-nums text-xl font-semibold text-stone-900">
                    &lt;4.5%
                  </span>
                  <span className="block text-xs text-stone-500 mt-0.5">Target moisture</span>
                </div>
                <div>
                  <span className="font-mono tabular-nums text-xl font-semibold text-stone-900">
                    48 hrs
                  </span>
                  <span className="block text-xs text-stone-500 mt-0.5">Seal-to-dispatch</span>
                </div>
                <div>
                  <span className="font-mono tabular-nums text-xl font-semibold text-stone-900">
                    100%
                  </span>
                  <span className="block text-xs text-stone-500 mt-0.5">Single-harvest trace</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#fafaf8] border border-stone-200 rounded-lg p-6 space-y-3">
              <blockquote className="font-serif text-xl text-stone-800 leading-snug">
                &ldquo;We switched our executive festive hampers to The Walnut Harvest last autumn.
                Every tin of Kashmiri Mamra almonds arrived crisp, fragrant, and visibly fresher
                than boutique retail.&rdquo;
              </blockquote>
              <div className="text-xs text-stone-500 pt-1">
                <span className="font-medium text-stone-900">Rohan Kulkarni</span>{' '}
                <span aria-hidden="true">·</span> Head of Hospitality, Atelier Mumbai
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-stone-200 bg-white">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-stone-500">
          <div className="space-y-1">
            <p className="font-serif text-base font-semibold text-stone-900">
              The Walnut Harvest
            </p>
            <p>© {new Date().getFullYear()} The Walnut Harvest. All rights reserved.</p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a href="#harvest" className="hover:text-stone-900 transition-colors">
              Harvest
            </a>
            <a href="#gifting" className="hover:text-stone-900 transition-colors">
              Gift Boxes
            </a>
            <button
              type="button"
              onClick={() => setOrdersOpen(true)}
              className="hover:text-stone-900 transition-colors cursor-pointer"
            >
              Orders &amp; Account
            </button>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="hover:text-stone-900 transition-colors cursor-pointer"
            >
              Shopping Bag ({totalBagCount})
            </button>
          </div>

          <p className="text-stone-500">
            Visa · Mastercard · UPI · Stripe · Cash on Delivery
          </p>
        </div>
      </footer>

      {/* Modals & Slide-Over Drawers */}
      <ProductDetailModal
        key={inspectedProduct?.id ?? 'closed'}
        product={inspectedProduct}
        onClose={() => setInspectedProduct(null)}
        onAddToCart={handleAddToCart}
      />

      <CartDrawer
        isOpen={cartOpen}
        items={cartItems}
        products={products}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onCheckout={() => {
          setCartOpen(false);
          setStripeReceipt(null);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutDrawer
        isOpen={checkoutOpen}
        items={cartItems}
        products={products}
        user={user}
        savedShipping={savedShipping}
        gatewayConfig={gatewayConfig}
        initialReceipt={stripeReceipt}
        onClose={() => {
          setCheckoutOpen(false);
          setStripeReceipt(null);
        }}
        onBackToBag={() => {
          setCheckoutOpen(false);
          setCartOpen(true);
        }}
        onSaveProfile={async (profile) => {
          if (!user) return;
          await savePrivateShippingProfile(user, profile);
          setSavedShipping(profile);
        }}
        onOrderCompleted={handleOrderCompleted}
        onViewOrders={() => setOrdersOpen(true)}
      />

      <OrdersAndAdminPanel
        isOpen={ordersOpen}
        user={user}
        authReady={authReady}
        customerOrders={displayedOrders}
        adminOrders={adminOrders}
        products={products}
        loadingOrders={loadingOrders}
        onClose={() => setOrdersOpen(false)}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onRefreshOrders={() => refreshOrders(user)}
        onUpdateOrderStatus={handleUpdateOrderStatus}
        onSaveProductOverride={handleSaveProductOverride}
      />
    </div>
  );
}
