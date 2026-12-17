# BroCheck — Gen Z Expense Roaster, Bill Splitter & UPI Pro App

**BroCheck** is an open-source, mobile-first Gen Z personal finance app built with React, Vite, a zero-dependency Node.js backend, and a native Android APK wrapper.

## Features
- **Broke Meter & Daily Safe-to-Spend Gauge:** Real-time budget health indicator (*Chill Mode* to *Kidney Danger*).
- **2-Second Quick Kharcha + AI Roast Engine:** Hinglish roast reactions across *Bestie*, *Desi Mummy*, and *Shark Tank* modes.
- **1-Click Friend Bill Split:** Equal bill splitting with instant WhatsApp funny reminders and `upi://pay` deep links.
- **Savings Goals & 7-Day No-Spend Challenge:** Track savings targets and build daily saving streaks.
- **Shareable Kharcha Wrapped Card:** Generate and download a Spotify-Wrapped-style PNG story card.
- **Customer & Admin Login + Merchant UPI Pro Checkout:** Customers can sign up and pay via UPI ID / QR + submit UTR; Admins can configure Merchant UPI ID, pricing, and approve Pro subscriptions.
- **Native Android APK (`android-brocheck-app`):** Offline-capable WebView shell with `upi://` and WhatsApp intent support plus PNG story card download to Android Downloads.

## Quick Start (Web & Node Server)
```bash
npm install
npm run build
npm start
```
Open `http://127.0.0.1:5173/` in your browser.

### Environment Variables
Copy `.env.example` to `.env` to customize `PORT`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `MERCHANT_UPI_ID`, and `BROCHECK_SECRET`.

## Build Android APK Locally
Requires JDK 17, Android SDK Platform 34 (`android.jar`), `aapt2`, `d8`, and `apksigner`:
```bash
cd android-brocheck-app
./build-apk.sh
```
The signed APK is generated at `android-brocheck-app/build/BroCheck.apk` and automatically built on CI via GitHub Actions (`.github/workflows/build-apk.yml`).

## License
MIT License — see [LICENSE](LICENSE).
