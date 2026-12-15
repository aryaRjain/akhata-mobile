// Akhata's four brand swatches. Keep the UI colors independent of the logo artwork.
const palette = {
  orange: '#F4B183',
  peach: '#FAE3CE',
  stone: '#B9BAB5',
  charcoal: '#292929',
} as const;

export const LedgerColors = {
  canvasPrimary: palette.peach,
  canvasSurface: '#FFFAF5',
  inputFill: '#FFF5EC',
  cardNeutral: palette.peach,
  cardSurface: '#FFF5EC',
  totalHighlight: palette.orange,
  modalScrim: 'rgba(41, 41, 41, 0.56)',
  rowPressed: 'rgba(244, 177, 131, 0.40)',

  action: palette.orange,
  onAction: palette.charcoal,
  selection: palette.orange,
  onSelection: palette.charcoal,
  strongSurface: palette.charcoal,
  onStrong: palette.peach,
  calendarRange: 'rgba(244, 177, 131, 0.18)',
  backButton: palette.orange,
  debitBadge: palette.charcoal,
  creditBadge: palette.peach,
  error: '#902F19',

  inkPrimary: palette.charcoal,
  inkSecondary: '#555450',
  outlineMuted: '#77746F',
  dividerHairline: palette.stone,
  cardBorder: palette.stone,
} as const;

export const LedgerMetrics = {
  // Spacing & Margins (logical dp)
  formMarginH: 16, // 28 px at 280 dpi
  reportMarginH: 8, // 14 px at 280 dpi
  fieldGapV: 10,

  // Control Sizes (logical dp)
  backButtonSize: 50, // ~88 px
  inputHeight: 56, // 98 px
  primaryControlHeight: 48, // 84 px
  clearHitSize: 48, // 84 px
  badgeSize: 22, // ~38 px circular Dr/Cr badge

  // Radii (logical dp)
  radiusInput: 8,
  radiusCard: 12,
  radiusPill: 24,
  radiusDialog: 20,

  // Estimated Typography (sp / pt)
  fontTitle: 20,
  fontMenu: 18,
  fontBody: 15,
  fontButton: 15,
  fontTableHeader: 14,
  fontCaption: 12,
  fontFooterAction: 11,
} as const;
