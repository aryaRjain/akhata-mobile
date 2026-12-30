# mobile/PROGRESS.md — Phase 3A Standalone Android Preview

## Akhata branding

The standalone app now displays **Akhata**. Use the current colors in `src/features/ledger/theme.ts` for all new screens. The Phase 1 documents remain a reference for layout and behavior. The new palette supersedes their olive colors. Keep the existing control geometry, spacing and navigation. Use `AkhataLogo` with the supplied `assets/images/akhata.png` on Home and Reports. Preserve the package IDs and URL scheme for compatibility.

- Pastel orange `#F4B183` for actions, highlights and totals
- Peach `#FAE3CE` for the canvas and light text on charcoal
- Stone `#B9BAB5` for separators and borders
- Charcoal `#292929` for text, icons and the dark header

## Milestone Log
- **[Done] Setup:** Scaffolded Expo SDK 58 (`58.1.3`) + React Native (`0.88.2`) + TypeScript + Expo Router (`58.1.0`) project in `mobile/` (`com.aryajain.ledgerpreview`, scheme `ledgerpreview`, launcher name `Akhata`), configured the supplied A logo, and configured ESLint (`eslint-config-expo`).
- **[Done] Domain Math & Sample Data:** Implemented timezone-free `CalendarDay` (`YYYY-MM-DD`) utilities, integer paise arithmetic, Indian number grouping (`XX,XX,XXX`), 9 fictional accounts (`Debtors`, `Creditors`, `Bank/Cash`), and synthetic FY 2026–27 vouchers in `src/features/ledger/`.
- **[Done] Navigation & Screens (`S-01`, `S-03`, `S-13`, `S-14`):** Built single reusable entry point (`HomeScreen`), `ReportsScreen` with circular back button, `LedgerFilterScreen` (`A/c. Statement` filter, device Back), and `StatementScreen` (`Pending`/`Verified` tabs, `Doc # / Account / Amount` table, `Opening Balance`, `Total (N)` excluding opening, `Closing Balance`, `Refresh`/`PDF`/`Save`/`Close` action bar).
- **[Done] Pickers (`M-04`, `M-01`):** Built `DateRangePickerModal` (`From`, `To`, `Month`, `<`/`>` navigation, `Cancel`, `Next`, `Apply`, inverted-date guard) and `AccountPickerModal` (name/nickname/synthetic number search, `#` numeric keypad toggle, group chips, `Star` favorites filter, A–Z index rail, `Select All` reset, `New Ledger` preview notice).
- **[Done] Checks & Automated Tests:**
  - `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors)
  - `npm run lint` (`expo lint`): **Passed** (0 errors, 0 warnings)
  - `npm test` (`tsc -p tsconfig.test.json && node --test`): **Passed** (11/11 tests across 4 suites)
  - Expo Web bundler (`npx expo start --web --port 8081`): Bundled `_layout.tsx` (819 modules) and `index.tsx` (817 modules).
- **[Checked] Expo Web:** Reviewed Akhata Home, Reports, Ledger, calendar, account picker and statement at 393 × 852, including Demo Traders at 135 Dr. The account picker group filters scroll horizontally. Native appearance and Android hardware Back remain unverified. Use the web preview or a physical phone. Skip Android emulators and heavy native builds.

## Phase 3B — Akhata | Employee, Products and Accounts
- **[Done] Models, Helpers & State Context:** Added `EmployeeRecord` (no password stored), `ProductRecord`, all 9 documented `AccountGroup` values, `UOM_OPTIONS` (`CTN`, `DOZ`, `DRM`, `FTS`, `GGR`, `GMS`), pure validation/CRUD/filter helpers in `src/features/ledger/masterData.ts`, sample master fixtures in `src/features/ledger/sampleData.ts`, registered routes (`employee`, `products`, `accounts`), and preserved master edits across Statement `Refresh` in `LedgerStateContext.tsx`.
- **[Done] Shared Pickers & Form Controls:** Added `ConfirmModal`, `FormBottomBar` (`List` / `New` / `Delete` / `Save`), `MasterListPickerModal` (`M-03` for Employee, UoM, and Account Group), `ProductPickerModal` (`M-02` with `All Products (N)`, `Customer Products (N)`, name/short-code search, `#` toggle, favorites, `0-9` & `A-Z` rail, `Select All`, `New Product +`), and updated `AccountPickerModal` (`M-01`) to display account groups under `All`.
- **[Done] Screens & `New Ledger +` Integration (`S-04`, `S-05`, `S-06`):** Built `EmployeeScreen`, `ProductsScreen`, and `AccountsScreen` with Akhata palette, 56 dp fields, bottom bars, unsaved-changes confirmation, delete confirmation, duplicate prevention, linked-voucher account delete block, hardware Back handling, and `New Ledger +` selection return from Ledger Filter (`S-13`) and Statement (`S-14`). Connected Home (`S-01`) rows for `Employee`, `Products`, and `Accounts`.
- **[Done] Phase 3B Follow-up Fixes:**
  - Updated `List` selection in `EmployeeScreen`, `ProductsScreen`, and `AccountsScreen` via `resolveListPickAction` so re-selecting the active record dismisses the picker and preserves unsaved edits and original baseline.
  - Added `useUnsavedNavigationGuard` (`expo-router` `usePreventRemove` + `BackHandler` + modal-first dismissal) so Browser Back, Form Back, and hardware Back prompt once on dirty forms (`Keep Editing` vs `Discard`), complete cleanly on `Discard` or `New Ledger +` `Save`, and prevent browser history traps.
  - Added typed `AkhataSwitch` with explicit `activeThumbColor` (`#292929`), `#F4B183` selected tracks, `#B9BAB5` inactive tracks, and accessible names (`Admin`, `Active`, `Allow Update`).
  - Shortened `AccountPickerModal` search prompt to `"Name, nickname or phone"` and wrapped group chips (`All`, `Debtors`, `Creditors`, `Bank/Cash`) so `Bank/Cash` stays visible at `360 px` and `393 px`.
  - Moved the deferred stock/pricing note from `ProductsScreen` into this document while keeping the concise demo-password notice in `EmployeeScreen`.
