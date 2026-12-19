import React, { useEffect, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLedgerState } from '../LedgerStateContext';
import {
  type BackupStatusView,
  confirmBackupKeyTest,
  fetchBackupStatus,
  requestBackupKeyTest,
  triggerBackupNow,
  updateBackupConfig,
} from '../syncClient';
import { AkhataSwitch } from './AkhataSwitch';
import { LedgerColors, LedgerMetrics } from '../theme';

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }) + ' IST';
}

export function BackupSettingsCard() {
  const { authSession } = useLedgerState();
  const isOwner = authSession?.role === 'owner';

  const [status, setStatus] = useState<BackupStatusView | null>(null);
  const [folderId, setFolderId] = useState('');
  const [publicKey, setPublicKey] = useState('');
  const [scheduleTime, setScheduleTime] = useState('19:00');
  const [nonceInput, setNonceInput] = useState('');
  const [testFileGenerated, setTestFileGenerated] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!authSession || !isOwner) return;
    let active = true;
    fetchBackupStatus(authSession).then((res) => {
      if (!active) return;
      if (!res.ok) {
        setMsg({ ok: false, text: res.error });
        return;
      }
      setStatus(res.backup);
      setFolderId(res.backup.folderId);
      setPublicKey(res.backup.publicKey);
      setScheduleTime(res.backup.scheduleTimeIst || '19:00');
    });
    return () => {
      active = false;
    };
  }, [authSession, isOwner]);

  if (!authSession) return null;

  if (!isOwner) {
    return (
      <View style={styles.card}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Backup</Text>
        </View>
        <Text style={styles.title}>Google Drive Encrypted Backup</Text>
        <Text style={styles.subtitle}>
          Only the business owner can configure Google Drive backup, change the schedule, or trigger Backup Now.
        </Text>
      </View>
    );
  }

  const handleSaveConfig = async (overrides?: { enabled?: boolean; scheduleTimeIst?: string }) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const res = await updateBackupConfig(authSession, {
      folderId: folderId.trim(),
      publicKey: publicKey.trim(),
      scheduleTimeIst: (overrides?.scheduleTimeIst ?? scheduleTime).trim(),
      ...(overrides?.enabled !== undefined ? { enabled: overrides.enabled } : {}),
    });
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: res.error });
      return;
    }
    setStatus(res.backup);
    setScheduleTime(res.backup.scheduleTimeIst);
    setMsg({ ok: true, text: 'Backup settings saved.' });
  };

  const handleBackupNow = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const res = await triggerBackupNow(authSession);
    setBusy(false);
    if (res.backup) setStatus(res.backup);
    if (!res.ok) {
      setMsg({ ok: false, text: res.error });
      return;
    }
    setMsg({ ok: true, text: 'Encrypted backup uploaded and verified on Google Drive.' });
  };

  const handleGenerateKeyTest = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const res = await requestBackupKeyTest(authSession, publicKey.trim() || undefined);
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: res.error });
      return;
    }
    setTestFileGenerated(res.fileName);
    setMsg({
      ok: true,
      text: `Key test generated (${res.fileName}). Decrypt it with your private key and enter the nonce below.`,
    });
  };

  const handleConfirmNonce = async () => {
    if (busy || !nonceInput.trim()) return;
    setBusy(true);
    setMsg(null);
    const res = await confirmBackupKeyTest(authSession, nonceInput.trim());
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: res.error });
      return;
    }
    setStatus(res.backup);
    setNonceInput('');
    setTestFileGenerated(null);
    setMsg({ ok: true, text: 'Key test passed. You can now enable scheduled backups.' });
  };

  return (
    <View style={styles.card}>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>Backup</Text>
      </View>
      <Text style={styles.title}>Google Drive Encrypted Backup</Text>
      <Text style={styles.subtitle}>
        Daily encrypted snapshot (Archives.age containing Archives.xlsx + recovery-snapshot.json). Losing all copies of your private key makes recovery impossible.
      </Text>

      <View style={styles.statusBox}>
        <Text style={styles.metaText}>
          Last successful upload: {formatTimestamp(status?.lastSuccessAt)}
        </Text>
        <Text style={styles.metaText}>
          Next scheduled run: {status?.enabled ? formatTimestamp(status?.nextRunAt) : 'Disabled'}
        </Text>
        <Text style={styles.metaText}>
          Schedule: {status?.scheduleTimeIst ?? scheduleTime} (Asia/Kolkata)
        </Text>
        {status && status.pendingRetryCount > 0 ? (
          <Text style={styles.warnText}>
            Pending encrypted retries: {status.pendingRetryCount}
          </Text>
        ) : null}
        {status?.warnings?.map((w) => (
          <Text key={w} style={styles.warnText}>
            Warning: {w}
          </Text>
        ))}
        {status?.lastError ? (
          <Text style={styles.errText}>Last error: {status.lastError}</Text>
        ) : null}
      </View>

      <View style={styles.rowBetween}>
        <Text style={styles.label}>Enable Scheduled Backup</Text>
        <AkhataSwitch
          value={Boolean(status?.enabled)}
          accessibilityLabel="Enable Scheduled Backup"
          onValueChange={(val) => void handleSaveConfig({ enabled: val })}
        />
      </View>

      <Text style={styles.label}>Daily Backup Time (Asia/Kolkata, HH:MM)</Text>
      <View style={styles.chipsRow}>
        {['18:30', '19:00', '20:00'].map((preset) => (
          <Pressable
            key={preset}
            onPress={() => setScheduleTime(preset)}
            style={[styles.chip, scheduleTime === preset && styles.chipActive]}>
            <Text style={[styles.chipText, scheduleTime === preset && styles.chipTextActive]}>
              {preset === '18:30' ? '6:30 PM' : preset === '19:00' ? '7:00 PM' : '8:00 PM'}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={scheduleTime}
        onChangeText={setScheduleTime}
        placeholder="19:00"
        placeholderTextColor={LedgerColors.inkSecondary}
        style={styles.input}
      />

      <Text style={styles.label}>Private Google Drive Folder ID</Text>
      <TextInput
        value={folderId}
        onChangeText={setFolderId}
        placeholder="Folder ID from Google Drive URL"
        placeholderTextColor={LedgerColors.inkSecondary}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
      />

      <Text style={styles.label}>Owner age Public Key (age1...)</Text>
      <TextInput
        value={publicKey}
        onChangeText={setPublicKey}
        placeholder="Paste owner public key (never paste private key)"
        placeholderTextColor={LedgerColors.inkSecondary}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
      />

      {!status?.dummyTestPassedAt ? (
        <View style={styles.testBox}>
          <Text style={styles.metaText}>
            Required before scheduling: run the dummy key encrypt/decrypt test.
          </Text>
          <Pressable
            onPress={() => void handleGenerateKeyTest()}
            disabled={busy}
            style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Generate Dummy Key Test</Text>
          </Pressable>
          {testFileGenerated ? (
            <>
              <TextInput
                value={nonceInput}
                onChangeText={setNonceInput}
                placeholder="Enter decrypted AKHATA-KEY-TEST-... code"
                placeholderTextColor={LedgerColors.inkSecondary}
                autoCapitalize="characters"
                style={styles.input}
              />
              <Pressable
                onPress={() => void handleConfirmNonce()}
                disabled={busy}
                style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>Verify Decrypted Code</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      ) : (
        <Text style={styles.okText}>
          Key test verified: {formatTimestamp(status.dummyTestPassedAt)}
        </Text>
      )}

      {msg ? (
        <Text style={msg.ok ? styles.okText : styles.errText}>{msg.text}</Text>
      ) : null}

      <View style={styles.actionsRow}>
        <Pressable
          onPress={() => void handleSaveConfig()}
          disabled={busy}
          style={[styles.secondaryBtn, busy && { opacity: 0.6 }]}>
          <Text style={styles.secondaryBtnText}>Save Settings</Text>
        </Pressable>
        <Pressable
          onPress={() => void handleBackupNow()}
          disabled={busy || Boolean(status?.isRunning)}
          accessibilityRole="button"
          accessibilityLabel="Backup Now"
          style={[styles.primaryBtn, (busy || status?.isRunning) && { opacity: 0.6 }]}>
          <Text style={styles.primaryBtnText}>
            {status?.isRunning || busy ? 'Running…' : 'Backup Now'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusCard,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    padding: 14,
    gap: 10,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: LedgerColors.inkPrimary,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
    lineHeight: 17,
  },
  statusBox: {
    backgroundColor: LedgerColors.canvasPrimary,
    borderRadius: 8,
    padding: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
  },
  metaText: {
    fontSize: 12,
    color: LedgerColors.inkPrimary,
  },
  warnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8A4B08',
  },
  errText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B3261E',
  },
  okText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2E6B2E',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  chip: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: LedgerColors.canvasPrimary,
  },
  chipActive: {
    backgroundColor: LedgerColors.action,
    borderColor: LedgerColors.action,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  chipTextActive: {
    color: LedgerColors.onAction,
  },
  input: {
    minHeight: 44,
    backgroundColor: '#FFFFFF',
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: LedgerColors.inkPrimary,
    fontSize: 13,
  },
  testBox: {
    gap: 8,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    backgroundColor: '#FFFFFF',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  primaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: LedgerColors.action,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  primaryBtnText: {
    color: LedgerColors.onAction,
    fontSize: 13,
    fontWeight: '800',
  },
  secondaryBtn: {
    minHeight: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    backgroundColor: LedgerColors.canvasPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  secondaryBtnText: {
    color: LedgerColors.inkPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
});
