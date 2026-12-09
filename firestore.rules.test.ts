/**
 * Verification suite specification for Firestore Security Rules ("Dirty Dozen").
 * Run against Firebase Emulator Suite when validating rules locally.
 */
export interface DirtyDozenCase {
  id: string;
  description: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    description: 'Reject unauthenticated order creation',
    collectionPath: '/orders/order_unauth',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'anon', total: 42 },
  },
  {
    id: 'DD-02',
    description: 'Reject unverified admin email spoof on product update',
    collectionPath: '/products/mamra-almonds',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    description: 'Reject order creation claiming another userId',
    collectionPath: '/orders/order_spoof',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'victim_uid' },
  },
  {
    id: 'DD-04',
    description: 'Reject shadow field isAdmin on user profile creation',
    collectionPath: '/users/userA',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'userA', displayName: 'Alice', isAdmin: true },
  },
  {
    id: 'DD-05',
    description: 'Reject cross-user PII read on /users/{other}/private/info',
    collectionPath: '/users/userB/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    description: 'Reject unscoped list query on /orders',
    collectionPath: '/orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    description: 'Reject orphaned private info before parent user exists',
    collectionPath: '/users/userA/private/info',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    description: 'Reject backdated createdAt timestamp on order',
    collectionPath: '/orders/order_backdate',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    description: 'Reject non-admin modification of terminal delivered order',
    collectionPath: '/orders/order_delivered',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'cancelled' },
  },
  {
    id: 'DD-10',
    description: 'Reject negative order total tampering',
    collectionPath: '/orders/order_negative',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { total: -50 },
  },
  {
    id: 'DD-11',
    description: 'Reject oversized (>128 chars) document ID',
    collectionPath: `/orders/${'a'.repeat(160)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    description: 'Reject client self-promotion in /admins/{uid}',
    collectionPath: '/admins/userA',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'userA' },
  },
];