- **[Done] Phase 3B Final Checks (Post-Fixes):**
  - `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors)
  - `npm run lint` (`expo lint`): **Passed** (0 errors, 0 warnings)
  - `npm test` (`tsc -p tsconfig.test.json && node --test .test-dist/__tests__/ledgerMath.test.js .test-dist/__tests__/masterData.test.js`): **Passed** (**20/20** tests across **8** suites, including regression tests for same-ID draft preservation, modal-first / dirty Back decisions, `New Ledger +` save, `Demo Traders` `135 Dr` Pending, and `Apex Wholesale Co.` `25 Cr` Verified)
  - `npx expo export --platform web`: **Passed** (853 web modules, 9 static routes bundled cleanly)
  - Live Web Browser Interaction Check (`393 × 852` & `360 × 740`): **Untested interactively in this pass** (no automated Chrome remote debugging required/launched per instructions; preview dev server remains running at `http://localhost:8081` for manual visual retest before Phase 3C).

- **[Done] Phase 3C.1 Data & Calculations (`S-02`, `S-07`, `S-08`, `M-05`, `M-06`):** Added `SalesPurchaseVoucher` & `SalesPurchaseLineItem` types, exact BigInt scaled-integer `calculateSalesPurchaseLine` (`Box × Qty × Rate` rounded half-up once per line to paise), separate session `txVouchers` fixture/state (`Non Verified` & `Verified` examples), voucher reference delete guards on Accounts and Products, and report-isolated `New Ledger +` / `New Product +` return state in `LedgerStateContext.tsx`.
- **[Done] Phase 3C.1 UI, Pickers & Forms:**
  - Wired `Home → Transactions` to `TransactionsMenuScreen` (`S-02`: `Sales`, `Purchase`, `Receipts`, `Payments`, `JV`, `Uchlak`, with the last four showing preview notices).
  - Built `SingleDatePickerModal`, `TransactionListModal` (`M-05` with month chips, `Non Verified (N)` / `Verified (N)`, `Doc # | Account | Amount`, `Total (N)`, `Back`), `LineItemModal` (`M-06` with `Click for Product`, `Box` `1`, `Qty` `0.0`, `Rate` `0.0`, `Amount` `0.00`, custom numeric keypad, inline validation, Cancel & confirmed Remove), and shared `SalesPurchaseScreen` (`S-07` `SALES` & `S-08` `PURCHASE`, `/ New` badge, `Client DocNo` & `Client Doc Date` on Purchase, `List | Delete | New | Print | Save` footer, same-ID `List` draft preservation, and web/native `useUnsavedNavigationGuard`).
  - Wired `New Ledger +` (`M-01`) and `New Product +` (`M-02`) return flows back to `Sales` / `Purchase` without altering the voucher draft or report selections.
- **[Done] Phase 3C.1 Checks & Export Verification:**
  - `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors)
  - `npm run lint` (`expo lint`): **Passed** (0 errors, 0 warnings)
  - `npm test` (`tsc -p tsconfig.test.json && node --test .test-dist/__tests__/ledgerMath.test.js .test-dist/__tests__/masterData.test.js .test-dist/__tests__/salesPurchase.test.js`): **Passed** (**26/26** tests across **11** suites, including Phase 3C.1 scaled-integer precision `75.00` & `74.96`, editing/cancellation/status separation, duplicate-save prevention, reference delete guards, and Phase 3A/3B regressions)
  - `npx expo export --platform web`: **Passed** (862 web modules across 12 static routes including `/transactions`, `/transactions/sales`, `/transactions/purchase`)
  - Live Browser Check (`393 × 852` & `360 × 740`): **Not run interactively in this pass** (Chrome remote debugging excluded by constraints; preview server remains available at `http://localhost:8081`).
- **[Done] Phase 3C.2 Receipts & Payments (`S-09`, `S-10`, `M-05`, `M-07`):**
  - Connected `Transactions → Receipts` (`/transactions/receipts`) and `Transactions → Payments` (`/transactions/payments`) in `TransactionsMenuScreen.tsx` and `_layout.tsx`.
  - Added `CashBankVoucher` / `CashBankLineItem` models, `receiptPayment.ts` (`evaluateCashBankLineDraft` enforcing positive integer paise, `summarizeCashBankLines`, `filterCashBankVouchers`, `saveCashBankVoucher`, `deleteCashBankVoucher`, `getPreviewAccountBalancePaise`), separate `cashBankVouchers` session store in `LedgerStateContext.tsx`, and Receipt/Payment delete protection in `masterData.ts` & `AccountsScreen.tsx`.
  - Restricted `AccountPickerModal` (`M-01`) via `bankCashOnly` for header `Select Bank / Cash`, generalized `TransactionListModal` (`M-05`) for Receipt & Payment lists, added `CashBankLineItemModal` (`M-07` with `Click for Account`, `Amount`, `Balance`, `Statement` shortcut, numeric keypad, Cancel & confirmed Remove), and updated `StatementScreen` (`previewOnly=1`) so returning restores the exact voucher draft and user's prior report selection.
  - Built `CashBankVoucherScreen` (`S-09` `RECEIPT` & `S-10` `PAYMENT`, `Total (N)` + `+` FAB, `List / New / Delete / Save` footer, same-ID `List` draft preservation, and `useUnsavedNavigationGuard`).
