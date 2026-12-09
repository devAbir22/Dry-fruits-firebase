import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { PricedOrderItem, ProductCategory } from '../data/catalog';

export const ADMIN_EMAIL = 'abirs.adultcreative.apww@gmail.com';

export interface CartItem {
  productId: string;
  packSize: string;
  quantity: number;
}

export interface ShippingProfile {
  fullName: string;
  email: string;
  phone: string;
  addressLine1: string;
  city: string;
  postalCode: string;
  country: string;
}

export type OrderStatus = 'paid' | 'preparing' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentMethod = 'card' | 'upi' | 'stripe_checkout' | 'cod';

export interface StoreOrder {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  items: PricedOrderItem[];
  subtotal: number;
  shippingFee: number;
  tax: number;
  total: number;
  currency: 'INR';
  paymentMethod: PaymentMethod;
  paymentReference: string;
  paymentSummary: string;
  paymentStatus: 'captured' | 'pending_cod';
  status: OrderStatus;
  createdAtIso: string;
}

export interface ProductOverride {
  id: string;
  name: string;
  category: ProductCategory;
  origin: string;
  inStock: boolean;
  stockUnits: number;
  basePriceInr: number;
}

function formatTimestamp(ts: unknown): string {
  if (ts && typeof ts === 'object' && 'toDate' in ts && typeof (ts as Timestamp).toDate === 'function') {
    return (ts as Timestamp).toDate().toISOString();
  }
  if (typeof ts === 'string') return ts;
  return new Date().toISOString();
}

