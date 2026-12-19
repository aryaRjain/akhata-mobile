import type {
  ProductRecord,
  SalesPurchaseLineItem,
  SalesPurchaseVoucher,
  TransactionVoucherKind,
} from './types';

export interface InventoryRow {
  key: string;
  productId: string;
  productName: string;
  shortCode: string;
  uom: string | null;
  packDim1: number;
  availableBoxesScaled: number;
  availableBoxes: number;
}

/**
 * Parses a packing size / unit integer input string into a positive whole integer.
 * Leading zeros are normalized (e.g., "040" -> 40).
 */
export function parsePackingDimension(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export function hasValidPackingSize(
  line: Pick<SalesPurchaseLineItem, 'packDim1'>,
): line is { packDim1: number } {
  return (
    typeof line.packDim1 === 'number' &&
    Number.isInteger(line.packDim1) &&
    line.packDim1 > 0
  );
}

export function makeInventoryKey(
  productId: string,
  packDim1: number,
): string {
  return `${productId}::${packDim1}`;
}

export function formatPackingSizeLabel(
  packDim1: number,
  packDim2?: number,
): string {
  if (typeof packDim2 === 'number' && Number.isInteger(packDim2) && packDim2 > 0) {
    return `${packDim1} × ${packDim2}`;
  }
  return `${packDim1}`;
}

/**
 * Parses both current (`productId::40`) and legacy two-part (`productId::40x12`)
 * inventory keys, extracting the left-hand Packing Size (`packDim1`).
 */
export function parseInventoryKey(
  key: string,
): { productId: string; packDim1: number } | null {
  const sepIdx = key.lastIndexOf('::');
  if (sepIdx <= 0) return null;
  const productId = key.slice(0, sepIdx);
  const sizePart = key.slice(sepIdx + 2);
  const match = /^(\d+)(?:x(\d+))?$/.exec(sizePart);
  if (!match) return null;
  const packDim1 = Number.parseInt(match[1], 10);
  if (!Number.isInteger(packDim1) || packDim1 <= 0) {
    return null;
  }
  return { productId, packDim1 };
}

/**
 * Migrates legacy two-part opening stock entries (`productId::dim1xdim2`) into
 * single-dimension Packing Size entries (`productId::dim1`), combining counts
 * that share the same product and left-hand size. Safe to rerun idempotently.
 */
export function migrateOpeningStockKeys(
  openingStockByKey: Record<string, number> = {},
): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const [key, rawBoxesScaled] of Object.entries(openingStockByKey)) {
    const parsed = parseInventoryKey(key);
    if (!parsed) continue;
    const boxesScaled = Math.round(rawBoxesScaled);
    if (boxesScaled === 0) continue;
    const normKey = makeInventoryKey(parsed.productId, parsed.packDim1);
    merged[normKey] = (merged[normKey] ?? 0) + boxesScaled;
  }
  return merged;
}

/**
 * Builds a map of inventory stock (in boxScaled = boxes/bags * 100) keyed by
 * (productId, packDim1) from optional opening stock plus committed Sales & Purchase vouchers.
 *
 * Rules:
 * - Only the left-hand Packing Size (`packDim1`) identifies stock; Unit (`packDim2`) is ignored.
 * - Both Non Verified and Verified saved vouchers count once.
 * - Purchase increases stock; Sale decreases stock.
 */
export function buildInventoryStockMap(
  txVouchers: SalesPurchaseVoucher[],
  openingStockByKey: Record<string, number> = {},
): Map<string, { productId: string; packDim1: number; boxesScaled: number }> {
  const map = new Map<
    string,
    { productId: string; packDim1: number; boxesScaled: number }
  >();

  for (const [key, rawBoxesScaled] of Object.entries(openingStockByKey)) {
    const parsed = parseInventoryKey(key);
    if (!parsed) continue;
    const boxesScaled = Math.round(rawBoxesScaled);
    if (boxesScaled === 0) continue;
    const normKey = makeInventoryKey(parsed.productId, parsed.packDim1);
    const existing = map.get(normKey) ?? {
      productId: parsed.productId,
      packDim1: parsed.packDim1,
      boxesScaled: 0,
    };
    existing.boxesScaled += boxesScaled;
    map.set(normKey, existing);
  }

  for (const voucher of txVouchers) {
    const sign = voucher.kind === 'Purchase' ? 1 : -1;
    for (const line of voucher.lines) {
      if (!hasValidPackingSize(line)) {
        continue;
      }
      const key = makeInventoryKey(line.productId, line.packDim1);
      const existing = map.get(key) ?? {
        productId: line.productId,
        packDim1: line.packDim1,
        boxesScaled: 0,
      };
      existing.boxesScaled += sign * Math.round(line.boxScaled);
      map.set(key, existing);
    }
  }

  return map;
}

/**
 * Exports closing stock boxesScaled per (productId, packDim1) for year-end transfer.
 */
