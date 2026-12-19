import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveBackNavigationDecision } from '../masterData';
import {
  DEFAULT_APP_SETTINGS,
  SETTINGS_CATALOG,
  areSettingsDraftsEqual,
  filterSettingsCatalog,
  settingsStateToDraft,
  validateAndBuildSettings,
  validateChangePasswordInputs,
  validateResetPasswordInputs,
} from '../settingsAndPassword';

describe('Reset Password (S-18): transient dummy validation', () => {
  it('rejects empty or mismatched inputs and passes on matching dummy passwords', () => {
    assert.equal(validateResetPasswordInputs('', 'demo1234').ok, false);
    assert.equal(validateResetPasswordInputs('demo1234', '').ok, false);
    assert.equal(validateResetPasswordInputs('demo1234', 'demo9999').ok, false);

    const matched = validateResetPasswordInputs('demo1234', 'demo1234');
    assert.equal(matched.ok, true);
    if (!matched.ok) return;
    assert.equal(matched.message, 'Password validation passed.');

    assert.equal(validateChangePasswordInputs('', 'demo1234', 'demo1234').ok, false);
    assert.equal(validateChangePasswordInputs('old1234', 'abc', 'abc').ok, false);
    assert.equal(validateChangePasswordInputs('old1234', 'demo1234', 'demo9999').ok, false);
    assert.equal(validateChangePasswordInputs('old1234', 'demo1234', 'demo1234').ok, true);
  });
});

describe('Settings (S-19): all 10 defaults, separate Expenses, filters & Save enablement', () => {
  it('defines all 10 documented settings plus Server URL / IP with exact observed labels and defaults', () => {
    assert.equal(SETTINGS_CATALOG.length, 11);
    assert.equal(filterSettingsCatalog('General', '').length, 2);
    assert.equal(filterSettingsCatalog('Purchase', '').length, 1);
    assert.equal(filterSettingsCatalog('Sales', '').length, 7);
    assert.equal(filterSettingsCatalog('Connection', '').length, 1);

    // Exact observed spellings preserved
    const titles = SETTINGS_CATALOG.map((s) => s.title);
    assert.ok(titles.includes('prm_printer'));
    assert.ok(titles.includes('Customer Produts only'));
    assert.ok(titles.includes('Repeate Rate'));

    // Separate Purchase Expenses (No) and Sales Expenses (Yes)
    assert.equal(DEFAULT_APP_SETTINGS.purchaseExpenses, false);
    assert.equal(DEFAULT_APP_SETTINGS.salesExpenses, true);
    assert.equal(DEFAULT_APP_SETTINGS.printer, 'Thermal');
    assert.equal(DEFAULT_APP_SETTINGS.invoiceCopies, 1);
    assert.equal(DEFAULT_APP_SETTINGS.customerProductsOnly, true);
    assert.equal(DEFAULT_APP_SETTINGS.walkInCustomer, true);
  });

  it('combines search and category filters while preserving dirty detection and Save revert', () => {
    const expensesAll = filterSettingsCatalog('All', 'Expenses');
    assert.equal(expensesAll.length, 2);
    const expensesSalesOnly = filterSettingsCatalog('Sales', 'Expenses');
    assert.equal(expensesSalesOnly.length, 1);
    assert.equal(expensesSalesOnly[0]?.key, 'salesExpenses');

    const draft = settingsStateToDraft(DEFAULT_APP_SETTINGS);
    assert.equal(areSettingsDraftsEqual(draft, DEFAULT_APP_SETTINGS), true);

    // Editing Purchase Expenses does not change Sales Expenses, and enables Save
    draft.purchaseExpenses = true;
    assert.equal(draft.salesExpenses, true);
    assert.equal(areSettingsDraftsEqual(draft, DEFAULT_APP_SETTINGS), false);
    assert.equal(
      resolveBackNavigationDecision({ hasOpenModal: false, isDirty: true }),
      'confirm-discard',
    );

    // Reverting every edit disables Save again
    draft.purchaseExpenses = false;
    assert.equal(areSettingsDraftsEqual(draft, DEFAULT_APP_SETTINGS), true);
  });

  it('validates positive whole number Invoice Copies, Server URL / IP, and retains saved session settings', () => {
    const badZero = validateAndBuildSettings({
      ...settingsStateToDraft(DEFAULT_APP_SETTINGS),
      invoiceCopiesText: '0',
    });
    assert.equal(badZero.ok, false);

    const badDecimal = validateAndBuildSettings({
      ...settingsStateToDraft(DEFAULT_APP_SETTINGS),
      invoiceCopiesText: '1.5',
    });
    assert.equal(badDecimal.ok, false);

    const badServerUrl = validateAndBuildSettings({
      ...settingsStateToDraft(DEFAULT_APP_SETTINGS),
      serverUrl: 'not a valid url!!',
    });
    assert.equal(badServerUrl.ok, false);

    const validLocalhost = validateAndBuildSettings({
      ...settingsStateToDraft(DEFAULT_APP_SETTINGS),
      serverUrl: 'localhost:8080/',
    });
    assert.equal(validLocalhost.ok, true);
    if (!validLocalhost.ok) return;
    assert.equal(validLocalhost.settings.serverUrl, 'http://localhost:8080');

    const valid = validateAndBuildSettings({
      ...settingsStateToDraft(DEFAULT_APP_SETTINGS),
      purchaseExpenses: true,
      salesCashAccountId: 'acc-cash-main',
      invoiceCopiesText: '3',
      serverUrl: '192.168.1.50:8080',
    });
    assert.equal(valid.ok, true);
    if (!valid.ok) return;
    assert.equal(valid.settings.purchaseExpenses, true);
    assert.equal(valid.settings.salesExpenses, true);
    assert.equal(valid.settings.salesCashAccountId, 'acc-cash-main');
    assert.equal(valid.settings.invoiceCopies, 3);
    assert.equal(valid.settings.serverUrl, 'http://192.168.1.50:8080');
  });
});