export async function ensureUserDocument(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Harvest Member').slice(0, 100);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadPrivateShippingProfile(uid: string): Promise<ShippingProfile | null> {
  const path = `users/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      fullName: String(data.fullName || ''),
      email: String(data.email || ''),
      phone: String(data.phone || ''),
      addressLine1: String(data.addressLine1 || ''),
      city: String(data.city || ''),
      postalCode: String(data.postalCode || ''),
      country: String(data.country || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePrivateShippingProfile(
  user: User,
  profile: ShippingProfile,
): Promise<void> {
  await ensureUserDocument(user);
  const path = `users/${user.uid}/private/info`;
  const ref = doc(db, 'users', user.uid, 'private', 'info');
  try {
    const existing = await getDoc(ref);
    const payload = {
      uid: user.uid,
      email: profile.email.trim().slice(0, 160),
      fullName: profile.fullName.trim().slice(0, 120),
      phone: profile.phone.trim().slice(0, 30),
      addressLine1: profile.addressLine1.trim().slice(0, 200),
      city: profile.city.trim().slice(0, 80),
      postalCode: profile.postalCode.trim().slice(0, 20),
      country: profile.country.trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, {
        email: payload.email,
        fullName: payload.fullName,
        phone: payload.phone,
        addressLine1: payload.addressLine1,
        city: payload.city,
        postalCode: payload.postalCode,
        country: payload.country,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudCart(uid: string): Promise<CartItem[] | null> {
  const path = `users/${uid}/cart/active`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'cart', 'active'));
    if (!snap.exists()) return null;
    const rawItems = snap.data().items;
    if (!Array.isArray(rawItems)) return [];
    return rawItems
      .filter(
        (item): item is CartItem =>
          Boolean(item) &&
          typeof item.productId === 'string' &&
          typeof item.packSize === 'string' &&
          typeof item.quantity === 'number',
      )
      .slice(0, 30);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudCart(uid: string, items: CartItem[]): Promise<void> {
  const path = `users/${uid}/cart/active`;
  const ref = doc(db, 'users', uid, 'cart', 'active');
  const sanitized = items.slice(0, 30).map((item) => ({
    productId: item.productId.slice(0, 64),
    packSize: item.packSize.slice(0, 32),
    quantity: Math.min(50, Math.max(1, Math.trunc(item.quantity))),
  }));
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        items: sanitized,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        items: sanitized,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveVerifiedOrderToFirestore(
  user: User,
  order: Omit<StoreOrder, 'id' | 'createdAtIso'>,
): Promise<StoreOrder> {
  const safeId = order.orderNumber.replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `orders/${safeId}`;
  try {
    await setDoc(doc(db, 'orders', safeId), {
      orderNumber: order.orderNumber.slice(0, 32),
      userId: user.uid,
      customerName: order.customerName.slice(0, 120),
      customerEmail: order.customerEmail.slice(0, 160),
      customerPhone: order.customerPhone.slice(0, 30),
      shippingAddress: order.shippingAddress.slice(0, 320),
      items: order.items.slice(0, 30),
      subtotal: order.subtotal,
      shippingFee: order.shippingFee,
      tax: order.tax,
      total: order.total,
      currency: 'INR',
      paymentMethod: order.paymentMethod,
      paymentReference: order.paymentReference.slice(0, 128),
      paymentSummary: order.paymentSummary.slice(0, 80),
      paymentStatus: order.paymentStatus,
      status: order.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ...order,
      id: safeId,
      createdAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchCustomerOrders(uid: string): Promise<StoreOrder[]> {
  const path = 'orders';
  try {
    const q = query(
      collection(db, 'orders'),
      where('userId', '==', uid),
      limit(25),
    );
    const snap = await getDocs(q);
    const orders = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        orderNumber: String(data.orderNumber || d.id),
        userId: String(data.userId || uid),
        customerName: String(data.customerName || ''),
        customerEmail: String(data.customerEmail || ''),
        customerPhone: String(data.customerPhone || ''),
        shippingAddress: String(data.shippingAddress || ''),
        items: Array.isArray(data.items) ? (data.items as PricedOrderItem[]) : [],
        subtotal: Number(data.subtotal || 0),
        shippingFee: Number(data.shippingFee || 0),
        tax: Number(data.tax || 0),
        total: Number(data.total || 0),
        currency: 'INR' as const,
        paymentMethod: (data.paymentMethod || 'card') as PaymentMethod,
        paymentReference: String(data.paymentReference || ''),
        paymentSummary: String(data.paymentSummary || ''),
        paymentStatus: (data.paymentStatus || 'captured') as 'captured' | 'pending_cod',
        status: (data.status || 'paid') as OrderStatus,
        createdAtIso: formatTimestamp(data.createdAt),
      };
    });
    return orders.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllAdminOrders(): Promise<StoreOrder[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        orderNumber: String(data.orderNumber || d.id),
        userId: String(data.userId || ''),
        customerName: String(data.customerName || ''),
        customerEmail: String(data.customerEmail || ''),
        customerPhone: String(data.customerPhone || ''),
        shippingAddress: String(data.shippingAddress || ''),
        items: Array.isArray(data.items) ? (data.items as PricedOrderItem[]) : [],
        subtotal: Number(data.subtotal || 0),
        shippingFee: Number(data.shippingFee || 0),
        tax: Number(data.tax || 0),
        total: Number(data.total || 0),
        currency: 'INR',
        paymentMethod: (data.paymentMethod || 'card') as PaymentMethod,
        paymentReference: String(data.paymentReference || ''),
        paymentSummary: String(data.paymentSummary || ''),
        paymentStatus: (data.paymentStatus || 'captured') as 'captured' | 'pending_cod',
        status: (data.status || 'paid') as OrderStatus,
        createdAtIso: formatTimestamp(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchProductOverrides(): Promise<Map<string, ProductOverride>> {
  const path = 'products';
  try {
    const q = query(collection(db, 'products'), limit(30));
    const snap = await getDocs(q);
    const map = new Map<string, ProductOverride>();
    for (const d of snap.docs) {
      const data = d.data();
      map.set(d.id, {
        id: d.id,
        name: String(data.name || ''),
        category: data.category as ProductCategory,
        origin: String(data.origin || ''),
        inStock: Boolean(data.inStock),
        stockUnits: Number(data.stockUnits ?? 0),
        basePriceInr: Number(data.basePriceInr ?? data.basePriceUsd ?? 0),
      });
    }
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProductOverride(product: ProductOverride): Promise<void> {
  const path = `products/${product.id}`;
  const ref = doc(db, 'products', product.id);
  try {
    const existing = await getDoc(ref);
    const payload = {
      id: product.id,
      name: product.name.slice(0, 120),
      category: product.category,
      origin: product.origin.slice(0, 80),
      inStock: product.inStock,
      stockUnits: Math.max(0, Math.min(100000, Math.trunc(product.stockUnits))),
      basePriceInr: Math.max(1, Math.min(500000, Number(product.basePriceInr))),
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, {
        name: payload.name,
        category: payload.category,
        origin: payload.origin,
        inStock: payload.inStock,
        stockUnits: payload.stockUnits,
        basePriceInr: payload.basePriceInr,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
