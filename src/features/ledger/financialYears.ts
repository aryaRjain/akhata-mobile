import { buildOpeningStockTransferMap } from './inventory';
import {
  compareCalendarDays,
  formatDisplayDate,
  getLocalTodayCalendarDay,
  pad2,
  parseCalendarDay,
  toCalendarDay,
} from './ledgerMath';
import { projectAllVouchersToLedgerEntries } from './postingEngine';
import { computeBalancesReport } from './reportsMath';
import type {
  AccountRecord,
  CalendarDay,
  DateRange,
  FinancialYearBucket,
} from './types';

export function getFinancialYearStartForDate(day: CalendarDay): number {
  const { year, month } = parseCalendarDay(day);
  return month >= 4 ? year : year - 1;
}

export function getFinancialYearRange(startYear: number): DateRange {
  return {
    from: toCalendarDay(startYear, 4, 1),
    to: toCalendarDay(startYear + 1, 3, 31),
  };
}

export function formatFinancialYearLabel(startYear: number): string {
  const endShort = pad2((startYear + 1) % 100);
  return `FY ${startYear}-${endShort}`;
}

export function isDateInFinancialYear(day: CalendarDay, startYear: number): boolean {
  const range = getFinancialYearRange(startYear);
  return (
    compareCalendarDays(day, range.from) >= 0 &&
    compareCalendarDays(day, range.to) <= 0
  );
}

export function getDefaultDateForFinancialYear(
  startYear: number,
  today: CalendarDay = getLocalTodayCalendarDay(),
): CalendarDay {
  if (isDateInFinancialYear(today, startYear)) {
    return today;
  }
  return toCalendarDay(startYear, 4, 1);
}

export function getDefaultRangeForFinancialYear(
  startYear: number,
  today: CalendarDay = getLocalTodayCalendarDay(),
): DateRange {
  const fyRange = getFinancialYearRange(startYear);
  if (isDateInFinancialYear(today, startYear)) {
    return { from: fyRange.from, to: today };
  }
  return fyRange;
}

export function validateDateInActiveFinancialYear(
  day: CalendarDay,
  activeFinancialYear: number,
): { ok: true } | { ok: false; error: string } {
  if (isDateInFinancialYear(day, activeFinancialYear)) {
    return { ok: true };
  }
  const range = getFinancialYearRange(activeFinancialYear);
  return {
    ok: false,
    error: `Date ${formatDisplayDate(day)} must fall within ${formatFinancialYearLabel(activeFinancialYear)} (${formatDisplayDate(range.from)} to ${formatDisplayDate(range.to)}).`,
  };
}

export function createEmptyFinancialYearBucket(
  startYear: number,
): FinancialYearBucket {
  return {
    startYear,
    openingBalancesByAccountId: {},
    openingStockByKey: {},
    completedTransfers: {},
    vouchers: [],
    txVouchers: [],
    cashBankVouchers: [],
    jvVouchers: [],
    uchlakVouchers: [],
  };
}

export function cloneFinancialYearBucket(
  bucket: FinancialYearBucket,
): FinancialYearBucket {
  return {
    startYear: bucket.startYear,
    openingBalancesByAccountId: { ...bucket.openingBalancesByAccountId },
    openingStockByKey: { ...bucket.openingStockByKey },
    completedTransfers: { ...bucket.completedTransfers },
    vouchers: bucket.vouchers.map((v) => ({ ...v })),
    txVouchers: bucket.txVouchers.map((tv) => ({
      ...tv,
      lines: tv.lines.map((l) => ({ ...l })),
    })),
    cashBankVouchers: bucket.cashBankVouchers.map((cb) => ({
      ...cb,
      lines: cb.lines.map((l) => ({ ...l })),
    })),
    jvVouchers: bucket.jvVouchers.map((jv) => ({
      ...jv,
      lines: jv.lines.map((l) => ({ ...l })),
    })),
    uchlakVouchers: bucket.uchlakVouchers.map((uc) => ({
      ...uc,
      jamaLines: uc.jamaLines.map((l) => ({ ...l })),
      udharLines: uc.udharLines.map((l) => ({ ...l })),
    })),
  };
}

/**
 * Applies a financial year's opening balances onto shared AccountRecords so
 * statement, balance, and picker views reflect the active year's openings.
 */
export function applyFinancialYearOpeningBalances(
  accounts: AccountRecord[],
  bucket: FinancialYearBucket,
): AccountRecord[] {
  return accounts.map((acc) => ({
    ...acc,
    openingBalancePaise: bucket.openingBalancesByAccountId[acc.id] ?? 0,
  }));
}

/**
 * Computes party closing balances as of 31 March of `sourceBucket` using the
 * exact same statement closing formula (`opening + periodDr - periodCr`) over all
 * projected voucher types (Sales, Purchase, Receipt, Payment, JV, Uchlak, and
 * base statement vouchers, counting both Non Verified/Pending and Verified),
 * reconciles totals, and returns `openingBalancesByAccountId` for 1 April.
 */
