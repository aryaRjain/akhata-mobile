import { parseCalendarDay } from './ledgerMath';
import type {
  AccountRecord,
  CalendarDay,
  CashBankVoucher,
  JvVoucher,
  SalesPurchaseVoucher,
  StatementTab,
  UchlakVoucher,
  VoucherEntry,
  VoucherVerificationStatus,
} from './types';

function toStatementStatus(status: VoucherVerificationStatus): StatementTab {
  return status === 'Verified' ? 'Verified' : 'Pending';
}

export interface ProjectLedgerInput {
  baseVouchers: VoucherEntry[];
  txVouchers: SalesPurchaseVoucher[];
  cashBankVouchers: CashBankVoucher[];
  jvVouchers: JvVoucher[];
  uchlakVouchers: UchlakVoucher[];
  accounts: AccountRecord[];
}

/**
 * Projects all saved transaction collections (Sales, Purchase, Receipts, Payments,
 * JV, and Uchlak) into unified VoucherEntry[] records alongside base statement fixtures.
 *
 * Consistent posting rules across Statement (S-14), Balances (S-17), and M-07/M-08:
 * - Status: 'Verified' -> 'Verified', 'Non Verified' (and Uchlak) -> 'Pending'.
 * - Sales: Party Dr (+total), Wholesale Sales Revenue (if present) Cr (-total).
 * - Purchase: Party Cr (-total).
 * - Receipt: Line Account Cr (-line), Header Bank/Cash Dr (+line).
 * - Payment: Line Account Dr (+line), Header Bank/Cash Cr (-line).
 * - JV: Debit lines Dr (+amount), Credit lines Cr (-amount).
 * - Uchlak: Jama -> Line Account Cr, Header Bank/Cash Dr; Udhar -> Line Account Dr, Header Bank/Cash Cr.
 */
export function projectAllVouchersToLedgerEntries(
  input: ProjectLedgerInput,
): VoucherEntry[] {
  const result: VoucherEntry[] = [...input.baseVouchers];
  const salesRevAccount = input.accounts.find(
    (a) => a.id === 'acc-sales-revenue' || a.group === 'Revenue',
  );

  for (const tv of input.txVouchers) {
    const status = toStatementStatus(tv.status);
    if (tv.kind === 'Sales') {
      result.push({
        id: `post-${tv.id}-party`,
        accountId: tv.partyId,
        date: tv.date,
        counterpartyName: salesRevAccount?.name ?? 'Sales A/c',
        voucherLabel: `Sales - ${tv.docNumber}`,
        amountPaise: tv.totalAmountPaise,
        side: 'Dr',
        status,
      });
      if (salesRevAccount && salesRevAccount.id !== tv.partyId) {
        result.push({
          id: `post-${tv.id}-rev`,
          accountId: salesRevAccount.id,
          date: tv.date,
          counterpartyName: tv.partyName,
          voucherLabel: `Sales - ${tv.docNumber}`,
          amountPaise: tv.totalAmountPaise,
          side: 'Cr',
          status,
        });
      }
    } else {
      result.push({
        id: `post-${tv.id}-party`,
        accountId: tv.partyId,
        date: tv.date,
        counterpartyName: 'Purchase A/c',
        voucherLabel: `Purchase - ${tv.docNumber}`,
        amountPaise: tv.totalAmountPaise,
        side: 'Cr',
        status,
      });
    }
  }

  for (const cb of input.cashBankVouchers) {
    const status = toStatementStatus(cb.status);
    const isReceipt = cb.kind === 'Receipt';
    const labelPrefix = isReceipt ? 'Receipt' : 'Payment';

    for (const line of cb.lines) {
      result.push({
        id: `post-${cb.id}-line-${line.id}`,
        accountId: line.accountId,
        date: cb.date,
        counterpartyName: cb.bankCashAccountName,
        voucherLabel: `${labelPrefix} - ${cb.docNumber}`,
        amountPaise: line.amountPaise,
        side: isReceipt ? 'Cr' : 'Dr',
        status,
      });
      result.push({
        id: `post-${cb.id}-bank-${line.id}`,
        accountId: cb.bankCashAccountId,
        date: cb.date,
        counterpartyName: line.accountName,
        voucherLabel: `${labelPrefix} - ${cb.docNumber}`,
        amountPaise: line.amountPaise,
        side: isReceipt ? 'Dr' : 'Cr',
        status,
      });
    }
  }

  for (const jv of input.jvVouchers) {
    const status = toStatementStatus(jv.status);
    for (const line of jv.lines) {
      result.push({
        id: `post-${jv.id}-line-${line.id}`,
        accountId: line.accountId,
        date: jv.date,
        counterpartyName: 'Journal Voucher',
        voucherLabel: `JV - ${jv.docNumber}`,
        amountPaise: line.amountPaise,
        side: line.side === 'Debit' ? 'Dr' : 'Cr',
        status,
      });
    }
  }

  for (const uc of input.uchlakVouchers) {
    for (const line of uc.jamaLines) {
      result.push({
        id: `post-${uc.id}-jama-line-${line.id}`,
        accountId: line.accountId,
        date: uc.date,
        counterpartyName: uc.bankCashAccountName,
        voucherLabel: `Uchlak Jama - ${uc.docNumber}`,
        amountPaise: line.amountPaise,
        side: 'Cr',
        status: 'Pending',
      });
      result.push({
        id: `post-${uc.id}-jama-bank-${line.id}`,
        accountId: uc.bankCashAccountId,
        date: uc.date,
        counterpartyName: line.accountName,
        voucherLabel: `Uchlak Jama - ${uc.docNumber}`,
        amountPaise: line.amountPaise,
        side: 'Dr',
        status: 'Pending',
      });
    }
    for (const line of uc.udharLines) {
      result.push({
        id: `post-${uc.id}-udhar-line-${line.id}`,
        accountId: line.accountId,
        date: uc.date,
        counterpartyName: uc.bankCashAccountName,
        voucherLabel: `Uchlak Udhar - ${uc.docNumber}`,
        amountPaise: line.amountPaise,
        side: 'Dr',
        status: 'Pending',
      });
      result.push({
        id: `post-${uc.id}-udhar-bank-${line.id}`,
        accountId: uc.bankCashAccountId,
        date: uc.date,
        counterpartyName: line.accountName,
        voucherLabel: `Uchlak Udhar - ${uc.docNumber}`,
        amountPaise: line.amountPaise,
        side: 'Cr',
        status: 'Pending',
      });
    }
  }

  return result;
}