- **[Done] Phase 3C.2 Checks & Export Verification (Terminal-Only):**
  - `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors)
  - `npm run lint` (`expo lint`): **Passed** (0 errors, 0 warnings)
  - `npm test` (`tsc -p tsconfig.test.json && node --test .test-dist/__tests__/ledgerMath.test.js .test-dist/__tests__/masterData.test.js .test-dist/__tests__/salesPurchase.test.js .test-dist/__tests__/receiptPayment.test.js`): **Passed** (**30/30** tests across **13** suites)
  - `npx expo export --platform web`: **Passed** (867 web modules across 14 static routes including `/transactions/receipts` and `/transactions/payments`)
- **[Done] Phase 3C.3 JV & Uchlak (`S-11`, `S-12`, `M-08`):**
  - Connected `Transactions → JV` (`/transactions/jv`) and `Transactions → Uchlak` (`/transactions/uchlak`) in `TransactionsMenuScreen.tsx` and `_layout.tsx`.
  - Added `JvVoucher`, `JvLineItem`, `UchlakVoucher` models, `jvUchlak.ts` (`evaluateJvLineDraft`, `summarizeJvLines`, `saveJvVoucher`, `deleteJvVoucher`, `filterJvVouchers`, `summarizeUchlakTabLines`, `saveUchlakVoucher`, `isAccountLinkedToJvOrUchlak`), separate `jvVouchers` / `uchlakVouchers` session stores in `LedgerStateContext.tsx`, and account delete protection in `masterData.ts` & `AccountsScreen.tsx`.
  - Built `JvLineItemModal` (`M-08` with `Debit` / `Credit` selector cards, `Balance`, read-only `Statement`, numeric keypad, inline single-side positive validation) and `JvScreen` (`S-11` with `Direct Transfer YES/NO` defaulting to `NO`, balanced `Debit == Credit` save rule explaining exact `₹` difference when unbalanced, and `List / New / Delete / Save`).
  - Built `UchlakScreen` (`S-12` with literal `null / New` badge, literal `YYYY-MM-DD` date, `Select Bank / Cash`, isolated `Jama` and `Udhar` tabs/rows/totals, add-row `+` button, and single centered `Save` pill).
- **[Done] Phase 3C.3 Checks, Clean Route Typegen & Export (Terminal-Only):**
  - Clean Temp Copy Route Typegen (`/tmp/akhata-typegen-verify`): Expo regenerated `.expo/types/router.d.ts` (3,985 bytes) from `src/app/` and `npm run typecheck` passed with 0 errors and zero manual patches.
  - `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors)
  - `npm run lint` (`expo lint`): **Passed** (0 errors, 0 warnings)
  - `npm test` (`tsc -p tsconfig.test.json && node --test .test-dist/__tests__/ledgerMath.test.js .test-dist/__tests__/masterData.test.js .test-dist/__tests__/salesPurchase.test.js .test-dist/__tests__/receiptPayment.test.js .test-dist/__tests__/jvUchlak.test.js`): **Passed** (**35/35** tests across **15** suites)
  - `npx expo export --platform web`: **Passed** (873 web modules across 16 static routes including `/transactions/jv` and `/transactions/uchlak`)
- **[Done] Reports — Registers (`S-15`) & Balances (`S-16`, `S-17`):**
  - Wired `Reports → Registers` (`/reports/registers`) with `Registers` pill, horizontally scrollable `Apr–Mar` FY month strip highlighted in Akhata orange (`#F4B183`), and the observed empty state (populated register rows documented as unresolved).
  - Wired `Reports → Balances` (`/reports/balances`) with `balancesDateRange` defaulting to a 1-year lookback (`getDefaultBalancesDateRange`), reusing `DateRangePickerModal` (`M-04`, Cancel preserves prior range) and `Report` -> `/reports/balances/output`.
  - Built `BalancesOutputScreen` (`S-17`) with search, `All / Debtors / Creditors / Bank/Cash` group chips, `All / < 0 / > 0 / = 0` sign filters, A–Z scrubber, `₹ X Dr/Cr` & `₹ 0` cards with inline `Ledger` pill opening read-only `/reports/statement?accountId=...&from=...&to=...&previewOnly=1` (preserving standalone `Ledger` state and restoring search/filters/scroll on return), visible-row `Total (N)` Dr/(Cr) footer, and `PDF | Summary | Close` bar.
