import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LedgerColors } from '../theme';

interface IconProps {
  size?: number;
  color?: string;
}

// Keep the original artwork intact. Only its white presentation margin sits
// outside the rounded viewport of the mark (measured on the 1254px source).
export function AkhataLogo({ size = 96 }: { size?: number }) {
  const scale = size / 928;
  const sourceSize = 1254 * scale;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 4, overflow: 'hidden' }}>
      <Image
        source={require('@/assets/images/akhata.png')}
        style={{
          position: 'absolute',
          width: sourceSize,
          height: sourceSize,
          left: -162 * scale,
          top: -171 * scale,
        }}
        accessible={false}
      />
    </View>
  );
}

export function BackArrowIcon({ size = 20, color = LedgerColors.inkPrimary }: IconProps) {
  return (
    <Text style={{ fontSize: size, color, fontWeight: '600', lineHeight: size + 2 }}>
      {'←'}
    </Text>
  );
}

export function ChevronRightIcon({ size = 22, color = LedgerColors.inkPrimary }: IconProps) {
  return (
    <Text style={{ fontSize: size, color, fontWeight: '500', lineHeight: size + 2 }}>
      {'›'}
    </Text>
  );
}

export function MenuSymbolIcon({
  symbol,
  color = LedgerColors.inkPrimary,
  size = 24,
}: {
  symbol:
    | 'employee'
    | 'products'
    | 'accounts'
    | 'transactions'
    | 'reports'
    | 'password'
    | 'settings'
    | 'ledger'
    | 'registers'
    | 'balances'
    | 'sales'
    | 'purchase'
    | 'receipts'
    | 'payments'
    | 'jv'
    | 'uchlak';
  color?: string;
  size?: number;
}) {
  if (symbol === 'employee') {
    return (
      <View style={[styles.iconBox, { width: size + 8, height: size + 8 }]}>
        <View style={{ width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: color }} />
        <View
          style={{
            width: 20,
            height: 9,
            borderTopLeftRadius: 10,
            borderTopRightRadius: 10,
            borderWidth: 2,
            borderBottomWidth: 0,
            borderColor: color,
            marginTop: 2,
          }}
        />
      </View>
    );
  }
  if (symbol === 'products') {
    return (
      <View style={[styles.iconBox, { width: size + 8, height: size + 8 }]}>
        <View style={{ width: 20, height: 18, borderWidth: 2, borderColor: color, borderRadius: 2, justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ width: 12, height: 2, backgroundColor: color, marginBottom: 3 }} />
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
        </View>
      </View>
    );
  }
  if (symbol === 'accounts') {
    return (
      <View style={[styles.iconBox, { width: size + 8, height: size + 8, flexDirection: 'row', gap: 2 }]}>
        <View style={{ alignItems: 'center' }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1.8, borderColor: color }} />
          <View style={{ width: 12, height: 7, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderWidth: 1.8, borderBottomWidth: 0, borderColor: color, marginTop: 1 }} />
        </View>
        <View style={{ alignItems: 'center', marginTop: 3 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, borderWidth: 1.8, borderColor: color }} />
          <View style={{ width: 10, height: 6, borderTopLeftRadius: 5, borderTopRightRadius: 5, borderWidth: 1.8, borderBottomWidth: 0, borderColor: color, marginTop: 1 }} />
        </View>
      </View>
    );
  }
  if (symbol === 'transactions') {
    return (
      <View style={[styles.iconBox, { width: size + 8, height: size + 8 }]}>
        <View style={{ width: 18, height: 22, borderWidth: 1.8, borderColor: color, borderRadius: 2, padding: 3, justifyContent: 'space-around' }}>
          <View style={{ height: 2, backgroundColor: color }} />
          <View style={{ height: 2, backgroundColor: color }} />
          <View style={{ height: 2, backgroundColor: color, width: '70%' }} />
        </View>
      </View>
    );
  }
  if (symbol === 'reports') {
    return (
      <View style={[styles.iconBox, { width: size + 8, height: size + 8 }]}>
        <View style={{ width: 22, height: 22, borderWidth: 1.8, borderColor: color, borderRadius: 2, padding: 3, justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 9 }}>
            <View style={{ width: 3, height: 5, backgroundColor: color }} />
            <View style={{ width: 3, height: 9, backgroundColor: color }} />
            <View style={{ width: 3, height: 7, backgroundColor: color }} />
          </View>
          <View style={{ height: 2, backgroundColor: color }} />
        </View>
      </View>
    );
  }
  if (symbol === 'password' || symbol === 'settings') {
    // Reference app uses the eye-slash silhouette on both Change Password and Settings rows
    return (
      <View style={[styles.iconBox, { width: size + 8, height: size + 8 }]}>
        <View style={{ width: 22, height: 13, borderRadius: 10, borderWidth: 2, borderColor: color, justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
        </View>
        <View
          style={{
            position: 'absolute',
            width: 24,
            height: 2,
            backgroundColor: color,
            transform: [{ rotate: '-35deg' }],
          }}
        />
      </View>
    );
  }
  if (symbol === 'ledger') {
    return (
      <View style={[styles.iconBox, { width: size + 8, height: size + 8 }]}>
        <View style={{ width: 20, height: 24, borderWidth: 2, borderColor: color, borderRadius: 3, padding: 3, justifyContent: 'space-around' }}>
          <View style={{ height: 2, backgroundColor: color }} />
          <View style={{ height: 2, backgroundColor: color }} />
          <View style={{ height: 2, backgroundColor: color }} />
          <View style={{ height: 2, backgroundColor: color, width: '70%' }} />
        </View>
      </View>
    );
  }
  if (symbol === 'registers') {
    return (
      <View style={[styles.iconBox, { width: size + 8, height: size + 8 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          <View style={{ width: 14, height: 12, borderWidth: 1.8, borderColor: color, borderRadius: 2 }} />
          <View style={{ width: 9, height: 9, borderWidth: 1.8, borderLeftWidth: 0, borderColor: color, borderTopRightRadius: 3 }} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 1 }}>
          <View style={{ width: 5, height: 5, borderRadius: 3, borderWidth: 1.8, borderColor: color }} />
          <View style={{ width: 5, height: 5, borderRadius: 3, borderWidth: 1.8, borderColor: color }} />
        </View>
      </View>
    );
  }
  if (symbol === 'sales' || symbol === 'purchase') {
    return (
      <View style={[styles.iconBox, { width: size + 8, height: size + 8 }]}>
        <View style={{ width: 22, height: 14, borderWidth: 1.8, borderColor: color, borderRadius: 3, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 10, fontWeight: '800', color, lineHeight: 12 }}>
            {symbol === 'sales' ? '↑' : '↓'}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 2 }}>
          <View style={{ width: 4.5, height: 4.5, borderRadius: 2.5, backgroundColor: color }} />
          <View style={{ width: 4.5, height: 4.5, borderRadius: 2.5, backgroundColor: color }} />
        </View>
      </View>
    );
  }
  if (symbol === 'receipts' || symbol === 'payments') {
    return (
      <View style={[styles.iconBox, { width: size + 8, height: size + 8 }]}>
        <View style={{ width: 22, height: 15, borderWidth: 1.8, borderColor: color, borderRadius: 3, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 10, fontWeight: '800', color, lineHeight: 12 }}>
            {symbol === 'receipts' ? '↙' : '↗'}
          </Text>
        </View>
      </View>
    );
  }
  if (symbol === 'jv' || symbol === 'uchlak') {
    return (
      <View style={[styles.iconBox, { width: size + 8, height: size + 8 }]}>
        <View style={{ width: 19, height: 22, borderWidth: 1.8, borderColor: color, borderRadius: 2, padding: 3, justifyContent: 'space-around' }}>
          <View style={{ height: 2, backgroundColor: color }} />
          <View style={{ height: 2, backgroundColor: color, width: '75%' }} />
          <View style={{ height: 2, backgroundColor: color }} />
        </View>
      </View>
    );
  }
  // balances
  return (
    <View style={[styles.iconBox, { width: size + 8, height: size + 8 }]}>
      <View style={{ width: 22, height: 16, borderWidth: 1.8, borderColor: color, borderRadius: 3, justifyContent: 'center', alignItems: 'flex-end', paddingRight: 2 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      </View>
    </View>
  );
}

export function CalendarGlyph({ color = LedgerColors.inkPrimary }: { color?: string }) {
  return (
    <View style={{ width: 20, height: 20, borderWidth: 1.8, borderColor: color, borderRadius: 3, overflow: 'hidden' }}>
      <View style={{ height: 5, backgroundColor: color }} />
      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', padding: 2, gap: 2, justifyContent: 'center', alignItems: 'center' }}>
        <View style={{ width: 2.5, height: 2.5, backgroundColor: color }} />
        <View style={{ width: 2.5, height: 2.5, backgroundColor: color }} />
        <View style={{ width: 2.5, height: 2.5, backgroundColor: color }} />
      </View>
    </View>
  );
}

export function PersonGlyph({ color = LedgerColors.inkSecondary }: { color?: string }) {
  return (
    <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1.8, borderColor: color, justifyContent: 'center', alignItems: 'center' }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color, marginBottom: 1 }} />
      <View style={{ width: 12, height: 5, borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: color }} />
    </View>
  );
}

