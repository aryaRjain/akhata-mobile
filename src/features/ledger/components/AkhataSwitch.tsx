import React from 'react';
import { Platform, Switch, type SwitchProps } from 'react-native';
import { LedgerColors } from '../theme';

type WebCompatibleSwitchProps = SwitchProps & {
  activeThumbColor?: string;
};

interface AkhataSwitchProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
}

/**
 * Platform-compatible themed Switch matching the Akhata palette:
 * - Selected track: #F4B183 (LedgerColors.action)
 * - Inactive track: #B9BAB5 (LedgerColors.dividerHairline)
 * - Thumb (inactive & active, including react-native-web activeThumbColor): #292929 (LedgerColors.inkPrimary)
 */
export function AkhataSwitch({
  value,
  onValueChange,
  accessibilityLabel,
}: AkhataSwitchProps) {
  const webThumbProp: Partial<WebCompatibleSwitchProps> =
    Platform.OS === 'web' ? { activeThumbColor: LedgerColors.inkPrimary } : {};

  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="switch"
      trackColor={{
        false: LedgerColors.dividerHairline,
        true: LedgerColors.action,
      }}
      thumbColor={LedgerColors.inkPrimary}
      ios_backgroundColor={LedgerColors.dividerHairline}
      {...webThumbProp}
    />
  );
}