- **[Done] Registers & Balances Checks & Export Verification (Terminal-Only):**
  - `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors)
  - `npm run lint` (`expo lint`): **Passed** (0 errors, 0 warnings)
  - `npm test` (`tsc -p tsconfig.test.json && node --test .test-dist/__tests__/ledgerMath.test.js .test-dist/__tests__/masterData.test.js .test-dist/__tests__/salesPurchase.test.js .test-dist/__tests__/receiptPayment.test.js .test-dist/__tests__/jvUchlak.test.js .test-dist/__tests__/reportsMath.test.js`): **Passed** (**39/39** tests across **17** suites)
  - `npx expo export --platform web`: **Passed** (880 web modules across 19 static routes including `/reports/registers`, `/reports/balances`, and `/reports/balances/output`)
- **[Done] Change Password (`S-18`) & Settings (`S-19`):**
  - Connected `Home → Change Password` (`/change-password` -> `ResetPasswordScreen`) with masked `New Password` and `Re Input Password`, `Cancel`, `Update`, `Back`, transient-only validation (`"Preview check passed. Your login is unchanged."`), and automatic clearing on update, cancel, or exit.
  - Connected `Home → Settings` (`/settings` -> `SettingsScreen`) with `Search settings`, `All / General / Purchase / Sales` category filters, all 10 documented settings (`prm_printer` = `Thermal`, `Customer Produts only` = `Yes`, `Repeate Rate` = `No`, independent Purchase `Expenses` = `No` and Sales `Expenses` = `Yes`, `Cash A/c.` reusing `M-01`, `Invoice Copies` = `1`), `Save` disabled when clean or reverted, session retention in `LedgerStateContext`, and `useUnsavedNavigationGuard`.
- **[Done] S-18 & S-19 Checks & Final Export Verification (Terminal-Only):**
  - `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors)
  - `npm run lint` (`expo lint`): **Passed** (0 errors, 0 warnings)
  - `npm test` (`tsc -p tsconfig.test.json && node --test .test-dist/__tests__/ledgerMath.test.js .test-dist/__tests__/masterData.test.js .test-dist/__tests__/salesPurchase.test.js .test-dist/__tests__/receiptPayment.test.js .test-dist/__tests__/jvUchlak.test.js .test-dist/__tests__/reportsMath.test.js .test-dist/__tests__/settingsAndPassword.test.js`): **Passed** (**43/43** tests across **19** suites)
  - `npx expo export --platform web`: **Passed** (885 web modules across 21 static routes including `/change-password` and `/settings`)

---

## Demonstration Assumptions (Separate from Unverified Vendor Rules)

1. **Default Date Range (`S-13`):**
   - Configurable demonstration assumption: `From` = most recent `April 1` (`01/04/<fyStartYear>`, where `fyStartYear = month >= 4 ? year : year - 1`) and `To` = local current calendar date (`DD/MM/YYYY`), stored as timezone-free `YYYY-MM-DD` strings.
2. **Account Statement Calculation (`S-14`):**
   - Monetary values are stored as **integer paise** (`100` paise = `₹ 1.00`) to avoid floating-point errors.
   - **Indian Number Grouping:** Whole-rupee values (`paise % 100 === 0`) display without `.00` (e.g. `100`, `6,46,667`, `0`), matching observed `S-14` integer rows; fractional paise (`paise % 100 !== 0`) display with 2 decimals (`1,23,456.78`).
   - **Opening Balance Roll-Forward:** Opening balance for `[from, to]` equals the account's FY/master opening balance plus the net signed movement of entries in the **selected tab** strictly before `from` (`date < from`). This prevents double-counting entries before `from` (e.g., `Demo Traders` `100 Dr` + `75 Dr` sale on `10/05` → `175 Dr` opening when `from = 2026-06-01`).
   - **Movement Totals (`Total (N)`):** Sums `Dr` and `Cr` of rows strictly within `[from, to]` (inclusive) for the **active tab only** (`Pending` or `Verified`), **excluding** the opening balance row.
   - **Closing Balance:** `openingBalancePaise + periodDrPaise - periodCrPaise`.
   - **Zero Balance Format (`S-14`):** `0` displays as `0` with red `Cr` badge (`0 Cr`), matching the observed `Opening Balance` row on `S-14`.
   - **Tab Isolation (`Pending` vs. `Verified`):** Switching tabs switches the filtered dataset independently without merging `Pending` and `Verified` rows or totals. This is a preview assumption; vendor equivalence between `Pending` and `Non Verified` remains unverified (`PHASE_2_CHECKS.md §1.2`).
3. **Deferred & Out-of-Scope Preview Rules:**
   - **Master Screens (Phase 3B Scope):** `Employee` (`S-04`), `Products` (`S-05` + `M-02`), and `Accounts` (`S-06` + `M-01` + `New Ledger +`) are interactive in memory and preserved across Statement `Refresh`.
   - **Deferred Product & Transaction Rules (`S-05`, `S-07`, `S-08`):** Stock adjustments, customer rate auto-updates, taxes, and expenses remain deferred. Demo employee passwords are never saved, stored, or logged and are cleared on open, save, and exit.
   - **Out-of-Scope Actions:** All 7 Home menu items (`Employee`, `Products`, `Accounts`, `Transactions`, `Reports`, `Change Password`, `Settings`), all 6 `Transactions` modules, and all 3 `Reports` modules are wired in the standalone preview. Export/print/server-sync actions (`Statement PDF` / `Save`, `Sales/Purchase Print`, `Balances PDF` / unresolved `Summary`) explicitly explain their preview limitations.
