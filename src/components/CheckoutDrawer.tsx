import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Lock,
  Printer,
  ShieldCheck,
  Smartphone,
  Truck,
  X,
} from 'lucide-react';
import {
  FLAT_SHIPPING_FEE_INR,
  FREE_SHIPPING_THRESHOLD_INR,
  TAX_RATE,
  formatInr,
  roundCurrency,
  type DryFruitProduct,
  type OrderQuote,
} from '../data/catalog';
import type { CartItem, PaymentMethod, ShippingProfile, StoreOrder } from '../services/storeDb';

interface GatewayConfig {
  stripeEnabled: boolean;
  supportedMethods: PaymentMethod[];
  freeShippingThresholdInr: number;
  shippingFlatRateInr: number;
  taxRate: number;
}

interface CheckoutDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  products: DryFruitProduct[];
  user: User | null;
  savedShipping: ShippingProfile | null;
  gatewayConfig: GatewayConfig;
  initialReceipt: StoreOrder | null;
  onClose: () => void;
  onBackToBag: () => void;
  onSaveProfile: (profile: ShippingProfile) => Promise<void>;
  onOrderCompleted: (order: Omit<StoreOrder, 'id' | 'createdAtIso'>) => Promise<StoreOrder>;
  onViewOrders: () => void;
}

const EMPTY_SHIPPING: ShippingProfile = {
  fullName: '',
  email: '',
  phone: '',
  addressLine1: '',
  city: '',
  postalCode: '',
  country: 'India',
};

function formatCardNumberInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiryInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return digits;
}