export function buildOpeningStockTransferMap(
  txVouchers: SalesPurchaseVoucher[],
  openingStockByKey: Record<string, number> = {},
): Record<string, number> {
  const map = buildInventoryStockMap(txVouchers, openingStockByKey);
  const out: Record<string, number> = {};
  for (const [key, entry] of map.entries()) {
    if (entry.boxesScaled > 0) {
      out[key] = entry.boxesScaled;
    }
  }
  return out;
}

/**
 * Returns the currently available boxes/bags for a product + Packing Size
 * from opening stock and saved vouchers, or null if product or Packing Size is incomplete.
 * Does NOT require Unit (`dim2`) so users see stock immediately after entering Packing Size.
 */
export function getAvailableBoxesForProductSize(
  txVouchers: SalesPurchaseVoucher[],
  productId: string | null,
  dim1Text: string,
  openingStockByKey: Record<string, number> = {},
): number | null {
  if (!productId) return null;
  const dim1 = parsePackingDimension(dim1Text);
  if (dim1 === null) return null;

  const key = makeInventoryKey(productId, dim1);
  const map = buildInventoryStockMap(txVouchers, openingStockByKey);
  const entry = map.get(key);
  if (!entry) return 0;
  return entry.boxesScaled / 100;
}

/**
 * Computes active inventory rows for Reports -> Inventory.
 * Keyed internally by (productId, packDim1) and displays the
 * current product name from `products` so renames preserve stock.
 */
export function computeInventoryRows(
  products: ProductRecord[],
  txVouchers: SalesPurchaseVoucher[],
  openingStockByKey: Record<string, number> = {},
): InventoryRow[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const map = buildInventoryStockMap(txVouchers, openingStockByKey);
  const rows: InventoryRow[] = [];

  for (const [key, entry] of map.entries()) {
    const product = productById.get(entry.productId);
    rows.push({
      key,
      productId: entry.productId,
      productName: product?.description ?? entry.productId,
      shortCode: product?.shortCode ?? '',
      uom: product?.uom ?? null,
      packDim1: entry.packDim1,
      availableBoxesScaled: entry.boxesScaled,
      availableBoxes: entry.boxesScaled / 100,
    });
  }

  return rows.sort((a, b) => {
    const nameCmp = a.productName.localeCompare(b.productName);
    if (nameCmp !== 0) return nameCmp;
    return a.packDim1 - b.packDim1;
  });
}

export const INSUFFICIENT_STOCK_MESSAGE = 'Insufficient stock available';

/**
 * Validates that saving or deleting a Sales/Purchase voucher will not cause
 * any (productId, packDim1) stock balance to fall below zero.
 */
export function validateStockForVoucherMutation(
  committedVouchers: SalesPurchaseVoucher[],
  mutation:
    | { action: 'save'; proposed: SalesPurchaseVoucher }
    | { action: 'delete'; id: string; kind: TransactionVoucherKind },
  openingStockByKey: Record<string, number> = {},
): { ok: true } | { ok: false; error: string } {
  const stockMap = buildInventoryStockMap(committedVouchers, openingStockByKey);
  const touchedKeys = new Set<string>();

  const adjust = (
    productId: string,
    packDim1: number,
    deltaScaled: number,
  ) => {
    const key = makeInventoryKey(productId, packDim1);
    touchedKeys.add(key);
    const existing = stockMap.get(key) ?? {
      productId,
      packDim1,
      boxesScaled: 0,
    };
    existing.boxesScaled += deltaScaled;
    stockMap.set(key, existing);
  };

  if (mutation.action === 'delete') {
    const existing = committedVouchers.find(
      (v) => v.id === mutation.id && v.kind === mutation.kind,
    );
    if (!existing) {
      return { ok: true };
    }
    const reverseSign = existing.kind === 'Purchase' ? -1 : 1;
    for (const line of existing.lines) {
      if (!hasValidPackingSize(line)) continue;
      adjust(
        line.productId,
        line.packDim1,
        reverseSign * Math.round(line.boxScaled),
      );
    }
  } else {
    const { proposed } = mutation;
    const existing = committedVouchers.find(
      (v) => v.id === proposed.id && v.kind === proposed.kind,
    );
    if (existing) {
      const reverseSign = existing.kind === 'Purchase' ? -1 : 1;
      for (const line of existing.lines) {
        if (!hasValidPackingSize(line)) continue;
        adjust(
          line.productId,
          line.packDim1,
          reverseSign * Math.round(line.boxScaled),
        );
      }
    }

    const applySign = proposed.kind === 'Purchase' ? 1 : -1;
    for (const line of proposed.lines) {
      if (!hasValidPackingSize(line)) continue;
      adjust(
        line.productId,
        line.packDim1,
        applySign * Math.round(line.boxScaled),
      );
    }
  }

  for (const key of touchedKeys) {
    const entry = stockMap.get(key);
    if (entry && entry.boxesScaled < 0) {
      return { ok: false, error: INSUFFICIENT_STOCK_MESSAGE };
    }
  }

  return { ok: true };
}
