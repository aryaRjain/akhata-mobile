import {
  formatPackingSizeLabel,
  hasValidPackingSize,
  parsePackingDimension,
  validateStockForVoucherMutation,
} from './inventory';
import { formatIndianAmount, parseCalendarDay } from './ledgerMath';
import type {
  AccountRecord,
  CalendarDay,
  ProductRecord,
  SalesPurchaseLineItem,
  SalesPurchaseVoucher,
  TransactionVoucherKind,
  VoucherVerificationStatus,
} from './types';

/**
 * Parses a decimal text string into an integer scaled by 10^decimals without float drift.
 * Returns null if the input is malformed, negative, or exceeds `maxDecimals` fractional digits.
 */
export function parseDecimalToScaledInt(
  raw: string,
  scaleDecimals: number,
  maxDecimals: number = scaleDecimals,
): number | null {
  const cleaned = raw.trim().replace(/,/g, '');
  if (cleaned === '' || cleaned === '.') {
    return 0;
  }
  const regex = new RegExp(`^\\d*(?:\\.\\d{0,${maxDecimals}})?$`);
  if (!regex.test(cleaned)) {
    return null;
  }
  const [wholeRaw = '0', fracRaw = ''] = cleaned.split('.');
  const whole = wholeRaw === '' ? 0 : Number.parseInt(wholeRaw, 10);
  const paddedFrac = fracRaw.padEnd(scaleDecimals, '0').slice(0, scaleDecimals);
  const frac = Number.parseInt(paddedFrac || '0', 10);
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(frac)) {
    return null;
  }
  const factor = 10 ** scaleDecimals;
  return whole * factor + frac;
}

export function formatScaledInt(scaled: number, scaleDecimals: number, minDecimals: number = 0): string {
  const factor = 10 ** scaleDecimals;
  const abs = Math.round(Math.abs(scaled));
  const whole = Math.floor(abs / factor);
  const frac = abs % factor;
  const fullFracStr = `${frac}`.padStart(scaleDecimals, '0');
  let trimmedFrac = fullFracStr.replace(/0+$/, '');
  if (trimmedFrac.length < minDecimals) {
    trimmedFrac = fullFracStr.slice(0, minDecimals);
  }
  const sign = scaled < 0 ? '-' : '';
  return trimmedFrac.length > 0 ? `${sign}${whole}.${trimmedFrac}` : `${sign}${whole}`;
}

export function formatPaiseFixed2(paise: number): string {
  const safe = Math.round(Math.abs(paise));
  const rupees = Math.floor(safe / 100);
  const rem = safe % 100;
  const rupeeStr = rupees.toString();
  let grouped: string;
  if (rupeeStr.length <= 3) {
    grouped = rupeeStr;
  } else {
    const lastThree = rupeeStr.slice(-3);
    const rest = rupeeStr.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    grouped = `${rest},${lastThree}`;
  }
  return `${paise < 0 ? '-' : ''}${grouped}.${rem < 10 ? `0${rem}` : `${rem}`}`;
}

export interface LineCalculationResult {
  valid: boolean;
  boxScaled: number;
  qtyScaled: number;
  ratePaise: number;
  unitsScaled: number;
  amountPaise: number;
  error: string | null;
}

/**
 * Single replaceable calculation helper shared by SALES (S-07) and PURCHASE (S-08).
 * Preview assumption:
 * - Amount = Box * Qty * Rate, rounded half-up once per line to integer paise.
 * - Competing unverified alternatives (documented in PROGRESS.md & PHASE_2_CHECKS.md):
 *   ignoring Box (37.50 for 2 x 3 x 12.50) or per-pack intermediate rounding (74.97 for 3 x 1.25 x 19.99).
 */
export function calculateSalesPurchaseLine(input: {
  boxScaled: number;
  qtyScaled: number;
  ratePaise: number;
}): { unitsScaled: number; amountPaise: number } {
  const box = BigInt(Math.max(0, Math.round(input.boxScaled))); // scale 10^2
  const qty = BigInt(Math.max(0, Math.round(input.qtyScaled))); // scale 10^3
  const rate = BigInt(Math.max(0, Math.round(input.ratePaise))); // scale 10^2 (paise)

  // units = (box / 100) * (qty / 1000) -> scaled to 10^3 using half-up
  const unitsNumerator = box * qty;
  const unitsScaled = Number((unitsNumerator + 50n) / 100n);

  // amount in paise = (box * qty * rate) / (100 * 1000) rounded half-up
  const amountNumerator = box * qty * rate;
  const amountPaise = Number((amountNumerator + 50_000n) / 100_000n);

  return { unitsScaled, amountPaise };
}