4. **Sales & Purchase Calculation Assumptions (`S-07`, `S-08`, `M-06`):**
   - **Line Formula (`Box × Qty × Rate`):** Preview assumes `Box` multiplies `Qty` and computes exact BigInt scaled-integer `Box × Qty × Rate` rounded **half-up once per line to integer paise**, then sums rounded line amounts (`2 × 3 × 12.50 = 75.00`; `3 × 1.25 × 19.99 = 74.96`).
   - **Competing Unverified Vendor Outcomes:** Vendor rules remain unconfirmed (`PHASE_2_CHECKS.md §2 Test A & B`): ignoring `Box` (`Qty × Rate`) yields `37.50` for `2 × 3 × 12.50`, and per-pack intermediate rounding first (`1.25 × 19.99 -> 24.99 × 3`) yields `74.97` for `3 × 1.25 × 19.99`.
   - **Session & Status Isolation:** Sales and Purchase vouchers live in a dedicated session `txVouchers` store separate from Phase 3A Statement `vouchers`, persist across normal navigation and Statement `Refresh`, do not post to account statements or mutate product stock/rates, and save new vouchers strictly as `Non Verified` (without inferring equivalence to Ledger `Pending` or auto-verifying; separate `Verified` fixtures are provided).
5. **Receipts & Payments Demo Rules (`S-09`, `S-10`, `M-07`):**
   - **Positive Amounts & Integer Paise:** Every Receipt and Payment line requires an account and a strictly positive integer paise amount (`> 0`); totals sum integer paise (e.g., `₹ 100.25 + ₹ 49.75 = ₹ 150.00`).
   - **Session Isolation & Deferred Posting:** Receipt and Payment vouchers live in a separate `cashBankVouchers` session collection, save new vouchers under `Non Verified`, keep Receipt and Payment `List` (`M-05`) views distinct, and leave ledger posting and verification rules deferred until confirmed.
   - **Read-Only Statement Shortcut (`M-07`):** Opening `Statement` from `M-07` renders `/reports/statement?accountId=...&previewOnly=1` without altering `selectedAccountId` or the user's report `dateRange`, and restores the exact `M-07` line draft and voucher draft on return.
6. **JV & Uchlak Demo Rules (`S-11`, `S-12`, `M-08`):**
   - **JV Line & Balance Rules:** Each `M-08` line requires an account and one positive amount on either `Debit` or `Credit`. Saving requires `totalDebitPaise === totalCreditPaise` (`100 Dr / 100 Cr` saves; `100 Dr / 99 Cr` preserves the draft and explains the `₹ 1.00` difference). `Direct Transfer` (`YES`/`NO`, default `NO`) is stored as a selection only; its posting effect remains unverified.
   - **Uchlak (`S-12`) Isolation & Labels:** Preserves the literal `null / New` badge, `YYYY-MM-DD` date display, and single centered `Save` button. `Jama` and `Udhar` rows and totals are stored distinctly by tab and kept strictly as recorded labels until their debit/credit posting directions are verified.
   - **Session Isolation:** `jvVouchers` and `uchlakVouchers` stay separate from `vouchers` (Reports), `txVouchers`, and `cashBankVouchers`, and protect all referenced accounts from deletion.
7. **Registers (`S-15`) & Balances (`S-16`, `S-17`) Demo Rules:**
   - **Registers:** Displays the `Apr–Mar` FY month strip and observed empty state; populated register row structure and register type remain unresolved from Phase 1/2 discovery.
   - **Balances Default Range & Isolation:** `S-16` defaults to a trailing 1-year lookback (`balancesDateRange`), stored independently of `Ledger`'s `dateRange`. Balances uses Phase 3A statement `vouchers` only (keeping `txVouchers`, `cashBankVouchers`, `jvVouchers`, and `uchlakVouchers` isolated until posting rules are verified).
   - **Balance Calculation & Sign Rules:** Counts each account's `openingBalancePaise` once, rolls pre-`from` entries (`date < from`, including both `Pending` and `Verified` statuses under default `statusScope = 'All'`) into `openingAtFromPaise`, and sums inclusive `[from, to]` entries into `closingBalancePaise`. Sign filtering treats `Dr > 0`, `Cr < 0`, and zero `= 0` (`₹ 0` without badge). Footer `Total (N)`, `Dr`, and `(Cr)` reflect visible filtered rows only.
   - **`Ledger` Row Shortcut & `Summary`:** Tapping `Ledger` opens `/reports/statement?accountId=...&from=...&to=...&previewOnly=1` with the Balances date range without modifying the standalone `Ledger` filter's `selectedAccountId` or `dateRange`, and preserves Balances search, filters, and scroll position on return. `Balances → Summary` remains unverified and displays an honest preview notice.
8. **Reset Password (`S-18`) & Settings (`S-19`) Demo Rules:**
   - **Reset Password:** Validates two non-empty matching entries transiently (`"Preview check passed. Your login is unchanged."`), clears both fields on Update, Cancel, or exit, and never stores, logs, or transmits passwords.
   - **Settings (`S-19`):** Preserves all 10 documented keys/labels (`prm_printer`, `Customer Produts only`, `Repeate Rate`, separate Purchase `Expenses` = `No` and Sales `Expenses` = `Yes`), keeps `Thermal` as the only confirmed printer option, requires positive whole-number `Invoice Copies`, retains saved settings in session memory, and keeps downstream effects on prices, stock, printing, and transactions deferred until verified.

---

## Durable Local Storage Milestone (Completed)

