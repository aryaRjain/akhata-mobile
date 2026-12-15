import { formatPaiseFixed2, getAvailableVoucherMonthChips, getMonthChipKey, parseDecimalToScaledInt } from './salesPurchase';
import type {
  AccountRecord,
  CalendarDay,
  CashBankLineItem,
  JvLineItem,
  JvVoucher,
  UchlakVoucher,
  VoucherVerificationStatus,
} from './types';

// ============================================================================
// JV (S-11 & M-08) helpers
// ============================================================================

export interface JvLineEvaluation {
  valid: boolean;
  side: 'Debit' | 'Credit' | null;
  amountPaise: number;
  error: string | null;
}

/**
 * Evaluates an M-08 JV line draft.
 * Demo rule: requires an account and exactly one positive amount on either Debit or Credit.
 */
export function evaluateJvLineDraft(draft: {
  accountId: string | null;
  debitText: string;
  creditText: string;
}): JvLineEvaluation {
  const debitPaise = parseDecimalToScaledInt(draft.debitText, 2, 2);
  const creditPaise = parseDecimalToScaledInt(draft.creditText, 2, 2);

  if (!draft.accountId) {
    return {
      valid: false,
      side: null,
      amountPaise: 0,
      error: 'Please select an account.',
    };
  }
  if (debitPaise === null || creditPaise === null) {
    return {
      valid: false,
      side: null,
      amountPaise: 0,
      error: 'Enter valid amounts (up to 2 decimal places).',
    };
  }
  if (debitPaise > 0 && creditPaise > 0) {
    return {
      valid: false,
      side: null,
      amountPaise: 0,
      error: 'Enter a positive amount on either Debit or Credit, not both.',
    };
  }
  if (debitPaise <= 0 && creditPaise <= 0) {
    return {
      valid: false,
      side: null,
      amountPaise: 0,
      error: 'Enter a positive amount on either Debit or Credit.',
    };
  }

  return debitPaise > 0
    ? { valid: true, side: 'Debit', amountPaise: debitPaise, error: null }
    : { valid: true, side: 'Credit', amountPaise: creditPaise, error: null };
}

export function summarizeJvLines(lines: JvLineItem[]): {
  count: number;
  totalDebitPaise: number;
  totalCreditPaise: number;
  differencePaise: number;
  isBalanced: boolean;
} {
  let totalDebitPaise = 0;
  let totalCreditPaise = 0;
  for (const line of lines) {
    if (line.side === 'Debit') {
      totalDebitPaise += line.amountPaise;
    } else {
      totalCreditPaise += line.amountPaise;
    }
  }
  const differencePaise = Math.abs(totalDebitPaise - totalCreditPaise);
  return {
    count: lines.length,
    totalDebitPaise,
    totalCreditPaise,
    differencePaise,
    isBalanced: lines.length > 0 && totalDebitPaise === totalCreditPaise,
  };
}

export interface SaveJvDraftInput {
  id: string | null;
  date: CalendarDay;
  directTransfer: boolean;
  lines: JvLineItem[];
  narration: string;
}

export type SaveJvOutcome =
  | { ok: false; error: string }
  | { ok: true; voucher: JvVoucher; vouchers: JvVoucher[] };

export type DeleteJvOutcome =
  | { ok: false; error: string }
  | { ok: true; vouchers: JvVoucher[] };

function nextJvDocNumber(vouchers: JvVoucher[]): number {
  let maxDoc = 500;
  for (const v of vouchers) {
    if (v.docNumber > maxDoc) {
      maxDoc = v.docNumber;
    }
  }
  return maxDoc + 1;
}

function nextJvId(vouchers: JvVoucher[]): string {
  const ids = new Set(vouchers.map((v) => v.id));
  let idx = vouchers.length + 1;
  while (ids.has(`jv-${idx}`)) {
    idx += 1;
  }
  return `jv-${idx}`;
}

export function saveJvVoucher(
  vouchers: JvVoucher[],
  draft: SaveJvDraftInput,
): SaveJvOutcome {
  if (draft.lines.length === 0) {
    return {
      ok: false,
      error: 'Add at least one Debit and one Credit line before saving.',
    };
  }
  const { totalDebitPaise, totalCreditPaise, differencePaise } = summarizeJvLines(draft.lines);
  if (totalDebitPaise !== totalCreditPaise) {
    return {
      ok: false,
      error: `Debit (₹ ${formatPaiseFixed2(totalDebitPaise)}) and Credit (₹ ${formatPaiseFixed2(totalCreditPaise)}) totals must be equal to save. Difference: ₹ ${formatPaiseFixed2(differencePaise)}.`,
    };
  }

  const existing = draft.id ? vouchers.find((v) => v.id === draft.id) : undefined;
  const voucher: JvVoucher = {
    id: existing ? existing.id : nextJvId(vouchers),
    docNumber: existing ? existing.docNumber : nextJvDocNumber(vouchers),
    date: draft.date,
    directTransfer: draft.directTransfer,
    status: existing ? existing.status : 'Non Verified',
    lines: draft.lines.map((l) => ({ ...l })),
    narration: draft.narration.trim(),
    totalDebitPaise,
    totalCreditPaise,
  };

  const nextList = existing
    ? vouchers.map((v) => (v.id === existing.id ? voucher : v))
    : [...vouchers, voucher];

  return { ok: true, voucher, vouchers: nextList };
}