export function evaluateLineItemDraft(draft: {
  productId: string | null;
  boxText: string;
  qtyText: string;
  rateText: string;
}): LineCalculationResult {
  const boxScaled = parseDecimalToScaledInt(draft.boxText, 2, 2);
  const qtyScaled = parseDecimalToScaledInt(draft.qtyText, 3, 3);
  const ratePaise = parseDecimalToScaledInt(draft.rateText, 2, 2);

  if (!draft.productId) {
    return {
      valid: false,
      boxScaled: boxScaled ?? 0,
      qtyScaled: qtyScaled ?? 0,
      ratePaise: ratePaise ?? 0,
      unitsScaled: 0,
      amountPaise: 0,
      error: 'Please select a product.',
    };
  }
  if (boxScaled === null || boxScaled <= 0) {
    return {
      valid: false,
      boxScaled: 0,
      qtyScaled: qtyScaled ?? 0,
      ratePaise: ratePaise ?? 0,
      unitsScaled: 0,
      amountPaise: 0,
      error: 'Box must be greater than 0.',
    };
  }
  if (qtyScaled === null || qtyScaled <= 0) {
    return {
      valid: false,
      boxScaled,
      qtyScaled: 0,
      ratePaise: ratePaise ?? 0,
      unitsScaled: 0,
      amountPaise: 0,
      error: 'Qty must be greater than 0.',
    };
  }
  if (ratePaise === null || ratePaise < 0) {
    return {
      valid: false,
      boxScaled,
      qtyScaled,
      ratePaise: 0,
      unitsScaled: 0,
      amountPaise: 0,
      error: 'Rate must be 0 or higher (up to 2 decimal places).',
    };
  }

  const { unitsScaled, amountPaise } = calculateSalesPurchaseLine({
    boxScaled,
    qtyScaled,
    ratePaise,
  });

  return {
    valid: true,
    boxScaled,
    qtyScaled,
    ratePaise,
    unitsScaled,
    amountPaise,
    error: null,
  };
}

export interface PackedLineCalculationResult {
  valid: boolean;
  boxScaled: number;
  packDim1: number | null;
  packDim2: number | null;
  qtyScaled: number;
  ratePaise: number;
  unitsScaled: number;
  amountPaise: number;
  error: string | null;
}

/**
 * Evaluates a Box / Bag | Packing Size × Unit | Rate line item.
 * - Packing Size (`packDim1`) identifies stock only and does not enter pricing.
 * - Unit (`packDim2`) is the number of units per box or bag.
 * - Amount = Box / Bag × Unit × Rate, rounded half-up once per line to integer paise.
 */
export function evaluatePackedLineItemDraft(draft: {
  productId: string | null;
  boxText: string;
  dim1Text: string;
  dim2Text: string;
  rateText: string;
}): PackedLineCalculationResult {
  const boxScaled = parseDecimalToScaledInt(draft.boxText, 2, 2);
  const packDim1 = parsePackingDimension(draft.dim1Text);
  const packDim2 = parsePackingDimension(draft.dim2Text);
  const ratePaise = parseDecimalToScaledInt(draft.rateText, 2, 2);

  if (!draft.productId) {
    return {
      valid: false,
      boxScaled: boxScaled ?? 0,
      packDim1,
      packDim2,
      qtyScaled: packDim2 !== null ? packDim2 * 1000 : 0,
      ratePaise: ratePaise ?? 0,
      unitsScaled: 0,
      amountPaise: 0,
      error: 'Please select a product.',
    };
  }
  if (boxScaled === null || boxScaled <= 0) {
    return {
      valid: false,
      boxScaled: 0,
      packDim1,
      packDim2,
      qtyScaled: packDim2 !== null ? packDim2 * 1000 : 0,
      ratePaise: ratePaise ?? 0,
      unitsScaled: 0,
      amountPaise: 0,
      error: 'Box / Bag must be greater than 0.',
    };
  }
  if (packDim1 === null) {
    return {
      valid: false,
      boxScaled,
      packDim1,
      packDim2,
      qtyScaled: packDim2 !== null ? packDim2 * 1000 : 0,
      ratePaise: ratePaise ?? 0,
      unitsScaled: 0,
      amountPaise: 0,
      error: 'Enter Packing Size as a positive whole number.',
    };
  }
  if (packDim2 === null) {
    return {
      valid: false,
      boxScaled,
      packDim1,
      packDim2,
      qtyScaled: 0,
      ratePaise: ratePaise ?? 0,
      unitsScaled: 0,
      amountPaise: 0,
      error: 'Enter Unit as a positive whole number.',
    };
  }
  if (ratePaise === null || ratePaise < 0) {
    return {
      valid: false,
      boxScaled,
      packDim1,
      packDim2,
      qtyScaled: packDim2 * 1000,
      ratePaise: 0,
      unitsScaled: 0,
      amountPaise: 0,
      error: 'Rate must be 0 or higher (up to 2 decimal places).',
    };
  }

  const qtyScaled = packDim2 * 1000;
  const { unitsScaled, amountPaise } = calculateSalesPurchaseLine({
    boxScaled,
    qtyScaled,
    ratePaise,
  });

  return {
    valid: true,
    boxScaled,
    packDim1,
    packDim2,
    qtyScaled,
    ratePaise,
    unitsScaled,
    amountPaise,
    error: null,
  };
}

