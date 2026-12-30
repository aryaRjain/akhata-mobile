# Akhata Mobile

[![Expo](https://img.shields.io/badge/Expo-~58.1.3-000020?logo=expo&logoColor=white)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React%20Native-0.88.2-61DAFB?logo=react&logoColor=black)](https://reactnative.dev)
[![React](https://img.shields.io/badge/React-19.3.0-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-~6.0.3-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Akhata Mobile is a cross-platform accounting, invoicing, and packing-size inventory client built with Expo, React Native, Expo Router, and TypeScript. It targets Android, iOS, and Web from a single codebase, persists data locally with `@react-native-async-storage/async-storage`, and synchronizes in real time with a companion self-hosted Node.js backend via HTTP and Server-Sent Events (SSE).

---

## Table of Contents

- [Problem Statement & Intended Users](#problem-statement--intended-users)
- [Implemented Features](#implemented-features)
- [Technology Stack](#technology-stack)
- [Application Architecture](#application-architecture)
- [Project Directory Structure](#project-directory-structure)
- [Prerequisites](#prerequisites)
- [Installation & Setup](#installation--setup)
- [Environment Variables & Runtime Configuration](#environment-variables--runtime-configuration)
- [Running on Android, iOS, and Web](#running-on-android-ios-and-web)
- [Testing & Development Commands](#testing--development-commands)
- [Data Storage & Privacy](#data-storage--privacy)
- [Current Development Status](#current-development-status)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Maintainer](#maintainer)

---

## Problem Statement & Intended Users

Small wholesale traders and box/packaging distributors often track party ledgers, multi-line sales and purchase vouchers, packing-size box stock, and cash/bank receipts across phones and office computers. Spreadsheet-only workflows make it easy to lose track of opening-balance roll-forwards, oversell specific packing sizes, or create conflicting copies between devices.

Akhata Mobile is designed for:

- **Small business owners** managing party accounts, annual April–March financial years, staff access, and business settings.
- **Billing and operations staff** recording sales, purchases, receipts, payments, journal vouchers, and Uchlak entries from Android phones or a web browser against a shared office server.

---

## Implemented Features

All business logic is written in TypeScript using **integer paise** (`100` paise = `₹ 1.00`) and timezone-free `YYYY-MM-DD` calendar days.

| Module | Route(s) | Implemented Capabilities |
| :--- | :--- | :--- |
| **Home** | `/` | Seven-row menu (`Employee`, `Products`, `Accounts`, `Transactions`, `Reports`, `Change Password`, `Settings`) with Akhata branding. |
| **Master Data** | `/accounts`, `/products`, `/employee` | Full CRUD, duplicate prevention, linked-voucher delete protection, custom pickers with search, numeric `#` toggle, favorites, and `0-9` / `A-Z` rails. Accounts support 9 groups; products support customer links and UoM (`CTN`, `DOZ`, `DRM`, `FTS`, `GGR`, `GMS`). |
| **Sales & Purchase** | `/transactions/sales`, `/transactions/purchase` | `Box / Bag`, `Packing Size`, `Unit`, and `Rate` inputs with custom numeric keypad; `Amount = Box / Bag × Unit × Rate` (scaled-integer `BigInt` half-up rounding once per line); live available box count beside the selected product; client doc number/date on Purchase; `Non Verified` / `Verified` lists; multi-line voucher list (`List`), duplicate-save protection, and `Share` A2 PDF export. |
| **Receipts & Payments** | `/transactions/receipts`, `/transactions/payments` | Bank/Cash header picker, positive integer-paise account lines, live account balance preview, read-only Statement shortcut preserving the active draft, narration, `List / New / Delete / Save`. |
| **JV & Uchlak** | `/transactions/jv`, `/transactions/uchlak` | Balanced Journal Vouchers (`Debit === Credit` validation showing exact `₹` difference when unbalanced, `Direct Transfer` toggle) and Uchlak (`Jama` / `Udhar` isolated tabs, `YYYY-MM-DD` date, single centered `Save`). |
| **Unified Posting Engine** | `postingEngine.ts` | Projects saved, edited, and deleted vouchers across Statements, Balances, Registers, and live account balance previews. |
| **Inventory & Stock Enforcement** | `/reports/inventory` | Tracks boxes/bags by `(productId, packDim1)` so renames preserve stock and differing `Unit` values share packing-size stock. Purchases add stock; Sales subtract stock; edits/deletions that would drive stock negative are blocked with `"insufficient stock available"`. |
| **Reports** | `/reports/ledger`, `/reports/statement`, `/reports/registers`, `/reports/balances`, `/reports/balances/output` | Account Statement (`Pending` / `Verified` tabs, opening balance roll-forward, Indian number grouping, `0 Cr` format); April–March monthly Registers; Balances report with search, group/sign filters, A–Z scrubber, group-wise Summary modal, and inline `Ledger` shortcut. |
| **Financial Years** | `/settings` | April–March financial-year switcher, **Create New Financial Year**, idempotent **Transfer Balances** and **Transfer Stock Inventory** between years, per-year voucher/opening isolation with shared masters, and **Delete Financial Year** with pre-delete transfer/count warnings. |
| **A2 PDF Generation & Share** | `a2PdfGenerator.ts`, `printPdf.ts`, `printTemplates.ts` | Replaces `Print` with `Share` across Sales/Purchase, Statement, and Balances. Portrait `420 × 594 mm` (`1190.55 × 1683.78 pt`) and landscape `594 × 420 mm` (`1683.78 × 1190.55 pt`) PDFs; native Android/iOS Sharesheet via `expo-sharing`, Web Share API with PDF download fallback on Web. |
| **Authentication, Sync & AMC** | `AuthAndAmcGate.tsx`, `syncClient.ts`, `connectionProfiles.ts` | Mandatory sign-in gate, server-persisted password changes (`Current Password`, `New Password`, confirmation), remembered sessions (`expo-secure-store` on native, metadata + `HttpOnly` cookie on Web), `Local Testing` / `Office Server` connection profiles, **Test Connection**, real-time SSE sync, offline mutation queue, and annual AMC license status/renewal UI. |
| **Form UX & Navigation Guards** | `useUnsavedNavigationGuard.ts`, `useKeyboardBottomInset.ts` | Modal-first Back dismissal, dirty-form discard confirmation across hardware/header/browser Back, and `KeyboardAvoidingView` + safe-area-aware scrolling across forms with text inputs while preserving the custom numeric keypad on line-item dialogs. |

---

## Technology Stack

Versions match [`package.json`](package.json):

| Layer | Technology | Version |
| :--- | :--- | :--- |
| Framework | Expo | `~58.1.3` |
| UI Runtime | React / React Native / React Native Web | `19.3.0` / `0.88.2` / `~0.21.4` |
| Language | TypeScript (`strict: true`, React Compiler enabled) | `~6.0.3` |
| Navigation | Expo Router (typed routes) | `~58.1.0` |
| Local Persistence | `@react-native-async-storage/async-storage` | `2.2.0` |
| Secure Credentials | `expo-secure-store` | `~58.0.4` |
| PDF & Sharing | `expo-print` / `expo-sharing` | `~58.0.9` / `^58.0.24` |
| Animations & Gestures | `react-native-reanimated` / `react-native-gesture-handler` | `4.7.1` / `~3.3.0` |
| Linting | ESLint / `eslint-config-expo` | `^9.0.0` / `~58.0.4` |
| Automated Tests | `tsc -p tsconfig.test.json` + Node built-in test runner (`node --test`) | Node.js built-in |

---

## Application Architecture

All application state lives in `LedgerStateContext`, which sits behind `AuthAndAmcGate`. Domain calculations, inventory enforcement, financial-year transfers, PDF generation, and storage serialization are implemented as pure TypeScript modules under `src/features/ledger/` so they run directly in Node.js unit tests without a React Native runtime.

```mermaid
flowchart TB
    subgraph UI["Expo Router Screens (src/app & src/features/ledger/screens)"]
        Gate["AuthAndAmcGate (Sign-In & AMC)"]
        Screens["Home / Masters / Transactions / Reports / Settings"]
    end

    subgraph State["State & Hooks"]
        Ctx["LedgerStateContext"]
        Guards["useUnsavedNavigationGuard & useKeyboardBottomInset"]
    end

    subgraph Domain["Pure TypeScript Domain Layer"]
        Math["ledgerMath, salesPurchase, receiptPayment, jvUchlak, reportsMath"]
        Engine["postingEngine, inventory, financialYears"]
        Pdf["a2PdfGenerator, printTemplates, printPdf"]
    end

    subgraph Persistence["Storage & Sync"]
        Store["storage.ts (AsyncStorage, versioned JSON)"]
        AuthStore["authSessionStorage.ts (SecureStore / Web metadata)"]
        Profiles["connectionProfiles.ts (Local / Office Server)"]
        Sync["syncClient.ts (HTTP + SSE)"]
    end

    Server["Companion Akhata Sync Server (external repo/folder)"]

    Gate --> Screens
    Screens --> Ctx
    Screens --> Guards
    Ctx --> Math
    Ctx --> Engine
    Screens --> Pdf
    Ctx --> Store
    Ctx --> AuthStore
    Ctx --> Profiles
    Ctx --> Sync
    Sync <--> Server
```

---

## Project Directory Structure

```text
akhata-mobile/
├── assets/images/               # App icon and logo (akhata.png)
├── scripts/reset-project.js     # Default Expo template reset helper
├── src/
│   ├── app/                     # Expo Router file-based routes
│   │   ├── _layout.tsx          # Root Stack layout and providers
│   │   ├── index.tsx            # Home screen
│   │   ├── accounts.tsx         # Accounts master
│   │   ├── products.tsx         # Products master
│   │   ├── employee.tsx         # Employees master
│   │   ├── change-password.tsx  # Server-backed password change
│   │   ├── settings.tsx         # Settings, Financial Years, Sync, AMC
│   │   ├── transactions/        # Menu, Sales, Purchase, Receipts, Payments, JV, Uchlak
│   │   └── reports/             # Menu, Ledger, Statement, Registers, Inventory, Balances
│   └── features/ledger/
│       ├── LedgerStateContext.tsx
│       ├── a2PdfGenerator.ts    # Pure-TS multi-page A2 PDF 1.4 generator
│       ├── authSessionStorage.ts
│       ├── connectionProfiles.ts
│       ├── defaultStorageBackend.ts
│       ├── financialYears.ts
│       ├── inventory.ts
│       ├── jvUchlak.ts
│       ├── ledgerMath.ts
│       ├── masterData.ts
│       ├── postingEngine.ts
│       ├── printPdf.ts          # Native Sharesheet & Web Share / download
│       ├── printTemplates.ts    # A2 HTML templates & PDF specs
│       ├── receiptPayment.ts
│       ├── reportsMath.ts
│       ├── salesPurchase.ts
│       ├── sampleData.ts        # Synthetic test fixtures
│       ├── settingsAndPassword.ts
│       ├── storage.ts           # Versioned durable local store
│       ├── syncClient.ts        # Auth, mutations, SSE, AMC client
│       ├── theme.ts             # Akhata color tokens & layout metrics
│       ├── types.ts
│       ├── components/          # Shared modals, pickers, switches, AuthAndAmcGate
│       ├── hooks/               # Unsaved navigation guard & keyboard inset hook
│       ├── screens/             # Screen implementations
│       └── __tests__/           # 12 standalone + 2 integration test files + node-test.d.ts
├── app.json                     # Expo app manifest (name, bundle IDs, plugins)
├── eslint.config.js
├── LICENSE
├── package.json
├── PROGRESS.md                  # Detailed milestone log and domain assumptions
├── tsconfig.json
└── tsconfig.test.json           # Compiles domain + test files for Node runner
```

---

## Prerequisites

- **Node.js** 20 or newer (tested with Node `v24.20.0`) and **npm**
- **Git**
- For **Android** native builds/runs: Android SDK + JDK 17 or JDK 21 (or Expo Go for development preview)
- For **iOS** native builds/runs: macOS with Xcode and CocoaPods
- For **sign-in and multi-device sync**: a running instance of the companion Akhata HTTP/SSE backend (not included in this repository)

---

## Installation & Setup

1. Clone the repository:

   ```bash
   git clone https://github.com/aryaRjain/akhata-mobile.git
   cd akhata-mobile
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Start the development server:

   ```bash
   npx expo start
   ```

---

## Environment Variables & Runtime Configuration

This client **does not read any `.env` or `EXPO_PUBLIC_*` environment variables** in `src/`. Backend connection details are configured at runtime inside the app under **Server connection** (on the Sign-In screen) or **Settings → Connection Profiles**:

| Profile | Default Value | Notes |
| :--- | :--- | :--- |
| **Local Testing** | `http://localhost:4000` | Use `http://localhost:4000` for a browser on the same machine, or `http://<LAN-IP>:4000` for a physical phone on the same Wi-Fi. HTTP is permitted for loopback and private LAN addresses. |
| **Office Server** | Same HTTPS origin on Web; blank until configured on native | Enter your HTTPS URL (e.g., `https://akhata.example.com`). Do not include the internal Node port (`:4000`). Certificate verification remains enabled. |

Use **Save** and **Test Connection** to verify connectivity before signing in.

---

## Running on Android, iOS, and Web

| Target | Command |
| :--- | :--- |
| Interactive launcher (Expo Go / dev client) | `npm start` |
| Android (native build & run) | `npm run android` |
| iOS (native build & run, macOS only) | `npm run ios` |
| Web (local dev server) | `npm run web` |
| Web (static export to `dist/`) | `npx expo export --platform web` |

> **Note:** Native Android and iOS builds require prebuilding (`npx expo prebuild`) or an existing `/android` / `/ios` directory, which are excluded from Git via `.gitignore`.

---

## Testing & Development Commands

All scripts are defined in [`package.json`](package.json):

| Command | Purpose |
| :--- | :--- |
| `npm run typecheck` | Runs `tsc --noEmit` across the entire app. |
| `npm run lint` | Runs `expo lint` (ESLint with `eslint-config-expo`). |
| `npm test` / `npm run test:standalone` | Compiles `tsconfig.test.json` to `.test-dist/` and executes the 12 standalone test files via `node --test` (no external backend required). |
| `npm run test:integration` | Compiles `tsconfig.test.json` and runs the 2 backend integration test files (`connectionProfiles.test.ts`, `authAndAmc.test.ts`). Requires the companion Akhata backend at `../server/src/server.mjs`. |
| `npm run test:all` | Runs `npm run test:standalone` followed by `npm run test:integration`. |
| `npm run reset-project` | Default Expo template script to move starter code into `example/`. |

---

## Data Storage & Privacy

- **Local business cache:** Stored in `AsyncStorage` via a serialized, versioned JSON store (`src/features/ledger/storage.ts`), keeping business records scoped by `businessId` across server-address changes (`Local Testing` vs. `Office Server`).
- **Session credentials:**
  - **Android / iOS:** Stored via `expo-secure-store` (`akhata_auth_session_v4`).
  - **Web:** Only non-secret display metadata is kept in `AsyncStorage`; the secret session token is held by the backend's `HttpOnly` cookie.
- **Passwords:** Never persisted locally, never logged, and never bundled in source code. Password changes are sent directly to the backend and cleared from form state only after server confirmation.
- **Transient state:** Unsaved voucher drafts, open modals, and filter/navigation state remain in React memory only.
- **Exports:** A2 PDFs generated on Android/iOS are written to the app cache directory and handed to the OS Sharesheet via `expo-sharing`. Sharing does not create duplicate vouchers or alter stock.

---

## Current Development Status

**Implemented and verified via automated tests:**

- Core accounting modules (`Accounts`, `Products`, `Employee`, `Sales`, `Purchase`, `Receipts`, `Payments`, `JV`, `Uchlak`).
- Packing-size inventory tracking (`Box / Bag`, `Packing Size`, `Unit`, `Rate`) with atomic insufficient-stock checks.
- Unified double-entry projection across Statements, Balances, Registers, and live account balances.
- April–March Financial Years with balance/stock carry-forward transfers and safe deletion rules.
- Multi-page A2 PDF generation (`a2PdfGenerator.ts`, `printTemplates.ts`) and `Share` integration.
- Server-backed password change, session management, connection profiles, SSE sync, and AMC UI.
- TypeScript check (`npm run typecheck`), ESLint (`npm run lint`), static Web export, standalone test suite (**58/58 tests**), and backend integration suite (**8/8 tests** when run alongside `../server`).

**Pending / requires further verification:**

- **Physical Android verification** of the native Sharesheet (`application/pdf` attachment opening cleanly in external PDF viewers) and soft-keyboard scrolling on long forms such as `Receipt → Narration`.
- **iOS verification** on a physical device or simulator.
- **Backend repository separation:** The companion Node.js sync/auth/AMC server is maintained outside this repository. Standalone checks (`npm run test:standalone`) run cleanly on a fresh checkout; integration tests (`npm run test:integration`) require the companion backend at `../server/src/server.mjs`.
- **Observed vendor rule confirmations:** `Direct Transfer` posting semantics on JV, `Jama`/`Udhar` accounting directions on Uchlak, and downstream effects of several observed Settings toggles (`Repeate Rate`, `Customer Produts only`, `Expenses`) remain explicitly documented as configurable/assumed rules in [`PROGRESS.md`](PROGRESS.md).

---

## Roadmap

Planned work based on existing milestones and documented open items in [`PROGRESS.md`](PROGRESS.md):

1. Complete physical-device Android and iOS testing for A2 PDF sharing, keyboard scrolling, and offline-to-online sync recovery.
2. Confirm remaining accounting rules (`JV Direct Transfer`, `Uchlak` directions, and Settings side effects such as `Repeate Rate` and `Expenses`).
3. Verify the GitHub Actions CI workflow (`.github/workflows/ci.yml`) on push and pull requests for `typecheck`, `lint`, and `test:standalone`.
4. Decouple or document the companion backend contract via a versioned OpenAPI/JSON schema specification.
5. Expand automated component/integration tests for native pickers and multi-screen navigation flows.

---

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines and [SECURITY.md](SECURITY.md) for responsible vulnerability disclosure.

Quick summary:

1. Fork the repository and create a branch from `main`.
2. Keep changes focused and follow the existing pure-domain architecture under `src/features/ledger/`.
3. Add or update unit tests in `src/features/ledger/__tests__/` for any calculation, validation, or storage change.
4. Run `npm run typecheck`, `npm run lint`, and `npm run test:standalone` locally (and `npm run test:integration` if you have the companion backend at `../server`).
5. Do not commit real customer data, passwords, session tokens, API keys, `.env` files, or compiled APK/AAB binaries.

---

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details. It retains upstream Expo template attribution alongside original contributions by Arya Jain.

---

## Maintainer

- **Arya Jain** — [@aryaRjain](https://github.com/aryaRjain)
- Repository: [github.com/aryaRjain/akhata-mobile](https://github.com/aryaRjain/akhata-mobile)