- **Storage Choice:** `@react-native-async-storage/async-storage` (`2.2.0`, SDK 58 compatible) via `src/features/ledger/defaultStorageBackend.ts`, backed by a dependency-free versioned store in `src/features/ledger/storage.ts` (`AKHATA_STORAGE_KEY = 'akhata.preview.store.v1'`, `AKHATA_STORAGE_VERSION = 1`). This targets SQLite/RocksDB on Expo Android and `localStorage` on Expo Web without altering any screen UI, colors, or navigation.
- **Persisted Collections:** `employees`, `products`, `accounts`, `appSettings`, `vouchers` (Statement fixtures), `txVouchers` (`Sales` / `Purchase`), `cashBankVouchers` (`Receipt` / `Payment`), `jvVouchers`, and `uchlakVouchers`, preserving IDs, account/product references, dates, verification statuses, and integer-paise amounts.
- **Transient State (Never Persisted):** Passwords, unsaved screen drafts/baselines, open modals/dialogs, and navigation/filter state remain strictly in transient React state.
- **Load-Before-Edit, First-Use Seeding & Error Handling:** `LedgerStateProvider` hydrates via `loadOrSeed()` in `useEffect` (client-only for SSR safety) and renders a loading gate until hydration finishes. Fictional examples are seeded only when `getItem` returns `null`; deliberately emptied arrays (`[]`) stay empty across restarts. `Statement → Refresh` preserves saved records (`txVouchers`, `cashBankVouchers`, `jvVouchers`, `uchlakVouchers`, `accounts`, `products`, `employees`, `appSettings`) and only restores `vouchers` fixtures. Write failures roll back to the previous committed snapshot, preserve the user's draft/dirty state, and surface an actionable `NoticeModal`. Consecutive rapid saves are serialized via a promise queue so the newest edit wins.
- **Verification Results:**
  - `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors).
  - `npm run lint` (`expo lint`): **Passed** (0 errors/warnings).
  - `npm test`: **Passed** (`48/48` tests across `20` suites, including `5` new tests in `src/features/ledger/__tests__/storage.test.ts` covering first-use seeding, disposal & reopen with linked account/voucher/setting, edits/deletions/empty-collection preservation, rapid consecutive save serialization, and write-failure/corrupt-payload handling).
  - `npx expo export --platform web --output-dir .web-check-dist && rm -rf .web-check-dist`: **Passed** (23 web bundles, 21 static routes).
- **Tested vs. Remaining Platform Checks:**
  - **Directly exercised:** `createDurableStore` against `createInMemoryStorageBackend` and custom delayed/failing `StorageBackend` mocks in Node (`storage.test.ts`).
  - **Remaining runtime checks:** Live `@react-native-async-storage/async-storage` persistence across an actual browser reload on Expo Web (`localStorage`) and an actual app kill/relaunch on Expo Go / Android.

---

## Standalone Release APK & Server URL / IP Setting

- **Configurable `Server URL / IP` (`S-19`):** Added `serverUrl` under a new `Connection` category chip in [settingsAndPassword.ts](src/features/ledger/settingsAndPassword.ts) and [SettingsScreen.tsx](src/features/ledger/screens/SettingsScreen.tsx), preserving all 10 original documented settings under `General` (2), `Purchase` (1), and `Sales` (7). Accepts blank (offline local mode), `localhost[:port]`, static IPv4 (`192.168.x.x[:port]`), or `http(s)://...`, normalizing bare hosts to `http://...` and persisting durably in `AsyncStorage`.
- **Android Build Configuration:** Prebuilt `android/` with `npx expo prebuild --platform android --no-install`, enabled `android:usesCleartextTraffic="true"` in `android/app/src/main/AndroidManifest.xml` for `http://localhost` and LAN static IPs, and built `android/app/build/outputs/apk/release/app-release.apk` (`96 MB`) locally with JDK 17 (`--no-daemon --max-workers=2`).
- **Verification:** `npm run typecheck`, `npm run lint`, and `npm test` (`48/48` tests across `20` suites) all passed before the Android prebuild and APK build.

---

## Unified Accounting Posting Engine (Cross-System Consistency)

- **Unified Posting (`src/features/ledger/postingEngine.ts`):** Added `projectAllVouchersToLedgerEntries` and `buildMonthlyRegisterRows` so every saved/edited/deleted **Sales**, **Purchase**, **Receipt**, **Payment**, **JV**, and **Uchlak** voucher immediately propagates consistently to:
  - **Reports → Ledger / Statement (`S-14`):** `Non Verified` (and `Uchlak`) post under `Pending`, `Verified` posts under `Verified`.
  - **Reports → Balances (`S-17`):** Period `Dr`/`Cr` and closing balances update immediately.
  - **Reports → Registers (`S-15`):** Displays all monthly vouchers for the selected `Apr–Mar` month with totals.
  - **M-07 / M-08 Live Account Balance:** Reflects all posted transactions.
- **Posting Directions:**
  - `Sales`: Party `Dr`, `Wholesale Sales Revenue` `Cr`.
  - `Purchase`: Party `Cr`.
  - `Receipt`: Line Account `Cr`, Header Bank/Cash `Dr`.
  - `Payment`: Line Account `Dr`, Header Bank/Cash `Cr`.
  - `JV`: Debit lines `Dr`, Credit lines `Cr`.
  - `Uchlak`: `Jama` (Line `Cr`, Bank/Cash `Dr`), `Udhar` (Line `Dr`, Bank/Cash `Cr`).
- **Settings Consistency:** `SalesPurchaseScreen` now pre-fills the configured `salesCashAccountId` when `walkInCustomer` is enabled.
- **Verification:** `npm run typecheck`, `npm run lint`, and `npm test` (`50/50` tests across `21` suites) passed.

---

