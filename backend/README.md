# House Of Munch Backend API

Standalone NestJS + TypeScript + MongoDB (Mongoose) backend for the House Of Munch platform.

## Prerequisites

- Node.js `>= 20.0.0` (verified on `v26.14.0`)
- `npm` `>= 10`
- MongoDB Atlas connection string (optional for Phase 5.1 local foundation startup; required for readiness and production)

## Installation

```bash
cd backend
npm install
```

## Environment Setup

1. Copy the template if `.env` does not exist:
   ```bash
   cp .env.example .env
   ```
2. Configure environment variables carefully:
   - `NODE_ENV`: `development`, `test`, or `production`
   - `PORT`: HTTP listen port (`3000` locally; injected automatically by Render)
   - `FRONTEND_URL`, `CUSTOMER_APP_URL`, `ADMIN_APP_URL`: Explicit CORS origins (`http://localhost:5173` in local development; `https://houseofmunch.in`, `https://order.houseofmunch.in`, `https://admin.houseofmunch.in` in production — never `*`)
   - `MONGODB_URI`: MongoDB Atlas SRV URI (`mongodb+srv://...`). Optional in `development`/`test` (database status reports `not_configured`); **required** in `production`.
   - `LOG_LEVEL`: `fatal | error | warn | log | debug | verbose`
   - `ENABLE_SWAGGER`: Keep unset/`false` in production unless explicitly gated.

## Development Startup

```bash
npm run dev
```

`npm run dev` starts NestJS with `--exec "node --dns-result-order=ipv4first"` in local development only. This ensures outbound calls (such as Brevo Transactional Email on dual-stack Windows workstations) prefer IPv4 first instead of rotating Windows temporary IPv6 addresses, without modifying OS network settings or altering production (`npm run start:prod`) DNS behavior.

If starting the built bundle manually in local development on a dual-stack Windows machine, pass the flag explicitly:

```powershell
node --dns-result-order=ipv4first dist/main
```

## Production Build & Startup (Render)

```bash
npm run build
npm run start:prod
```

## Verification Commands

```bash
npm run typecheck
npm run lint
npm run test
npm run test:e2e
```

## Health Check & Documentation URLs

- **Liveness:** `GET http://localhost:3000/api/v1/health`
- **Readiness:** `GET http://localhost:3000/api/v1/health/ready` (returns `200` when MongoDB is connected, `503` otherwise)
- **Swagger UI (non-production / `ENABLE_SWAGGER=true`):** `http://localhost:3000/api/docs`

## Next Manual Step — MongoDB Atlas Setup

1. Create a MongoDB Atlas cluster and database user with least-privilege access.
2. Allow network access (for Render IP allowlist / Atlas configuration).
3. Paste the `mongodb+srv://...` connection string into `backend/.env` (`MONGODB_URI=...`).
4. Restart `npm run dev` and confirm `GET /api/v1/health/ready` returns HTTP `200` with `database.status: "connected"`.

## Initial Admin Bootstrap (Protected Manual CLI)

Owner Admin accounts cannot be registered via public APIs. To provision the very first Admin account safely once `MONGODB_URI` is active:

```bash
cd backend
$env:BOOTSTRAP_ADMIN_NAME="House Of Munch Owner"
$env:BOOTSTRAP_ADMIN_EMAIL="owner@houseofmunch.in"
$env:BOOTSTRAP_ADMIN_PASSWORD="<12+-char strong password with upper/lower/digit>"
npm run bootstrap:admin
```

Subsequent Admin or Manager accounts are provisioned via the protected Admin endpoint `POST /api/v1/admin/staff`.