export function deleteJvVoucher(
  vouchers: JvVoucher[],
  id: string | null,
): DeleteJvOutcome {
  if (!id || !vouchers.some((v) => v.id === id)) {
    return { ok: false, error: 'Open a saved JV voucher from List before deleting.' };
  }
  return {
    ok: true,
    vouchers: vouchers.filter((v) => v.id !== id),
  };
}

export function filterJvVouchers(
  vouchers: JvVoucher[],
  filter: { monthChip: string; status: VoucherVerificationStatus },
): {
  nonVerifiedCount: number;
  verifiedCount: number;
  rows: JvVoucher[];
  totalAmountPaise: number;
} {
  const byMonth = vouchers.filter((v) => {
    if (filter.monthChip !== 'All' && getMonthChipKey(v.date) !== filter.monthChip) {
      return false;
    }
    return true;
  });

  const nonVerifiedCount = byMonth.filter((v) => v.status === 'Non Verified').length;
  const verifiedCount = byMonth.filter((v) => v.status === 'Verified').length;

  const rows = byMonth
    .filter((v) => v.status === filter.status)
    .sort((a, b) => {
      if (a.date !== b.date) return a.date > b.date ? -1 : 1;
      return b.docNumber - a.docNumber;
    });

  let totalAmountPaise = 0;
  for (const row of rows) {
    totalAmountPaise += row.totalDebitPaise;
  }

  return {
    nonVerifiedCount,
    verifiedCount,
    rows,
    totalAmountPaise,
  };
}

export function getJvMonthChips(vouchers: JvVoucher[]): string[] {
  return getAvailableVoucherMonthChips(
    vouchers.map((v) => ({
      id: v.id,
      kind: 'Sales',
      docNumber: v.docNumber,
      date: v.date,
      partyId: '',
      partyName: '',
      clientDocNo: '',
      clientDocDate: null,
      status: v.status,
      lines: [],
      narration: v.narration,
      totalUnitsScaled: 0,
      totalAmountPaise: v.totalDebitPaise,
    })),
  );
}

// ============================================================================
// Uchlak (S-12) helpers
// ============================================================================

export function summarizeUchlakTabLines(lines: CashBankLineItem[]): {
  count: number;
  totalPaise: number;
} {
  let totalPaise = 0;
  for (const l of lines) {
    totalPaise += l.amountPaise;
  }
  return { count: lines.length, totalPaise };
}

export interface SaveUchlakDraftInput {
  id: string | null;
  date: CalendarDay;
  bankCashAccount: AccountRecord | null;
  jamaLines: CashBankLineItem[];
  udharLines: CashBankLineItem[];
  narration: string;
}

export type SaveUchlakOutcome =
  | { ok: false; error: string }
  | { ok: true; voucher: UchlakVoucher; vouchers: UchlakVoucher[] };

function nextUchlakDocNumber(vouchers: UchlakVoucher[]): number {
  let maxDoc = 600;
  for (const v of vouchers) {
    if (v.docNumber > maxDoc) {
      maxDoc = v.docNumber;
    }
  }
  return maxDoc + 1;
}

function nextUchlakId(vouchers: UchlakVoucher[]): string {
  const ids = new Set(vouchers.map((v) => v.id));
  let idx = vouchers.length + 1;
  while (ids.has(`uch-${idx}`)) {
    idx += 1;
  }
  return `uch-${idx}`;
}

export function saveUchlakVoucher(
  vouchers: UchlakVoucher[],
  draft: SaveUchlakDraftInput,
): SaveUchlakOutcome {
  if (!draft.bankCashAccount || draft.bankCashAccount.group !== 'Bank & Cash A/c.') {
    return {
      ok: false,
      error: 'Please select a Bank & Cash account.',
    };
  }
  if (draft.jamaLines.length === 0 && draft.udharLines.length === 0) {
    return {
      ok: false,
      error: 'Add at least one Jama or Udhar entry before saving.',
    };
  }

  const existing = draft.id ? vouchers.find((v) => v.id === draft.id) : undefined;
  const jamaSummary = summarizeUchlakTabLines(draft.jamaLines);
  const udharSummary = summarizeUchlakTabLines(draft.udharLines);

  const voucher: UchlakVoucher = {
    id: existing ? existing.id : nextUchlakId(vouchers),
    docNumber: existing ? existing.docNumber : nextUchlakDocNumber(vouchers),
    date: draft.date,
    bankCashAccountId: draft.bankCashAccount.id,
    bankCashAccountName: draft.bankCashAccount.name,
    jamaLines: draft.jamaLines.map((l) => ({ ...l })),
    udharLines: draft.udharLines.map((l) => ({ ...l })),
    narration: draft.narration.trim(),
    jamaTotalPaise: jamaSummary.totalPaise,
    udharTotalPaise: udharSummary.totalPaise,
  };

  const nextList = existing
    ? vouchers.map((v) => (v.id === existing.id ? voucher : v))
    : [...vouchers, voucher];

  return { ok: true, voucher, vouchers: nextList };
}

export function isAccountLinkedToJvOrUchlak(
  accountId: string,
  jvVouchers: JvVoucher[],
  uchlakVouchers: UchlakVoucher[],
): boolean {
  return (
    jvVouchers.some((jv) => jv.lines.some((l) => l.accountId === accountId)) ||
    uchlakVouchers.some(
      (u) =>
        u.bankCashAccountId === accountId ||
        u.jamaLines.some((l) => l.accountId === accountId) ||
        u.udharLines.some((l) => l.accountId === accountId),
    )
  );
}