## PDF Export, Balances Summary & Invoice Print

- **Package:** Added `expo-print` (SDK 58 compatible) and `src/features/ledger/printPdf.ts` (`printHtmlDocument`) + `src/features/ledger/printTemplates.ts`.
- **Statement (`S-14`) → `PDF`:** Generates formatted account statement HTML (account, tab, date range, opening balance, rows, totals, closing balance) and opens the native Print / Save-as-PDF sheet.
- **Balances (`S-17`) → `PDF` & `Summary`:** `PDF` exports the filtered Balances report; `Summary` opens a modal with group-wise `Dr`, `Cr`, and Net Position totals plus a `Print / PDF` button.
- **Sales / Purchase (`S-07`, `S-08`) → `Print`:** Generates invoice/voucher printout respecting `appSettings.invoiceCopies` and `appSettings.printer`, opening the native Print / Save-as-PDF sheet.
- **Verification:** `npm run typecheck`, `npm run lint`, and `npm test` (`51/51` tests across `22` suites) passed.

---

## Packing Size, Live Stock Display & Reports → Inventory

- **Packing Size (`M-06`, `S-07`, `S-08`):** Replaced `Qty` in Add Item / Edit Item with `Box | Packing Size | Rate`. `Packing Size` has two independently tappable empty integer inputs (`[___] × [___]`) accepting positive whole numbers (including 2-, 3-, and 4+ digit values), normalizing leading zeros (`024 × 036` → `24 × 36`) while keeping `24 × 36` and `36 × 24` distinct. `Done` on the first dimension advances to the second; `Done` on the second valid dimension advances to `Rate`. Clear and Backspace affect only the active field. Internal `Qty` is fixed to `1` (`qtyScaled = 1000`), so `Amount = Box × Rate` with half-up paise rounding. Updated the voucher table to `Product | Box | Packing Size | Rate | Amount`.
- **Available Stock Display:** Both Sales and Purchase item dialogs display the live available box count from committed `txVouchers` right-aligned before the chevron (`accessibilityLabel="${availableBoxes} boxes available"`), blank while incomplete and `0` for valid empty combinations.
- **Reports → Inventory (`src/app/reports/inventory.tsx` & `InventoryScreen.tsx`):** Added `Inventory` to `Reports` with `Product | Packing Size | Available Boxes` columns, keyed internally by `(productId, packDim1, packDim2)` so product renames preserve stock.
- **Stock Movements & Enforcement (`src/features/ledger/inventory.ts`):** Purchases increase stock and Sales decrease stock once per saved voucher (`Non Verified` and `Verified` both counted once; editing replaces prior movement; deleting reverses movement). Sales or Purchase edits/deletions that would leave any `(productId, dim1, dim2)` below `0` are blocked atomically with `"insufficient stock available"` and a single `OK` button, keeping the draft/voucher intact. Legacy unsized lines and product opening balances without a valid size are excluded from active inventory while preserving historical invoice amounts.
- **Verification:** `npm run typecheck`, `npm run lint`, `npm test` (`53/53` tests across `23` suites, including `inventory.test.ts`), and `npx expo export --platform web` passed.

---

## Financial Years (Settings, Year-End Transfers & Deletion Rules)

- **Financial Years Section (`SettingsScreen.tsx`):** Added a dedicated Financial Years card showing the active April–March year (`FY YYYY-YY`), year switcher chips, **Create New Financial Year** (creates the next year or opens it if already present), **Transfer Balances** (`source → destination`), **Transfer Stock Inventory** (`source → destination`), and **Delete Old Financial Year** (past years only).
- **Per-Year Isolation & Shared Masters (`financialYears.ts`, `storage.ts`, `LedgerStateContext.tsx`):**
  - Each year stores its own `openingBalancesByAccountId`, `openingStockByKey`, `completedTransfers`, and all 6 voucher collections (`vouchers`, `txVouchers`, `cashBankVouchers`, `jvVouchers`, `uchlakVouchers`). Account and Product identities remain shared across years.
  - Voucher dates are validated against the active year (`[startYear-04-01, (startYear+1)-03-31]`). `migrateSnapshotToFinancialYears` groups legacy dated vouchers into their April–March year and applies existing opening figures once idempotently.
- **Transfer Rules:**
  - **Transfer Balances:** Computes each party's closing balance as of 31 March using the statement closing formula (`opening + periodDr - periodCr`) across all projected voucher types (`Sales`, `Purchase`, `Receipt`, `Payment`, `JV`, `Uchlak`, and base `vouchers`, counting both `Non Verified`/`Pending` and `Verified`), reconciles totals, and writes `openingBalancesByAccountId` into the receiving year.
  - **Transfer Stock Inventory:** Copies closing boxes per `(productId, dim1, dim2)` (keeping `24 × 36` and `36 × 24` separate) into the receiving year's `openingStockByKey`. Both `InventoryScreen` and `LineItemModal` (Sales & Purchase selectors) include `openingStockByKey`.
  - Transfers are stored in the receiving year, run once per `(source, destination, type)`, and survive old-voucher or whole-year deletion.
- **Deletion Rules:**
  - Individual `Sales`, `Purchase`, `Receipt`, and `Payment` deletions in an old year preserve completed transfers in the receiving year.
  - **Delete Old Financial Year** is restricted to past years, displays a pre-delete summary (exact year, status of both transfers, voucher count across all 6 types, and explicit warnings for any incomplete transfer), leaves everything intact on Cancel, and removes the year and all its vouchers/openings/reports on Confirm while preserving shared parties/products and receiving-year openings.