export function computeYearClosingBalances(
  accounts: AccountRecord[],
  sourceBucket: FinancialYearBucket,
): { ok: true; closingBalancesByAccountId: Record<string, number> } | { ok: false; error: string } {
  const sourceAccounts = applyFinancialYearOpeningBalances(accounts, sourceBucket);
  const fyRange = getFinancialYearRange(sourceBucket.startYear);
  const projected = projectAllVouchersToLedgerEntries({
    baseVouchers: sourceBucket.vouchers,
    txVouchers: sourceBucket.txVouchers,
    cashBankVouchers: sourceBucket.cashBankVouchers,
    jvVouchers: sourceBucket.jvVouchers,
    uchlakVouchers: sourceBucket.uchlakVouchers,
    accounts: sourceAccounts,
  });

  const rows = computeBalancesReport(sourceAccounts, projected, fyRange, 'All');
  const closingBalancesByAccountId: Record<string, number> = {};
  let sumOpening = 0;
  let sumPeriodDr = 0;
  let sumPeriodCr = 0;
  let sumClosing = 0;

  for (const row of rows) {
    if (!Number.isInteger(row.closingBalancePaise)) {
      return {
        ok: false,
        error: `Reconciliation failed for ${row.account.name}: non-integer closing balance.`,
      };
    }
    sumOpening += row.openingAtFromPaise;
    sumPeriodDr += row.periodDrPaise;
    sumPeriodCr += row.periodCrPaise;
    sumClosing += row.closingBalancePaise;
    if (row.closingBalancePaise !== 0) {
      closingBalancesByAccountId[row.account.id] = row.closingBalancePaise;
    }
  }

  if (sumOpening + sumPeriodDr - sumPeriodCr !== sumClosing) {
    return {
      ok: false,
      error: 'Balance reconciliation failed: Dr/Cr movements do not match closing balances.',
    };
  }

  return { ok: true, closingBalancesByAccountId };
}

export function transferStockInventoryForBucket(
  sourceBucket: FinancialYearBucket,
): Record<string, number> {
  return buildOpeningStockTransferMap(
    sourceBucket.txVouchers,
    sourceBucket.openingStockByKey,
  );
}

export interface DeleteYearPreview {
  targetYear: number;
  targetLabel: string;
  destYear: number;
  destLabel: string;
  isFutureYear: boolean;
  isEmpty: boolean;
  voucherCount: number;
  balancesTransferred: boolean;
  stockTransferred: boolean;
  incompleteItems: string[];
}

export function getDeleteYearEligibility(
  bucketsByYear: Record<string, FinancialYearBucket>,
  targetYear: number,
  today: CalendarDay = getLocalTodayCalendarDay(),
): { canDelete: true; reason: null } | { canDelete: false; reason: string } {
  if (!bucketsByYear[String(targetYear)]) {
    return {
      canDelete: false,
      reason: `${formatFinancialYearLabel(targetYear)} was not found.`,
    };
  }
  if (Object.keys(bucketsByYear).length <= 1) {
    return {
      canDelete: false,
      reason: 'Cannot delete the last remaining financial year.',
    };
  }
  const currentYear = getFinancialYearStartForDate(today);
  if (targetYear === currentYear) {
    return {
      canDelete: false,
      reason: 'Cannot delete the current financial year.',
    };
  }
  return { canDelete: true, reason: null };
}

export function buildDeleteYearPreview(
  bucketsByYear: Record<string, FinancialYearBucket>,
  targetYear: number,
  today: CalendarDay = getLocalTodayCalendarDay(),
): { ok: true; preview: DeleteYearPreview } | { ok: false; error: string } {
  const eligibility = getDeleteYearEligibility(bucketsByYear, targetYear, today);
  if (!eligibility.canDelete) {
    return { ok: false, error: eligibility.reason };
  }

  const currentYear = getFinancialYearStartForDate(today);
  const bucket = bucketsByYear[String(targetYear)];
  const destYear = targetYear + 1;
  const destBucket = bucketsByYear[String(destYear)];
  const balancesTransferred =
    destBucket?.completedTransfers.balancesFromYear === targetYear;
  const stockTransferred =
    destBucket?.completedTransfers.stockFromYear === targetYear;

  const incompleteItems: string[] = [];
  if (!balancesTransferred) {
    incompleteItems.push('Party Opening Balances');
  }
  if (!stockTransferred) {
    incompleteItems.push('Stock Inventory');
  }

  const voucherCount =
    bucket.txVouchers.length +
    bucket.cashBankVouchers.length +
    bucket.jvVouchers.length +
    bucket.uchlakVouchers.length +
    bucket.vouchers.length;

  const isEmpty =
    voucherCount === 0 &&
    Object.keys(bucket.openingBalancesByAccountId).length === 0 &&
    Object.keys(bucket.openingStockByKey).length === 0 &&
    bucket.completedTransfers.balancesFromYear === undefined &&
    bucket.completedTransfers.stockFromYear === undefined;

  return {
    ok: true,
    preview: {
      targetYear,
      targetLabel: formatFinancialYearLabel(targetYear),
      destYear,
      destLabel: formatFinancialYearLabel(destYear),
      isFutureYear: targetYear > currentYear,
      isEmpty,
      voucherCount,
      balancesTransferred,
      stockTransferred,
      incompleteItems,
    },
  };
}
