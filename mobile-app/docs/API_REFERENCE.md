# House Of Munch — Verified Backend API Reference (Owner Mobile App)

All endpoints below were inspected directly from `backend/src/` (global prefix: `/api/v1`, configured in `backend/src/app.setup.ts`).

## Base URL & Transport
- Default NestJS port: `3000` (`backend/src/main.ts`)
- Global prefix: `/api/v1`
- Validation: `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`
- CORS: `backend/src/common/config/cors.config.ts` permits requests with **no `Origin` header** (native Android apps) and explicitly allows `Authorization`, `Content-Type`, `Accept`, and `Idempotency-Key`.

---

## 1. Authentication (`backend/src/auth/auth.controller.ts`)

| Method | Path | Role / Guard | Rate Limit | Body / Notes |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/auth/admin/login` | Public (enforces `Role.ADMIN`) | 5 / 60s | `{ email, password }` → returns `SessionView`; currently sets `hom_access` & `hom_refresh` HttpOnly cookies only |
| `POST` | `/api/v1/auth/refresh` | Refresh cookie | 20 / 60s | Reads `hom_refresh` cookie, rotates session family, sets fresh cookies, returns `SessionView` |
| `POST` | `/api/v1/auth/logout` | Any | — | Reads cookies, revokes session, clears cookies |
| `GET` | `/api/v1/auth/session` | Optional | 600 / 60s | Quiet probe returning `{ authenticated, session }` without HTTP 401 |
| `GET` | `/api/v1/auth/me` | `JwtAuthGuard` | — | Accepts `hom_access` cookie **OR** `Authorization: Bearer <token>`; returns `SessionView` |
| `PATCH` | `/api/v1/auth/me` | `JwtAuthGuard` | — | `{ name }` |
| `POST` | `/api/v1/auth/staff/password/change` | `ADMIN` / `MANAGER` | 5 / 60s | `{ currentPassword, newPassword, confirmPassword }` |

> Note: No Manager/Customer registration or login endpoints are used by the Owner Android App.

---

## 2. Admin Orders (`backend/src/orders/orders.controller.ts`)

All endpoints require `@UseGuards(JwtAuthGuard, RolesGuard)` and `@Roles(Role.ADMIN)`.

| Method | Path | Query / Body | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/admin/orders` | `status?`, `archived?` (`boolean`), `search?`, `page?`, `limit?` (1..100) | Lists orders (excludes archived by default) |
| `GET` | `/api/v1/admin/orders/:idOrNumber` | — | Returns full `OrderView` (supports Mongo ObjectId or `HOM-...` order number) |
| `PATCH` | `/api/v1/admin/orders/:idOrNumber/status` | `{ status, reason?, note? }` | Single state-machine endpoint for **accept, reject, cancel, start prep, mark ready, and complete** |
| `PATCH` | `/api/v1/admin/orders/:idOrNumber/prep-time` | `{ addMinutes }` (`1..10` int) | Extends prep time up to configured cap (default 10 mins) and updates `estimatedReadyAt` if `PREPARING` |
| `POST` | `/api/v1/admin/orders/:idOrNumber/cancel` | `{ reason? }` | Convenience wrapper transitioning to `CANCELLED` |
| `PATCH` | `/api/v1/admin/orders/:idOrNumber/delivery` | `{ booked, partnerLabel?, trackingReference?, notes? }` | Updates manual external courier dispatch record |
| `DELETE` | `/api/v1/admin/orders/:orderId` | — | Soft-delete / archive order (`isArchived: true`) while keeping financial records |
| `POST` | `/api/v1/admin/orders/:orderId/restore` | — | Restores archived order to active list |

### Order Lifecycle Enums (`backend/src/orders/enums/order.enum.ts`)
- `OrderLifecycleStatus`: `PENDING_PAYMENT`, `PENDING_ACCEPTANCE`, `CONFIRMED`, `PREPARING`, `READY`, `COMPLETED`, `CANCELLED`, `REJECTED`
- `OrderPaymentStatus`: `PENDING`, `PAID`, `FAILED`, `REFUND_PENDING`, `REFUNDED`

