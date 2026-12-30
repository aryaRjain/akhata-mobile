export type SettingsCategoryFilter = 'All' | 'General' | 'Purchase' | 'Sales' | 'Connection';

export type PrinterOption = 'Thermal';

export const CONFIRMED_PRINTER_OPTIONS: PrinterOption[] = ['Thermal'];

export interface AppSettingsState {
  // General (2)
  updateRatesAsPerSales: boolean;
  printer: PrinterOption;
  // Purchase (1)
  purchaseExpenses: boolean;
  // Sales (7)
  salesCashAccountId: string | null;
  customerProductsOnly: boolean;
  defaultToFavoriteProduct: boolean;
  salesExpenses: boolean;
  invoiceCopies: number;
  repeatRate: boolean;
  walkInCustomer: boolean;
  // Connection (1)
  serverUrl: string;
}

export interface AppSettingsDraft {
  updateRatesAsPerSales: boolean;
  printer: PrinterOption;
  purchaseExpenses: boolean;
  salesCashAccountId: string | null;
  customerProductsOnly: boolean;
  defaultToFavoriteProduct: boolean;
  salesExpenses: boolean;
  invoiceCopiesText: string;
  repeatRate: boolean;
  walkInCustomer: boolean;
  serverUrl: string;
}

export const DEFAULT_APP_SETTINGS: AppSettingsState = {
  updateRatesAsPerSales: false, // General: No
  printer: 'Thermal', // General: Thermal
  purchaseExpenses: false, // Purchase Expenses: No (separate from Sales Expenses)
  salesCashAccountId: null, // Sales: Tap to select
  customerProductsOnly: true, // Sales: Yes
  defaultToFavoriteProduct: false, // Sales: No
  salesExpenses: true, // Sales Expenses: Yes (separate from Purchase Expenses)
  invoiceCopies: 1, // Sales: 1
  repeatRate: false, // Sales: No
  walkInCustomer: true, // Sales: Yes
  serverUrl: '', // Connection: blank = standalone offline mode
};

export function settingsStateToDraft(state: AppSettingsState): AppSettingsDraft {
  return {
    updateRatesAsPerSales: state.updateRatesAsPerSales,
    printer: state.printer,
    purchaseExpenses: state.purchaseExpenses,
    salesCashAccountId: state.salesCashAccountId,
    customerProductsOnly: state.customerProductsOnly,
    defaultToFavoriteProduct: state.defaultToFavoriteProduct,
    salesExpenses: state.salesExpenses,
    invoiceCopiesText: `${state.invoiceCopies}`,
    repeatRate: state.repeatRate,
    walkInCustomer: state.walkInCustomer,
    serverUrl: state.serverUrl ?? '',
  };
}

export function areSettingsDraftsEqual(
  draft: AppSettingsDraft,
  saved: AppSettingsState,
): boolean {
  const savedDraft = settingsStateToDraft(saved);
  return (
    draft.updateRatesAsPerSales === savedDraft.updateRatesAsPerSales &&
    draft.printer === savedDraft.printer &&
    draft.purchaseExpenses === savedDraft.purchaseExpenses &&
    draft.salesCashAccountId === savedDraft.salesCashAccountId &&
    draft.customerProductsOnly === savedDraft.customerProductsOnly &&
    draft.defaultToFavoriteProduct === savedDraft.defaultToFavoriteProduct &&
    draft.salesExpenses === savedDraft.salesExpenses &&
    draft.invoiceCopiesText.trim() === savedDraft.invoiceCopiesText &&
    draft.repeatRate === savedDraft.repeatRate &&
    draft.walkInCustomer === savedDraft.walkInCustomer &&
    draft.serverUrl.trim() === savedDraft.serverUrl.trim()
  );
}

