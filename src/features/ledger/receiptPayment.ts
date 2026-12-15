import { computeAccountStatement, getDefaultLedgerDateRange, getLocalTodayCalendarDay } from './ledgerMath';
import { formatPaiseFixed2, getAvailableVoucherMonthChips, getMonthChipKey, parseDecimalToScaledInt } from './salesPurchase';
import type {
  AccountRecord,
  CalendarDay,
  CashBankLineItem,
  CashBankVoucher,
  CashBankVoucherKind,
  VoucherEntry,
  VoucherVerificationStatus,
} from './types';

export interface CashBankLineEvaluation {
  valid: boolean;
  amountPaise: number;
  error: string | null;
}

/**
 * Evaluates a Receipt / Payment line item draft.
 * Demo rule: requires a selected account and a strictly positive amount (> 0).
 */
export function evaluateCashBankLineDraft(draft: {
  accountId: string | null;
  amountText: string;
}): CashBankLineEvaluation {
  const amountPaise = parseDecimalToScaledInt(draft.amountText, 2, 2);

  if (!draft.accountId) {
    return {
      valid: false,
      amountPaise: amountPaise ?? 0,
      error: 'Please select an account.',
    };
  }
  if (amountPaise === null || amountPaise <= 0) {
    return {
      valid: false,
      amountPaise: 0,
      error: 'Amount must be greater than 0.00.',
    };
  }
  return {
    valid: true,
    amountPaise,
    error: null,
  };
}

export function summarizeCashBankLines(lines: CashBankLineItem[]): {
  count: number;
  totalAmountPaise: number;
} {
  let totalAmountPaise = 0;
  for (const line of lines) {
    totalAmountPaise += line.amountPaise;
  }
  return {
    count: lines.length,
    totalAmountPaise,
  };
}

/**
 * Computes the read-only preview balance for M-07 Display from Phase 3A statement fixtures.
 */
export function getPreviewAccountBalancePaise(
  account: AccountRecord | null,
  vouchers: VoucherEntry[],
  today: CalendarDay = getLocalTodayCalendarDay(),
): number {
  if (!account) return 0;
  const range = getDefaultLedgerDateRange(today);
  const stmt = computeAccountStatement(account, vouchers, range, 'Pending');
  return stmt.closingBalancePaise;
}

export function formatM07BalanceDisplay(signedPaise: number): string {
  if (signedPaise === 0) return '0.00';
  const side = signedPaise > 0 ? 'Dr' : 'Cr';
  return `${formatPaiseFixed2(Math.abs(signedPaise))} ${side}`;
}

export function filterCashBankVouchers(
  vouchers: CashBankVoucher[],
  filter: {
    kind: CashBankVoucherKind;
    monthChip: string;
    status: VoucherVerificationStatus;
  },
): {
  nonVerifiedCount: number;
  verifiedCount: number;
  rows: CashBankVoucher[];
  totalAmountPaise: number;
} {
  const byKindAndMonth = vouchers.filter((v) => {
    if (v.kind !== filter.kind) return false;
    if (filter.monthChip !== 'All' && getMonthChipKey(v.date) !== filter.monthChip) {
      return false;
    }
    return true;
  });

  const nonVerifiedCount = byKindAndMonth.filter((v) => v.status === 'Non Verified').length;
  const verifiedCount = byKindAndMonth.filter((v) => v.status === 'Verified').length;

  const rows = byKindAndMonth
    .filter((v) => v.status === filter.status)
    .sort((a, b) => {
      if (a.date !== b.date) return a.date > b.date ? -1 : 1;
      return b.docNumber - a.docNumber;
    });

  let totalAmountPaise = 0;
  for (const row of rows) {
    totalAmountPaise += row.totalAmountPaise;
  }

  return {
    nonVerifiedCount,
    verifiedCount,
    rows,
    totalAmountPaise,
  };
}

