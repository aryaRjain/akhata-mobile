import type {
  AccountRecord,
  CashBankVoucher,
  EmployeeRecord,
  JvVoucher,
  ProductRecord,
  SalesPurchaseVoucher,
  UchlakVoucher,
  VoucherEntry,
} from './types';

/**
 * Fictional sample accounts for preview.
 * Includes Debtors, Creditors, Bank/Cash, and additional documented groups,
 * a long account name, and an account with zero entries.
 */
export const SAMPLE_ACCOUNTS: AccountRecord[] = [
  {
    id: 'acc-demo-traders',
    name: 'Demo Traders',
    nickName: 'Demo',
    syntheticNumber: '90001',
    phoneNumbers: ['9800011001'],
    gstNumber: '27AAACD1001A1Z5',
    group: 'Sundry Debtors',
    isFavorite: true,
    openingBalancePaise: 100_00, // 100 Dr
  },
  {
    id: 'acc-apex-wholesale',
    name: 'Apex Wholesale Co.',
    nickName: 'Apex',
    syntheticNumber: '90002',
    phoneNumbers: ['9800022002', '02240012002'],
    gstNumber: '27AABCA2002B1Z2',
    group: 'Sundry Creditors',
    isFavorite: true,
    openingBalancePaise: 0, // 0 Cr
  },
  {
    id: 'acc-cash-main',
    name: 'Cash Account',
    nickName: 'Cash',
    syntheticNumber: '90003',
    phoneNumbers: [],
    gstNumber: '',
    group: 'Bank & Cash A/c.',
    isFavorite: true,
    openingBalancePaise: 0,
  },
  {
    id: 'acc-bharat-long',
    name: 'Bharat Heritage Textiles & Exports Private Limited',
    nickName: 'Bharat Long',
    syntheticNumber: '90004',
    phoneNumbers: ['9800044004'],
    gstNumber: '24AAACB4004C1Z9',
    group: 'Sundry Debtors',
    isFavorite: false,
    openingBalancePaise: 0,
  },
  {
    id: 'acc-empty-horizon',
    name: 'Empty Horizon Enterprises',
    nickName: 'Empty',
    syntheticNumber: '90005',
    phoneNumbers: ['9800055005'],
    gstNumber: '',
    group: 'Sundry Debtors',
    isFavorite: false,
    openingBalancePaise: 0,
  },
  {
    id: 'acc-city-bank',
    name: 'City Bank Current A/c',
    nickName: 'City Bank',
    syntheticNumber: '90006',
    phoneNumbers: ['02240060006'],
    gstNumber: '',
    group: 'Bank & Cash A/c.',
    isFavorite: false,
    openingBalancePaise: 50_000_00, // 50,000 Dr
  },
  {
    id: 'acc-kaveri-pack',
    name: 'Kaveri Packaging Supplies',
    nickName: 'Kaveri',
    syntheticNumber: '90007',
    phoneNumbers: ['9800077007'],
    gstNumber: '29AAACK7007D1Z1',
    group: 'Sundry Creditors',
    isFavorite: false,
    openingBalancePaise: -12_500_00, // 12,500 Cr
  },
  {
    id: 'acc-mehta-logistics',
    name: 'Mehta Logistics & Transport',
    nickName: 'Mehta',
    syntheticNumber: '90008',
    phoneNumbers: ['9800088008'],
    gstNumber: '27AAACM8008E1Z8',
    group: 'Sundry Creditors',
    isFavorite: true,
    openingBalancePaise: 0,
  },
  {
    id: 'acc-narmada-mart',
    name: 'Narmada Retail Mart',
    nickName: 'Narmada',
    syntheticNumber: '90009',
    phoneNumbers: ['9800099009'],
    gstNumber: '27AAACN9009F1Z4',
    group: 'Sundry Debtors',
    isFavorite: false,
    openingBalancePaise: 5_000_00, // 5,000 Dr
  },
  {
    id: 'acc-office-freight',
    name: 'Office Freight Expenses',
    nickName: 'Freight Exp',
    syntheticNumber: '90010',
    phoneNumbers: [],
    gstNumber: '',
    group: 'Expenses',
    isFavorite: false,
    openingBalancePaise: 0,
  },
  {
    id: 'acc-sales-revenue',
    name: 'Wholesale Sales Revenue',
    nickName: 'Sales Rev',
    syntheticNumber: '90011',
    phoneNumbers: [],
    gstNumber: '',
    group: 'Revenue',
    isFavorite: false,
    openingBalancePaise: 0,
  },
  {
    id: 'acc-surya-jobwork',
    name: 'Surya Finishing Job Works',
    nickName: 'Surya JW',
    syntheticNumber: '90012',
    phoneNumbers: ['9800012012'],
    gstNumber: '27AAACS2012G1Z3',
    group: 'Job Workers',
    isFavorite: false,
    openingBalancePaise: -2_000_00, // 2,000 Cr
  },
];