export function normalizeServerUrl(
  raw: string,
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, url: '' };
  }
  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed);
  const candidate = hasScheme ? trimmed : `http://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
      return {
        ok: false,
        error:
          'Server URL / IP must use http:// or https:// with a valid host (e.g. localhost:8080 or 192.168.1.50:8080).',
      };
    }
    const normalized = parsed.toString().replace(/\/+$/, '');
    return { ok: true, url: normalized };
  } catch {
    return {
      ok: false,
      error:
        'Enter a valid localhost or static IP/URL (e.g. localhost:8080 or 192.168.1.50:8080), or leave blank for offline mode.',
    };
  }
}

export type SaveSettingsOutcome =
  | { ok: false; error: string }
  | { ok: true; settings: AppSettingsState };

export function validateAndBuildSettings(draft: AppSettingsDraft): SaveSettingsOutcome {
  const trimmedCopies = draft.invoiceCopiesText.trim();
  if (!/^\d+$/.test(trimmedCopies)) {
    return {
      ok: false,
      error: 'Invoice Copies must be a positive whole number (e.g., 1).',
    };
  }
  const copies = Number.parseInt(trimmedCopies, 10);
  if (copies <= 0) {
    return {
      ok: false,
      error: 'Invoice Copies must be at least 1.',
    };
  }

  const serverCheck = normalizeServerUrl(draft.serverUrl);
  if (!serverCheck.ok) {
    return serverCheck;
  }

  return {
    ok: true,
    settings: {
      updateRatesAsPerSales: draft.updateRatesAsPerSales,
      printer: draft.printer,
      purchaseExpenses: draft.purchaseExpenses,
      salesCashAccountId: draft.salesCashAccountId,
      customerProductsOnly: draft.customerProductsOnly,
      defaultToFavoriteProduct: draft.defaultToFavoriteProduct,
      salesExpenses: draft.salesExpenses,
      invoiceCopies: copies,
      repeatRate: draft.repeatRate,
      walkInCustomer: draft.walkInCustomer,
      serverUrl: serverCheck.url,
    },
  };
}

export interface SettingMetadataItem {
  key: keyof AppSettingsDraft;
  category: 'General' | 'Purchase' | 'Sales' | 'Connection';
  title: string;
  subtitle: string;
}

export const SETTINGS_CATALOG: SettingMetadataItem[] = [
  {
    key: 'updateRatesAsPerSales',
    category: 'General',
    title: 'Update Rates of Customer as per Sales',
    subtitle: 'Update the rates for Customer as per last Sales',
  },
  {
    key: 'printer',
    category: 'General',
    title: 'prm_printer',
    subtitle: 'Default Printer',
  },
  {
    key: 'purchaseExpenses',
    category: 'Purchase',
    title: 'Expenses',
    subtitle: 'Expenses in Purchase',
  },
  {
    key: 'salesCashAccountId',
    category: 'Sales',
    title: 'Cash A/c.',
    subtitle: 'Default Cash Account',
  },
  {
    key: 'customerProductsOnly',
    category: 'Sales',
    title: 'Customer Produts only',
    subtitle: 'By default show Customer Products in Sales',
  },
  {
    key: 'defaultToFavoriteProduct',
    category: 'Sales',
    title: 'Default to Favourite Product',
    subtitle: 'Show Favorite products in the Product List by default',
  },
  {
    key: 'salesExpenses',
    category: 'Sales',
    title: 'Expenses',
    subtitle: 'Expenses in Sales',
  },
  {
    key: 'invoiceCopiesText',
    category: 'Sales',
    title: 'Invoice Copies',
    subtitle: 'No. of Invoice Copy to be printed',
  },
  {
    key: 'repeatRate',
    category: 'Sales',
    title: 'Repeate Rate',
    subtitle: 'Repeat the same Rate when Product is Repeated in Single Sales Transaction',
  },
  {
    key: 'walkInCustomer',
    category: 'Sales',
    title: 'Walk in Customer',
    subtitle: 'Default to Walk in',
  },
  {
    key: 'serverUrl',
    category: 'Connection',
    title: 'Server URL / IP',
    subtitle:
      'Optional localhost or static IP (e.g. localhost:8080 or 192.168.1.50:8080). Leave blank for offline mode.',
  },
];

export function filterSettingsCatalog(
  category: SettingsCategoryFilter,
  query: string,
): SettingMetadataItem[] {
  const q = query.trim().toLowerCase();
  return SETTINGS_CATALOG.filter((item) => {
    if (category !== 'All' && item.category !== category) return false;
    if (q.length > 0) {
      const hay = `${item.title} ${item.subtitle} ${item.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// ============================================================================
// Reset Password (S-18) pure transient check
// ============================================================================

export type ResetPasswordCheckResult =
  | { ok: false; error: string }
  | { ok: true; message: string };

/**
 * Validates transient password inputs without storing, logging, or transmitting them.
 */
export function validateResetPasswordInputs(
  newPassword: string,
  reInputPassword: string,
): ResetPasswordCheckResult {
  if (newPassword.trim().length === 0 || reInputPassword.trim().length === 0) {
    return {
      ok: false,
      error: 'Please enter both New Password and Re Input Password.',
    };
  }
  if (newPassword !== reInputPassword) {
    return {
      ok: false,
      error: 'Passwords do not match. Please re-enter both fields.',
    };
  }
  return {
    ok: true,
    message: 'Password validation passed.',
  };
}

/**
 * Validates current, new, and confirmation password inputs before sending to the server.
 */
export function validateChangePasswordInputs(
  currentPassword: string,
  newPassword: string,
  reInputPassword: string,
): ResetPasswordCheckResult {
  if (currentPassword.trim().length === 0) {
    return {
      ok: false,
      error: 'Please enter your Current Password.',
    };
  }
  if (newPassword.trim().length < 4) {
    return {
      ok: false,
      error: 'New Password must be at least 4 characters.',
    };
  }
  if (reInputPassword.trim().length === 0) {
    return {
      ok: false,
      error: 'Please confirm your New Password.',
    };
  }
  if (newPassword !== reInputPassword) {
    return {
      ok: false,
      error: 'New passwords do not match. Please re-enter both fields.',
    };
  }
  return {
    ok: true,
    message: 'Validated.',
  };
}