export function summarizeSalesPurchaseLines(lines: SalesPurchaseLineItem[]): {
  count: number;
  totalUnitsScaled: number;
  totalAmountPaise: number;
} {
  let totalUnitsScaled = 0;
  let totalAmountPaise = 0;
  for (const line of lines) {
    totalUnitsScaled += line.unitsScaled;
    totalAmountPaise += line.amountPaise;
  }
  return {
    count: lines.length,
    totalUnitsScaled,
    totalAmountPaise,
  };
}

export function formatPackQtyDisplay(line: Pick<SalesPurchaseLineItem, 'boxScaled' | 'qtyScaled'>): string {
  const boxStr = formatScaledInt(line.boxScaled, 2, 0);
  const qtyStr = formatScaledInt(line.qtyScaled, 3, 1);
  return `${boxStr} x ${qtyStr}`;
}

export function formatLineBoxDisplay(line: Pick<SalesPurchaseLineItem, 'boxScaled'>): string {
  return formatScaledInt(line.boxScaled, 2, 0);
}

export function formatLinePackingSizeDisplay(
  line: Pick<SalesPurchaseLineItem, 'packDim1' | 'packDim2' | 'qtyScaled'>,
): string {
  if (hasValidPackingSize(line)) {
    return formatPackingSizeLabel(line.packDim1, line.packDim2);
  }
  return `Qty ${formatScaledInt(line.qtyScaled, 3, 1)}`;
}

export function formatTotalUnitsDisplay(unitsScaled: number): string {
  return formatScaledInt(unitsScaled, 3, 2);
}

export function formatRateDisplay(ratePaise: number): string {
  if (ratePaise % 100 === 0) {
    return `${formatIndianAmount(ratePaise)}.0`;
  }
  return formatPaiseFixed2(ratePaise);
}

// ============================================================================
// Transaction voucher persistence & filtering helpers (S-07, S-08, M-05)
// ============================================================================

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function getMonthChipKey(day: CalendarDay): string {
  const { year, month } = parseCalendarDay(day);
  const shortYear = `${year}`.slice(-2);
  return `${MONTH_SHORT_NAMES[month - 1]} ${shortYear}`;
}

export function getAvailableVoucherMonthChips(vouchers: SalesPurchaseVoucher[]): string[] {
  const defaults = ['Nov 26', 'Dec 26', 'Jan 27', 'Feb 27', 'Mar 28'];
  const set = new Set<string>(defaults);
  for (const v of vouchers) {
    set.add(getMonthChipKey(v.date));
  }
  return ['All', ...Array.from(set)];
}