export function FunnelGlyph({ color = LedgerColors.inkPrimary }: { color?: string }) {
  return (
    <View style={{ width: 22, height: 18, justifyContent: 'space-around', alignItems: 'center' }}>
      <View style={{ width: 18, height: 2.2, backgroundColor: color, borderRadius: 1 }} />
      <View style={{ width: 12, height: 2.2, backgroundColor: color, borderRadius: 1 }} />
      <View style={{ width: 6, height: 2.2, backgroundColor: color, borderRadius: 1 }} />
    </View>
  );
}

export function SelectAllGridIcon() {
  return (
    <View style={{ width: 24, height: 24, justifyContent: 'space-between' }}>
      {[0, 1, 2].map((row) => (
        <View key={row} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {[0, 1, 2].map((col) => (
            <View
              key={col}
              style={{
                width: 6,
                height: 6,
                backgroundColor: LedgerColors.inkPrimary,
                borderRadius: 1,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

export function StarGlyph({ active }: { active: boolean }) {
  return (
    <Text
      style={{
        fontSize: 26,
        lineHeight: 28,
        color: active ? LedgerColors.inkPrimary : LedgerColors.inkPrimary,
      }}>
      {active ? '★' : '☆'}
    </Text>
  );
}

export function ChevronDownIcon({ color = LedgerColors.inkPrimary }: { color?: string }) {
  return (
    <Text style={{ fontSize: 16, fontWeight: '700', color, lineHeight: 18 }}>{'▾'}</Text>
  );
}

export function FooterActionIcon({
  kind,
  color = LedgerColors.inkPrimary,
}: {
  kind: 'refresh' | 'pdf' | 'save' | 'close' | 'list' | 'new' | 'delete' | 'print';
  color?: string;
}) {
  if (kind === 'refresh') {
    return <Text style={{ fontSize: 22, color, fontWeight: '700', lineHeight: 24 }}>{'↻'}</Text>;
  }
  if (kind === 'pdf') {
    return (
      <View style={{ borderWidth: 1.8, borderColor: color, borderRadius: 3, paddingHorizontal: 3, paddingVertical: 1 }}>
        <Text style={{ fontSize: 9, fontWeight: '800', color }}>PDF</Text>
      </View>
    );
  }
  if (kind === 'print') {
    return (
      <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 12, height: 4, borderWidth: 1.6, borderColor: color, borderBottomWidth: 0 }} />
        <View style={{ width: 18, height: 8, borderWidth: 1.6, borderColor: color, borderRadius: 2 }} />
        <View style={{ width: 12, height: 5, borderWidth: 1.6, borderColor: color, borderTopWidth: 0 }} />
      </View>
    );
  }
  if (kind === 'save') {
    return (
      <View style={{ width: 20, height: 20, backgroundColor: color, borderRadius: 3, padding: 3, justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ width: 10, height: 5, backgroundColor: LedgerColors.canvasPrimary, borderRadius: 1 }} />
        <View style={{ width: 12, height: 6, backgroundColor: LedgerColors.canvasPrimary, borderRadius: 1 }} />
      </View>
    );
  }
  if (kind === 'list') {
    return (
      <View style={{ width: 20, height: 18, justifyContent: 'space-between' }}>
        {[0, 1, 2].map((idx) => (
          <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <View style={{ width: 3.5, height: 3.5, borderRadius: 2, backgroundColor: color }} />
            <View style={{ flex: 1, height: 2.2, borderRadius: 1, backgroundColor: color }} />
          </View>
        ))}
      </View>
    );
  }
  if (kind === 'new') {
    return (
      <View
        style={{
          width: 21,
          height: 21,
          borderRadius: 5,
          borderWidth: 1.8,
          borderColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Text style={{ fontSize: 16, lineHeight: 18, fontWeight: '800', color }}>+</Text>
      </View>
    );
  }
  if (kind === 'delete') {
    return (
      <View style={{ width: 18, height: 20, alignItems: 'center', justifyContent: 'flex-end' }}>
        <View style={{ width: 7, height: 2.2, backgroundColor: color, borderRadius: 1, marginBottom: 1 }} />
        <View style={{ width: 16, height: 2.2, backgroundColor: color, borderRadius: 1, marginBottom: 2 }} />
        <View
          style={{
            width: 12,
            height: 12,
            borderWidth: 1.8,
            borderColor: color,
            borderTopWidth: 0,
            borderBottomLeftRadius: 2,
            borderBottomRightRadius: 2,
          }}
        />
      </View>
    );
  }
  return <Text style={{ fontSize: 22, color, fontWeight: '700', lineHeight: 24 }}>{'✕'}</Text>;
}

const styles = StyleSheet.create({
  iconBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
