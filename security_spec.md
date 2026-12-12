# Firestore Security Specification

## 1. Data Invariants
1. Every customer document under `/users/{userId}/customers/{customerId}` belongs strictly to the authenticated and email-verified user matching `userId` and `ownerId`.
2. Every order document under `/users/{userId}/orders/{orderId}` belongs strictly to the authenticated and email-verified user matching `userId` and `ownerId`, and MUST reference an existing customer document (`customerId`) under `/users/{userId}/customers/{customerId}`.
3. PII fields (`firstName`, `lastName`, `email`, `phone`, `addressLine1`, `addressLine2`, `city`, `state`, `postalCode`) are never readable by any other authenticated or unauthenticated user.
4. `ownerId`, `createdAt`, and an order's `customerId` / `orderNumber` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. Orders in terminal states (`completed` or `cancelled`) cannot be modified via `update`.

## 2. Dirty Dozen Adversarial Payloads
1. **Unauthenticated read/write**: `auth = null` attempting `get` or `create` on `/users/u1/customers/c1` -> `PERMISSION_DENIED`.
2. **Unverified email write**: `auth = { uid: 'u1', token: { email_verified: false } }` attempting `create` -> `PERMISSION_DENIED`.
3. **Cross-tenant PII read (`get`)**: `auth = { uid: 'u2', token: { email_verified: true } }` reading `/users/u1/customers/c1` -> `PERMISSION_DENIED`.
4. **Cross-tenant `list` scraping**: `auth = { uid: 'u2', token: { email_verified: true } }` listing `/users/u1/orders` -> `PERMISSION_DENIED`.
5. **Identity spoofing (`ownerId` mismatch)**: `auth = { uid: 'u1' }` creating `/users/u1/customers/c1` with `ownerId: 'u2'` -> `PERMISSION_DENIED`.
6. **Shadow / Ghost field injection**: `create` or `update` payload containing `{ ..., isAdmin: true }` -> `PERMISSION_DENIED`.
7. **Orphaned order creation**: Creating `/users/u1/orders/o1` with a non-existent `customerId: 'missing-cust'` -> `PERMISSION_DENIED`.
8. **ID poisoning**: Document ID exceeding 128 chars or containing invalid symbols (`c1$bad`) -> `PERMISSION_DENIED`.
9. **String resource exhaustion**: `notes` exceeding 1,000 chars or `firstName` exceeding 80 chars -> `PERMISSION_DENIED`.
10. **Client-forged timestamp**: `create` with `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
11. **Immutable field mutation**: `update` changing `ownerId`, `createdAt`, `customerId`, or `orderNumber` -> `PERMISSION_DENIED`.
12. **Terminal order state tampering**: `update` changing `status` or `customerTotal` on an order whose existing `status` is `'completed'` or `'cancelled'` -> `PERMISSION_DENIED`.