export const SAMPLE_EMPLOYEES: EmployeeRecord[] = [
  {
    id: 'emp-arjun',
    name: 'Arjun Deshmukh',
    mobileNumber: '9811100101',
    isAdmin: true,
    isActive: true,
    allowUpdate: true,
    noOfDays: 999,
    rights: ['A', 'B', 'C', 'D', 'E'],
  },
  {
    id: 'emp-bhavna',
    name: 'Bhavna Shah',
    mobileNumber: '9811100102',
    isAdmin: false,
    isActive: true,
    allowUpdate: false,
    noOfDays: 30,
    rights: ['A', 'B'],
  },
  {
    id: 'emp-chirag',
    name: 'Chirag Verma',
    mobileNumber: '9811100103',
    isAdmin: false,
    isActive: true,
    allowUpdate: true,
    noOfDays: 90,
    rights: ['B', 'C', 'D'],
  },
  {
    id: 'emp-latika',
    name: 'Latika Nair',
    mobileNumber: '9811100104',
    isAdmin: false,
    isActive: false,
    allowUpdate: false,
    noOfDays: 7,
    rights: ['A'],
  },
];

export const SAMPLE_PRODUCTS: ProductRecord[] = [
  {
    id: 'prod-10-kraft',
    description: '10 Ply Kraft Box Sheet',
    printName: '10P Kraft Sheet',
    shortCode: '101',
    minimumRatePaise: 45_00,
    uom: 'CTN',
    openingBalance: '120',
    isFavorite: true,
    customerIds: ['acc-demo-traders', 'acc-bharat-long'],
  },
  {
    id: 'prod-50-drum',
    description: '50L Industrial HDPE Drum',
    printName: '50L HDPE Drum',
    shortCode: '205',
    minimumRatePaise: 620_00,
    uom: 'DRM',
    openingBalance: '18',
    isFavorite: true,
    customerIds: ['acc-demo-traders'],
  },
  {
    id: 'prod-amber-twine',
    description: 'Amber Cotton Binding Twine',
    printName: 'Cotton Twine',
    shortCode: '310',
    minimumRatePaise: 85_50,
    uom: 'DOZ',
    openingBalance: '45',
    isFavorite: false,
    customerIds: ['acc-demo-traders', 'acc-narmada-mart'],
  },
  {
    id: 'prod-canvas-roll',
    description: 'Bleached Canvas Packing Roll',
    printName: 'Canvas Roll',
    shortCode: '412',
    minimumRatePaise: 125_00,
    uom: 'FTS',
    openingBalance: '240',
    isFavorite: true,
    customerIds: ['acc-bharat-long'],
  },
  {
    id: 'prod-corrugated-box',
    description: 'Heavy Duty Shipping Carton',
    printName: 'HD Shipping Carton',
    shortCode: '508',
    minimumRatePaise: 72_25,
    uom: 'CTN',
    openingBalance: '310',
    isFavorite: false,
    customerIds: ['acc-demo-traders'],
  },
  {
    id: 'prod-silver-foil',
    description: 'Laminated High-Density Moisture Barrier Protective Film Roll (48-Inch)',
    printName: 'Barrier Roll',
    shortCode: '615',
    minimumRatePaise: 190_00,
    uom: 'GMS',
    openingBalance: '500',
    isFavorite: false,
    customerIds: [],
  },
  {
    id: 'prod-stitch-button',
    description: 'Matte Utility Fastener Pack',
    printName: 'Utility Fastener',
    shortCode: '720',
    minimumRatePaise: 36_00,
    uom: 'GGR',
    openingBalance: '12',
    isFavorite: true,
    customerIds: ['acc-narmada-mart'],
  },
  {
    id: 'prod-zip-pouch',
    description: 'Resealable Poly Pouch Medium',
    printName: 'Poly Pouch M',
    shortCode: '804',
    minimumRatePaise: 14_75,
    uom: 'DOZ',
    openingBalance: '95',
    isFavorite: false,
    customerIds: [],
  },
];

