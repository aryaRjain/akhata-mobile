# mobile/PROGRESS.md — Phase 3A Standalone Android Preview

## Milestone Log
- **[Setup]** Scaffolded Expo SDK 58 + TypeScript + Expo Router project in `mobile/` (`com.aryajain.ledgerpreview`, scheme `ledgerpreview`, launcher name `Ledger Preview`).
- **[Pending]** Navigation & screens (`S-01`, `S-03`, `S-13`, `S-14`)
- **[Pending]** Date Range (`M-04`) & Account (`M-01`) pickers
- **[Pending]** Domain calculations, synthetic fixtures & automated tests
- **[Pending]** Typecheck, lint, Android preview verification & screenshots

---

## Demonstration Assumptions (Separate from Unverified Vendor Rules)

1. **Default Date Range (`S-13`):**
   - Configurable demonstration assumption: `From` = most recent `April 1` (`01/04/<fyStartYear>`, where `fyStartYear = month >= 4 ? year : year - 1`) and `To` = local current calendar date (`DD/MM/YYYY`), stored as timezone-free `YYYY-MM-DD` strings.
2. **Account Statement Calculation (`S-14`):**
   - Monetary values are stored as **integer paise** (`100` paise = `₹ 1.00`) to avoid floating-point errors.
   - **Indian Number Grouping:** Whole-rupee values (`paise % 100 === 0`) display without `.00` (e.g. `100`, `6,46,667`, `0`), matching observed `S-14` integer rows; fractional paise (`paise % 100 !== 0`) display with 2 decimals (`1,23,456.78`).
   - **Opening Balance Roll-Forward:** Opening balance for `[from, to]` equals the account's FY/master opening balance plus the net signed movement of entries in the **selected tab** strictly before `from` (for `date < from`). This prevents double-counting entries before `from` (e.g., `Demo Traders` `100 Dr` + `75 Dr` sale on `10/05` → `175 Dr` opening when `from = 01/06`).
   - **Movement Totals (`Total (N)`):** Sums `Dr` and `Cr` of rows strictly within `[from, to]` (inclusive) for the **active tab only** (`Pending` or `Verified`), **excluding** the opening balance row.
   - **Closing Balance:** `openingBalancePaise + periodDrPaise - periodCrPaise`.
   - **Zero Balance Format (`S-14`):** `0` displays as `0` with red `Cr` badge (`0 Cr`), matching the observed `Opening Balance` row on `S-14`.
   - **Tab Isolation (`Pending` vs. `Verified`):** Switching tabs switches the filtered dataset independently without merging `Pending` and `Verified` rows or totals. This is a preview assumption; vendor equivalence between `Pending` and `Non Verified` remains unverified (`PHASE_2_CHECKS.md §1.2`).
3. **Out-of-Scope Actions:**
   - Out-of-scope Home/Reports menu items (`Employee`, `Products`, `Accounts`, `Transactions`, `Change Password`, `Settings`, `Registers`, `Balances`) show an `"Outside this preview"` notice.
   - Statement `PDF` and `Save` actions explain that export/save are unavailable in this preview (never claiming success).
   - `M-01` `New Ledger` button explains that ledger creation is outside this preview.
