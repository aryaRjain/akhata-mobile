import type {
  AccountGroup,
  AccountRecord,
  BalanceSide,
  CashBankVoucher,
  EmployeeRecord,
  EmployeeRightCode,
  JvVoucher,
  ProductPickerTab,
  ProductRecord,
  SalesPurchaseVoucher,
  UchlakVoucher,
  VoucherEntry,
} from './types';

export interface ValidationFailure {
  ok: false;
  error: string;
}

export interface SaveSuccess<T> {
  ok: true;
  record: T;
  records: T[];
}

export type SaveOutcome<T> = ValidationFailure | SaveSuccess<T>;

export interface DeleteSuccess<T> {
  ok: true;
  records: T[];
}

export type DeleteOutcome<T> = ValidationFailure | DeleteSuccess<T>;

/**
 * Parses a decimal string like "1234.56" or "0" into non-negative integer paise without binary float drift.
 * Returns null if the input is not a valid non-negative number with up to 2 decimal places.
 */
export function parseNonNegativeAmountToPaise(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, '');
  if (cleaned === '') return 0;
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) {
    return null;
  }
  const [rupeePart, paisePart = ''] = cleaned.split('.');
  const rupees = Number(rupeePart);
  const paise = Number(paisePart.padEnd(2, '0'));
  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) {
    return null;
  }
  return rupees * 100 + paise;
}

export function formatPaiseForInput(paise: number, fallback: string = '0'): string {
  const safe = Math.round(Math.abs(paise));
  if (safe === 0) return fallback;
  const rupees = Math.floor(safe / 100);
  const rem = safe % 100;
  if (rem === 0) {
    return `${rupees}`;
  }
  return `${rupees}.${rem < 10 ? `0${rem}` : `${rem}`}`;
}

export function normalizeNameKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function nextSyntheticNumber(accounts: AccountRecord[]): string {
  let maxNum = 90000;
  for (const acc of accounts) {
    const parsed = Number.parseInt(acc.syntheticNumber, 10);
    if (Number.isFinite(parsed) && parsed > maxNum) {
      maxNum = parsed;
    }
  }
  return `${maxNum + 1}`;
}

function createRecordId(prefix: string, existingIds: string[]): string {
  const idSet = new Set(existingIds);
  let idx = existingIds.length + 1;
  while (idSet.has(`${prefix}-${idx}`)) {
    idx += 1;
  }
  return `${prefix}-${idx}`;
}

// ============================================================================
// Employee (S-04) helpers
// ============================================================================

export interface EmployeeDraftInput {
  id: string | null;
  name: string;
  mobileNumber: string;
  isAdmin: boolean;
  isActive: boolean;
  allowUpdate: boolean;
  noOfDaysText: string;
  rights: EmployeeRightCode[];
}

export function saveEmployeeRecord(
  employees: EmployeeRecord[],
  draft: EmployeeDraftInput,
): SaveOutcome<EmployeeRecord> {
  const trimmedName = draft.name.trim().replace(/\s+/g, ' ');
  if (!trimmedName) {
    return { ok: false, error: 'Please enter an employee name.' };
  }

  const nameKey = normalizeNameKey(trimmedName);
  const duplicate = employees.some(
    (emp) => emp.id !== draft.id && normalizeNameKey(emp.name) === nameKey,
  );
  if (duplicate) {
    return { ok: false, error: `An employee named "${trimmedName}" already exists.` };
  }

  const trimmedMobile = draft.mobileNumber.trim();
  if (trimmedMobile.length > 0) {
    const digitsOnly = trimmedMobile.replace(/[\s+-]/g, '');
    if (!/^\d{7,15}$/.test(digitsOnly)) {
      return { ok: false, error: 'Mobile Number must contain 7 to 15 digits.' };
    }
  }

  const trimmedDays = draft.noOfDaysText.trim() || '999';
  if (!/^\d+$/.test(trimmedDays)) {
    return { ok: false, error: 'No of Days must be a whole number (use 999 for all days).' };
  }
  const parsedDays = Number.parseInt(trimmedDays, 10);
  if (parsedDays < 0 || parsedDays > 999) {
    return { ok: false, error: 'No of Days must be between 0 and 999.' };
  }

  const id = draft.id ?? createRecordId('emp', employees.map((e) => e.id));
  const record: EmployeeRecord = {
    id,
    name: trimmedName,
    mobileNumber: trimmedMobile,
    isAdmin: draft.isAdmin,
    isActive: draft.isActive,
    allowUpdate: draft.allowUpdate,
    noOfDays: parsedDays,
    rights: [...draft.rights],
  };

  const exists = employees.some((e) => e.id === id);
  const records = exists
    ? employees.map((e) => (e.id === id ? record : e))
    : [...employees, record];

  return { ok: true, record, records };
}