/**
 * Fictional sample voucher entries within FY 2026-27 (and one 31/03/2026 boundary entry).
 */
export const SAMPLE_VOUCHERS: VoucherEntry[] = [
  // Demo Traders (Pending): 100 Dr opening + 75 Dr sale + 40 Cr receipt -> 135 Dr closing
  {
    id: 'v-demo-1',
    accountId: 'acc-demo-traders',
    date: '2026-05-10',
    counterpartyName: 'Sales Counter',
    voucherLabel: 'Sales - 101',
    amountPaise: 75_00,
    side: 'Dr',
    status: 'Pending',
  },
  {
    id: 'v-demo-2',
    accountId: 'acc-demo-traders',
    date: '2026-06-15',
    counterpartyName: 'Cash Account',
    voucherLabel: 'Receipt - 204',
    amountPaise: 40_00,
    side: 'Cr',
    status: 'Pending',
  },

  // Apex Wholesale Co. (Verified): 0 opening (0 Cr) + 25 Cr movement -> 25 Cr closing
  {
    id: 'v-apex-1',
    accountId: 'acc-apex-wholesale',
    date: '2026-07-12',
    counterpartyName: 'Purchase Store',
    voucherLabel: 'Purchase - 305',
    amountPaise: 25_00,
    side: 'Cr',
    status: 'Verified',
  },

  // Bharat Heritage Textiles & Exports Private Limited: tests long name + 1,23,456.78
  {
    id: 'v-bharat-1',
    accountId: 'acc-bharat-long',
    date: '2026-08-05',
    counterpartyName: 'Sales Counter',
    voucherLabel: 'Sales - 118',
    amountPaise: 123_456_78, // 1,23,456.78
    side: 'Dr',
    status: 'Pending',
  },
  {
    id: 'v-bharat-2',
    accountId: 'acc-bharat-long',
    date: '2026-10-20',
    counterpartyName: 'City Bank Current A/c',
    voucherLabel: 'Receipt - 219',
    amountPaise: 23_456_78, // 23,456.78
    side: 'Cr',
    status: 'Pending',
  },

  // Cash Account (Pending rows)
  {
    id: 'v-cash-1',
    accountId: 'acc-cash-main',
    date: '2026-05-03',
    counterpartyName: 'Demo Traders',
    voucherLabel: 'Receipt - 1',
    amountPaise: 20_000_00,
    side: 'Dr',
    status: 'Pending',
  },
  {
    id: 'v-cash-2',
    accountId: 'acc-cash-main',
    date: '2026-05-16',
    counterpartyName: 'Narmada Retail Mart',
    voucherLabel: 'Receipt - 2',
    amountPaise: 23_700_00,
    side: 'Dr',
    status: 'Pending',
  },
  {
    id: 'v-cash-3',
    accountId: 'acc-cash-main',
    date: '2026-06-21',
    counterpartyName: 'Mehta Logistics & Transport',
    voucherLabel: 'Payment - 4',
    amountPaise: 8_550_00,
    side: 'Cr',
    status: 'Pending',
  },

  // City Bank Current A/c
  {
    id: 'v-bank-1',
    accountId: 'acc-city-bank',
    date: '2026-09-14',
    counterpartyName: 'Kaveri Packaging Supplies',
    voucherLabel: 'Payment - 12',
    amountPaise: 15_000_00,
    side: 'Cr',
    status: 'Verified',
  },

  // Kaveri Packaging Supplies
  {
    id: 'v-kaveri-1',
    accountId: 'acc-kaveri-pack',
    date: '2026-09-14',
    counterpartyName: 'City Bank Current A/c',
    voucherLabel: 'Payment - 12',
    amountPaise: 15_000_00,
    side: 'Dr',
    status: 'Verified',
  },

  // Mehta Logistics & Transport
  {
    id: 'v-mehta-1',
    accountId: 'acc-mehta-logistics',
    date: '2026-06-21',
    counterpartyName: 'Cash Account',
    voucherLabel: 'Payment - 4',
    amountPaise: 8_550_00,
    side: 'Dr',
    status: 'Pending',
  },

  // Narmada Retail Mart: tests 31 March vs 1 April boundary + Pending/Verified tab isolation
  {
    id: 'v-narmada-mar31',
    accountId: 'acc-narmada-mart',
    date: '2026-03-31',
    counterpartyName: 'Sales Counter',
    voucherLabel: 'Sales - 098',
    amountPaise: 1_000_00,
    side: 'Dr',
    status: 'Pending',
  },
  {
    id: 'v-narmada-apr01',
    accountId: 'acc-narmada-mart',
    date: '2026-04-01',
    counterpartyName: 'Sales Counter',
    voucherLabel: 'Sales - 099',
    amountPaise: 2_500_00,
    side: 'Dr',
    status: 'Pending',
  },
  {
    id: 'v-narmada-ver1',
    accountId: 'acc-narmada-mart',
    date: '2026-11-15',
    counterpartyName: 'Cash Account',
    voucherLabel: 'Receipt - 230',
    amountPaise: 1_500_00,
    side: 'Cr',
    status: 'Verified',
  },
];

