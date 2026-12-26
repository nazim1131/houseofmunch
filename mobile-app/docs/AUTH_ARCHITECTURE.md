# House Of Munch — Mobile Authentication Architecture Proposal

> **Status:** Investigation & Proposal ONLY (Phase 1). **Zero backend authentication changes were made.**

## 1. Current Web Authentication Behaviour (Verified from Source)
- `AuthTokenService` (`backend/src/auth/services/auth-token.service.ts`):
  - Signs separate JWTs for access (`typ: "access"`, default 15 min, `JWT_ACCESS_SECRET`) and refresh (`typ: "refresh"`, default 7 days, `JWT_REFRESH_SECRET`).
  - Issuer: `house-of-munch-api`, Audience: `house-of-munch-clients`.
  - Sets `HttpOnly`, `SameSite`, `Secure` cookies: `hom_access` (Path `/`) and `hom_refresh` (Path `/api/v1/auth`).
- `SessionService` (`backend/src/auth/services/session.service.ts`):
  - Stores SHA-256 hash of every refresh token in MongoDB collection `refresh_sessions` with `sessionId`, `familyId`, `userId`, `role`, `expiresAt`, `revokedAt`, `replacedBySessionId`.
  - Enforces **strict refresh token rotation** and **reuse detection** (revokes the entire session family on replay).
- **What ALREADY works for native mobile apps**:
  - `JwtAuthGuard` (`backend/src/auth/guards/auth.guards.ts`) accepts `Authorization: Bearer <accessToken>` if no cookie is present.
  - `OrdersGateway` (`backend/src/realtime/orders.gateway.ts`) accepts `handshake.auth.token` and `Authorization: Bearer <accessToken>`.
  - CORS allows requests with no `Origin` header and allows the `Authorization` header.
- **What is MISSING for native mobile apps**:
  - `POST /api/v1/auth/admin/login`, `POST /api/v1/auth/refresh`, and `POST /api/v1/auth/logout` currently return/read tokens **only via HttpOnly cookies**. They do not return `{ accessToken, refreshToken }` in JSON or accept `{ refreshToken }` in the request body.

## 2. Recommended Backend Changes for Phase 2 (Approval Required)
Use **additive, opt-in mobile endpoints** so the existing web cookie flow stays 100% untouched:

1. `POST /api/v1/auth/admin/mobile/login` (throttled `5/60s`, enforces `Role.ADMIN`):
   - Validates `{ email, password }` using existing `AuthService.loginStaff(email, password, Role.ADMIN)`.
   - Returns `{ session: SessionView, accessToken, refreshToken, expiresInSeconds }` in JSON body (does NOT set browser cookies).
2. `POST /api/v1/auth/mobile/refresh` (throttled `20/60s`):
   - Validates `{ refreshToken }` via existing `AuthService.refresh(refreshToken)`.
   - Enforces the exact same MongoDB rotation & reuse-detection family logic.
   - Returns `{ session: SessionView, accessToken, refreshToken, expiresInSeconds }`.
3. `POST /api/v1/auth/mobile/logout`:
   - Accepts `{ refreshToken }` (and/or `Authorization: Bearer <accessToken>`).
   - Revokes the session in `refresh_sessions`.

> Alternative: reusing `/auth/admin/login` with an `X-Client-Platform: mobile` header is possible, but dedicated `/mobile/*` endpoints are cleaner, self-documenting in Swagger, and prevent accidental token leakage to web JS if a header were ever misapplied.

## 3. Token & Session Lifecycle on Android
1. Owner enters existing Owner Admin email & password on the Login screen.
2. App stores `accessToken` and `refreshToken` exclusively in **Expo SecureStore** (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`). Never use `AsyncStorage`.
3. Axios request interceptor attaches `Authorization: Bearer <accessToken>` on every API call.
4. On `401`, a single-flight mutex calls `POST /api/v1/auth/mobile/refresh` with the stored `refreshToken`, atomically saves the rotated pair in SecureStore, and replays queued requests.
5. On refresh failure (`401`/`403`), SecureStore is cleared, Socket.IO disconnects, React Query cache resets, and user is redirected to `/login`.
6. Socket.IO `/realtime` connects with `auth: { token: accessToken }` and refreshes auth payload on reconnect after token rotation.
7. Explicit Logout calls `/auth/mobile/logout`, disconnects Socket.IO, clears SecureStore, and clears React Query cache.

## 4. Security Implications & Web Compatibility
- **Zero impact on web**: Existing cookie endpoints, CSRF/SameSite settings, and `AuthController` web flows remain completely unchanged.
- **No extra Owner account**: Authenticates against the exact same MongoDB `users` record (`Role.ADMIN`).
- **Instant revocation**: Disabling the account, changing password, or revoking sessions immediately blocks both REST and Socket.IO access because `JwtAuthGuard` and `OrdersGateway` check `sessionService.isSessionActive(sid)`.
- **No secrets in APK**: Mobile app holds only `EXPO_PUBLIC_API_BASE_URL` and `EXPO_PUBLIC_SOCKET_URL`.
- **Transport security**: Production builds MUST enforce HTTPS (`https://`) — Android cleartext HTTP should only be used for local development (`10.0.2.2` / LAN IP).
