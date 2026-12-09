import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import {
  CATALOG_PRODUCTS,
  FLAT_SHIPPING_FEE_INR,
  FREE_SHIPPING_THRESHOLD_INR,
  TAX_RATE,
  computeOrderQuote,
  type CartQuoteItemInput,
} from './src/data/catalog.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY?.trim() || '';

interface ShippingPayload {
  fullName: string;
  email: string;
  phone: string;
  addressLine1: string;
  city: string;
  postalCode: string;
  country: string;
}

function validateShipping(raw: unknown): ShippingPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Shipping details are required.');
  }
  const s = raw as Record<string, unknown>;
  const fullName = typeof s.fullName === 'string' ? s.fullName.trim() : '';
  const email = typeof s.email === 'string' ? s.email.trim() : '';
  const phone = typeof s.phone === 'string' ? s.phone.trim() : '';
  const addressLine1 = typeof s.addressLine1 === 'string' ? s.addressLine1.trim() : '';
  const city = typeof s.city === 'string' ? s.city.trim() : '';
  const postalCode = typeof s.postalCode === 'string' ? s.postalCode.trim() : '';
  const country = typeof s.country === 'string' ? s.country.trim() : '';

  if (fullName.length < 2 || fullName.length > 120) {
    throw new Error('Please enter a valid recipient full name.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    throw new Error('Please enter a valid email address.');
  }
  if (phone.length < 6 || phone.length > 30) {
    throw new Error('Please enter a valid phone number.');
  }
  if (addressLine1.length < 4 || addressLine1.length > 200) {
    throw new Error('Please enter a complete street address.');
  }
  if (city.length < 2 || city.length > 80) {
    throw new Error('Please enter a valid city.');
  }
  if (postalCode.length < 3 || postalCode.length > 20) {
    throw new Error('Please enter a valid postal code.');
  }
  if (country.length < 2 || country.length > 80) {
    throw new Error('Please enter a valid country.');
  }

  return { fullName, email, phone, addressLine1, city, postalCode, country };
}

function luhnCheck(cardDigits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = cardDigits.length - 1; i >= 0; i -= 1) {
    let digit = Number.parseInt(cardDigits.charAt(i), 10);
    if (Number.isNaN(digit)) return false;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function detectCardBrand(digits: string): string {
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'American Express';
  if (/^6(?:011|5)/.test(digits)) return 'Discover';
  return 'Card';
}

function validateCardPayload(raw: unknown): { brand: string; last4: string } {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Card payment details are required.');
  }
  const c = raw as Record<string, unknown>;
  const holderName = typeof c.holderName === 'string' ? c.holderName.trim() : '';
  const cardNumberRaw = typeof c.cardNumber === 'string' ? c.cardNumber.replace(/\D/g, '') : '';
  const expiry = typeof c.expiry === 'string' ? c.expiry.trim() : '';
  const cvc = typeof c.cvc === 'string' ? c.cvc.replace(/\D/g, '') : '';

  if (holderName.length < 2 || holderName.length > 100) {
    throw new Error('Enter the cardholder name as printed on the card.');
  }
  if (cardNumberRaw.length < 13 || cardNumberRaw.length > 19 || !luhnCheck(cardNumberRaw)) {
    throw new Error('Card number failed validation. Check digits and try again.');
  }

  const expiryMatch = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(expiry);
  if (!expiryMatch) {
    throw new Error('Enter card expiry in MM/YY format.');
  }
  const expMonth = Number.parseInt(expiryMatch[1], 10);
  const expYear = 2000 + Number.parseInt(expiryMatch[2], 10);
  const now = new Date();
  if (
    expYear < now.getFullYear() ||
    (expYear === now.getFullYear() && expMonth < now.getMonth() + 1)
  ) {
    throw new Error('This card has expired.');
  }

  if (cvc.length < 3 || cvc.length > 4) {
    throw new Error('Enter a valid 3 or 4 digit security code.');
  }

  return {
    brand: detectCardBrand(cardNumberRaw),
    last4: cardNumberRaw.slice(-4),
  };
}