/**
 * Separate session-only Sales and Purchase demonstration vouchers.
 * Strictly isolated from Phase 3A ledger statement fixtures (`SAMPLE_VOUCHERS`).
 */
export const SAMPLE_TRANSACTION_VOUCHERS: SalesPurchaseVoucher[] = [
  // Sales Non Verified (multi-line, Dec 2026)
  {
    id: 'tx-sale-101',
    kind: 'Sales',
    docNumber: 101,
    date: '2026-12-10',
    partyId: 'acc-demo-traders',
    partyName: 'Demo Traders',
    clientDocNo: '',
    clientDocDate: null,
    status: 'Non Verified',
    lines: [
      {
        id: 'line-s101-1',
        productId: 'prod-10-kraft',
        productName: '10 Ply Kraft Box Sheet',
        shortCode: '101',
        uom: 'CTN',
        boxScaled: 200, // 2
        qtyScaled: 3000, // 3.0
        ratePaise: 1250, // 12.50
        unitsScaled: 6000, // 6.00
        amountPaise: 7500, // 75.00
      },
      {
        id: 'line-s101-2',
        productId: 'prod-silver-foil',
        productName: 'Laminated High-Density Moisture Barrier Protective Film Roll (48-Inch)',
        shortCode: '615',
        uom: 'GMS',
        boxScaled: 100, // 1
        qtyScaled: 2000, // 2.0
        ratePaise: 19000, // 190.00
        unitsScaled: 2000, // 2.00
        amountPaise: 38000, // 380.00
      },
    ],
    narration: 'Packed carton dispatch to warehouse',
    totalUnitsScaled: 8000,
    totalAmountPaise: 45500,
  },
  // Sales Verified (Nov 2026, demonstrates 3 x 1.25 x 19.99 = 74.96)
  {
    id: 'tx-sale-102',
    kind: 'Sales',
    docNumber: 102,
    date: '2026-11-22',
    partyId: 'acc-narmada-mart',
    partyName: 'Narmada Retail Mart',
    clientDocNo: '',
    clientDocDate: null,
    status: 'Verified',
    lines: [
      {
        id: 'line-s102-1',
        productId: 'prod-amber-twine',
        productName: 'Amber Cotton Binding Twine',
        shortCode: '310',
        uom: 'DOZ',
        boxScaled: 300, // 3
        qtyScaled: 1250, // 1.25
        ratePaise: 1999, // 19.99
        unitsScaled: 3750, // 3.75
        amountPaise: 7496, // 74.96
      },
    ],
    narration: 'Verified sample sale',
    totalUnitsScaled: 3750,
    totalAmountPaise: 7496,
  },
  // Purchase Non Verified (Dec 2026)
  {
    id: 'tx-purch-201',
    kind: 'Purchase',
    docNumber: 201,
    date: '2026-12-12',
    partyId: 'acc-apex-wholesale',
    partyName: 'Apex Wholesale Co.',
    clientDocNo: 'SUP-408',
    clientDocDate: '2026-12-11',
    status: 'Non Verified',
    lines: [
      {
        id: 'line-p201-1',
        productId: 'prod-50-drum',
        productName: '50L Industrial HDPE Drum',
        shortCode: '205',
        uom: 'DRM',
        boxScaled: 100, // 1
        qtyScaled: 4000, // 4.0
        ratePaise: 62000, // 620.00
        unitsScaled: 4000, // 4.00
        amountPaise: 248000, // 2,480.00
      },
    ],
    narration: 'Inbound drum lot against SUP-408',
    totalUnitsScaled: 4000,
    totalAmountPaise: 248000,
  },
  // Purchase Verified (Nov 2026, multi-line with long product name)
  {
    id: 'tx-purch-202',
    kind: 'Purchase',
    docNumber: 202,
    date: '2026-11-18',
    partyId: 'acc-kaveri-pack',
    partyName: 'Kaveri Packaging Supplies',
    clientDocNo: 'KPS-91',
    clientDocDate: '2026-11-17',
    status: 'Verified',
    lines: [
      {
        id: 'line-p202-1',
        productId: 'prod-corrugated-box',
        productName: 'Heavy Duty Shipping Carton',
        shortCode: '508',
        uom: 'CTN',
        boxScaled: 200, // 2
        qtyScaled: 3000, // 3.0
        ratePaise: 1250, // 12.50
        unitsScaled: 6000, // 6.00
        amountPaise: 7500, // 75.00
      },
      {
        id: 'line-p202-2',
        productId: 'prod-silver-foil',
        productName: 'Laminated High-Density Moisture Barrier Protective Film Roll (48-Inch)',
        shortCode: '615',
        uom: 'GMS',
        boxScaled: 300, // 3
        qtyScaled: 1250, // 1.25
        ratePaise: 1999, // 19.99
        unitsScaled: 3750, // 3.75
        amountPaise: 7496, // 74.96
      },
    ],
    narration: 'Verified supplier bill',
    totalUnitsScaled: 9750,
    totalAmountPaise: 14996,
  },
];

