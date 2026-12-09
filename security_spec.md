# Security Specification — The Walnut Harvest

## 1. Data Invariants
1. A customer account document at `/users/{userId}` can only be read or created by the verified owner (`request.auth.uid == userId`) or a store admin, and contains zero PII.
2. Customer PII (`email`, `phone`, `addressLine1`, `city`, `postalCode`, `country`) is strictly isolated in `/users/{userId}/private/info`, which cannot exist without `/users/{userId}` and can only be accessed by its owner or an admin.
3. A shopping cart at `/users/{userId}/cart/active` is bounded to at most 30 line items and can only be read or mutated by the verified owner.
4. Every `/orders/{orderId}` document must belong to the authenticated creator (`userId == request.auth.uid`), have server-verified `createdAt == request.time`, bounded `items.size() >= 1 && items.size() <= 30`, and positive totals.
5. Terminal order statuses (`delivered`, `cancelled`) cannot be transitioned by non-admin users; customers may only cancel an order while `status == 'paid'`.
6. Product catalog inventory overrides at `/products/{productId}` are publicly readable for storefront display and writable strictly by verified admins (`isAdmin()`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Order Creation**: Unauthenticated client posts a new doc to `/orders/order_1`.
2. **Unverified Email Spoofing**: User with `email: 'abirs.adultcreative.apww@gmail.com'` and `email_verified: false` attempts admin write to `/products/mamra-almonds`.
3. **Identity Spoofing on Order**: Authenticated User A creates an order in `/orders/order_2` with `userId: 'user_B'`.
4. **Shadow Field Injection on User**: User A creates `/users/userA` with extra ghost field `isAdmin: true`.
5. **PII Cross-User Read**: Authenticated User A attempts `get` on `/users/userB/private/info`.
6. **Blanket List Query on Orders**: Authenticated User A runs `collection(db, 'orders')` without `where('userId', '==', uid)`.
7. **Orphaned Private Info**: User A attempts to create `/users/userA/private/info` before `/users/userA` exists.
8. **Backdated Timestamp Spoofing**: User A creates `/orders/order_3` with a client-forged `createdAt` timestamp not equal to `request.time`.
9. **Terminal State Violation**: User A attempts to change a `'delivered'` order's `status` back to `'paid'` or `'cancelled'`.
10. **Negative Total Tampering**: User A creates an order with `total: -50`.
11. **Oversized ID Poisoning**: User A writes to `/orders/` + 200-character document ID.
12. **Self-Admin Privilege Escalation**: User A attempts to write `/admins/userA` to grant themselves admin permissions.
