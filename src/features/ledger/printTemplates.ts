import type { A2PdfDocumentSpec, PdfOrientation } from './a2PdfGenerator';
import {
  formatDisplayDate,
  formatIndianAmount,
} from './ledgerMath';
import type { BalancesRow, BalancesSummary } from './reportsMath';
import {
  formatLineBoxDisplay,
  formatPaiseFixed2,
  formatScaledInt,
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

function buildBaseCss(orientation: PdfOrientation = 'portrait'): string {
  const pageSize = orientation === 'landscape' ? '594mm 420mm' : '420mm 594mm';
  return `
  @page { size: ${pageSize}; margin: 18mm; }
  * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  body { margin: 0; color: #292929; font-size: 24pt; line-height: 1.3; }
  .header { border-bottom: 2pt solid #404A33; padding-bottom: 12pt; margin-bottom: 18pt; }
  .brand { font-size: 34pt; font-weight: 800; color: #292929; margin: 0 0 4pt 0; }
  .subtitle { font-size: 24pt; font-weight: 700; color: #555; margin: 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 14pt; }
  thead { display: table-header-group; }
  tfoot { display: table-footer-group; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  th { background: #404A33; color: #FFFFFF; text-align: left; padding: 12pt 14pt; font-size: 20pt; font-weight: 700; }
  td { border-bottom: 1.5pt solid #D5D6D0; padding: 12pt 14pt; vertical-align: top; font-size: 24pt; }
  .num { text-align: right; white-space: nowrap; }
  .dr { color: #2E6B2E; font-weight: 700; }
  .cr { color: #B42318; font-weight: 700; }
  .total-row td { background: #FCE9D6; font-weight: 800; border-top: 2pt solid #404A33; }
  .meta { margin: 8pt 0; font-size: 20pt; color: #444; }
  .copy-break { page-break-after: always; }
`;
}

const BASE_CSS = buildBaseCss('portrait');
const LANDSCAPE_CSS = buildBaseCss('landscape');

function buildStatementA5Css(): string {
  return `
  @page { size: 148mm 210mm; margin: 0; }
  * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
  html, body { margin: 0; padding: 0; width: 148mm; background: #FFFFFF; color: #000000; }
  .statement-page {
    width: 148mm;
    padding: 20pt 20pt 24pt 20pt;
    background: #FFFFFF;
  }
  .statement-title {
    text-align: center;
    font-size: 13pt;
    font-weight: 700;
    color: #000000;
    margin: 0 0 3pt 0;
    line-height: 1.2;
  }
  .statement-subtitle {
    text-align: center;
    font-size: 12pt;
    font-weight: 700;
    color: #000000;
    margin: 0 0 9pt 0;
    line-height: 1.2;
  }
  table.statement-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  table.statement-table th {
    background: #C0C0C0;
    color: #000000;
    border: 0.5pt solid #000000;
    padding: 5pt 4.5pt;
    font-size: 10.5pt;
    font-weight: 700;
    line-height: 1.15;
  }
  table.statement-table td {
    border: 0.5pt solid #000000;
    padding: 4.5pt 4.5pt;
    vertical-align: middle;
    font-size: 9.5pt;
    font-weight: 400;
    line-height: 1.22;
    color: #000000;
    height: 22pt;
  }
  table.statement-table td.col-desc { font-weight: 700; }
  .col-date { width: 16%; text-align: right; white-space: nowrap; }
  .col-doc { width: 21%; text-align: left; word-break: break-word; }
  th.col-doc { text-align: right; }
  .col-desc { width: 29%; text-align: left; word-break: break-word; }
  .col-debit { width: 17%; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .col-credit { width: 17%; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  tr.summary-row td { height: 24pt; }
  tr.summary-row td.summary-blank { background: #FFFFFF; }
  tr.summary-row td.summary-label {
    background: #C0C0C0;
    font-size: 10.5pt;
    font-weight: 700;
    text-align: right;
    color: #000000;
  }
  tr.summary-row td.summary-amount {
    background: #FFFFFF;
    font-size: 9.5pt;
    font-weight: 700;
    text-align: right;
    color: #000000;
    font-variant-numeric: tabular-nums;
  }
`;
}

function formatStatementDocumentLabel(voucherLabel: string): string {
  const cleaned = voucherLabel.trim().replace(/\s*\/\s*/, ' / ');
  return cleaned;
}

function buildStatementStructuredData(statement: StatementComputation) {
  const partyName = statement.account.name;
  const subtitle = `A/c. Statement from ${formatDisplayDate(statement.range.from)} to ${formatDisplayDate(statement.range.to)}`;

  const rows: {
    date: string;
    document: string;
    description: string;
    debit: string;
    credit: string;
  }[] = [];

  let totalDebitPaise = 0;
  let totalCreditPaise = 0;

  // Include Opening Balance as first row if non-zero so Total & Closing Balance reconcile exactly.
  if (statement.openingBalancePaise !== 0) {
    const isDebit = statement.openingBalancePaise > 0;
    const absPaise = Math.abs(statement.openingBalancePaise);
    if (isDebit) {
      totalDebitPaise += absPaise;
    } else {
      totalCreditPaise += absPaise;
    }
    rows.push({
      date: formatDisplayDate(statement.range.from),
      document: '',
      description: 'Opening Balance',
      debit: isDebit ? formatPaiseFixed2(absPaise) : '0.00',
      credit: isDebit ? '0.00' : formatPaiseFixed2(absPaise),
    });
  }

  for (const row of statement.rows) {
    const isDebit = row.side === 'Dr';
    const absPaise = Math.abs(row.amountPaise);
    if (isDebit) {
      totalDebitPaise += absPaise;
    } else {
      totalCreditPaise += absPaise;
    }
    rows.push({
      date: formatDisplayDate(row.date),
      document: formatStatementDocumentLabel(row.voucherLabel),
      description: row.counterpartyName,
      debit: isDebit ? formatPaiseFixed2(absPaise) : '0.00',
      credit: isDebit ? '0.00' : formatPaiseFixed2(absPaise),
    });
  }

  const netPaise = totalDebitPaise - totalCreditPaise;
  const closingDebit = netPaise > 0 ? formatPaiseFixed2(netPaise) : '';
  const closingCredit = netPaise < 0 ? formatPaiseFixed2(Math.abs(netPaise)) : '';

  return {
    partyName,
    subtitle,
    rows,
    totalDebit: formatPaiseFixed2(totalDebitPaise),
    totalCredit: formatPaiseFixed2(totalCreditPaise),
    closingDebit,
    closingCredit,
    totalDebitPaise,
    totalCreditPaise,
    netPaise,
  };
}

export function buildStatementPdfSpec(
  statement: StatementComputation,
): A2PdfDocumentSpec {
  const data = buildStatementStructuredData(statement);
  return {
    title: data.partyName,
    subtitle: data.subtitle,
    headers: ['Date', 'Document', 'Description', 'Debit', 'Credit'],
    columnWidths: [0.165, 0.19, 0.295, 0.175, 0.175],
    columnAligns: ['right', 'left', 'left', 'right', 'right'],
    rows: data.rows.map((r) => [r.date, r.document, r.description, r.debit, r.credit]),
    orientation: 'portrait',
    statementMeta: {
      partyName: data.partyName,
      subtitle: data.subtitle,
      rows: data.rows,
      totalDebit: data.totalDebit,
      totalCredit: data.totalCredit,
      closingDebit: data.closingDebit,
      closingCredit: data.closingCredit,
    },
  };
}

export function buildStatementPrintHtml(statement: StatementComputation): string {
  const data = buildStatementStructuredData(statement);

  const rowsHtml = data.rows
    .map(
      (row) => `
        <tr>
          <td class="col-date">${escapeHtml(row.date)}</td>
          <td class="col-doc">${escapeHtml(row.document)}</td>
          <td class="col-desc">${escapeHtml(row.description)}</td>
          <td class="col-debit">${escapeHtml(row.debit)}</td>
          <td class="col-credit">${escapeHtml(row.credit)}</td>
        </tr>
      `,
    )
    .join('');

  return `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8"><style>${buildStatementA5Css()}</style></head>
      <body>
        <div class="statement-page">
          <p class="statement-title">${escapeHtml(data.partyName)}</p>
          <p class="statement-subtitle">${escapeHtml(data.subtitle)}</p>
          <table class="statement-table">
            <thead>
              <tr>
                <th class="col-date">Date</th>
                <th class="col-doc">Document</th>
                <th class="col-desc">Description</th>
                <th class="col-debit">Debit</th>
                <th class="col-credit">Credit</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
              <tr class="summary-row">
                <td colspan="2" class="summary-blank"></td>
                <td class="summary-label">Total</td>
                <td class="summary-amount">${escapeHtml(data.totalDebit)}</td>
                <td class="summary-amount">${escapeHtml(data.totalCredit)}</td>
              </tr>
              <tr class="summary-row">
                <td colspan="2" class="summary-blank"></td>
                <td class="summary-label">Closing Balance</td>
                <td class="summary-amount">${escapeHtml(data.closingDebit)}</td>
                <td class="summary-amount">${escapeHtml(data.closingCredit)}</td>
              </tr>
            </tbody>
          </table>
        </div>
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

export function buildBalancesPdfSpec(input: {
  rows: BalancesRow[];
  summary: BalancesSummary;
  range: DateRange;
  groupChip: string;
  signFilter: string;
  query: string;
  orientation?: PdfOrientation;
}): A2PdfDocumentSpec {
  return {
    title: 'Akhata - Balances Report',
    subtitle: `Period: ${formatDisplayDate(input.range.from)} to ${formatDisplayDate(input.range.to)}`,
    metaLines: [
      `Group: ${input.groupChip} | Sign: ${input.signFilter}${input.query.trim() ? ` | Search: "${input.query.trim()}"` : ''}`,
    ],
    headers: ['Account', 'Group', 'Closing Balance'],
    rows: input.rows.map((row) => {
      const absStr = formatIndianAmount(Math.abs(row.closingBalancePaise));
      const badge =
        row.closingBalancePaise > 0
          ? 'Dr'
          : row.closingBalancePaise < 0
            ? 'Cr'
            : '';
      return [row.account.name, row.account.group, `Rs. ${absStr} ${badge}`.trim()];
    }),
    totalsRows: [
      [
        `Total (${input.summary.count})`,
        'Dr / (Cr)',
        `Dr Rs. ${formatIndianAmount(input.summary.totalDrPaise)} | (Cr) Rs. ${formatIndianAmount(input.summary.totalCrPaise)}`,
      ],
    ],
    orientation: input.orientation ?? 'landscape',
  };
}

export function buildBalancesPrintHtml(input: {
  rows: BalancesRow[];
  summary: BalancesSummary;
  range: DateRange;
  groupChip: string;
  signFilter: string;
  query: string;
  orientation?: PdfOrientation;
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

  const css = (input.orientation ?? 'landscape') === 'landscape' ? LANDSCAPE_CSS : BASE_CSS;
  return `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8"><style>${css}</style></head>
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

function formatLinePktValue(line: SalesPurchaseLineItem): string {
  const hasPackDim2 = typeof line.packDim2 === 'number' && Number.isFinite(line.packDim2) && line.packDim2 > 0;
  if (hasPackDim2) {
    return String(line.packDim2);
  }
  return formatScaledInt(line.qtyScaled, 3, 0);
}

function formatHyphenDate(day: CalendarDay): string {
  const [y, m, d] = day.split('-');
  if (!y || !m || !d) return day;
  return `${d}-${m}-${y}`;
}

function formatTotalNosDisplay(lines: SalesPurchaseLineItem[]): string {
  const totalBoxScaled = lines.reduce((sum, line) => sum + (line.boxScaled || 0), 0);
  if (totalBoxScaled % 100 === 0) {
    return String(Math.round(totalBoxScaled / 100));
  }
  return formatScaledInt(totalBoxScaled, 2, 0);
}

const ONES_WORDS = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS_WORDS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES_WORDS[n] ?? '';
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return ones > 0 ? `${TENS_WORDS[tens] ?? ''} ${ONES_WORDS[ones] ?? ''}` : (TENS_WORDS[tens] ?? '');
}

function threeDigitWords(n: number): string {
  const hundred = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (hundred > 0) {
    parts.push(`${ONES_WORDS[hundred] ?? ''} Hundred`);
  }
  if (rem > 0) {
    parts.push(twoDigitWords(rem));
  }
  return parts.join(' ');
}

export function formatIndianAmountInWords(amountPaise: number): string {
  const absPaise = Math.max(0, Math.round(Math.abs(amountPaise)));
  const rupees = Math.floor(absPaise / 100);
  const paise = absPaise % 100;

  let rupeeWords = 'Zero';
  if (rupees > 0) {
    const parts: string[] = [];
    const crore = Math.floor(rupees / 10000000);
    const afterCrore = rupees % 10000000;
    const lakh = Math.floor(afterCrore / 100000);
    const afterLakh = afterCrore % 100000;
    const thousand = Math.floor(afterLakh / 1000);
    const rest = afterLakh % 1000;

    if (crore > 0) {
      parts.push(`${rupeeNumberToWords(crore)} Crore`);
    }
    if (lakh > 0) {
      parts.push(`${twoDigitWords(lakh)} Lakh`);
    }
    if (thousand > 0) {
      parts.push(`${twoDigitWords(thousand)} Thousand`);
    }
    if (rest > 0) {
      parts.push(threeDigitWords(rest));
    }
    rupeeWords = parts.join(' ');
  }

  const signPrefix = amountPaise < 0 ? 'Minus ' : '';
  const paisePart = paise > 0 ? ` and ${String(paise).padStart(2, '0')} Paise` : '';
  return `Rs: ${signPrefix}${rupeeWords}${paisePart} Only.`;
}

function rupeeNumberToWords(n: number): string {
  if (n < 100) return twoDigitWords(n);
  if (n < 1000) return threeDigitWords(n);
  const parts: string[] = [];
  const lakh = Math.floor(n / 100000);
  const afterLakh = n % 100000;
  const thousand = Math.floor(afterLakh / 1000);
  const rest = afterLakh % 1000;
  if (lakh > 0) parts.push(`${rupeeNumberToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitWords(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigitWords(rest));
  return parts.join(' ');
}

export interface SalesPurchaseVoucherPrintInput {
  kind: TransactionVoucherKind;
  docNumber: number | null;
  date: CalendarDay;
  partyName: string;
  partyCity?: string;
  partyAddress?: string;
  businessName?: string;
  documentTitle?: string;
  clientDocNo: string;
  clientDocDate: CalendarDay | null;
  lines: SalesPurchaseLineItem[];
  narration: string;
  totalUnitsScaled: number;
  totalAmountPaise: number;
}

function buildEstimateA2Css(): string {
  return `
  @page { size: 420mm 594mm; margin: 0; }
  * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
  html, body { margin: 0; padding: 0; width: 420mm; background: #FFFFFF; color: #1A1A1A; }
  .estimate-page {
    width: 420mm;
    min-height: 594mm;
    padding: 32pt;
    display: flex;
    flex-direction: column;
    background: #FFFFFF;
  }
  .estimate-page.copy-break { page-break-after: always; break-after: page; }
  .estimate-title {
    text-align: center;
    font-size: 32pt;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    margin: 0 0 14pt 0;
    line-height: 1.1;
    color: #000000;
  }
  .estimate-frame {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    border: 2pt solid #1A1A1A;
    min-height: 1560pt;
  }
  .header-box {
    display: flex;
    flex-direction: row;
    border-bottom: 1.5pt solid #1A1A1A;
    min-height: 98pt;
  }
  .header-left {
    width: 72%;
    padding: 16pt 18pt;
    border-right: 1.5pt solid #1A1A1A;
    font-size: 25pt;
    font-weight: 700;
    text-transform: uppercase;
    text-align: left;
    line-height: 1.2;
    color: #000000;
  }
  .header-right {
    width: 28%;
    padding: 14pt 16pt;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    text-align: center;
    font-size: 23pt;
    font-weight: 500;
    line-height: 1.35;
    color: #1A1A1A;
    font-variant-numeric: tabular-nums;
  }
  .header-spacer {
    height: 20pt;
    border-bottom: 1.5pt solid #1A1A1A;
  }
  .table-wrap {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
  }
  table.estimate-table {
    width: 100%;
    height: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  table.estimate-table th {
    border-bottom: 1.5pt solid #1A1A1A;
    border-right: 1.5pt solid #1A1A1A;
    padding: 11pt 10pt;
    font-size: 21pt;
    font-weight: 700;
    text-transform: uppercase;
    text-align: center;
    color: #000000;
  }
  table.estimate-table th:last-child,
  table.estimate-table td:last-child { border-right: none; }
  table.estimate-table tbody td {
    border-right: 1.5pt solid #1A1A1A;
    padding: 11pt 12pt;
    font-size: 23pt;
    font-weight: 400;
    line-height: 1.2;
    color: #1A1A1A;
    vertical-align: middle;
    height: 48pt;
  }
  table.estimate-table tbody tr.filler-row td {
    height: 100%;
    padding: 0;
  }
  .col-sn { width: 6%; text-align: center; }
  .col-particulars { width: 44%; text-align: left; }
  .col-pkt { width: 10%; text-align: center; white-space: nowrap; }
  .col-nos { width: 10%; text-align: center; white-space: nowrap; }
  .col-rate { width: 13%; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .col-amount { width: 17%; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .footer-block {
    margin-top: auto;
    border-top: 1.5pt solid #1A1A1A;
  }
  .footer-summary-row {
    display: flex;
    flex-direction: row;
    border-bottom: 1.5pt solid #1A1A1A;
    min-height: 48pt;
  }
  .footer-remark {
    width: 60%;
    padding: 11pt 14pt;
    border-right: 1.5pt solid #1A1A1A;
    font-size: 21pt;
    font-weight: 400;
    text-align: left;
    color: #1A1A1A;
  }
  .footer-total-nos {
    width: 10%;
    padding: 11pt 10pt;
    border-right: 1.5pt solid #1A1A1A;
    font-size: 21pt;
    font-weight: 700;
    text-align: center;
    color: #000000;
    font-variant-numeric: tabular-nums;
  }
  .footer-total-label {
    width: 13%;
    padding: 11pt 10pt;
    border-right: 1.5pt solid #1A1A1A;
    font-size: 21pt;
    font-weight: 700;
    text-align: center;
    color: #000000;
    text-transform: uppercase;
  }
  .footer-total-amount {
    width: 17%;
    padding: 11pt 12pt;
    font-size: 21pt;
    font-weight: 700;
    text-align: right;
    color: #000000;
    font-variant-numeric: tabular-nums;
  }
  .footer-spacer-row {
    display: flex;
    flex-direction: row;
    height: 104pt;
    border-bottom: 1.5pt solid #1A1A1A;
  }
  .footer-spacer-left {
    width: 83%;
    border-right: 1.5pt solid #1A1A1A;
  }
  .footer-spacer-right {
    width: 17%;
  }
  .footer-words-row {
    display: flex;
    flex-direction: row;
    min-height: 58pt;
    align-items: stretch;
  }
  .footer-words-cell {
    width: 83%;
    padding: 12pt 16pt;
    border-right: 1.5pt solid #1A1A1A;
    font-size: 19pt;
    font-weight: 400;
    display: flex;
    align-items: center;
    color: #1A1A1A;
  }
  .footer-grand-cell {
    width: 17%;
    padding: 12pt 12pt;
    display: flex;
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    font-size: 25pt;
    font-weight: 700;
    color: #000000;
    font-variant-numeric: tabular-nums;
  }
`;
}

export function buildSalesPurchasePdfSpec(
  input: SalesPurchaseVoucherPrintInput,
): A2PdfDocumentSpec {
  const businessName = (input.businessName ?? '').trim() || 'Akhata';
  const docNo = input.docNumber ? String(input.docNumber) : 'Draft';
  const dateText = formatHyphenDate(input.date);
  const totalFormatted = formatPaiseFixed2(input.totalAmountPaise);
  const totalNos = formatTotalNosDisplay(input.lines);
  const amountInWords = formatIndianAmountInWords(input.totalAmountPaise);

  return {
    title: 'ESTIMATE',
    headers: ['SN', 'PARTICULARS', 'PKT', 'NOS', 'RATE', 'AMOUNT'],
    columnWidths: [0.06, 0.44, 0.10, 0.10, 0.13, 0.17],
    columnAligns: ['center', 'left', 'center', 'center', 'right', 'right'],
    rows: input.lines.map((line, idx) => [
      String(idx + 1),
      line.productName,
      formatLinePktValue(line),
      formatLineBoxDisplay(line),
      formatPaiseFixed2(line.ratePaise),
      formatPaiseFixed2(line.amountPaise),
    ]),
    orientation: 'portrait',
    voucherMeta: {
      businessName,
      documentTitle: 'ESTIMATE',
      customerName: (input.partyName || 'NOT SELECTED').toUpperCase(),
      docNo,
      date: dateText,
      note: input.narration.trim(),
      totalNos,
      totalLabel: 'TOTAL',
      totalValue: totalFormatted,
      amountInWords,
    },
  };
}

export function buildSalesPurchasePrintHtml(
  input: SalesPurchaseVoucherPrintInput & {
    copies?: number;
    printer?: string;
  },
): string {
  const safeCopies = Math.max(1, Math.min(10, Math.round(input.copies || 1)));
  const partyNameUpper = (input.partyName || 'NOT SELECTED').toUpperCase();
  const docNo = input.docNumber ? String(input.docNumber) : 'Draft';
  const dateText = formatHyphenDate(input.date);
  const totalFormatted = formatPaiseFixed2(input.totalAmountPaise);
  const totalNos = formatTotalNosDisplay(input.lines);
  const amountInWords = formatIndianAmountInWords(input.totalAmountPaise);
  const noteText = input.narration.trim();

  const linesHtml = input.lines
    .map(
      (line, idx) => `
      <tr>
        <td class="col-sn">${idx + 1}</td>
        <td class="col-particulars">${escapeHtml(line.productName)}</td>
        <td class="col-pkt">${escapeHtml(formatLinePktValue(line))}</td>
        <td class="col-nos">${escapeHtml(formatLineBoxDisplay(line))}</td>
        <td class="col-rate">${escapeHtml(formatPaiseFixed2(line.ratePaise))}</td>
        <td class="col-amount">${escapeHtml(formatPaiseFixed2(line.amountPaise))}</td>
      </tr>
    `,
    )
    .join('');

  const singleCopyHtml = (copyIndex: number) => `
    <div class="estimate-page${copyIndex < safeCopies - 1 ? ' copy-break' : ''}">
      <h1 class="estimate-title">ESTIMATE</h1>
      <div class="estimate-frame">
        <div class="header-box">
          <div class="header-left">${escapeHtml(partyNameUpper)}</div>
          <div class="header-right">
            <div>${escapeHtml(docNo)}</div>
            <div>${escapeHtml(dateText)}</div>
          </div>
        </div>
        <div class="header-spacer"></div>
        <div class="table-wrap">
          <table class="estimate-table">
            <thead>
              <tr>
                <th class="col-sn">SN</th>
                <th class="col-particulars">PARTICULARS</th>
                <th class="col-pkt">PKT</th>
                <th class="col-nos">NOS</th>
                <th class="col-rate">RATE</th>
                <th class="col-amount">AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              ${linesHtml}
              <tr class="filler-row">
                <td class="col-sn"></td>
                <td class="col-particulars"></td>
                <td class="col-pkt"></td>
                <td class="col-nos"></td>
                <td class="col-rate"></td>
                <td class="col-amount"></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="footer-block">
          <div class="footer-summary-row">
            <div class="footer-remark">Remark:${noteText ? ` ${escapeHtml(noteText)}` : ''}</div>
            <div class="footer-total-nos">${escapeHtml(totalNos)}</div>
            <div class="footer-total-label">TOTAL</div>
            <div class="footer-total-amount">${escapeHtml(totalFormatted)}</div>
          </div>
          <div class="footer-spacer-row">
            <div class="footer-spacer-left"></div>
            <div class="footer-spacer-right"></div>
          </div>
          <div class="footer-words-row">
            <div class="footer-words-cell">${escapeHtml(amountInWords)}</div>
            <div class="footer-grand-cell">
              <span>₹</span>
              <span>${escapeHtml(totalFormatted)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const copiesHtml = Array.from({ length: safeCopies }, (_, idx) => singleCopyHtml(idx)).join('');

  return `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8"><style>${buildEstimateA2Css()}</style></head>
      <body>${copiesHtml}</body>
    </html>
  `;
}