export const SAMPLE_CASH_BANK_VOUCHERS: CashBankVoucher[] = [
  // Receipt Non Verified (Dec 2026): ₹100.25 + ₹49.75 = ₹150.00
  {
    id: 'cb-rec-301',
    kind: 'Receipt',
    docNumber: 301,
    date: '2026-12-11',
    bankCashAccountId: 'acc-cash-main',
    bankCashAccountName: 'Cash Account',
    status: 'Non Verified',
    lines: [
      {
        id: 'cb-r301-1',
        accountId: 'acc-demo-traders',
        accountName: 'Demo Traders',
        amountPaise: 100_25,
      },
      {
        id: 'cb-r301-2',
        accountId: 'acc-narmada-mart',
        accountName: 'Narmada Retail Mart',
        amountPaise: 49_75,
      },
    ],
    narration: 'Counter cash collections',
    totalAmountPaise: 150_00,
  },
  // Receipt Verified (Nov 2026)
  {
    id: 'cb-rec-302',
    kind: 'Receipt',
    docNumber: 302,
    date: '2026-11-20',
    bankCashAccountId: 'acc-city-bank',
    bankCashAccountName: 'City Bank Current A/c',
    status: 'Verified',
    lines: [
      {
        id: 'cb-r302-1',
        accountId: 'acc-bharat-long',
        accountName: 'Bharat Heritage Textiles & Exports Private Limited',
        amountPaise: 25_000_00,
      },
    ],
    narration: 'NEFT receipt confirmed',
    totalAmountPaise: 25_000_00,
  },
  // Payment Non Verified (Dec 2026)
  {
    id: 'cb-pay-401',
    kind: 'Payment',
    docNumber: 401,
    date: '2026-12-13',
    bankCashAccountId: 'acc-city-bank',
    bankCashAccountName: 'City Bank Current A/c',
    status: 'Non Verified',
    lines: [
      {
        id: 'cb-p401-1',
        accountId: 'acc-apex-wholesale',
        accountName: 'Apex Wholesale Co.',
        amountPaise: 12_500_00,
      },
    ],
    narration: 'Supplier part payment',
    totalAmountPaise: 12_500_00,
  },
  // Payment Verified (Nov 2026)
  {
    id: 'cb-pay-402',
    kind: 'Payment',
    docNumber: 402,
    date: '2026-11-24',
    bankCashAccountId: 'acc-cash-main',
    bankCashAccountName: 'Cash Account',
    status: 'Verified',
    lines: [
      {
        id: 'cb-p402-1',
        accountId: 'acc-mehta-logistics',
        accountName: 'Mehta Logistics & Transport',
        amountPaise: 3_200_00,
      },
    ],
    narration: 'Freight settlement',
    totalAmountPaise: 3_200_00,
  },
];