export function deleteEmployeeRecord(
  employees: EmployeeRecord[],
  id: string | null,
): DeleteOutcome<EmployeeRecord> {
  if (!id || !employees.some((e) => e.id === id)) {
    return { ok: false, error: 'Select an existing employee from List before deleting.' };
  }
  return {
    ok: true,
    records: employees.filter((e) => e.id !== id),
  };
}

export function filterEmployees(employees: EmployeeRecord[], query: string): EmployeeRecord[] {
  const q = query.trim().toLowerCase();
  return employees
    .filter((emp) => {
      if (!q) return true;
      const hay = `${emp.name} ${emp.mobileNumber}`.toLowerCase();
      return hay.includes(q);
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ============================================================================
// Product (S-05 & M-02) helpers
// ============================================================================

export interface ProductDraftInput {
  id: string | null;
  description: string;
  printName: string;
  shortCode: string;
  minimumRateText: string;
  uom: string | null;
  openingBalance: string;
  isFavorite: boolean;
  customerIds: string[];
}

export function saveProductRecord(
  products: ProductRecord[],
  draft: ProductDraftInput,
): SaveOutcome<ProductRecord> {
  const trimmedDesc = draft.description.trim().replace(/\s+/g, ' ');
  if (!trimmedDesc) {
    return { ok: false, error: 'Please enter a product description.' };
  }

  const descKey = normalizeNameKey(trimmedDesc);
  const duplicate = products.some(
    (prod) => prod.id !== draft.id && normalizeNameKey(prod.description) === descKey,
  );
  if (duplicate) {
    return { ok: false, error: `A product matching "${trimmedDesc}" already exists.` };
  }

  const trimmedCode = draft.shortCode.trim() || '0';
  if (!/^\d+$/.test(trimmedCode)) {
    return { ok: false, error: 'Short Code must contain digits only.' };
  }

  const parsedRate = parseNonNegativeAmountToPaise(draft.minimumRateText);
  if (parsedRate === null) {
    return { ok: false, error: 'Minimum Rate must be a valid non-negative amount.' };
  }

  const trimmedOpening = draft.openingBalance.trim() || '0';
  if (!/^-?\d+(\.\d{0,3})?$/.test(trimmedOpening)) {
    return { ok: false, error: 'Opening Balance must be a valid numeric quantity.' };
  }

  const id = draft.id ?? createRecordId('prod', products.map((p) => p.id));
  const trimmedPrint = draft.printName.trim();
  const record: ProductRecord = {
    id,
    description: trimmedDesc,
    printName: trimmedPrint,
    shortCode: trimmedCode,
    minimumRatePaise: parsedRate,
    uom: draft.uom,
    openingBalance: trimmedOpening,
    isFavorite: draft.isFavorite,
    customerIds: [...draft.customerIds],
  };

  const exists = products.some((p) => p.id === id);
  const records = exists
    ? products.map((p) => (p.id === id ? record : p))
    : [...products, record];

  return { ok: true, record, records };
}

export function deleteProductRecord(
  products: ProductRecord[],
  id: string | null,
  txVouchers: SalesPurchaseVoucher[] = [],
): DeleteOutcome<ProductRecord> {
  if (!id || !products.some((p) => p.id === id)) {
    return { ok: false, error: 'Select an existing product from List before deleting.' };
  }
  const referenced = txVouchers.some((v) =>
    v.lines.some((line) => line.productId === id),
  );
  if (referenced) {
    return {
      ok: false,
      error:
        'Cannot delete this product because it is referenced by a Sales or Purchase voucher.',
    };
  }
  return {
    ok: true,
    records: products.filter((p) => p.id !== id),
  };
}

export function getProductIndexChar(description: string): string {
  const ch = description.trim().charAt(0).toUpperCase();
  if (!ch) return '0-9';
  if (/[0-9]/.test(ch)) return '0-9';
  if (/[A-Z]/.test(ch)) return ch;
  return '0-9';
}

export interface ProductSearchFilter {
  tab: ProductPickerTab;
  customerId: string | null;
  query: string;
  favoritesOnly: boolean;
  indexFilter: string | null;
}

export function matchesProductTab(
  product: ProductRecord,
  tab: ProductPickerTab,
  customerId: string | null,
): boolean {
  if (tab === 'All') return true;
  if (customerId) {
    return product.customerIds.includes(customerId);
  }
  return product.customerIds.length > 0;
}

export function filterProducts(
  products: ProductRecord[],
  filter: ProductSearchFilter,
): ProductRecord[] {
  const q = filter.query.trim().toLowerCase();
  return products
    .filter((prod) => {
      if (!matchesProductTab(prod, filter.tab, filter.customerId)) return false;
      if (filter.favoritesOnly && !prod.isFavorite) return false;
      if (filter.indexFilter && getProductIndexChar(prod.description) !== filter.indexFilter) {
        return false;
      }
      if (q.length > 0) {
        const hay = `${prod.description} ${prod.printName} ${prod.shortCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => a.description.localeCompare(b.description));
}

export function getAvailableProductIndexChars(products: ProductRecord[]): string[] {
  const set = new Set<string>();
  for (const prod of products) {
    set.add(getProductIndexChar(prod.description));
  }
  return Array.from(set).sort((a, b) => {
    if (a === '0-9') return -1;
    if (b === '0-9') return 1;
    return a.localeCompare(b);
  });
}

// ============================================================================
// Account (S-06 & M-01) helpers
// ============================================================================

export interface AccountDraftInput {
  id: string | null;
  name: string;
  nickName: string;
  phoneNumbers: string[];
  gstNumber: string;
  group: AccountGroup | null;
  openingBalanceText: string;
  openingSide: BalanceSide;
  isFavorite?: boolean;
}

export function saveAccountRecord(
  accounts: AccountRecord[],
  draft: AccountDraftInput,
): SaveOutcome<AccountRecord> {
  const trimmedName = draft.name.trim().replace(/\s+/g, ' ');
  if (!trimmedName) {
    return { ok: false, error: 'Please enter an account name.' };
  }

  const nameKey = normalizeNameKey(trimmedName);
  const duplicate = accounts.some(
    (acc) => acc.id !== draft.id && normalizeNameKey(acc.name) === nameKey,
  );
  if (duplicate) {
    return { ok: false, error: `An account named "${trimmedName}" already exists.` };
  }

  if (!draft.group) {
    return { ok: false, error: 'Please select an account group.' };
  }

  const normalizedPhones: string[] = [];
  for (const rawPhone of draft.phoneNumbers) {
    const trimmed = rawPhone.trim();
    if (!trimmed) continue;
    const digitsOnly = trimmed.replace(/[\s+-]/g, '');
    if (!/^\d{7,15}$/.test(digitsOnly)) {
      return {
        ok: false,
        error: `Phone number "${trimmed}" must contain 7 to 15 digits.`,
      };
    }
    normalizedPhones.push(trimmed);
  }

  const trimmedGst = draft.gstNumber.trim().toUpperCase();
  if (trimmedGst.length > 0 && !/^[A-Z0-9]{15}$/.test(trimmedGst)) {
    return {
      ok: false,
      error: 'GST # must be a 15-character alphanumeric code when provided.',
    };
  }

  const absPaise = parseNonNegativeAmountToPaise(draft.openingBalanceText);
  if (absPaise === null) {
    return {
      ok: false,
      error: 'Opening Balance must be a valid non-negative amount.',
    };
  }

  const signedPaise = absPaise === 0 ? 0 : draft.openingSide === 'Dr' ? absPaise : -absPaise;

  const existing = draft.id ? accounts.find((a) => a.id === draft.id) : undefined;
  const id = existing ? existing.id : createRecordId('acc', accounts.map((a) => a.id));

  const record: AccountRecord = {
    id,
    name: trimmedName,
    nickName: draft.nickName.trim(),
    syntheticNumber: existing ? existing.syntheticNumber : nextSyntheticNumber(accounts),
    phoneNumbers: normalizedPhones,
    gstNumber: trimmedGst,
    group: draft.group,
    isFavorite: draft.isFavorite ?? existing?.isFavorite ?? false,
    openingBalancePaise: signedPaise,
  };

  const records = existing
    ? accounts.map((a) => (a.id === id ? record : a))
    : [...accounts, record];

  return { ok: true, record, records };
}

export function isAccountLinkedToVouchers(
  accountId: string,
  vouchers: VoucherEntry[],
  txVouchers: SalesPurchaseVoucher[] = [],
  cashBankVouchers: CashBankVoucher[] = [],
  jvVouchers: JvVoucher[] = [],
  uchlakVouchers: UchlakVoucher[] = [],
): boolean {
  return (
    vouchers.some((v) => v.accountId === accountId) ||
    txVouchers.some((tv) => tv.partyId === accountId) ||
    cashBankVouchers.some(
      (cb) =>
        cb.bankCashAccountId === accountId ||
        cb.lines.some((line) => line.accountId === accountId),
    ) ||
    jvVouchers.some((jv) => jv.lines.some((line) => line.accountId === accountId)) ||
    uchlakVouchers.some(
      (u) =>
        u.bankCashAccountId === accountId ||
        u.jamaLines.some((line) => line.accountId === accountId) ||
        u.udharLines.some((line) => line.accountId === accountId),
    )
  );
}

export function deleteAccountRecord(
  accounts: AccountRecord[],
  vouchers: VoucherEntry[],
  id: string | null,
  txVouchers: SalesPurchaseVoucher[] = [],
  cashBankVouchers: CashBankVoucher[] = [],
  jvVouchers: JvVoucher[] = [],
  uchlakVouchers: UchlakVoucher[] = [],
): DeleteOutcome<AccountRecord> {
  if (!id || !accounts.some((a) => a.id === id)) {
    return { ok: false, error: 'Select an existing account from List before deleting.' };
  }
  if (
    isAccountLinkedToVouchers(
      id,
      vouchers,
      txVouchers,
      cashBankVouchers,
      jvVouchers,
      uchlakVouchers,
    )
  ) {
    return {
      ok: false,
      error:
        'Cannot delete this account because it has linked voucher entries in the preview.',
    };
  }
  return {
    ok: true,
    records: accounts.filter((a) => a.id !== id),
  };
}

// ============================================================================
// Form draft preservation & navigation guard helpers
// ============================================================================

export type ListPickAction = 'keep-current-draft' | 'confirm-discard' | 'load-record';

/**
 * Selecting the record currently loaded in a form must only dismiss the picker
 * and preserve any unsaved edits + original baseline. Switching to a different
 * record while dirty requires discard confirmation.
 */
export function resolveListPickAction(
  currentEditingId: string | null,
  pickedId: string,
  isDirty: boolean,
): ListPickAction {
  if (currentEditingId !== null && pickedId === currentEditingId) {
    return 'keep-current-draft';
  }
  if (isDirty) {
    return 'confirm-discard';
  }
  return 'load-record';
}

export type BackNavigationDecision = 'dismiss-modal' | 'confirm-discard' | 'allow-exit';

export function resolveBackNavigationDecision(params: {
  hasOpenModal: boolean;
  isDirty: boolean;
}): BackNavigationDecision {
  if (params.hasOpenModal) {
    return 'dismiss-modal';
  }
  if (params.isDirty) {
    return 'confirm-discard';
  }
  return 'allow-exit';
}
