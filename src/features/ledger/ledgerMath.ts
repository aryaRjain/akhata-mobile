import type {
  AccountFilterChip,
  AccountGroup,
  AccountRecord,
  CalendarDay,
  DateRange,
  DemoRuleConfig,
  StatementComputation,
  StatementTab,
  VoucherEntry,
} from './types';

export const DEFAULT_DEMO_CONFIG: DemoRuleConfig = {
  rollForwardPrePeriodEntries: true,
  isolateStatusTabs: true,
};

export interface CalendarParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export function pad2(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

export function toCalendarDay(year: number, month: number, day: number): CalendarDay {
  return `${year}-${pad2(month)}-${pad2(day)}` as CalendarDay;
}

export function parseCalendarDay(value: CalendarDay): CalendarParts {
  const [yStr, mStr, dStr] = value.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    throw new Error(`Invalid CalendarDay: ${value}`);
  }
  return { year, month, day };
}

/**
 * Returns today's local calendar day without UTC/timezone shift.
 */
export function getLocalTodayCalendarDay(now: Date = new Date()): CalendarDay {
  return toCalendarDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/**
 * Demonstration default range for Ledger (S-13):
 * most recent April 1 through the provided local current calendar day.
 */
export function getDefaultLedgerDateRange(today: CalendarDay): DateRange {
  const { year, month } = parseCalendarDay(today);
  const fyStartYear = month >= 4 ? year : year - 1;
  return {
    from: toCalendarDay(fyStartYear, 4, 1),
    to: today,
  };
}

/**
 * Formats YYYY-MM-DD -> DD/MM/YYYY.
 */
export function formatDisplayDate(day: CalendarDay): string {
  const { year, month, day: d } = parseCalendarDay(day);
  return `${pad2(d)}/${pad2(month)}/${year}`;
}

/**
 * Formats YYYY-MM-DD -> DD/MM (used in Ledger S-14 transaction rows).
 */
export function formatShortDate(day: CalendarDay): string {
  const { month, day: d } = parseCalendarDay(day);
  return `${pad2(d)}/${pad2(month)}`;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTHS_SHORT = [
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

export function getMonthLabel(year: number, month: number): string {
  return `${MONTHS_FULL[month - 1]} ${year}`;
}

export function getShortMonthLabel(month: number): string {
  return MONTHS_SHORT[month - 1];
}

/**
 * Sakamoto weekday algorithm (0=Sun .. 6=Sat) purely from calendar integers, avoiding Date timezone issues.
 */
export function getWeekdayIndex(year: number, month: number, day: number): number {
  const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  const y = month < 3 ? year - 1 : year;
  return (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + t[month - 1] + day) % 7;
}

export function formatPickerHeaderDate(day: CalendarDay): string {
  const { year, month, day: d } = parseCalendarDay(day);
  const wd = WEEKDAYS[getWeekdayIndex(year, month, d)];
  return `${wd}, ${pad2(d)}/${pad2(month)}/${year}`;
}

export function getDaysInMonth(year: number, month: number): number {
  if (month === 2) {
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return isLeap ? 29 : 28;
  }
  if ([4, 6, 9, 11].includes(month)) {
    return 30;
  }
  return 31;
}

export function compareCalendarDays(a: CalendarDay, b: CalendarDay): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function isValidDateRange(range: DateRange): boolean {
  return compareCalendarDays(range.from, range.to) <= 0;
}

/**
 * Formats integer paise using Indian number grouping (XX,XX,XXX).
 * Whole rupees omit ".00" (matching observed S-14 output like "6,46,667" and "0");
 * fractional paise render 2 decimals (e.g. "1,23,456.78").
 */
export function formatIndianAmount(absPaise: number): string {
  const safePaise = Math.round(Math.abs(absPaise));
  const rupees = Math.floor(safePaise / 100);
  const paise = safePaise % 100;

  const rupeeStr = rupees.toString();
  let grouped: string;
  if (rupeeStr.length <= 3) {
    grouped = rupeeStr;
  } else {
    const lastThree = rupeeStr.slice(-3);
    const rest = rupeeStr.slice(0, -3);
    const restGrouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    grouped = `${restGrouped},${lastThree}`;
  }

  return paise === 0 ? grouped : `${grouped}.${pad2(paise)}`;
}

/**
 * Signed balance formatter for S-14:
 * positive -> Dr, negative -> Cr, zero -> 0 Cr (matching observed S-14 Opening Balance).
 */
export function formatSignedBalance(signedPaise: number): {
  formatted: string;
  side: 'Dr' | 'Cr';
} {
  if (signedPaise > 0) {
    return { formatted: formatIndianAmount(signedPaise), side: 'Dr' };
  }
  if (signedPaise < 0) {
    return { formatted: formatIndianAmount(Math.abs(signedPaise)), side: 'Cr' };
  }
  return { formatted: '0', side: 'Cr' };
}

export function matchesGroupChip(group: AccountGroup, chip: AccountFilterChip): boolean {
  if (chip === 'All') return true;
  if (chip === 'Debtors') return group === 'Sundry Debtors';
  if (chip === 'Creditors') return group === 'Sundry Creditors';
  return group === 'Bank & Cash A/c.';
}

export function getAccountInitial(name: string): string {
  const ch = name.trim().charAt(0).toUpperCase();
  if (!ch) return '#';
  return /[A-Z]/.test(ch) ? ch : '#';
}

export interface AccountSearchFilter {
  query: string;
  groupChip: AccountFilterChip;
  favoritesOnly: boolean;
  letterFilter: string | null;
}

export function filterAccounts(accounts: AccountRecord[], filter: AccountSearchFilter): AccountRecord[] {
  const q = filter.query.trim().toLowerCase();
  return accounts
    .filter((acc) => {
      if (!matchesGroupChip(acc.group, filter.groupChip)) return false;
      if (filter.favoritesOnly && !acc.isFavorite) return false;
      if (filter.letterFilter && getAccountInitial(acc.name) !== filter.letterFilter) return false;
      if (q.length > 0) {
        const phones = acc.phoneNumbers.join(' ');
        const hay = `${acc.name} ${acc.nickName} ${acc.syntheticNumber} ${phones}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getAvailableIndexLetters(accounts: AccountRecord[]): string[] {
  const set = new Set<string>();
  for (const acc of accounts) {
    set.add(getAccountInitial(acc.name));
  }
  return Array.from(set).sort((a, b) => {
    if (a === '#') return -1;
    if (b === '#') return 1;
    return a.localeCompare(b);
  });
}

/**
 * Computes the S-14 Account Statement under the documented preview rules:
 * - Date filter is inclusive [from, to].
 * - Tabs (Pending vs Verified) are strictly isolated when `isolateStatusTabs` is true.
 * - Pre-period entries (date < from) for the selected tab roll into Opening Balance when `rollForwardPrePeriodEntries` is true.
 * - Movement totals (Total (N)) sum period Dr & Cr only, excluding Opening Balance.
 * - Closing Balance = Opening Balance + Period Dr - Period Cr.
 */
export function computeAccountStatement(
  account: AccountRecord,
  allEntries: VoucherEntry[],
  range: DateRange,
  tab: StatementTab,
  config: DemoRuleConfig = DEFAULT_DEMO_CONFIG,
): StatementComputation {
  if (!isValidDateRange(range)) {
    throw new Error(`Invalid date range: ${range.from} to ${range.to}`);
  }

  const accountEntries = allEntries.filter((e) => e.accountId === account.id);

  // Tab counts reflect entries within [from, to] for each status
  const inRangeEntries = accountEntries.filter(
    (e) => compareCalendarDays(e.date, range.from) >= 0 && compareCalendarDays(e.date, range.to) <= 0,
  );
  const pendingCount = inRangeEntries.filter((e) => e.status === 'Pending').length;
  const verifiedCount = inRangeEntries.filter((e) => e.status === 'Verified').length;

  const statusEntries = config.isolateStatusTabs
    ? accountEntries.filter((e) => e.status === tab)
    : accountEntries;

  let openingBalancePaise = account.openingBalancePaise;
  if (config.rollForwardPrePeriodEntries) {
    for (const entry of statusEntries) {
      if (compareCalendarDays(entry.date, range.from) < 0) {
        openingBalancePaise += entry.side === 'Dr' ? entry.amountPaise : -entry.amountPaise;
      }
    }
  }

  const rows = statusEntries
    .filter(
      (e) => compareCalendarDays(e.date, range.from) >= 0 && compareCalendarDays(e.date, range.to) <= 0,
    )
    .sort((a, b) => {
      const cmp = compareCalendarDays(a.date, b.date);
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    });

  let periodDrPaise = 0;
  let periodCrPaise = 0;
  for (const row of rows) {
    if (row.side === 'Dr') {
      periodDrPaise += row.amountPaise;
    } else {
      periodCrPaise += row.amountPaise;
    }
  }

  const closingBalancePaise = openingBalancePaise + periodDrPaise - periodCrPaise;

  return {
    account,
    range,
    tab,
    openingBalancePaise,
    rows,
    pendingCount,
    verifiedCount,
    periodDrPaise,
    periodCrPaise,
    closingBalancePaise,
  };
}