export const SAMPLE_JV_VOUCHERS: JvVoucher[] = [
  {
    id: 'jv-501',
    docNumber: 501,
    date: '2026-12-14',
    directTransfer: false,
    status: 'Non Verified',
    lines: [
      {
        id: 'jv-501-1',
        accountId: 'acc-office-freight',
        accountName: 'Office Freight Expenses',
        side: 'Debit',
        amountPaise: 100_00,
      },
      {
        id: 'jv-501-2',
        accountId: 'acc-surya-jobwork',
        accountName: 'Surya Finishing Job Works',
        side: 'Credit',
        amountPaise: 100_00,
      },
    ],
    narration: 'Sample balanced JV entry',
    totalDebitPaise: 100_00,
    totalCreditPaise: 100_00,
  },
  {
    id: 'jv-502',
    docNumber: 502,
    date: '2026-11-28',
    directTransfer: true,
    status: 'Verified',
    lines: [
      {
        id: 'jv-502-1',
        accountId: 'acc-demo-traders',
        accountName: 'Demo Traders',
        side: 'Debit',
        amountPaise: 500_00,
      },
      {
        id: 'jv-502-2',
        accountId: 'acc-sales-revenue',
        accountName: 'Wholesale Sales Revenue',
        side: 'Credit',
        amountPaise: 500_00,
      },
    ],
    narration: 'Verified adjustment',
    totalDebitPaise: 500_00,
    totalCreditPaise: 500_00,
  },
];

export const SAMPLE_UCHLAK_VOUCHERS: UchlakVoucher[] = [
  {
    id: 'uch-601',
    docNumber: 601,
    date: '2026-12-15',
    bankCashAccountId: 'acc-cash-main',
    bankCashAccountName: 'Cash Account',
    jamaLines: [
      {
        id: 'uch-j-1',
        accountId: 'acc-demo-traders',
        accountName: 'Demo Traders',
        amountPaise: 250_00,
      },
    ],
    udharLines: [
      {
        id: 'uch-u-1',
        accountId: 'acc-mehta-logistics',
        accountName: 'Mehta Logistics & Transport',
        amountPaise: 120_00,
      },
    ],
    narration: 'Counter temporary entries',
    jamaTotalPaise: 250_00,
    udharTotalPaise: 120_00,
  },
];

export function cloneSampleData(): {
  accounts: AccountRecord[];
  vouchers: VoucherEntry[];
  employees: EmployeeRecord[];
  products: ProductRecord[];
  txVouchers: SalesPurchaseVoucher[];
  cashBankVouchers: CashBankVoucher[];
  jvVouchers: JvVoucher[];
  uchlakVouchers: UchlakVoucher[];
} {
  return {
    accounts: SAMPLE_ACCOUNTS.map((a) => ({
      ...a,
      phoneNumbers: [...a.phoneNumbers],
    })),
    vouchers: SAMPLE_VOUCHERS.map((v) => ({ ...v })),
    employees: SAMPLE_EMPLOYEES.map((e) => ({
      ...e,
      rights: [...e.rights],
    })),
    products: SAMPLE_PRODUCTS.map((p) => ({
      ...p,
      customerIds: [...p.customerIds],
    })),
    txVouchers: SAMPLE_TRANSACTION_VOUCHERS.map((tv) => ({
      ...tv,
      lines: tv.lines.map((line) => ({ ...line })),
    })),
    cashBankVouchers: SAMPLE_CASH_BANK_VOUCHERS.map((cb) => ({
      ...cb,
      lines: cb.lines.map((line) => ({ ...line })),
    })),
    jvVouchers: SAMPLE_JV_VOUCHERS.map((jv) => ({
      ...jv,
      lines: jv.lines.map((line) => ({ ...line })),
    })),
    uchlakVouchers: SAMPLE_UCHLAK_VOUCHERS.map((u) => ({
      ...u,
      jamaLines: u.jamaLines.map((line) => ({ ...line })),
      udharLines: u.udharLines.map((line) => ({ ...line })),
    })),
  };
}
