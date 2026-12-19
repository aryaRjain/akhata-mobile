import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardBottomInset } from '../hooks/useKeyboardBottomInset';
import { useLedgerState } from '../LedgerStateContext';
import type { ConnectionProfileId } from '../connectionProfiles';
import { LedgerColors, LedgerMetrics } from '../theme';
import { AkhataLogo } from './LedgerIcons';

export function AuthAndAmcGate({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { isKeyboardVisible } = useKeyboardBottomInset();
  const {
    authSession,
    amcStatus,
    isReconnecting,
    connectionProfiles,
    activeServerUrl,
    switchConnectionProfile,
    updateConnectionProfileUrl,
    testProfileConnection,
    signInToBusiness,
    signOutBusiness,
    redeemAmcLicenseKey,
    syncNow,
  } = useLedgerState();

  const [businessId, setBusinessId] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [serverExpanded, setServerExpanded] = useState(false);
  const [urlInput, setUrlInput] = useState(activeServerUrl);
  const [prevActiveUrl, setPrevActiveUrl] = useState(activeServerUrl);
  if (prevActiveUrl !== activeServerUrl) {
    setPrevActiveUrl(activeServerUrl);
    setUrlInput(activeServerUrl);
  }
  const [connMsg, setConnMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testingConn, setTestingConn] = useState(false);

  const [amcKeyInput, setAmcKeyInput] = useState('');
  const [amcError, setAmcError] = useState<string | null>(null);
  const [amcBusy, setAmcBusy] = useState(false);

  // 1. Mandatory Sign-In Gate
  if (!authSession) {
    return (
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        enabled={Platform.OS !== 'web'}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={[
            styles.container,
            {
              paddingTop: insets.top + 28,
              paddingBottom: isKeyboardVisible ? 20 : insets.bottom + 28,
            },
          ]}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          keyboardShouldPersistTaps="handled">
        <View style={styles.brandBox}>
          <AkhataLogo size={76} />
          <Text style={styles.brandTitle}>Akhata</Text>
          <Text style={styles.brandSub}>Sign in to access your business ledger</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardHeading}>Sign In</Text>

          <TextInput
            value={businessId}
            onChangeText={(t) => {
              setBusinessId(t);
              setAuthError(null);
            }}
            placeholder="Business ID"
            placeholderTextColor={LedgerColors.inkSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
            accessibilityLabel="Business ID"
          />

          <TextInput
            value={username}
            onChangeText={(t) => {
              setUsername(t);
              setAuthError(null);
            }}
            placeholder="Username"
            placeholderTextColor={LedgerColors.inkSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
            accessibilityLabel="Username"
          />

          <TextInput
            value={password}
            onChangeText={(t) => {
              setPassword(t);
              setAuthError(null);
            }}
            placeholder="Password"
            placeholderTextColor={LedgerColors.inkSecondary}
            secureTextEntry
            style={styles.input}
            accessibilityLabel="Password"
          />

          {authError ? <Text style={styles.errorText}>{authError}</Text> : null}

          <Pressable
            disabled={authBusy}
            onPress={async () => {
              if (!businessId.trim() || !username.trim() || !password) {
                setAuthError('Please enter Business ID, Username, and Password.');
                return;
              }
              setAuthBusy(true);
              setAuthError(null);
              const res = await signInToBusiness({
                mode: 'login',
                businessId: businessId.trim(),
                username: username.trim(),
                password,
              });
              setAuthBusy(false);
              if (!res.ok) {
                setAuthError(res.error);
                return;
              }
              setPassword('');
            }}
            accessibilityRole="button"
            accessibilityLabel="Sign In"
            style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>
              {authBusy ? 'Signing In...' : 'Sign In'}
            </Text>
          </Pressable>
        </View>

        {/* Collapsed Server connection drawer at the bottom */}
        <View style={styles.serverCollapseCard}>
          <Pressable
            onPress={() => setServerExpanded((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel="Server connection"
            style={styles.collapseHeader}>
            <Text style={styles.collapseTitle}>
              {serverExpanded ? '▾ Server connection' : '▸ Server connection'}
            </Text>
            <Text style={styles.collapseSummary} numberOfLines={1}>
              {connectionProfiles.activeProfile === 'local'
                ? 'Local Testing'
                : 'Office Server'}{' '}
              • {activeServerUrl || 'Not set'}
            </Text>
          </Pressable>

          {serverExpanded ? (
            <View style={styles.collapseBody}>
              <View style={styles.chipsRow}>
                {(
                  [
                    { id: 'local', label: 'Local Testing' },
                    { id: 'office', label: 'Office Server' },
                  ] as { id: ConnectionProfileId; label: string }[]
                ).map((p) => {
                  const active = connectionProfiles.activeProfile === p.id;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={async () => {
                        setConnMsg(null);
                        await switchConnectionProfile(p.id);
                      }}
                      style={[styles.chip, active && styles.chipActive]}>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={urlInput}
                onChangeText={(t) => {
                  setUrlInput(t);
                  setConnMsg(null);
                }}
                placeholder={
                  connectionProfiles.activeProfile === 'local'
                    ? 'http://localhost:4000 or http://<LAN_IP>:4000'
                    : 'https://<office-static-ip-or-host>'
                }
                placeholderTextColor={LedgerColors.inkSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />

              <View style={styles.rowBtns}>
                <Pressable
                  onPress={async () => {
                    const res = await updateConnectionProfileUrl(
                      connectionProfiles.activeProfile,
                      urlInput,
                    );
                    if (!res.ok) {
                      setConnMsg({ ok: false, text: res.error });
                      return;
                    }
                    setConnMsg({ ok: true, text: `Saved: ${res.url}` });
                  }}
                  style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Save</Text>
                </Pressable>

                <Pressable
                  disabled={testingConn}
                  onPress={async () => {
                    setTestingConn(true);
                    const res = await testProfileConnection(
                      connectionProfiles.activeProfile,
                      urlInput,
                    );
                    setTestingConn(false);
                    if (!res.ok) {
                      setConnMsg({ ok: false, text: res.error });
                      return;
                    }
                    setConnMsg({
                      ok: true,
                      text: `Connected (${res.latencyMs} ms)`,
                    });
                  }}
                  style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>
                    {testingConn ? 'Testing...' : 'Test Connection'}
                  </Text>
                </Pressable>
              </View>

              {connMsg ? (
                <Text style={connMsg.ok ? styles.okText : styles.errorText}>
                  {connMsg.text}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // 2. Annual AMC Gate (preserves business data and remembered session)
  if (amcStatus && !amcStatus.isActive) {
    const expiryLabel = amcStatus.expiresAt
      ? amcStatus.expiresAt.slice(0, 10)
      : 'Not yet activated';
    return (
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        enabled={Platform.OS !== 'web'}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={[
            styles.container,
            {
              paddingTop: insets.top + 28,
              paddingBottom: isKeyboardVisible ? 20 : insets.bottom + 28,
            },
          ]}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          keyboardShouldPersistTaps="handled">
        <View style={styles.brandBox}>
          <AkhataLogo size={72} />
          <Text style={styles.brandTitle}>{authSession.businessName}</Text>
          <Text style={styles.brandSub}>
            Signed in as {authSession.username} ({authSession.role})
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardHeading}>
            {amcStatus.status === 'unactivated'
              ? 'Annual AMC Activation Required'
              : 'Annual AMC Expired'}
          </Text>
          <Text style={styles.amcDetailText}>
            Expiry Date: {expiryLabel}
          </Text>
          <Text style={styles.amcDetailSub}>
            Your business data is preserved safely on the server.
          </Text>

          {authSession.role === 'owner' ? (
            <>
              <TextInput
                value={amcKeyInput}
                onChangeText={(t) => {
                  setAmcKeyInput(t);
                  setAmcError(null);
                }}
                placeholder="Enter renewal key (e.g. AKH-XXXX-XXXX-XXXX-XXXX)"
                placeholderTextColor={LedgerColors.inkSecondary}
                autoCapitalize="characters"
                autoCorrect={false}
                style={styles.input}
                accessibilityLabel="Enter renewal key"
              />
              {amcError ? <Text style={styles.errorText}>{amcError}</Text> : null}
              <Pressable
                disabled={amcBusy}
                onPress={async () => {
                  if (!amcKeyInput.trim()) {
                    setAmcError('Please enter your AMC key.');
                    return;
                  }
                  setAmcBusy(true);
                  setAmcError(null);
                  const res = await redeemAmcLicenseKey(amcKeyInput.trim());
                  setAmcBusy(false);
                  if (!res.ok) {
                    setAmcError(res.error);
                    return;
                  }
                  setAmcKeyInput('');
                }}
                accessibilityRole="button"
                accessibilityLabel="Enter renewal key"
                style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>
                  {amcBusy ? 'Activating...' : 'Activate / Renew AMC'}
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.staffNoticeText}>
                Please contact your business owner to enter an annual AMC renewal key. Access will restore automatically once renewed.
              </Text>
              <Pressable
                onPress={() => void syncNow()}
                style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>Check Renewal Status</Text>
              </Pressable>
            </>
          )}

          <Pressable
            onPress={() => void signOutBusiness()}
            accessibilityRole="button"
            accessibilityLabel="Sign Out"
            style={styles.signOutBtn}>
            <Text style={styles.signOutBtnText}>Sign Out</Text>
          </Pressable>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // 3. Authenticated + Active AMC (with optional Reconnecting banner)
  return (
    <View style={{ flex: 1 }}>
      {isReconnecting ? (
        <View style={[styles.reconnectBanner, { paddingTop: Math.max(insets.top, 6) }]}>
          <Text style={styles.reconnectText}>
            Reconnecting to {activeServerUrl}...
          </Text>
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: LedgerColors.canvasPrimary,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: LedgerMetrics.formMarginH,
    gap: 18,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  brandBox: {
    alignItems: 'center',
    gap: 6,
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
  brandSub: {
    fontSize: 14,
    color: LedgerColors.inkSecondary,
    textAlign: 'center',
  },
  card: {
    backgroundColor: LedgerColors.cardSurface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    padding: 18,
    gap: 12,
  },
  cardHeading: {
    fontSize: 18,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  input: {
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    backgroundColor: LedgerColors.inputFill,
    paddingHorizontal: 14,
    fontSize: 15,
    color: LedgerColors.inkPrimary,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 24,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: LedgerColors.onAction,
  },
  secondaryBtn: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    backgroundColor: LedgerColors.selection,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.onSelection,
  },
  signOutBtn: {
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    backgroundColor: LedgerColors.canvasPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  signOutBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.error,
  },
  okText: {
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  serverCollapseCard: {
    backgroundColor: LedgerColors.cardSurface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    overflow: 'hidden',
  },
  collapseHeader: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 2,
  },
  collapseTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  collapseSummary: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
  },
  collapseBody: {
    padding: 14,
    paddingTop: 4,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: LedgerColors.cardBorder,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    backgroundColor: LedgerColors.inputFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipActive: {
    backgroundColor: LedgerColors.selection,
    borderColor: LedgerColors.selection,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  chipTextActive: {
    color: LedgerColors.onSelection,
  },
  rowBtns: {
    flexDirection: 'row',
    gap: 10,
  },
  amcDetailText: {
    fontSize: 15,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  amcDetailSub: {
    fontSize: 13,
    color: LedgerColors.inkSecondary,
  },
  staffNoticeText: {
    fontSize: 14,
    lineHeight: 20,
    color: LedgerColors.inkPrimary,
  },
  reconnectBanner: {
    backgroundColor: LedgerColors.totalHighlight,
    paddingHorizontal: 14,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: LedgerColors.cardBorder,
  },
  reconnectText: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
    textAlign: 'center',
  },
});
