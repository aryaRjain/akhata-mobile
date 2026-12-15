import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeAccountStatement, filterAccounts, formatSignedBalance } from '../ledgerMath';
import {
  deleteAccountRecord,
  deleteEmployeeRecord,
  deleteProductRecord,
  filterEmployees,
  filterProducts,
  formatPaiseForInput,
  getAvailableProductIndexChars,
  getProductIndexChar,
  isAccountLinkedToVouchers,
  parseNonNegativeAmountToPaise,
  resolveBackNavigationDecision,
  resolveListPickAction,
  saveAccountRecord,
  saveEmployeeRecord,
  saveProductRecord,
} from '../masterData';
import { cloneSampleData } from '../sampleData';
import { ACCOUNT_GROUPS } from '../types';

describe('Employee master CRUD & privacy rules (S-04 / M-03)', () => {
  const { employees } = cloneSampleData();

  it('creates and edits employees without storing passwords and blocks duplicates', () => {
    const created = saveEmployeeRecord(employees, {
      id: null,
      name: '  Kavita   Rao ',
      mobileNumber: '9822001122',
      isAdmin: false,
      isActive: true,
      allowUpdate: false,
      noOfDaysText: '999',
      rights: ['A', 'C'],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    assert.equal(created.record.name, 'Kavita Rao');
    assert.equal(created.record.noOfDays, 999);
    assert.equal('password' in created.record, false);

    // Duplicate name check is case- and whitespace-insensitive
    const duplicate = saveEmployeeRecord(created.records, {
      id: null,
      name: 'kavita rao',
      mobileNumber: '',
      isAdmin: false,
      isActive: true,
      allowUpdate: false,
      noOfDaysText: '999',
      rights: [],
    });
    assert.equal(duplicate.ok, false);

    // Updating the same ID preserves identity and updates fields
    const updated = saveEmployeeRecord(created.records, {
      id: created.record.id,
      name: 'Kavita Rao',
      mobileNumber: '9822001122',
      isAdmin: true,
      isActive: true,
      allowUpdate: true,
      noOfDaysText: '45',
      rights: ['A', 'B', 'C'],
    });
    assert.equal(updated.ok, true);
    if (!updated.ok) return;
    assert.equal(updated.records.length, created.records.length);
    assert.equal(updated.record.noOfDays, 45);
    assert.equal(updated.record.isAdmin, true);

    // Filter by name or mobile number
    assert.equal(filterEmployees(updated.records, '9822001122').length, 1);

    // Delete removes the record
    const deleted = deleteEmployeeRecord(updated.records, created.record.id);
    assert.equal(deleted.ok, true);
    if (!deleted.ok) return;
    assert.equal(deleted.records.length, employees.length);
  });

  it('rejects invalid employee inputs', () => {
    const emptyName = saveEmployeeRecord(employees, {
      id: null,
      name: '   ',
      mobileNumber: '',
      isAdmin: false,
      isActive: true,
      allowUpdate: false,
      noOfDaysText: '999',
      rights: [],
    });
    assert.equal(emptyName.ok, false);

    const badDays = saveEmployeeRecord(employees, {
      id: null,
      name: 'Rohan Kulkarni',
      mobileNumber: '98111',
      isAdmin: false,
      isActive: true,
      allowUpdate: false,
      noOfDaysText: '999',
      rights: [],
    });
    assert.equal(badDays.ok, false);
  });
});

describe('Products master CRUD & M-02 filtering (S-05 / M-02 / M-03)', () => {
  const { products } = cloneSampleData();

  it('parses integer paise without floating-point drift and validates product saves', () => {
    assert.equal(parseNonNegativeAmountToPaise('19.99'), 1999);
    assert.equal(parseNonNegativeAmountToPaise('0.0'), 0);
    assert.equal(formatPaiseForInput(12550), '125.50');

    const saved = saveProductRecord(products, {
      id: null,
      description: '35mm Brass Fastener',
      printName: 'Brass Fastener',
      shortCode: '901',
      minimumRateText: '124.75',
      uom: 'DOZ',
      openingBalance: '40',
      isFavorite: true,
      customerIds: [],
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    assert.equal(saved.record.minimumRatePaise, 12475);
    assert.equal(saved.record.uom, 'DOZ');

    // Duplicate description blocked
    const dup = saveProductRecord(saved.records, {
      id: null,
      description: '  35mm   brass fastener ',
      printName: '',
      shortCode: '902',
      minimumRateText: '0.0',
      uom: 'CTN',
      openingBalance: '0',
      isFavorite: false,
      customerIds: [],
    });
    assert.equal(dup.ok, false);

    // Delete succeeds
    const deleted = deleteProductRecord(saved.records, saved.record.id);
    assert.equal(deleted.ok, true);
    if (!deleted.ok) return;
    assert.equal(deleted.records.length, products.length);
  });

  it('filters M-02 All Products vs Customer Products, short code, favorites, and 0-9 / A-Z rail', () => {
    const allItems = filterProducts(products, {
      tab: 'All',
      customerId: null,
      query: '',
      favoritesOnly: false,
      indexFilter: null,
    });
    assert.equal(allItems.length, products.length);

    const demoCustomerItems = filterProducts(products, {
      tab: 'Customer',
      customerId: 'acc-demo-traders',
      query: '',
      favoritesOnly: false,
      indexFilter: null,
    });
    assert.ok(demoCustomerItems.length > 0 && demoCustomerItems.length < products.length);
    assert.ok(demoCustomerItems.every((p) => p.customerIds.includes('acc-demo-traders')));

    // Short code search
    const byCode = filterProducts(products, {
      tab: 'All',
      customerId: null,
      query: '205',
      favoritesOnly: false,
      indexFilter: null,
    });
    assert.equal(byCode.length, 1);
    assert.equal(byCode[0].shortCode, '205');

    // Favorites filter
    const favs = filterProducts(products, {
      tab: 'All',
      customerId: null,
      query: '',
      favoritesOnly: true,
      indexFilter: null,
    });
    assert.ok(favs.length > 0 && favs.every((p) => p.isFavorite));

    // 0-9 & A-Z index navigation
    assert.equal(getProductIndexChar('10 Ply Kraft Box Sheet'), '0-9');
    const availableIndices = getAvailableProductIndexChars(products);
    assert.equal(availableIndices[0], '0-9');
    const digitItems = filterProducts(products, {
      tab: 'All',
      customerId: null,
      query: '',
      favoritesOnly: false,
      indexFilter: '0-9',
    });
    assert.ok(digitItems.length >= 2);
    assert.ok(digitItems.every((p) => /^[0-9]/.test(p.description)));
  });
});

describe('Accounts master CRUD, 9 documented groups, & voucher deletion guard (S-06 / M-01)', () => {
  const { accounts, vouchers } = cloneSampleData();

  it('supports all 9 groups under All without forcing unrelated groups into Debtors/Creditors/Bank', () => {
    assert.equal(ACCOUNT_GROUPS.length, 9);
    const created = saveAccountRecord(accounts, {
      id: null,
      name: 'Vanguard Assets A/c',
      nickName: 'Vanguard',
      phoneNumbers: ['9899001122', '02224001122'],
      gstNumber: '27aaacv1234a1z9',
      group: 'Current Assets',
      openingBalanceText: '2500.50',
      openingSide: 'Cr',
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    assert.equal(created.record.group, 'Current Assets');
    assert.equal(created.record.gstNumber, '27AAACV1234A1Z9');
    assert.equal(created.record.openingBalancePaise, -250050);
    assert.deepEqual(created.record.phoneNumbers, ['9899001122', '02224001122']);

    const allFilter = filterAccounts(created.records, {
      query: 'Vanguard',
      groupChip: 'All',
      favoritesOnly: false,
      letterFilter: null,
    });
    assert.equal(allFilter.length, 1);

    // Must not appear inside Debtors, Creditors, or Bank/Cash chips
    for (const chip of ['Debtors', 'Creditors', 'Bank/Cash'] as const) {
      const chipMatches = filterAccounts(created.records, {
        query: 'Vanguard',
        groupChip: chip,
        favoritesOnly: false,
        letterFilter: null,
      });
      assert.equal(chipMatches.length, 0);
    }

    // Searchable by newly added phone number
    const byPhone = filterAccounts(created.records, {
      query: '9899001122',
      groupChip: 'All',
      favoritesOnly: false,
      letterFilter: null,
    });
    assert.equal(byPhone[0]?.id, created.record.id);

    // Produces valid empty statement with Cr opening balance
    const stmt = computeAccountStatement(
      created.record,
      vouchers,
      { from: '2026-04-01', to: '2026-12-15' },
      'Pending',
    );
    assert.deepEqual(formatSignedBalance(stmt.openingBalancePaise), {
      formatted: '2,500.50',
      side: 'Cr',
    });
    assert.equal(stmt.closingBalancePaise, -250050);
  });

  it('blocks duplicate accounts and prevents deleting accounts linked to sample vouchers', () => {
    const dup = saveAccountRecord(accounts, {
      id: null,
      name: 'demo   traders',
      nickName: '',
      phoneNumbers: [],
      gstNumber: '',
      group: 'Sundry Debtors',
      openingBalanceText: '0',
      openingSide: 'Dr',
    });
    assert.equal(dup.ok, false);

    assert.equal(isAccountLinkedToVouchers('acc-demo-traders', vouchers), true);
    const blockedDelete = deleteAccountRecord(accounts, vouchers, 'acc-demo-traders');
    assert.equal(blockedDelete.ok, false);

    assert.equal(isAccountLinkedToVouchers('acc-empty-horizon', vouchers), false);
    const allowedDelete = deleteAccountRecord(accounts, vouchers, 'acc-empty-horizon');
    assert.equal(allowedDelete.ok, true);
    if (!allowedDelete.ok) return;
    assert.equal(allowedDelete.records.length, accounts.length - 1);
  });
});

describe('Phase 3B follow-up regressions: draft preservation, Back navigation & New Ledger +', () => {
  const { accounts, employees, products, vouchers } = cloneSampleData();

  it('preserves dirty draft and baseline when re-selecting the active ID across all three forms', () => {
    const emp = employees.find((e) => e.name === 'Bhavna Shah');
    assert.ok(emp);
    // Re-selecting Bhavna Shah after toggling Right D must preserve the unsaved draft
    assert.equal(resolveListPickAction(emp.id, emp.id, true), 'keep-current-draft');
    assert.equal(resolveListPickAction(emp.id, 'emp-arjun', true), 'confirm-discard');
    assert.equal(resolveListPickAction(emp.id, 'emp-arjun', false), 'load-record');

    const prod = products.find((p) => p.description === '10 Ply Kraft Box Sheet');
    assert.ok(prod);
    // Re-selecting 10 Ply Kraft Box Sheet after toggling star off must preserve the draft
    assert.equal(resolveListPickAction(prod.id, prod.id, true), 'keep-current-draft');

    const acc = accounts.find((a) => a.name === 'Demo Traders');
    assert.ok(acc);
    // Re-selecting Demo Traders after adding a second phone number must preserve the draft
    assert.equal(resolveListPickAction(acc.id, acc.id, true), 'keep-current-draft');
  });

  it('prioritizes modal dismissal before discard prompt and allows clean exit on Save or clean Back', () => {
    assert.equal(
      resolveBackNavigationDecision({ hasOpenModal: true, isDirty: true }),
      'dismiss-modal',
    );
    assert.equal(
      resolveBackNavigationDecision({ hasOpenModal: false, isDirty: true }),
      'confirm-discard',
    );
    assert.equal(
      resolveBackNavigationDecision({ hasOpenModal: false, isDirty: false }),
      'allow-exit',
    );
  });

  it('keeps Demo Traders 135 Dr (Pending) and Apex Wholesale Co. 25 Cr (Verified) intact after New Ledger + save', () => {
    const saved = saveAccountRecord(accounts, {
      id: null,
      name: 'Prism Suppliers',
      nickName: 'Prism',
      phoneNumbers: ['9877001122'],
      gstNumber: '',
      group: 'Sundry Creditors',
      openingBalanceText: '0',
      openingSide: 'Dr',
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    assert.equal(saved.record.name, 'Prism Suppliers');

    const demo = saved.records.find((a) => a.id === 'acc-demo-traders');
    const apex = saved.records.find((a) => a.id === 'acc-apex-wholesale');
    assert.ok(demo && apex);

    const demoStmt = computeAccountStatement(
      demo,
      vouchers,
      { from: '2026-04-01', to: '2026-12-15' },
      'Pending',
    );
    assert.deepEqual(formatSignedBalance(demoStmt.closingBalancePaise), {
      formatted: '135',
      side: 'Dr',
    });

    const apexStmt = computeAccountStatement(
      apex,
      vouchers,
      { from: '2026-04-01', to: '2026-12-15' },
      'Verified',
    );
    assert.deepEqual(formatSignedBalance(apexStmt.closingBalancePaise), {
      formatted: '25',
      side: 'Cr',
    });
  });
});