- **Verification:** `npm run typecheck`, `npm run lint`, `npm test` (`55/55` tests across `24` suites, including `financialYears.test.ts`), and `npx expo export --platform web` passed.

---

## Connection Profiles (Unified Server & Business DB, Real-Time Two-Way Sync)

- **Unified Business DB & Addressing (`server/package.json`, `server/src/server.mjs`):** `localhost`, the laptop's LAN IP (`HOST=0.0.0.0 PORT=4000`), and the office static IP (`HOST=0.0.0.0 PORT=4430` / HTTPS proxy) all reach the same server and the exact same business database (`server/data/akhata-server-db.json` by default). Disposable databases (`os.tmpdir()`) are used only in automated tests.
- **Business-Scoped Local Cache & Auth (`connectionProfiles.ts`, `authSessionStorage.ts`, `LedgerStateContext.tsx`):**
  - `getScopedStoreKey(_profile, _serverUrl, businessId)` keys the local store strictly by `businessId` (`akhata.store.v3::biz::<businessId>`), so switching between `localhost`, LAN IP, or the office static IP never forks or creates a second business/database.
  - Switching connection profiles or server addresses keeps the active auth session signed in, updates `session.serverUrl`, closes the old real-time SSE stream, reconnects SSE to the selected address, and syncs with the server.
- **Settings UI (`SettingsScreen.tsx`):** Shows active profile and server address, profile switcher pills (`Local Testing` / `Office Server`) with unsaved-draft protection, URL input, **Save Address**, **Test Connection**, and **Business & Sync** (`Register Owner`, `Sign In`, `Sync Now`, `Sign Out`, and owner-only **Reset business data**).
- **Verification:** `npm run typecheck`, `npm run lint` (0 errors, 0 warnings), `npm test` (`58/58` tests across `25` suites, including two-way real-time SSE sync across two independently signed-in clients on different addresses), and `npx expo export --platform web` passed.


---

## Mandatory Auth, Remembered Sessions, Annual AMC & Settings Cleanup

- **Auth & AMC Gate (`AuthAndAmcGate.tsx`, `authSessionStorage.ts`, `syncClient.ts`):** Enforces sign-in before rendering business screens, remembers sessions across restarts (`expo-secure-store` on native, non-secret metadata + server `HttpOnly` cookie on Web), supports device-specific Sign Out and active session revocation, and displays annual AMC status and owner-only renewal UI.
- **Settings Layout:** Removed whole-business reset and manual `Sync Now` controls in favor of automatic sync with a compact read-only sync status, keeping Financial Years first, Connection Profiles & Active Sessions near the bottom, and Annual AMC License last.

---

## Box / Bag × Unit × Rate Pricing & Shared Packing-Size Stock

- **Add/Edit Item (`M-06`, `S-07`, `S-08`):** Renamed `Box` to `Box / Bag`, labeled left input `Packing Size` and right input `Unit` around `×`, updated active-field labels and `Done` focus progression (`Packing Size` → `Unit` → `Rate`).
- **Inventory vs. Pricing (`inventory.ts`, `salesPurchase.ts`):** Tracks box/bag stock strictly by `(productId, packDim1)` so entries sharing the same product and `Packing Size` share stock regardless of `Unit`. Calculates line amount as `Box / Bag × Unit × Rate` with half-up paise rounding once per line. Available stock displays beside the selected product as soon as `product` and `Packing Size` are entered.

---

## Password Persistence, A2 PDF Share & Keyboard Scrolling

- **Server-Backed Password Change (`ResetPasswordScreen.tsx`, `settingsAndPassword.ts`, `LedgerStateContext.tsx`, `syncClient.ts`):** Replaced the local-only preview stub with `Current Password`, `New Password`, and confirmation fields backed by `POST /api/auth/change-password` (and owner-only `POST /api/auth/reset-user-password` in `syncClient.ts`), clearing fields and confirming success only after server persistence.
- **Share & A2 PDFs (`a2PdfGenerator.ts`, `printPdf.ts`, `printTemplates.ts`):** Replaced `Print` / `PDF` / `Print / PDF` actions with `Share` across Sales/Purchase, Statement, and Balances. Added A2 `@page` CSS (`420mm × 594mm` portrait, `594mm × 420mm` landscape) and a pure-TS multi-page A2 PDF 1.4 generator (`[0 0 1190.55 1683.78]` portrait, `[0 0 1683.78 1190.55]` landscape) using `expo-sharing` on Android/iOS and Web Share API with PDF download fallback on Web.
- **Keyboard Scrolling (`hooks/useKeyboardBottomInset.ts`):** Wrapped scrollable form bodies and fixed footers in `KeyboardAvoidingView` (`behavior="padding"` on native, `enabled={Platform.OS !== 'web'}`), avoiding double-counted safe-area insets when the keyboard is open and scrolling `Narration` into view on focus across `CashBankVoucherScreen`, `SalesPurchaseScreen`, `JvScreen`, `UchlakScreen`, `AccountsScreen`, `ProductsScreen`, `EmployeeScreen`, `ResetPasswordScreen`, `SettingsScreen`, and `AuthAndAmcGate`.
- **Verification Split:** Separated standalone unit tests (`npm test` / `npm run test:standalone`, 12 test files) from sibling-backend integration tests (`npm run test:integration`, `connectionProfiles.test.ts` and `authAndAmc.test.ts`).
