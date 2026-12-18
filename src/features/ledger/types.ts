/**
 * Timezone-free calendar day represented strictly as "YYYY-MM-DD".
 */
export type CalendarDay = `${number}-${string}-${string}`;

export interface DateRange {
  from: CalendarDay;
  to: CalendarDay;
}

export const ACCOUNT_GROUPS = [
  'Sundry Creditors',
  'Current Assets',
  'Job Workers',
  'Revenue',
  'Expenses',
  'Job Processing A/c.',
  'Bank & Cash A/c.',
  'Liabilities',
  'Sundry Debtors',
] as const;

export type AccountGroup = (typeof ACCOUNT_GROUPS)[number];

export type AccountFilterChip = 'All' | 'Debtors' | 'Creditors' | 'Bank/Cash';

export type StatementTab = 'Pending' | 'Verified';

export type BalanceSide = 'Dr' | 'Cr';

export interface AccountRecord {
  id: string;
  name: string;
  nickName: string;
  syntheticNumber: string;
  phoneNumbers: string[];
  gstNumber: string;
  group: AccountGroup;
  isFavorite: boolean;
  /**
   * FY opening balance stored in signed integer paise:
   * positive = Dr, negative = Cr, 0 = zero opening (rendered as "0 Cr" on S-14).
   */
  openingBalancePaise: number;
}

export const EMPLOYEE_RIGHTS = ['A', 'B', 'C', 'D', 'E'] as const;

export type EmployeeRightCode = (typeof EMPLOYEE_RIGHTS)[number];

/**
 * Employee master record for S-04 preview.
 * Passwords are never stored in state, persisted, or logged.
 */
export interface EmployeeRecord {
  id: string;
  name: string;
  mobileNumber: string;
  isAdmin: boolean;
  isActive: boolean;
  allowUpdate: boolean;
  noOfDays: number;
  rights: EmployeeRightCode[];
}

export const UOM_OPTIONS = ['CTN', 'DOZ', 'DRM', 'FTS', 'GGR', 'GMS'] as const;

export type UomCode = (typeof UOM_OPTIONS)[number];

export type ProductPickerTab = 'All' | 'Customer';

/**
 * Product master record for S-05 and M-02 preview.
 * Minimum rate uses integer paise; stock & pricing formulas remain deferred.
 */
export interface ProductRecord {
  id: string;
  description: string;
  printName: string;
  shortCode: string;
  minimumRatePaise: number;
  uom: string | null;
  openingBalance: string;
  isFavorite: boolean;
  customerIds: string[];
}

export type TransactionVoucherKind = 'Sales' | 'Purchase';

export type VoucherVerificationStatus = 'Non Verified' | 'Verified';

export interface SalesPurchaseLineItem {
  id: string;
  productId: string;
  productName: string;
  shortCode: string;
  uom: string | null;
  /** Pack multiplier / box count scaled by 100 (e.g. Box 2 -> 200). */
  boxScaled: number;
  /** Ordered packing size dimensions (positive integers, e.g. 24 x 36). Optional for legacy unsized lines. */
  packDim1?: number;
  packDim2?: number;
  /** Quantity per pack scaled by 1000 (1000 = 1 for sized lines). */
  qtyScaled: number;
  /** Unit rate stored in integer paise (e.g. Rate 12.50 -> 1250). */
  ratePaise: number;
  /** Display units = box * qty scaled by 1000 (rounded half-up). */
  unitsScaled: number;
  /** Preview rule: Box * Qty * Rate (Box * Rate when Qty = 1), rounded half-up once per line to paise. */
  amountPaise: number;
}

export interface SalesPurchaseVoucher {
  id: string;
  kind: TransactionVoucherKind;
  docNumber: number;
  date: CalendarDay;
  partyId: string;
  partyName: string;
  clientDocNo: string;
  clientDocDate: CalendarDay | null;
  status: VoucherVerificationStatus;
  lines: SalesPurchaseLineItem[];
  narration: string;
  totalUnitsScaled: number;
  totalAmountPaise: number;
}

export type CashBankVoucherKind = 'Receipt' | 'Payment';

export interface CashBankLineItem {
  id: string;
  accountId: string;
  accountName: string;
  /** Positive integer paise required for Receipt/Payment line items. */
  amountPaise: number;
}

export interface CashBankVoucher {
  id: string;
  kind: CashBankVoucherKind;
  docNumber: number;
  date: CalendarDay;
  bankCashAccountId: string;
  bankCashAccountName: string;
  status: VoucherVerificationStatus;
  lines: CashBankLineItem[];
  narration: string;
  totalAmountPaise: number;
}

export type JvLineSide = 'Debit' | 'Credit';

export interface JvLineItem {
  id: string;
  accountId: string;
  accountName: string;
  side: JvLineSide;
  /** Positive integer paise on either Debit or Credit. */
  amountPaise: number;
}

export interface JvVoucher {
  id: string;
  docNumber: number;
  date: CalendarDay;
  /** Demo selection only; posting effect remains unverified. */
  directTransfer: boolean;
  status: VoucherVerificationStatus;
  lines: JvLineItem[];
  narration: string;
  totalDebitPaise: number;
  totalCreditPaise: number;
}

export type UchlakTab = 'Jama' | 'Udhar';

export interface UchlakVoucher {
  id: string;
  docNumber: number;
  /** Observed S-12 header uses literal YYYY-MM-DD string display. */
  date: CalendarDay;
  bankCashAccountId: string;
  bankCashAccountName: string;
  /** Recorded Jama/Udhar lines kept strictly distinct by tab; posting direction unverified. */
  jamaLines: CashBankLineItem[];
  udharLines: CashBankLineItem[];
  narration: string;
  jamaTotalPaise: number;
  udharTotalPaise: number;
}

export interface VoucherEntry {
  id: string;
  accountId: string;
  date: CalendarDay;
  counterpartyName: string;
  voucherLabel: string; // e.g., "Sales - 101", "Receipt - 204"
  /**
   * Signed integer paise relative to this account's statement:
   * positive = Dr, negative = Cr.
   */
  amountPaise: number;
  side: BalanceSide;
  status: StatementTab;
}

export interface StatementComputation {
  account: AccountRecord;
  range: DateRange;
  tab: StatementTab;
  openingBalancePaise: number;
  rows: VoucherEntry[];
  pendingCount: number;
  verifiedCount: number;
  periodDrPaise: number;
  periodCrPaise: number;
  closingBalancePaise: number;
}

export interface FinancialYearBucket {
  startYear: number;
  openingBalancesByAccountId: Record<string, number>;
  openingStockByKey: Record<string, number>;
  completedTransfers: {
    balancesFromYear?: number;
    stockFromYear?: number;
  };
  vouchers: VoucherEntry[];
  txVouchers: SalesPurchaseVoucher[];
  cashBankVouchers: CashBankVoucher[];
  jvVouchers: JvVoucher[];
  uchlakVouchers: UchlakVoucher[];
}

export interface DemoRuleConfig {
  /**
   * Configurable demonstration assumption:
   * whether entries strictly before `from` (for the active tab) roll into the displayed Opening Balance.
   */
  rollForwardPrePeriodEntries: boolean;
  /**
   * Configurable demonstration assumption:
   * whether `Pending` and `Verified` tabs remain strictly isolated (no cross-tab totals).
   */
  isolateStatusTabs: boolean;
}

export type SyncStatus = 'offline' | 'synced' | 'pending' | 'needs-attention';

export interface PendingSyncMutation {
  mutationId: string;
  baseGeneration: number;
  kind: string;
  payload: Record<string, unknown>;
  createdAt?: string;
}
