import {
  formatDisplayDate,
  formatIndianAmount,
  formatShortDate,
  formatSignedBalance,
} from './ledgerMath';
import type { BalancesRow, BalancesSummary } from './reportsMath';
import {
  formatLineBoxDisplay,
  formatLinePackingSizeDisplay,
  formatPaiseFixed2,
} from './salesPurchase';
import type {
  CalendarDay,
  DateRange,
  SalesPurchaseLineItem,
  StatementComputation,
  TransactionVoucherKind,
} from './types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const BASE_CSS = `
  * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  body { margin: 20px; color: #292929; font-size: 12px; }
  .header { border-bottom: 2px solid #404A33; padding-bottom: 8px; margin-bottom: 12px; }
  .brand { font-size: 18px; font-weight: 800; color: #292929; margin: 0 0 2px 0; }
  .subtitle { font-size: 12px; color: #555; margin: 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th { background: #404A33; color: #FFFFFF; text-align: left; padding: 7px 8px; font-size: 11px; }
  td { border-bottom: 1px solid #D5D6D0; padding: 6px 8px; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .dr { color: #2E6B2E; font-weight: 700; }
  .cr { color: #B42318; font-weight: 700; }
  .total-row td { background: #FCE9D6; font-weight: 800; border-top: 1.5px solid #404A33; }
  .meta { margin: 6px 0; font-size: 11px; color: #444; }
  .copy-break { page-break-after: always; }
`;

export function buildStatementPrintHtml(statement: StatementComputation): string {
  const opening = formatSignedBalance(statement.openingBalancePaise);
  const closing = formatSignedBalance(statement.closingBalancePaise);

  const rowsHtml = statement.rows
    .map((row) => {
      const sideClass = row.side === 'Dr' ? 'dr' : 'cr';
      return `
        <tr>
          <td>${escapeHtml(formatShortDate(row.date))}</td>
          <td>${escapeHtml(row.voucherLabel)}</td>
          <td>${escapeHtml(row.counterpartyName)}</td>
          <td class="num ${sideClass}">₹ ${escapeHtml(formatIndianAmount(row.amountPaise))} ${row.side}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8"><style>${BASE_CSS}</style></head>
      <body>
        <div class="header">
          <p class="brand">Akhata — Account Statement</p>
          <p class="subtitle">${escapeHtml(statement.account.name)} (${escapeHtml(statement.tab)})</p>
          <p class="meta">Period: ${escapeHtml(formatDisplayDate(statement.range.from))} to ${escapeHtml(formatDisplayDate(statement.range.to))}</p>
        </div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Doc #</th>
              <th>Particulars</th>
              <th class="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>${escapeHtml(formatDisplayDate(statement.range.from))}</td>
              <td>Opening</td>
              <td>Opening Balance</td>
              <td class="num ${opening.side === 'Dr' ? 'dr' : 'cr'}">₹ ${escapeHtml(opening.formatted)} ${opening.side}</td>
            </tr>
            ${rowsHtml || '<tr><td colspan="4">No transactions in this period.</td></tr>'}
            <tr class="total-row">
              <td colspan="2">Total (${statement.rows.length})</td>
              <td>Period Dr / Cr</td>
              <td class="num">Dr ₹ ${escapeHtml(formatIndianAmount(statement.periodDrPaise))} | Cr ₹ ${escapeHtml(formatIndianAmount(statement.periodCrPaise))}</td>
            </tr>
            <tr class="total-row">
              <td colspan="3">Closing Balance</td>
              <td class="num ${closing.side === 'Dr' ? 'dr' : 'cr'}">₹ ${escapeHtml(closing.formatted)} ${closing.side}</td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  `;
}

export interface BalancesGroupSummaryRow {
  group: string;
  count: number;
  totalDrPaise: number;
  totalCrPaise: number;
  netPaise: number;
}

export function computeBalancesGroupSummary(
  rows: BalancesRow[],
): BalancesGroupSummaryRow[] {
  const byGroup = new Map<string, BalancesGroupSummaryRow>();
  for (const row of rows) {
    const group = row.account.group;
    const existing = byGroup.get(group) ?? {
      group,
      count: 0,
      totalDrPaise: 0,
      totalCrPaise: 0,
      netPaise: 0,
    };
    existing.count += 1;
    if (row.closingBalancePaise > 0) {
      existing.totalDrPaise += row.closingBalancePaise;
    } else if (row.closingBalancePaise < 0) {
      existing.totalCrPaise += Math.abs(row.closingBalancePaise);
    }
    existing.netPaise += row.closingBalancePaise;
    byGroup.set(group, existing);
  }
  return Array.from(byGroup.values()).sort((a, b) => a.group.localeCompare(b.group));
}

export function buildBalancesPrintHtml(input: {
  rows: BalancesRow[];
  summary: BalancesSummary;
  range: DateRange;
  groupChip: string;
  signFilter: string;
  query: string;
}): string {
  const rowsHtml = input.rows
    .map((row) => {
      const absStr = formatIndianAmount(Math.abs(row.closingBalancePaise));
      const badge =
        row.closingBalancePaise > 0
          ? 'Dr'
          : row.closingBalancePaise < 0
            ? 'Cr'
            : '';
      const cls =
        row.closingBalancePaise > 0 ? 'dr' : row.closingBalancePaise < 0 ? 'cr' : '';
      return `
        <tr>
          <td>${escapeHtml(row.account.name)}</td>
          <td>${escapeHtml(row.account.group)}</td>
          <td class="num ${cls}">₹ ${escapeHtml(absStr)} ${badge}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8"><style>${BASE_CSS}</style></head>
      <body>
        <div class="header">
          <p class="brand">Akhata — Balances Report</p>
          <p class="subtitle">Period: ${escapeHtml(formatDisplayDate(input.range.from))} to ${escapeHtml(formatDisplayDate(input.range.to))}</p>
          <p class="meta">Group: ${escapeHtml(input.groupChip)} | Sign: ${escapeHtml(input.signFilter)}${input.query.trim() ? ` | Search: "${escapeHtml(input.query.trim())}"` : ''}</p>
        </div>
        <table>
          <thead>
            <tr>
              <th>Account</th>
              <th>Group</th>
              <th class="num">Closing Balance</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="3">No matching accounts.</td></tr>'}
            <tr class="total-row">
              <td>Total (${input.summary.count})</td>
              <td>Dr / (Cr)</td>
              <td class="num">Dr ₹ ${escapeHtml(formatIndianAmount(input.summary.totalDrPaise))} | (Cr) ₹ ${escapeHtml(formatIndianAmount(input.summary.totalCrPaise))}</td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  `;
}

export function buildSalesPurchasePrintHtml(input: {
  kind: TransactionVoucherKind;
  docNumber: number | null;
  date: CalendarDay;
  partyName: string;
  clientDocNo: string;
  clientDocDate: CalendarDay | null;
  lines: SalesPurchaseLineItem[];
  narration: string;
  totalUnitsScaled: number;
  totalAmountPaise: number;
  copies: number;
  printer: string;
}): string {
  const safeCopies = Math.max(1, Math.min(10, Math.round(input.copies || 1)));
  const docLabel = input.docNumber ? `${input.kind.toUpperCase()} / ${input.docNumber}` : `${input.kind.toUpperCase()} / Draft`;

  const linesHtml = input.lines
    .map(
      (line, idx) => `
      <tr>
        <td>${idx + 1}. ${escapeHtml(line.productName)}</td>
        <td class="num">${escapeHtml(formatLineBoxDisplay(line))}</td>
        <td>${escapeHtml(formatLinePackingSizeDisplay(line))}</td>
        <td class="num">₹ ${escapeHtml(formatPaiseFixed2(line.ratePaise))}</td>
        <td class="num">₹ ${escapeHtml(formatPaiseFixed2(line.amountPaise))}</td>
      </tr>
    `,
    )
    .join('');

  const singleCopyHtml = (copyIndex: number) => `
    <div class="${copyIndex < safeCopies - 1 ? 'copy-break' : ''}">
      <div class="header">
        <p class="brand">Akhata — ${escapeHtml(docLabel)} (Copy ${copyIndex + 1}/${safeCopies})</p>
        <p class="subtitle">Party: ${escapeHtml(input.partyName || 'Not selected')}</p>
        <p class="meta">Date: ${escapeHtml(formatDisplayDate(input.date))} | Printer: ${escapeHtml(input.printer)}${input.kind === 'Purchase' && input.clientDocNo ? ` | Client Doc: ${escapeHtml(input.clientDocNo)}` : ''}${input.kind === 'Purchase' && input.clientDocDate ? ` (${escapeHtml(formatDisplayDate(input.clientDocDate))})` : ''}</p>
      </div>
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th class="num">Box / Bag</th>
            <th>Size × Unit</th>
            <th class="num">Rate</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${linesHtml || '<tr><td colspan="5">No line items.</td></tr>'}
          <tr class="total-row">
            <td colspan="3">Total (${input.lines.length} items)</td>
            <td class="num">Units: ${escapeHtml((input.totalUnitsScaled / 1000).toFixed(2))}</td>
            <td class="num">₹ ${escapeHtml(formatPaiseFixed2(input.totalAmountPaise))}</td>
          </tr>
        </tbody>
      </table>
      ${input.narration.trim() ? `<p class="meta"><strong>Narration:</strong> ${escapeHtml(input.narration.trim())}</p>` : ''}
    </div>
  `;

  const copiesHtml = Array.from({ length: safeCopies }, (_, idx) => singleCopyHtml(idx)).join('');

  return `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8"><style>${BASE_CSS}</style></head>
      <body>${copiesHtml}</body>
    </html>
  `;
}