export interface MonthlyRegisterRow {
  id: string;
  voucherType: 'Sales' | 'Purchase' | 'Receipt' | 'Payment' | 'JV' | 'Uchlak';
  docNumber: number;
  date: CalendarDay;
  accountName: string;
  statusLabel: string;
  amountPaise: number;
}

function getMonthKey(day: CalendarDay): string {
  const { year, month } = parseCalendarDay(day);
  return `${year}-${month < 10 ? `0${month}` : `${month}`}`;
}

export function buildMonthlyRegisterRows(
  monthKey: string,
  collections: {
    txVouchers: SalesPurchaseVoucher[];
    cashBankVouchers: CashBankVoucher[];
    jvVouchers: JvVoucher[];
    uchlakVouchers: UchlakVoucher[];
  },
): MonthlyRegisterRow[] {
  const rows: MonthlyRegisterRow[] = [];

  for (const tv of collections.txVouchers) {
    if (getMonthKey(tv.date) !== monthKey) continue;
    rows.push({
      id: tv.id,
      voucherType: tv.kind,
      docNumber: tv.docNumber,
      date: tv.date,
      accountName: tv.partyName,
      statusLabel: tv.status,
      amountPaise: tv.totalAmountPaise,
    });
  }

  for (const cb of collections.cashBankVouchers) {
    if (getMonthKey(cb.date) !== monthKey) continue;
    rows.push({
      id: cb.id,
      voucherType: cb.kind,
      docNumber: cb.docNumber,
      date: cb.date,
      accountName: cb.bankCashAccountName,
      statusLabel: cb.status,
      amountPaise: cb.totalAmountPaise,
    });
  }

  for (const jv of collections.jvVouchers) {
    if (getMonthKey(jv.date) !== monthKey) continue;
    rows.push({
      id: jv.id,
      voucherType: 'JV',
      docNumber: jv.docNumber,
      date: jv.date,
      accountName: `${jv.lines.length} line(s)`,
      statusLabel: jv.status,
      amountPaise: jv.totalDebitPaise,
    });
  }

  for (const uc of collections.uchlakVouchers) {
    if (getMonthKey(uc.date) !== monthKey) continue;
    rows.push({
      id: uc.id,
      voucherType: 'Uchlak',
      docNumber: uc.docNumber,
      date: uc.date,
      accountName: uc.bankCashAccountName,
      statusLabel: 'Pending',
      amountPaise: uc.jamaTotalPaise + uc.udharTotalPaise,
    });
  }

  return rows.sort((a, b) => {
    if (a.date !== b.date) return a.date > b.date ? -1 : 1;
    return b.docNumber - a.docNumber;
  });
}