function validateUpiPayload(raw: unknown): { upiId: string } {
  if (!raw || typeof raw !== 'object') {
    throw new Error('UPI handle is required.');
  }
  const u = raw as Record<string, unknown>;
  const upiId = typeof u.upiId === 'string' ? u.upiId.trim().toLowerCase() : '';
  if (!/^[a-z0-9._-]{2,64}@[a-z0-9]{2,32}$/.test(upiId)) {
    throw new Error('Enter a valid UPI ID (for example, name@okaxis).');
  }
  return { upiId };
}

function generateOrderNumber(): string {
  const token = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `WH-${token}`;
}

function generateTransactionRef(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/gateway/config', (_req, res) => {
    const stripeEnabled = Boolean(STRIPE_SECRET_KEY);
    res.json({
      stripeEnabled,
      supportedMethods: stripeEnabled
        ? ['card', 'upi', 'stripe_checkout', 'cod']
        : ['card', 'upi', 'cod'],
      freeShippingThresholdInr: FREE_SHIPPING_THRESHOLD_INR,
      shippingFlatRateInr: FLAT_SHIPPING_FEE_INR,
      taxRate: TAX_RATE,
      currency: 'INR',
    });
  });

  app.get('/api/catalog', (_req, res) => {
    res.json({ products: CATALOG_PRODUCTS });
  });

  app.post('/api/payments/quote', (req, res) => {
    try {
      const { items } = req.body as { items: CartQuoteItemInput[] };
      const quote = computeOrderQuote(items);
      res.json({ quote });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Unable to calculate order quote.',
      });
    }
  });

  app.post('/api/payments/process', (req, res) => {
    try {
      const body = req.body as {
        items: CartQuoteItemInput[];
        shipping: unknown;
        paymentMethod: string;
        cardDetails?: unknown;
        upiDetails?: unknown;
      };

      const quote = computeOrderQuote(body.items);
      const shipping = validateShipping(body.shipping);
      const method = body.paymentMethod;

      let paymentReference = '';
      let paymentSummary = '';
      let paymentStatus: 'captured' | 'pending_cod' = 'captured';
      let orderStatus: 'paid' | 'preparing' = 'paid';

      if (method === 'card') {
        const { brand, last4 } = validateCardPayload(body.cardDetails);
        paymentReference = generateTransactionRef('CARD');
        paymentSummary = `${brand} ending in ${last4}`;
      } else if (method === 'upi') {
        const { upiId } = validateUpiPayload(body.upiDetails);
        paymentReference = generateTransactionRef('UPI');
        paymentSummary = `UPI (${upiId})`;
      } else if (method === 'cod') {
        paymentReference = generateTransactionRef('COD');
        paymentSummary = 'Cash on Delivery';
        paymentStatus = 'pending_cod';
        orderStatus = 'preparing';
      } else {
        res.status(400).json({ error: 'Unsupported payment method.' });
        return;
      }

      const orderNumber = generateOrderNumber();
      res.json({
        verified: true,
        orderNumber,
        quote,
        shipping,
        shippingAddressFormatted: `${shipping.addressLine1}, ${shipping.city} ${shipping.postalCode}, ${shipping.country}`,
        paymentMethod: method,
        paymentReference,
        paymentSummary,
        paymentStatus,
        status: orderStatus,
        processedAt: new Date().toISOString(),
      });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Payment processing failed.',
      });
    }
  });

  app.post('/api/payments/create-checkout-session', async (req, res) => {
    if (!STRIPE_SECRET_KEY) {
      res.status(503).json({
        error:
          'Stripe Checkout is not configured on the server yet. Please use Card, UPI, or Cash on Delivery, or add STRIPE_SECRET_KEY in environment secrets.',
      });
      return;
    }

    try {
      const body = req.body as {
        items: CartQuoteItemInput[];
        shipping: unknown;
        returnOrigin?: string;
      };

      const quote = computeOrderQuote(body.items);
      const shipping = validateShipping(body.shipping);

      const hostHeader = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
      const protoHeader = req.get('x-forwarded-proto') || req.protocol || 'https';
      const trustedOrigin = (process.env.APP_URL || `${protoHeader}://${hostHeader}`).replace(
        /\/$/,
        '',
      );
      let baseOrigin = trustedOrigin;
      if (typeof body.returnOrigin === 'string') {
        try {
          const parsed = new URL(body.returnOrigin);
          if (parsed.host === hostHeader) {
            baseOrigin = parsed.origin;
          }
        } catch {
          // Keep trustedOrigin
        }
      }

      const params = new URLSearchParams();
      params.append('mode', 'payment');
      params.append('customer_email', shipping.email);
      params.append('success_url', `${baseOrigin}/?stripe_session_id={CHECKOUT_SESSION_ID}`);
      params.append('cancel_url', `${baseOrigin}/?stripe_cancelled=1`);

      quote.items.forEach((item, index) => {
        params.append(`line_items[${index}][price_data][currency]`, 'inr');
        params.append(
          `line_items[${index}][price_data][product_data][name]`,
          `${item.name} (${item.packSize})`,
        );
        params.append(
          `line_items[${index}][price_data][unit_amount]`,
          String(Math.round(item.unitPrice * 100)),
        );
        params.append(`line_items[${index}][quantity]`, String(item.quantity));
      });

      let extraIndex = quote.items.length;
      if (quote.shippingFee > 0) {
        params.append(`line_items[${extraIndex}][price_data][currency]`, 'inr');
        params.append(
          `line_items[${extraIndex}][price_data][product_data][name]`,
          'Cold-Chain Express Shipping',
        );
        params.append(
          `line_items[${extraIndex}][price_data][unit_amount]`,
          String(Math.round(quote.shippingFee * 100)),
        );
        params.append(`line_items[${extraIndex}][quantity]`, '1');
        extraIndex += 1;
      }

      if (quote.tax > 0) {
        params.append(`line_items[${extraIndex}][price_data][currency]`, 'inr');
        params.append(
          `line_items[${extraIndex}][price_data][product_data][name]`,
          'GST (5%)',
        );
        params.append(
          `line_items[${extraIndex}][price_data][unit_amount]`,
          String(Math.round(quote.tax * 100)),
        );
        params.append(`line_items[${extraIndex}][quantity]`, '1');
      }

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${STRIPE_SECRET_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      const stripeData = (await stripeRes.json()) as {
        id?: string;
        url?: string;
        error?: { message?: string };
      };

      if (!stripeRes.ok || !stripeData.url) {
        res.status(400).json({
          error: stripeData.error?.message || 'Failed to initiate Stripe Checkout session.',
        });
        return;
      }

      res.json({
        sessionId: stripeData.id,
        url: stripeData.url,
      });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Unable to start Stripe Checkout.',
      });
    }
  });

  app.get('/api/payments/verify-stripe-session', async (req, res) => {
    const sessionId = typeof req.query.session_id === 'string' ? req.query.session_id.trim() : '';
    if (!STRIPE_SECRET_KEY || !/^cs_[a-zA-Z0-9_]+$/.test(sessionId)) {
      res.status(400).json({ error: 'Invalid or unavailable Stripe session verification.' });
      return;
    }

    try {
      const stripeRes = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
        {
          headers: {
            Authorization: `Bearer ${STRIPE_SECRET_KEY}`,
          },
        },
      );
      const session = (await stripeRes.json()) as {
        id?: string;
        payment_status?: string;
        payment_intent?: string;
        amount_total?: number;
        customer_email?: string;
        error?: { message?: string };
      };

      if (!stripeRes.ok || session.payment_status !== 'paid') {
        res.status(402).json({
          error: session.error?.message || 'Stripe payment is not marked as paid.',
        });
        return;
      }

      res.json({
        verified: true,
        paymentReference: session.payment_intent || session.id,
        amountTotal: typeof session.amount_total === 'number' ? session.amount_total / 100 : 0,
        customerEmail: session.customer_email || '',
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Stripe verification error.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`The Walnut Harvest storefront listening on port ${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