export function filterTransactionVouchers(
  vouchers: SalesPurchaseVoucher[],
  filter: {
    kind: TransactionVoucherKind;
    monthChip: string;
    status: VoucherVerificationStatus;
  },
): {
  nonVerifiedCount: number;
  verifiedCount: number;
  rows: SalesPurchaseVoucher[];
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

export interface SaveTransactionDraftInput {
  id: string | null;
  kind: TransactionVoucherKind;
  date: CalendarDay;
  party: AccountRecord | null;
  clientDocNo: string;
  clientDocDate: CalendarDay | null;
  lines: SalesPurchaseLineItem[];
  narration: string;
  /** Preserved when updating an existing Verified sample voucher; new saves always use 'Non Verified'. */
  existingStatus?: VoucherVerificationStatus;
}

export type SaveTransactionOutcome =
  | { ok: false; error: string }
  | { ok: true; voucher: SalesPurchaseVoucher; vouchers: SalesPurchaseVoucher[] };

export type DeleteTransactionOutcome =
  | { ok: false; error: string }
  | { ok: true; vouchers: SalesPurchaseVoucher[] };

function nextDocNumber(
  vouchers: SalesPurchaseVoucher[],
  kind: TransactionVoucherKind,
): number {
  let maxDoc = kind === 'Sales' ? 100 : 200;
  for (const v of vouchers) {
    if (v.kind === kind && v.docNumber > maxDoc) {
      maxDoc = v.docNumber;
    }
  }
  return maxDoc + 1;
}

function nextVoucherId(vouchers: SalesPurchaseVoucher[], kind: TransactionVoucherKind): string {
  const prefix = kind === 'Sales' ? 'tx-sale' : 'tx-purch';
  const ids = new Set(vouchers.map((v) => v.id));
  let idx = vouchers.length + 1;
  while (ids.has(`${prefix}-${idx}`)) {
    idx += 1;
  }
  return `${prefix}-${idx}`;
}

export function saveTransactionVoucher(
  vouchers: SalesPurchaseVoucher[],
  draft: SaveTransactionDraftInput,
  openingStockByKey: Record<string, number> = {},
): SaveTransactionOutcome {
  if (!draft.party) {
    return {
      ok: false,
      error:
        draft.kind === 'Sales'
          ? 'Please select a customer before saving.'
          : 'Please select a party before saving.',
    };
  }

  if (draft.lines.length === 0) {
    return {
      ok: false,
      error: 'Add at least one product line item before saving.',
    };
  }

  const existing = draft.id
    ? vouchers.find((v) => v.id === draft.id && v.kind === draft.kind)
    : undefined;

  const { totalUnitsScaled, totalAmountPaise } = summarizeSalesPurchaseLines(draft.lines);

  const voucher: SalesPurchaseVoucher = {
    id: existing ? existing.id : nextVoucherId(vouchers, draft.kind),
    kind: draft.kind,
    docNumber: existing ? existing.docNumber : nextDocNumber(vouchers, draft.kind),
    date: draft.date,
    partyId: draft.party.id,
    partyName: draft.party.name,
    clientDocNo: draft.kind === 'Purchase' ? draft.clientDocNo.trim() : '',
    clientDocDate: draft.kind === 'Purchase' ? draft.clientDocDate : null,
    // New vouchers always save under Non Verified in preview; editing retains existing status without auto-verifying
    status: existing ? existing.status : 'Non Verified',
    lines: draft.lines.map((l) => ({ ...l })),
    narration: draft.narration.trim(),
    totalUnitsScaled,
    totalAmountPaise,
  };

  const stockCheck = validateStockForVoucherMutation(
    vouchers,
    {
      action: 'save',
      proposed: voucher,
    },
    openingStockByKey,
  );
  if (!stockCheck.ok) {
    return stockCheck;
  }

  const nextList = existing
    ? vouchers.map((v) => (v.id === existing.id ? voucher : v))
    : [...vouchers, voucher];

  return { ok: true, voucher, vouchers: nextList };
}

export function deleteTransactionVoucher(
  vouchers: SalesPurchaseVoucher[],
  id: string | null,
  kind: TransactionVoucherKind,
  openingStockByKey: Record<string, number> = {},
): DeleteTransactionOutcome {
  if (!id || !vouchers.some((v) => v.id === id && v.kind === kind)) {
    return {
      ok: false,
      error: 'Open an existing voucher from List before deleting.',
    };
  }
  const stockCheck = validateStockForVoucherMutation(
    vouchers,
    {
      action: 'delete',
      id,
      kind,
    },
    openingStockByKey,
  );
  if (!stockCheck.ok) {
    return stockCheck;
  }
  return {
    ok: true,
    vouchers: vouchers.filter((v) => v.id !== id),
  };
}

export function isAccountLinkedToTransactions(
  accountId: string,
  txVouchers: SalesPurchaseVoucher[],
): boolean {
  return txVouchers.some((v) => v.partyId === accountId);
}

export function isProductLinkedToTransactions(
  productId: string,
  txVouchers: SalesPurchaseVoucher[],
): boolean {
  return txVouchers.some((v) => v.lines.some((line) => line.productId === productId));
}

export function linkCustomerToProduct(
  products: ProductRecord[],
  productId: string,
  customerId: string,
): ProductRecord[] {
  return products.map((p) => {
    if (p.id !== productId || p.customerIds.includes(customerId)) return p;
    return { ...p, customerIds: [...p.customerIds, customerId] };
  });
}