export function getCashBankMonthChips(vouchers: CashBankVoucher[]): string[] {
  return getAvailableVoucherMonthChips(
    vouchers.map((v) => ({
      id: v.id,
      kind: 'Sales',
      docNumber: v.docNumber,
      date: v.date,
      partyId: v.bankCashAccountId,
      partyName: v.bankCashAccountName,
      clientDocNo: '',
      clientDocDate: null,
      status: v.status,
      lines: [],
      narration: v.narration,
      totalUnitsScaled: 0,
      totalAmountPaise: v.totalAmountPaise,
    })),
  );
}

export interface SaveCashBankDraftInput {
  id: string | null;
  kind: CashBankVoucherKind;
  date: CalendarDay;
  bankCashAccount: AccountRecord | null;
  lines: CashBankLineItem[];
  narration: string;
}

export type SaveCashBankOutcome =
  | { ok: false; error: string }
  | { ok: true; voucher: CashBankVoucher; vouchers: CashBankVoucher[] };

export type DeleteCashBankOutcome =
  | { ok: false; error: string }
  | { ok: true; vouchers: CashBankVoucher[] };

function nextCashBankDocNumber(vouchers: CashBankVoucher[], kind: CashBankVoucherKind): number {
  let maxDoc = kind === 'Receipt' ? 300 : 400;
  for (const v of vouchers) {
    if (v.kind === kind && v.docNumber > maxDoc) {
      maxDoc = v.docNumber;
    }
  }
  return maxDoc + 1;
}

function nextCashBankId(vouchers: CashBankVoucher[], kind: CashBankVoucherKind): string {
  const prefix = kind === 'Receipt' ? 'cb-rec' : 'cb-pay';
  const ids = new Set(vouchers.map((v) => v.id));
  let idx = vouchers.length + 1;
  while (ids.has(`${prefix}-${idx}`)) {
    idx += 1;
  }
  return `${prefix}-${idx}`;
}

export function saveCashBankVoucher(
  vouchers: CashBankVoucher[],
  draft: SaveCashBankDraftInput,
): SaveCashBankOutcome {
  if (!draft.bankCashAccount || draft.bankCashAccount.group !== 'Bank & Cash A/c.') {
    return {
      ok: false,
      error: 'Please select a Bank & Cash account.',
    };
  }
  if (draft.lines.length === 0) {
    return {
      ok: false,
      error: 'Add at least one account line item before saving.',
    };
  }
  if (draft.lines.some((line) => line.amountPaise <= 0)) {
    return {
      ok: false,
      error: 'Every line amount must be greater than 0.00.',
    };
  }

  const existing = draft.id
    ? vouchers.find((v) => v.id === draft.id && v.kind === draft.kind)
    : undefined;

  const { totalAmountPaise } = summarizeCashBankLines(draft.lines);

  const voucher: CashBankVoucher = {
    id: existing ? existing.id : nextCashBankId(vouchers, draft.kind),
    kind: draft.kind,
    docNumber: existing ? existing.docNumber : nextCashBankDocNumber(vouchers, draft.kind),
    date: draft.date,
    bankCashAccountId: draft.bankCashAccount.id,
    bankCashAccountName: draft.bankCashAccount.name,
    // New vouchers save under Non Verified; existing keeps its verification status
    status: existing ? existing.status : 'Non Verified',
    lines: draft.lines.map((l) => ({ ...l })),
    narration: draft.narration.trim(),
    totalAmountPaise,
  };

  const nextList = existing
    ? vouchers.map((v) => (v.id === existing.id ? voucher : v))
    : [...vouchers, voucher];

  return { ok: true, voucher, vouchers: nextList };
}

export function deleteCashBankVoucher(
  vouchers: CashBankVoucher[],
  id: string | null,
  kind: CashBankVoucherKind,
): DeleteCashBankOutcome {
  if (!id || !vouchers.some((v) => v.id === id && v.kind === kind)) {
    return {
      ok: false,
      error: 'Open a saved voucher from List before deleting.',
    };
  }
  return {
    ok: true,
    vouchers: vouchers.filter((v) => v.id !== id),
  };
}

export function isAccountLinkedToCashBankVouchers(
  accountId: string,
  cashBankVouchers: CashBankVoucher[],
): boolean {
  return cashBankVouchers.some(
    (v) =>
      v.bankCashAccountId === accountId ||
      v.lines.some((line) => line.accountId === accountId),
  );
}