### Allowed Transitions (`ALLOWED_ORDER_TRANSITIONS`)
| From Status | Allowed Next Statuses | Operational Meaning |
| --- | --- | --- |
| `PENDING_PAYMENT` | `CANCELLED`, `REJECTED` | Razorpay payment verification moves this to `PENDING_ACCEPTANCE` internally |
| `PENDING_ACCEPTANCE` | `CONFIRMED`, `CANCELLED`, `REJECTED` | New / Awaiting Acceptance (Accept → `CONFIRMED`) |
| `CONFIRMED` | `PREPARING`, `CANCELLED`, `REJECTED` | Accepted — Waiting for Preparation (Start Prep → `PREPARING`) |
| `PREPARING` | `READY` | Kitchen sets `preparingAt` + `estimatedReadyAt`; Mark Ready → `READY` |
| `READY` | `COMPLETED` | Ready for Pickup; Complete Order → `COMPLETED` |
| `COMPLETED` | `[]` | Terminal |
| `CANCELLED` | `[]` | Terminal |
| `REJECTED` | `[]` | Terminal |

---

## 3. Payment → Order Confirmation Trigger (`backend/src/payments/payments.service.ts`)
- After Razorpay signature / webhook verification succeeds, `PaymentsService`:
  1. Atomically transitions order `PENDING_PAYMENT` → `PENDING_ACCEPTANCE` with `paymentStatus: PAID`, `razorpayPaymentId`, `paymentMethod`.
  2. Clears the customer's cart.
  3. Calls `publishPaymentSideEffects("order:confirmed", view, "PAYMENT_CONFIRMED")`.
  4. `OrdersRealtimeService` broadcasts both `order:confirmed` and `admin:order_incoming` to room `role:admin`, and `kitchen:order_updated` to room `role:kitchen`.

---

## 4. Admin Dashboard, Analytics, Payments & Delivery (`backend/src/dashboard/dashboard.controller.ts`)

All endpoints require `@Roles(Role.ADMIN)`.

| Method | Path | Query | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/admin/dashboard` | `from?`, `to?` (`YYYY-MM-DD`) | Store status, order counts (excludes archived), revenue KPIs, menu summary, customer summary, popular items, recent orders |
| `GET` | `/api/v1/admin/analytics` | `from?`, `to?` | Revenue analytics, category breakdown, top products, daily series |
| `GET` | `/api/v1/admin/analytics/export` | `from?`, `to?` | Formula-safe CSV export |
| `GET` | `/api/v1/admin/payments` | `paymentStatus?`, `search?`, `page?`, `limit?` | Paginated Razorpay ledger & settlement summary |
| `GET` | `/api/v1/admin/delivery` | `search?`, `page?`, `limit?` | Active dispatchable orders queue |

---

## 5. In-App Notifications (`backend/src/notifications/notifications.controller.ts`)

Requires `JwtAuthGuard` (scoped automatically to current user's role).

| Method | Path | Body / Query | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/notifications` | `filter?`, `page?`, `limit?` | Persistent notification feed + `unreadCount` |
| `GET` | `/api/v1/notifications/unread-count` | — | `{ unreadCount }` |
| `PATCH` | `/api/v1/notifications/:id/read` | `{ read?: boolean }` | Marks single notification read/unread |
| `POST` | `/api/v1/notifications/read-all` | — | Marks all visible notifications read |

### Push Notifications Status
- **Not currently implemented** in `backend/`. No Firebase Admin SDK, FCM token schema, or Expo push token endpoints exist yet.

---

## 6. Socket.IO Realtime Events (`backend/src/realtime/orders.gateway.ts` & `orders-realtime.service.ts`)

- Namespace: `/realtime`
- Handshake auth: accepts `hom_access` cookie, `handshake.auth.token`, **or** `Authorization: Bearer <token>`.
- Room joined for `Role.ADMIN`: `role:admin` and `role:kitchen`.
- **Server → Client events**:
  - `realtime:ready` → `{ userId, role }`
  - `auth:error` → `{ message }` (followed by disconnect)
  - `order:created` → `{ order: OrderView }`
  - `order:confirmed` → `{ order: OrderView }`
  - `admin:order_incoming` → `{ order: OrderView }` (triggered on verified payment)
  - `order:updated` → `{ order: OrderView }`
  - `kitchen:order_updated` → `{ event, order: KitchenQueueRealtimeView }`
  - `notification:new` → `{ notification }`
- **Client → Server events**:
  - `order:subscribe` → `{ orderIdOrNumber }`
  - `realtime:sync` → `{ since?: ISOString }`
