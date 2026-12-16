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
  packDim2: number;
  availableBoxesScaled: number;
  availableBoxes: number;
}

/**
 * Parses a packing size dimension input string into a positive whole integer.
 * Leading zeros are normalized (e.g., "024" -> 24).
 * Accepts 1..6+ digit positive integers; rejects empty, zero, decimals, or non-digits.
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
  line: Pick<SalesPurchaseLineItem, 'packDim1' | 'packDim2'>,
): line is { packDim1: number; packDim2: number } {
  return (
    typeof line.packDim1 === 'number' &&
    Number.isInteger(line.packDim1) &&
    line.packDim1 > 0 &&
    typeof line.packDim2 === 'number' &&
    Number.isInteger(line.packDim2) &&
    line.packDim2 > 0
  );
}

export function makeInventoryKey(
  productId: string,
  packDim1: number,
  packDim2: number,
): string {
  return `${productId}::${packDim1}x${packDim2}`;
}

export function formatPackingSizeLabel(
  packDim1: number,
  packDim2: number,
): string {
  return `${packDim1} × ${packDim2}`;
}

/**
 * Builds a map of inventory stock (in boxScaled = boxes * 100) keyed by
 * (productId, packDim1, packDim2) from committed Sales & Purchase vouchers.
 *
 * Rules:
 * - Both Non Verified and Verified saved vouchers count once.
 * - Purchase increases stock; Sale decreases stock.
 * - Legacy unsized lines and product openingBalance without a valid size are excluded.
 */
export function buildInventoryStockMap(
  txVouchers: SalesPurchaseVoucher[],
): Map<string, { productId: string; packDim1: number; packDim2: number; boxesScaled: number }> {
  const map = new Map<
    string,
    { productId: string; packDim1: number; packDim2: number; boxesScaled: number }
  >();

  for (const voucher of txVouchers) {
    const sign = voucher.kind === 'Purchase' ? 1 : -1;
    for (const line of voucher.lines) {
      if (!hasValidPackingSize(line)) {
        continue;
      }
      const key = makeInventoryKey(line.productId, line.packDim1, line.packDim2);
      const existing = map.get(key) ?? {
        productId: line.productId,
        packDim1: line.packDim1,
        packDim2: line.packDim2,
        boxesScaled: 0,
      };
      existing.boxesScaled += sign * Math.round(line.boxScaled);
      map.set(key, existing);
    }
  }

  return map;
}

/**
 * Returns the currently available boxes for a product + ordered packing size
 * from saved vouchers, or null if product/dimensions are incomplete or invalid.
 */
export function getAvailableBoxesForProductSize(
  txVouchers: SalesPurchaseVoucher[],
  productId: string | null,
  dim1Text: string,
  dim2Text: string,
): number | null {
  if (!productId) return null;
  const dim1 = parsePackingDimension(dim1Text);
  const dim2 = parsePackingDimension(dim2Text);
  if (dim1 === null || dim2 === null) return null;

  const key = makeInventoryKey(productId, dim1, dim2);
  const map = buildInventoryStockMap(txVouchers);
  const entry = map.get(key);
  if (!entry) return 0;
  return entry.boxesScaled / 100;
}

/**
 * Computes active inventory rows for Reports -> Inventory.
 * Keyed internally by (productId, packDim1, packDim2) and displays the
 * current product name from `products` so renames preserve stock.
 */
export function computeInventoryRows(
  products: ProductRecord[],
  txVouchers: SalesPurchaseVoucher[],
): InventoryRow[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const map = buildInventoryStockMap(txVouchers);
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
      packDim2: entry.packDim2,
      availableBoxesScaled: entry.boxesScaled,
      availableBoxes: entry.boxesScaled / 100,
    });
  }

  return rows.sort((a, b) => {
    const nameCmp = a.productName.localeCompare(b.productName);
    if (nameCmp !== 0) return nameCmp;
    if (a.packDim1 !== b.packDim1) return a.packDim1 - b.packDim1;
    return a.packDim2 - b.packDim2;
  });
}

export const INSUFFICIENT_STOCK_MESSAGE = 'insufficient stock available';

/**
 * Validates that saving or deleting a Sales/Purchase voucher will not cause
 * any (productId, packDim1, packDim2) stock balance to fall below zero.
 *
 * - On Sale save: credits back the previous saved movement if editing, then
 *   applies all lines in the proposed sale combined by (productId, dim1, dim2).
 * - On Purchase save/edit or delete: verifies reducing/removing/re-sizing a
 *   purchase does not leave any affected size negative.
 */
export function validateStockForVoucherMutation(
  committedVouchers: SalesPurchaseVoucher[],
  mutation:
    | { action: 'save'; proposed: SalesPurchaseVoucher }
    | { action: 'delete'; id: string; kind: TransactionVoucherKind },
): { ok: true } | { ok: false; error: string } {
  const stockMap = buildInventoryStockMap(committedVouchers);
  const touchedKeys = new Set<string>();

  const adjust = (
    productId: string,
    packDim1: number,
    packDim2: number,
    deltaScaled: number,
  ) => {
    const key = makeInventoryKey(productId, packDim1, packDim2);
    touchedKeys.add(key);
    const existing = stockMap.get(key) ?? {
      productId,
      packDim1,
      packDim2,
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
        line.packDim2,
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
          line.packDim2,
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
        line.packDim2,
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
