import {
  compareCalendarDays,
  formatIndianAmount,
  getAccountInitial,
  getAvailableIndexLetters,
  getDaysInMonth,
  getShortMonthLabel,
  isValidDateRange,
  matchesGroupChip,
  parseCalendarDay,
  toCalendarDay,
} from './ledgerMath';
import type {
  AccountFilterChip,
  AccountRecord,
  CalendarDay,
  DateRange,
  StatementTab,
  VoucherEntry,
} from './types';

export type BalancesSignFilter = 'All' | '< 0' | '> 0' | '= 0';

export type BalancesStatusScope = 'All' | StatementTab;

export interface BalancesRow {
  account: AccountRecord;
  openingAtFromPaise: number;
  periodDrPaise: number;
  periodCrPaise: number;
  closingBalancePaise: number;
}

export interface BalancesSummary {
  count: number;
  totalDrPaise: number;
  totalCrPaise: number;
}

/**
 * Observed S-16 default date range: trailing one-year lookback from `today`
 * (e.g. 2026-12-15 -> 2025-12-15 to 2026-12-15), clamping Feb 29 to Feb 28 cleanly.
 */
export function getDefaultBalancesDateRange(today: CalendarDay): DateRange {
  const { year, month, day } = parseCalendarDay(today);
  const fromYear = year - 1;
  const maxDay = getDaysInMonth(fromYear, month);
  const safeDay = Math.min(day, maxDay);
  return {
    from: toCalendarDay(fromYear, month, safeDay),
    to: today,
  };
}

/**
 * Generates the 12 Indian Financial Year month tiles (Apr..Mar) for Registers (S-15).
 */
export function getFinancialYearMonths(today: CalendarDay): {
  key: string;
  label: string;
  year: number;
  month: number;
}[] {
  const { year, month } = parseCalendarDay(today);
  const fyStartYear = month >= 4 ? year : year - 1;
  const result: { key: string; label: string; year: number; month: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const m = ((3 + i) % 12) + 1;
    const y = m >= 4 ? fyStartYear : fyStartYear + 1;
    result.push({
      key: `${y}-${m < 10 ? `0${m}` : `${m}`}`,
      label: `${getShortMonthLabel(m)} ${y}`,
      year: y,
      month: m,
    });
  }
  return result;
}

/**
 * Computes account balances for Balances Output (S-17) over [range.from, range.to].
 * Demo calculation rules:
 * - Uses Phase 3A statement `vouchers` only (keeps Sales/Purchase/Receipt/Payment/JV/Uchlak isolated).
 * - Counts each account's master `openingBalancePaise` ONCE.
 * - Rolls entries strictly before `range.from` (`date < range.from`) into `openingAtFromPaise`.
 * - Sums inclusive `[range.from, range.to]` entries into `periodDrPaise` and `periodCrPaise`.
 * - `closingBalancePaise = openingAtFromPaise + periodDrPaise - periodCrPaise` (Dr > 0, Cr < 0, zero = 0).
 * - Default `statusScope = 'All'` includes both `Pending` and `Verified` statement rows.
 */
export function computeBalancesReport(
  accounts: AccountRecord[],
  vouchers: VoucherEntry[],
  range: DateRange,
  statusScope: BalancesStatusScope = 'All',
): BalancesRow[] {
  if (!isValidDateRange(range)) {
    throw new Error(`Invalid date range: ${range.from} to ${range.to}`);
  }

  return accounts
    .map((account) => {
      const relevant = vouchers.filter((v) => {
        if (v.accountId !== account.id) return false;
        if (statusScope !== 'All' && v.status !== statusScope) return false;
        return compareCalendarDays(v.date, range.to) <= 0;
      });

      // Count openingBalancePaise once per account, then roll forward pre-period entries
      let openingAtFromPaise = account.openingBalancePaise;
      let periodDrPaise = 0;
      let periodCrPaise = 0;

      for (const entry of relevant) {
        if (compareCalendarDays(entry.date, range.from) < 0) {
          openingAtFromPaise += entry.side === 'Dr' ? entry.amountPaise : -entry.amountPaise;
        } else if (entry.side === 'Dr') {
          periodDrPaise += entry.amountPaise;
        } else {
          periodCrPaise += entry.amountPaise;
        }
      }

      const closingBalancePaise = openingAtFromPaise + periodDrPaise - periodCrPaise;
      return {
        account,
        openingAtFromPaise,
        periodDrPaise,
        periodCrPaise,
        closingBalancePaise,
      };
    })
    .sort((a, b) => a.account.name.localeCompare(b.account.name));
}

export function matchesSignFilter(
  signedPaise: number,
  signFilter: BalancesSignFilter,
): boolean {
  if (signFilter === 'All') return true;
  if (signFilter === '> 0') return signedPaise > 0;
  if (signFilter === '< 0') return signedPaise < 0;
  return signedPaise === 0;
}

export function filterBalancesRows(
  rows: BalancesRow[],
  filter: {
    query: string;
    groupChip: AccountFilterChip;
    signFilter: BalancesSignFilter;
    letterFilter: string | null;
  },
): BalancesRow[] {
  const q = filter.query.trim().toLowerCase();
  return rows.filter((row) => {
    const acc = row.account;
    if (!matchesGroupChip(acc.group, filter.groupChip)) return false;
    if (!matchesSignFilter(row.closingBalancePaise, filter.signFilter)) return false;
    if (filter.letterFilter && getAccountInitial(acc.name) !== filter.letterFilter) {
      return false;
    }
    if (q.length > 0) {
      const phones = acc.phoneNumbers.join(' ');
      const hay = `${acc.name} ${acc.nickName} ${acc.syntheticNumber} ${phones}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function summarizeBalancesRows(rows: BalancesRow[]): BalancesSummary {
  let totalDrPaise = 0;
  let totalCrPaise = 0;
  for (const row of rows) {
    if (row.closingBalancePaise > 0) {
      totalDrPaise += row.closingBalancePaise;
    } else if (row.closingBalancePaise < 0) {
      totalCrPaise += Math.abs(row.closingBalancePaise);
    }
  }
  return {
    count: rows.length,
    totalDrPaise,
    totalCrPaise,
  };
}

export function getAvailableBalancesLetters(rows: BalancesRow[]): string[] {
  return getAvailableIndexLetters(rows.map((r) => r.account));
}

/**
 * Formats S-17 card balance:
 * - Zero -> "₹ 0" (no badge)
 * - Debit (>0) -> "₹ X" with "Dr" badge
 * - Credit (<0) -> "₹ X" with "Cr" badge
 */
export function formatBalanceCardAmount(signedPaise: number): {
  text: string;
  side: 'Dr' | 'Cr' | null;
} {
  if (signedPaise === 0) {
    return { text: '₹ 0', side: null };
  }
  return {
    text: `₹ ${formatIndianAmount(Math.abs(signedPaise))}`,
    side: signedPaise > 0 ? 'Dr' : 'Cr',
  };
}