export function CheckoutDrawer({
  isOpen,
  items,
  products,
  user,
  savedShipping,
  gatewayConfig,
  initialReceipt,
  onClose,
  onBackToBag,
  onSaveProfile,
  onOrderCompleted,
  onViewOrders,
}: CheckoutDrawerProps) {
  const [step, setStep] = useState<'shipping' | 'payment' | 'receipt'>('shipping');
  const [shipping, setShipping] = useState<ShippingProfile>(EMPTY_SHIPPING);
  const [saveShippingToAccount, setSaveShippingToAccount] = useState(true);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card');
  const [holderName, setHolderName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [upiId, setUpiId] = useState('');

  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<StoreOrder | null>(null);

  useEffect(() => {
    if (initialReceipt) {
      setCompletedOrder(initialReceipt);
      setStep('receipt');
      return;
    }
    if (isOpen) {
      setCompletedOrder(null);
      setStep('shipping');
      setErrorMsg(null);
    }
  }, [isOpen, initialReceipt]);

  useEffect(() => {
    if (savedShipping) {
      setShipping(savedShipping);
      if (!holderName && savedShipping.fullName) {
        setHolderName(savedShipping.fullName);
      }
    } else if (user) {
      setShipping((prev) => ({
        ...prev,
        fullName: prev.fullName || user.displayName || '',
        email: prev.email || user.email || '',
      }));
      if (!holderName && user.displayName) {
        setHolderName(user.displayName);
      }
    }
  }, [savedShipping, user, holderName]);

  if (!isOpen) return null;

  const productMap = new Map(products.map((p) => [p.id, p]));
  const pricedLines = items
    .map((item) => {
      const product = productMap.get(item.productId);
      if (!product) return null;
      const pack = product.packs.find((p) => p.size === item.packSize) ?? product.packs[0];
      return {
        productId: product.id,
        name: product.name,
        packSize: pack.size,
        unitPrice: pack.priceInr,
        quantity: item.quantity,
        lineTotal: roundCurrency(pack.priceInr * item.quantity),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotal = roundCurrency(pricedLines.reduce((acc, i) => acc + i.lineTotal, 0));
  const shippingFee =
    pricedLines.length === 0
      ? 0
      : subtotal >= FREE_SHIPPING_THRESHOLD_INR
        ? 0
        : FLAT_SHIPPING_FEE_INR;
  const tax = Math.round(subtotal * TAX_RATE);
  const total = roundCurrency(subtotal + shippingFee + tax);

  function validateShippingStep(): boolean {
    if (shipping.fullName.trim().length < 2) {
      setErrorMsg('Please enter the recipient full name.');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(shipping.email.trim())) {
      setErrorMsg('Please enter a valid email address for order receipts.');
      return false;
    }
    if (shipping.phone.trim().length < 6) {
      setErrorMsg('Please enter a delivery phone number.');
      return false;
    }
    if (shipping.addressLine1.trim().length < 4 || shipping.city.trim().length < 2) {
      setErrorMsg('Please enter a complete street address and city.');
      return false;
    }
    if (shipping.postalCode.trim().length < 3 || shipping.country.trim().length < 2) {
      setErrorMsg('Please enter a postal code and country.');
      return false;
    }
    setErrorMsg(null);
    return true;
  }

  async function handleContinueToPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!validateShippingStep()) return;

    if (user && saveShippingToAccount) {
      try {
        await onSaveProfile(shipping);
      } catch {
        // Non-blocking if user continues checkout
      }
    }
    if (!holderName) {
      setHolderName(shipping.fullName);
    }
    setStep('payment');
  }

  function fillTestVisa() {
    setHolderName(shipping.fullName || 'Aarav Mehta');
    setCardNumber('4242 4242 4242 4242');
    setExpiry('12/29');
    setCvc('424');
    setErrorMsg(null);
  }

  function fillTestUpi() {
    setUpiId('harvest.guest@okaxis');
    setErrorMsg(null);
  }

  async function handlePaySubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setProcessing(true);

    try {
      if (paymentMethod === 'stripe_checkout') {
        const res = await fetch('/api/payments/create-checkout-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items,
            shipping,
            returnOrigin: window.location.origin,
          }),
        });
        const data = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !data.url) {
          throw new Error(data.error || 'Could not start Stripe Checkout session.');
        }
        window.localStorage.setItem(
          'walnut_pending_stripe_order',
          JSON.stringify({ items, shipping }),
        );
        window.location.assign(data.url);
        return;
      }

      const res = await fetch('/api/payments/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items,
          shipping,
          paymentMethod,
          cardDetails:
            paymentMethod === 'card'
              ? { holderName, cardNumber, expiry, cvc }
              : undefined,
          upiDetails: paymentMethod === 'upi' ? { upiId } : undefined,
        }),
      });

      const data = (await res.json()) as {
        verified?: boolean;
        orderNumber: string;
        quote: OrderQuote;
        shippingAddressFormatted: string;
        paymentMethod: PaymentMethod;
        paymentReference: string;
        paymentSummary: string;
        paymentStatus: 'captured' | 'pending_cod';
        status: 'paid' | 'preparing';
        error?: string;
      };

      if (!res.ok || !data.verified) {
        throw new Error(data.error || 'Payment authorization was declined.');
      }

      const savedOrder = await onOrderCompleted({
        orderNumber: data.orderNumber,
        userId: user?.uid || 'guest',
        customerName: shipping.fullName.trim(),
        customerEmail: shipping.email.trim(),
        customerPhone: shipping.phone.trim(),
        shippingAddress: data.shippingAddressFormatted,
        items: data.quote.items,
        subtotal: data.quote.subtotal,
        shippingFee: data.quote.shippingFee,
        tax: data.quote.tax,
        total: data.quote.total,
        currency: 'INR',
        paymentMethod: data.paymentMethod,
        paymentReference: data.paymentReference,
        paymentSummary: data.paymentSummary,
        paymentStatus: data.paymentStatus,
        status: data.status,
      });

      setCompletedOrder(savedOrder);
      setStep('receipt');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process payment.');
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-xs flex items-center justify-center p-4 md:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Checkout and Payment Gateway"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white border border-stone-200 rounded-xl shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-[#fafaf8]">
          <div className="flex items-center gap-3">
            {step === 'payment' && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setStep('shipping');
                }}
                aria-label="Back to shipping"
                className="w-8 h-8 rounded-lg border border-stone-200 flex items-center justify-center text-stone-600 hover:text-stone-900 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            {step === 'shipping' && (
              <button
                type="button"
                onClick={onBackToBag}
                aria-label="Back to shopping bag"
                className="w-8 h-8 rounded-lg border border-stone-200 flex items-center justify-center text-stone-600 hover:text-stone-900 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <h2 className="font-serif text-2xl font-semibold text-stone-900">
                {step === 'shipping' && 'Delivery Details'}
                {step === 'payment' && 'Payment Gateway'}
                {step === 'receipt' && 'Order Confirmed'}
              </h2>
              <p className="text-xs text-stone-500 flex items-center gap-1.5">
                <Lock className="w-3 h-3 text-[#1b3b2b]" />
                <span>256-bit encrypted checkout · Server-verified totals</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="w-9 h-9 rounded-lg border border-stone-200 flex items-center justify-center text-stone-600 hover:text-stone-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {step === 'receipt' && completedOrder ? (
          <div className="p-6 md:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-stone-200">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-7 h-7 text-[#1b3b2b] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs text-stone-500">
                    Order <span className="font-mono font-medium">{completedOrder.orderNumber}</span>{' '}
                    Confirmed
                  </p>
                  <h3 className="font-serif text-2xl font-semibold text-stone-900">
                    Thank you, {completedOrder.customerName}
                  </h3>
                  <p className="text-sm text-stone-600 mt-0.5">
                    Your harvest batch is queued for freshness sealing and cold-chain dispatch.
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <span className="text-xs text-stone-500 block">Transaction Reference</span>
                <span className="font-mono text-xs font-medium text-stone-900">
                  {completedOrder.paymentReference}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="space-y-1">
                <p className="text-xs font-medium text-stone-500">Shipping Destination</p>
                <p className="font-medium text-stone-900">{completedOrder.customerName}</p>
                <p className="text-stone-600">{completedOrder.shippingAddress}</p>
                <p className="text-stone-600">
                  {completedOrder.customerPhone} · {completedOrder.customerEmail}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-stone-500">Payment Summary</p>
                <p className="font-medium text-stone-900">{completedOrder.paymentSummary}</p>
                <p className="text-stone-600">
                  Status:{' '}
                  {completedOrder.paymentStatus === 'captured'
                    ? 'Payment Captured'
                    : 'Pay Upon Delivery (COD)'}
                </p>
              </div>
            </div>

            <div className="border border-stone-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-[#fafaf8] text-xs text-stone-500 border-b border-stone-200">
                  <tr>
                    <th className="text-left py-2.5 px-4 font-medium">Item</th>
                    <th className="text-right py-2.5 px-4 font-medium">Qty</th>
                    <th className="text-right py-2.5 px-4 font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {completedOrder.items.map((item) => (
                    <tr key={`${item.productId}:${item.packSize}`}>
                      <td className="py-2.5 px-4">
                        <span className="font-medium text-stone-900">{item.name}</span>
                        <span className="text-xs text-stone-500 ml-2">{item.packSize}</span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-stone-700">
                        {item.quantity}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-stone-900">
                        {formatInr(item.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="bg-[#fafaf8] px-4 py-3 border-t border-stone-200 space-y-1 text-sm">
                <div className="flex justify-between text-stone-600">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatInr(completedOrder.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>Shipping</span>
                  <span className="font-mono tabular-nums">
                    {completedOrder.shippingFee === 0
                      ? 'Free'
                      : formatInr(completedOrder.shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>GST (5%)</span>
                  <span className="font-mono tabular-nums">{formatInr(completedOrder.tax)}</span>
                </div>
                <div className="flex justify-between font-semibold text-stone-900 pt-1 border-t border-stone-200">
                  <span>Total Paid</span>
                  <span className="font-mono tabular-nums">{formatInr(completedOrder.total)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-lg border border-stone-300 text-sm font-medium text-stone-800 hover:bg-stone-50 flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>Print Receipt</span>
              </button>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewOrders();
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[#1b3b2b] text-white text-sm font-medium hover:bg-[#142d21] cursor-pointer whitespace-nowrap"
                >
                  Track Order Status
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Form Column */}
            <div className="lg:col-span-7 p-6 md:p-8 border-b lg:border-b-0 lg:border-r border-stone-200">
              {errorMsg && (
                <div
                  role="alert"
                  className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
                >
                  {errorMsg}
                </div>
              )}

              {step === 'shipping' ? (
                <form onSubmit={handleContinueToPayment} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={shipping.fullName}
                        onChange={(e) =>
                          setShipping((prev) => ({ ...prev, fullName: e.target.value }))
                        }
                        placeholder="Aarav Mehta"
                        className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#1b3b2b]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Email for Receipt
                      </label>
                      <input
                        type="email"
                        required
                        value={shipping.email}
                        onChange={(e) =>
                          setShipping((prev) => ({ ...prev, email: e.target.value }))
                        }
                        placeholder="you@example.com"
                        className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#1b3b2b]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        required
                        value={shipping.phone}
                        onChange={(e) =>
                          setShipping((prev) => ({ ...prev, phone: e.target.value }))
                        }
                        placeholder="+91 98201 55432"
                        className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#1b3b2b]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Country
                      </label>
                      <input
                        type="text"
                        required
                        value={shipping.country}
                        onChange={(e) =>
                          setShipping((prev) => ({ ...prev, country: e.target.value }))
                        }
                        placeholder="India"
                        className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#1b3b2b]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Street Address
                    </label>
                    <input
                      type="text"
                      required
                      value={shipping.addressLine1}
                      onChange={(e) =>
                        setShipping((prev) => ({ ...prev, addressLine1: e.target.value }))
                      }
                      placeholder="14 Marine Drive, Flat 5B"
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#1b3b2b]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">City</label>
                      <input
                        type="text"
                        required
                        value={shipping.city}
                        onChange={(e) =>
                          setShipping((prev) => ({ ...prev, city: e.target.value }))
                        }
                        placeholder="Mumbai"
                        className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#1b3b2b]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        PIN / Postal Code
                      </label>
                      <input
                        type="text"
                        required
                        value={shipping.postalCode}
                        onChange={(e) =>
                          setShipping((prev) => ({ ...prev, postalCode: e.target.value }))
                        }
                        placeholder="400001"
                        className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#1b3b2b]"
                      />
                    </div>
                  </div>

                  {user && (
                    <label className="flex items-center gap-2 text-xs text-stone-600 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveShippingToAccount}
                        onChange={(e) => setSaveShippingToAccount(e.target.checked)}
                        className="rounded border-stone-300 accent-[#1b3b2b]"
                      />
                      <span>Save this shipping address to my account for faster checkout</span>
                    </label>
                  )}

                  <div className="pt-3">
                    <button
                      type="submit"
                      className="w-full py-3 px-5 rounded-lg bg-[#1b3b2b] text-white text-sm font-medium hover:bg-[#142d21] transition-colors cursor-pointer"
                    >
                      Continue to Payment Gateway
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handlePaySubmit} className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 bg-stone-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('card');
                        setErrorMsg(null);
                      }}
                      className={`py-2 px-2.5 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                        paymentMethod === 'card'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Card</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('upi');
                        setErrorMsg(null);
                      }}
                      className={`py-2 px-2.5 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                        paymentMethod === 'upi'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>UPI Pay</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('cod');
                        setErrorMsg(null);
                      }}
                      className={`py-2 px-2.5 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                        paymentMethod === 'cod'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>COD</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('stripe_checkout');
                        setErrorMsg(null);
                      }}
                      className={`py-2 px-2.5 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                        paymentMethod === 'stripe_checkout'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Stripe</span>
                    </button>
                  </div>

                  {paymentMethod === 'card' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-stone-600">
                          Credit or Debit Card (Visa, Mastercard, Amex)
                        </span>
                        <button
                          type="button"
                          onClick={fillTestVisa}
                          className="text-xs font-medium text-[#1b3b2b] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Fill Test Card
                        </button>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">
                          Cardholder Name
                        </label>
                        <input
                          type="text"
                          required
                          value={holderName}
                          onChange={(e) => setHolderName(e.target.value)}
                          placeholder="Name on card"
                          className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#1b3b2b]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">
                          Card Number
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          value={cardNumber}
                          onChange={(e) => setCardNumber(formatCardNumberInput(e.target.value))}
                          placeholder="4242 4242 4242 4242"
                          className="w-full px-3.5 py-2.5 font-mono text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#1b3b2b]"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-stone-700 mb-1">
                            Expiry (MM/YY)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            value={expiry}
                            onChange={(e) => setExpiry(formatExpiryInput(e.target.value))}
                            placeholder="12/29"
                            className="w-full px-3.5 py-2.5 font-mono text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#1b3b2b]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-stone-700 mb-1">
                            CVC
                          </label>
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={4}
                            required
                            value={cvc}
                            onChange={(e) => setCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                            placeholder="424"
                            className="w-full px-3.5 py-2.5 font-mono text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#1b3b2b]"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {paymentMethod === 'upi' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-stone-600">
                          Instant UPI Verification
                        </span>
                        <button
                          type="button"
                          onClick={fillTestUpi}
                          className="text-xs font-medium text-[#1b3b2b] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Fill Test UPI
                        </button>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">
                          UPI ID / VPA
                        </label>
                        <input
                          type="text"
                          required
                          value={upiId}
                          onChange={(e) => setUpiId(e.target.value)}
                          placeholder="yourname@okaxis"
                          className="w-full px-3.5 py-2.5 font-mono text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#1b3b2b]"
                        />
                      </div>
                      <p className="text-xs text-stone-500 leading-relaxed">
                        Supports GPay, PhonePe, Paytm, and BHIM handles. Zero gateway surcharge.
                      </p>
                    </div>
                  )}

                  {paymentMethod === 'cod' && (
                    <div className="p-4 rounded-lg bg-[#fafaf8] border border-stone-200 space-y-2 text-sm">
                      <p className="font-medium text-stone-900">Cash on Delivery Terms</p>
                      <p className="text-xs text-stone-600 leading-relaxed">
                        Pay{' '}
                        <span className="font-mono font-medium text-stone-900">
                          {formatInr(total)}
                        </span>{' '}
                        via cash or doorstep UPI scan when your dry fruit parcel arrives. Free
                        shipping applies automatically on orders of{' '}
                        {formatInr(FREE_SHIPPING_THRESHOLD_INR)} or more.
                      </p>
                      <p className="text-xs text-stone-500">
                        Recipient phone {shipping.phone} will receive a dispatch confirmation code.
                      </p>
                    </div>
                  )}

                  {paymentMethod === 'stripe_checkout' && (
                    <div className="p-4 rounded-lg bg-[#fafaf8] border border-stone-200 space-y-2 text-sm">
                      <p className="font-medium text-stone-900">Hosted Stripe Checkout</p>
                      {gatewayConfig.stripeEnabled ? (
                        <p className="text-xs text-stone-600 leading-relaxed">
                          You will be redirected to Stripe&apos;s hosted payment gateway to complete
                          your {formatInr(total)} payment securely, then returned here for your
                          receipt.
                        </p>
                      ) : (
                        <p className="text-xs text-stone-600 leading-relaxed">
                          Stripe Hosted Checkout activates automatically once{' '}
                          <span className="font-mono">STRIPE_SECRET_KEY</span> is configured in
                          server Secrets. Use Card, UPI Pay, or Cash on Delivery right now to test
                          end-to-end checkout.
                        </p>
                      )}
                    </div>
                  )}

                  <div className="pt-2 space-y-3">
                    <button
                      type="submit"
                      disabled={
                        processing ||
                        (paymentMethod === 'stripe_checkout' && !gatewayConfig.stripeEnabled)
                      }
                      className="w-full py-3 px-5 rounded-lg bg-[#1b3b2b] text-white text-sm font-medium hover:bg-[#142d21] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        {processing
                          ? 'Authorizing Payment...'
                          : paymentMethod === 'cod'
                            ? `Confirm COD Order · ${formatInr(total)}`
                            : paymentMethod === 'stripe_checkout'
                              ? `Continue to Stripe · ${formatInr(total)}`
                              : `Pay ${formatInr(total)} Now`}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Right Order Summary */}
            <div className="lg:col-span-5 p-6 md:p-8 bg-[#fafaf8] flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <h3 className="text-xs font-medium uppercase tracking-wider text-stone-500">
                  Order Summary
                </h3>
                <ul className="divide-y divide-stone-200 max-h-64 overflow-y-auto">
                  {pricedLines.map((line) => (
                    <li
                      key={`${line.productId}:${line.packSize}`}
                      className="py-2.5 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-stone-900 truncate">{line.name}</p>
                        <p className="text-xs text-stone-500">
                          {line.packSize} × {line.quantity}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-stone-900 shrink-0">
                        {formatInr(line.lineTotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-stone-200 pt-4 space-y-2 text-sm">
                <div className="flex justify-between text-stone-600">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatInr(subtotal)}</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>Cold-chain shipping</span>
                  <span className="font-mono tabular-nums">
                    {shippingFee === 0 ? 'Free' : formatInr(shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>GST (5%)</span>
                  <span className="font-mono tabular-nums">{formatInr(tax)}</span>
                </div>
                <div className="flex justify-between text-base font-semibold text-stone-900 pt-2 border-t border-stone-200">
                  <span>Total</span>
                  <span className="font-mono tabular-nums">{formatInr(total)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
