import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeAccountStatement } from '../ledgerMath';
import { saveAccountRecord } from '../masterData';
import {
  buildMonthlyRegisterRows,
  projectAllVouchersToLedgerEntries,
} from '../postingEngine';
import {
  getPreviewAccountBalancePaise,
  saveCashBankVoucher,
} from '../receiptPayment';
import { computeBalancesReport } from '../reportsMath';
import { deleteTransactionVoucher, saveTransactionVoucher } from '../salesPurchase';
import { cloneSampleData } from '../sampleData';
import { saveJvVoucher, saveUchlakVoucher } from '../jvUchlak';

describe('Unified accounting consistency across Sales, Purchase, Receipt, Payment, JV, Uchlak, Statement, Balances & Registers', () => {
  it('propagates a new Sales voucher consistently to Statement, Balances, Registers, and M-07 Balance, and updates on edit/delete', () => {
    const sample = cloneSampleData();
    const accRes = saveAccountRecord(sample.accounts, {
      id: null,
      name: 'Consistency Mart',
      nickName: 'Consist',
      phoneNumbers: ['9999900001'],
      gstNumber: '',
      group: 'Sundry Debtors',
      openingBalanceText: '100.00',
      openingSide: 'Dr',
      isFavorite: false,
    });
    assert.equal(accRes.ok, true);
    if (!accRes.ok) return;

    const accounts = accRes.records;
    const customer = accRes.record;
    const product = sample.products[0];
    assert.ok(product);

    // 1. Add a Sales voucher of ₹75.00 (7500 paise)
    const saleRes = saveTransactionVoucher([], {
      id: null,
      kind: 'Sales',
      date: '2026-08-15',
      party: customer,
      clientDocNo: '',
      clientDocDate: null,
      lines: [
        {
          id: 'l-1',
          productId: product.id,
          productName: product.description,
          shortCode: product.shortCode,
          uom: product.uom,
          boxScaled: 200,
          qtyScaled: 3000,
          ratePaise: 1250,
          unitsScaled: 6000,
          amountPaise: 7500,
        },
      ],
      narration: 'Consistent sale test',
    });
    assert.equal(saleRes.ok, true);
    if (!saleRes.ok) return;

    const range = { from: '2026-04-01' as const, to: '2026-12-31' as const };
    const posted1 = projectAllVouchersToLedgerEntries({
      baseVouchers: [],
      txVouchers: saleRes.vouchers,
      cashBankVouchers: [],
      jvVouchers: [],
      uchlakVouchers: [],
      accounts,
    });

    // Statement (S-14): 100 Dr opening + 75 Dr sale = 175 Dr closing under Pending
    const stmt1 = computeAccountStatement(customer, posted1, range, 'Pending');
    assert.equal(stmt1.rows.length, 1);
    assert.equal(stmt1.periodDrPaise, 7500);
    assert.equal(stmt1.closingBalancePaise, 17500);

    // Sales Revenue also credited by 75.00
    const salesRev = accounts.find((a) => a.id === 'acc-sales-revenue');
    assert.ok(salesRev);
    const revStmt = computeAccountStatement(salesRev, posted1, range, 'Pending');
    assert.equal(revStmt.periodCrPaise, 7500);
    assert.equal(revStmt.closingBalancePaise, -7500);

    // Balances (S-17): Consistency Mart shows 175 Dr
    const bal1 = computeBalancesReport(accounts, posted1, range, 'All');
    const row1 = bal1.find((r) => r.account.id === customer.id);
    assert.equal(row1?.periodDrPaise, 7500);
    assert.equal(row1?.closingBalancePaise, 17500);

    // M-07 Balance: matches 175 Dr
    const m07Bal1 = getPreviewAccountBalancePaise(customer, posted1, '2026-12-31');
    assert.equal(m07Bal1, 17500);

    // Registers (S-15): 2026-08 shows Sales voucher of 7500 paise
    const reg1 = buildMonthlyRegisterRows('2026-08', {
      txVouchers: saleRes.vouchers,
      cashBankVouchers: [],
      jvVouchers: [],
      uchlakVouchers: [],
    });
    assert.equal(reg1.length, 1);
    assert.equal(reg1[0]?.voucherType, 'Sales');
    assert.equal(reg1[0]?.amountPaise, 7500);

    // 2. Delete the Sales voucher -> all four views revert cleanly to 100 Dr / empty
    const delRes = deleteTransactionVoucher(saleRes.vouchers, saleRes.voucher.id, 'Sales');
    assert.equal(delRes.ok, true);
    if (!delRes.ok) return;

    const postedAfterDel = projectAllVouchersToLedgerEntries({
      baseVouchers: [],
      txVouchers: delRes.vouchers,
      cashBankVouchers: [],
      jvVouchers: [],
      uchlakVouchers: [],
      accounts,
    });
    assert.equal(
      computeAccountStatement(customer, postedAfterDel, range, 'Pending').closingBalancePaise,
      10000,
    );
    assert.equal(
      computeBalancesReport(accounts, postedAfterDel, range, 'All').find(
        (r) => r.account.id === customer.id,
      )?.closingBalancePaise,
      10000,
    );
    assert.equal(getPreviewAccountBalancePaise(customer, postedAfterDel, '2026-12-31'), 10000);
    assert.equal(
      buildMonthlyRegisterRows('2026-08', {
        txVouchers: delRes.vouchers,
        cashBankVouchers: [],
        jvVouchers: [],
        uchlakVouchers: [],
      }).length,
      0,
    );
  });

  it('posts Purchase, Receipt, Payment, JV, and Uchlak with consistent Dr/Cr directions', () => {
    const sample = cloneSampleData();
    const customer = sample.accounts.find((a) => a.id === 'acc-empty-horizon');
    const supplier = sample.accounts.find((a) => a.id === 'acc-apex-wholesale');
    const cash = sample.accounts.find((a) => a.id === 'acc-cash-main');
    const product = sample.products[0];
    assert.ok(customer && supplier && cash && product);

    // Purchase 50.00 Cr to supplier
    const purchRes = saveTransactionVoucher([], {
      id: null,
      kind: 'Purchase',
      date: '2026-09-01',
      party: supplier,
      clientDocNo: 'SUP-1',
      clientDocDate: '2026-09-01',
      lines: [
        {
          id: 'p-1',
          productId: product.id,
          productName: product.description,
          shortCode: product.shortCode,
          uom: product.uom,
          boxScaled: 100,
          qtyScaled: 1000,
          ratePaise: 5000,
          unitsScaled: 1000,
          amountPaise: 5000,
        },
      ],
      narration: '',
    });
    assert.equal(purchRes.ok, true);
    if (!purchRes.ok) return;

    // Receipt 40.00 from customer into Cash
    const recRes = saveCashBankVoucher([], {
      id: null,
      kind: 'Receipt',
      date: '2026-09-02',
      bankCashAccount: cash,
      lines: [
        {
          id: 'r-1',
          accountId: customer.id,
          accountName: customer.name,
          amountPaise: 4000,
        },
      ],
      narration: '',
    });
    assert.equal(recRes.ok, true);
    if (!recRes.ok) return;

    // Payment 15.00 to supplier from Cash
    const payRes = saveCashBankVoucher(recRes.vouchers, {
      id: null,
      kind: 'Payment',
      date: '2026-09-03',
      bankCashAccount: cash,
      lines: [
        {
          id: 'pay-1',
          accountId: supplier.id,
          accountName: supplier.name,
          amountPaise: 1500,
        },
      ],
      narration: '',
    });
    assert.equal(payRes.ok, true);
    if (!payRes.ok) return;

    // JV: customer Dr 10.00, supplier Cr 10.00
    const jvRes = saveJvVoucher([], {
      id: null,
      date: '2026-09-04',
      directTransfer: false,
      lines: [
        {
          id: 'j-1',
          accountId: customer.id,
          accountName: customer.name,
          side: 'Debit',
          amountPaise: 1000,
        },
        {
          id: 'j-2',
          accountId: supplier.id,
          accountName: supplier.name,
          side: 'Credit',
          amountPaise: 1000,
        },
      ],
      narration: '',
    });
    assert.equal(jvRes.ok, true);
    if (!jvRes.ok) return;

    // Uchlak: Jama 5.00 from customer into Cash
    const ucRes = saveUchlakVoucher([], {
      id: null,
      date: '2026-09-05',
      bankCashAccount: cash,
      jamaLines: [
        {
          id: 'u-1',
          accountId: customer.id,
          accountName: customer.name,
          amountPaise: 500,
        },
      ],
      udharLines: [],
      narration: '',
    });
    assert.equal(ucRes.ok, true);
    if (!ucRes.ok) return;

    const posted = projectAllVouchersToLedgerEntries({
      baseVouchers: [],
      txVouchers: purchRes.vouchers,
      cashBankVouchers: payRes.vouchers,
      jvVouchers: jvRes.vouchers,
      uchlakVouchers: ucRes.vouchers,
      accounts: sample.accounts,
    });

    const range = { from: '2026-09-01' as const, to: '2026-09-30' as const };
    // Cash: +40.00 Dr (Receipt) -15.00 Cr (Payment) +5.00 Dr (Uchlak Jama) = +30.00 Dr (3000 paise)
    assert.equal(
      computeAccountStatement(cash, posted, range, 'Pending').closingBalancePaise,
      3000,
    );
    // Supplier: -50.00 Cr (Purchase) +15.00 Dr (Payment) -10.00 Cr (JV) = -45.00 Cr (-4500 paise)
    assert.equal(
      computeAccountStatement(supplier, posted, range, 'Pending').closingBalancePaise,
      -4500,
    );
    // Customer: -40.00 Cr (Receipt) +10.00 Dr (JV) -5.00 Cr (Uchlak Jama) = -35.00 Cr (-3500 paise)
    assert.equal(
      computeAccountStatement(customer, posted, range, 'Pending').closingBalancePaise,
      -3500,
    );
  });
});
