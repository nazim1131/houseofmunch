# House Of Munch — Owner Android App (`mobile-app/`)

Independent **Owner-only** React Native + Expo + TypeScript Android application connecting to the existing House Of Munch NestJS backend.

> **Current status:** Phase 1 Complete — Project setup, navigation shell, API/Socket foundations, theme tokens, and verified backend API/auth documentation. No authentication logic, dashboard data fetching, order management mutations, or Firebase push notifications are active yet.

## Requirements
- Node.js 20+ (tested on local environment)
- npm 10+
- For Android emulator testing: Android Studio + Android SDK (`ANDROID_HOME` configured)
- For physical phone testing: Expo Go or a Development Build via EAS Build

## Environment Setup
1. Copy `.env.example` to `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Update `EXPO_PUBLIC_API_BASE_URL` and `EXPO_PUBLIC_SOCKET_URL`:
   - **Android Emulator** → `http://10.0.2.2:3000/api/v1` and `http://10.0.2.2:3000`
   - **Physical Android Phone (same Wi-Fi)** → `http://<YOUR_PC_LAN_IP>:3000/api/v1` and `http://<YOUR_PC_LAN_IP>:3000`
   - **Production** → `https://<your-api-domain>/api/v1` and `https://<your-api-domain>`

Never place JWT secrets, MongoDB URIs, Razorpay secrets, Brevo API keys, or Firebase service account keys inside `.env` or any file in `mobile-app/`.

## Common Commands (run inside `mobile-app/`)
```powershell
npm install            # Install mobile-only dependencies
npm run start          # Start Expo dev server
npm run android        # Start Expo and open Android emulator/device
npm run typecheck      # Run TypeScript strict typecheck
npm run config:check   # Validate resolved public Expo config
npm run doctor         # Run Expo SDK compatibility checks
```

## Documentation
- [docs/API_REFERENCE.md](./docs/API_REFERENCE.md) — Verified backend endpoints, order state machine, payment trigger, and Socket.IO events.
- [docs/AUTH_ARCHITECTURE.md](./docs/AUTH_ARCHITECTURE.md) — Current web cookie auth analysis & Phase 2 mobile token architecture proposal.

## Architecture Isolation
This project lives solely inside `mobile-app/` with its own `package.json`, `package-lock.json`, `node_modules/`, and `app.json`. It never modifies the root web frontend or `backend/`.
