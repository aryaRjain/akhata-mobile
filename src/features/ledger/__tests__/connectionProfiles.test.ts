import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  loadAuthSessionForProfile,
  saveAuthSessionForProfile,
} from '../authSessionStorage';
import {
  type ConnectionProfilesState,
  type ProfileStorageBackend,
  getDefaultOfficeServerUrl,
  getScopedStoreKey,
  loadConnectionProfiles,
  saveConnectionProfiles,
  testServerConnection,
  validateProfileUrl,
} from '../connectionProfiles';
import {
  createCleanBusinessSnapshot,
  createDurableStore,
} from '../storage';
import {
  createMutationId,
  flushPendingMutationsToServer,
  pullRemoteBusinessState,
  redeemAmcKey,
  registerOrLoginBusiness,
  subscribeToRealtimeUpdates,
} from '../syncClient';

declare const require: (id: string) => unknown;

const fs = require('node:fs') as {
  mkdtempSync: (prefix: string) => string;
  rmSync: (p: string, opts: { recursive: boolean; force: boolean }) => void;
};
const os = require('node:os') as { tmpdir: () => string };
const path = require('node:path') as { join: (...parts: string[]) => string };
const { createAkhataServer } = require('../../../server/src/server.mjs') as {
  createAkhataServer: (opts: { dbPath: string; host?: string }) => {
    issueAmcKey: (businessId: string) => { key: string };
    start: (port?: number) => Promise<number>;
    stop: () => Promise<void>;
  };
};

function createMemoryBackend(): ProfileStorageBackend {
  const map = new Map<string, string>();
  return {
    async getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    async setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('connectionProfiles & bidirectional real-time sync', () => {
  it('URL validation enforces Local Testing and Office Server rules and unifies store keys per businessId', () => {
    assert.equal(
      getDefaultOfficeServerUrl({ protocol: 'https:', origin: 'https://office.akhata.in' }),
      'https://office.akhata.in',
    );
    assert.equal(
      getDefaultOfficeServerUrl({ protocol: 'http:', origin: 'http://localhost:8081' }),
      '',
    );

    assert.equal(validateProfileUrl('local', 'http://localhost:4000/').ok, true);
    assert.equal(validateProfileUrl('local', 'http://127.0.0.1:4000').ok, true);
    assert.equal(validateProfileUrl('local', 'http://192.168.1.42:4000').ok, true);
    assert.equal(validateProfileUrl('local', 'http://10.0.0.15:4000').ok, true);
    assert.equal(validateProfileUrl('local', 'http://office.example.com:4000').ok, false);

    assert.equal(validateProfileUrl('office', 'http://192.168.1.42:4000').ok, false);
    assert.equal(validateProfileUrl('office', 'http://office.example.com').ok, false);
    assert.equal(validateProfileUrl('office', 'https://203.0.113.10:8443/').ok, true);
    assert.equal(validateProfileUrl('office', 'https://office.example.com').ok, true);

    // Choosing localhost, LAN IP, or Office static IP for the same business must use the same store key
    const kLocalhost = getScopedStoreKey('local', 'http://localhost:4000', 'AkhataMain');
    const kLanIp = getScopedStoreKey('local', 'http://192.168.1.25:4000', 'AkhataMain');
    const kOffice = getScopedStoreKey('office', 'https://203.0.113.10', 'akhatamain');
    assert.equal(kLocalhost, kLanIp);
    assert.equal(kLanIp, kOffice);
  });

  it('migrates saved localhost:8081 to localhost:4000 while preserving custom LAN and Office URLs', async () => {
    const backend = createMemoryBackend();
    await saveConnectionProfiles(
      {
        activeProfile: 'local',
        localUrl: 'http://localhost:8081',
        officeUrl: 'https://office.example.com',
      },
      backend,
    );
    const fixed = await loadConnectionProfiles(backend);
    assert.equal(fixed.localUrl, 'http://localhost:4000');
    assert.equal(fixed.officeUrl, 'https://office.example.com');

    await saveConnectionProfiles(
      {
        activeProfile: 'local',
        localUrl: 'http://192.168.1.50:4000',
        officeUrl: 'https://office.example.com',
      },
      backend,
    );
    const preserved = await loadConnectionProfiles(backend);
    assert.equal(preserved.localUrl, 'http://192.168.1.50:4000');
    assert.equal(preserved.officeUrl, 'https://office.example.com');
  });

  it('syncs in both directions via real-time SSE across two independent clients reaching the same server via different addresses', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akhata-sync-'));
    const disposableDbPath = path.join(tmpDir, 'test-db.json');
    const srv = createAkhataServer({ dbPath: disposableDbPath, host: '0.0.0.0' });

    try {
      const port = await srv.start(0);
      const addrA = `http://localhost:${port}`;
      const addrB = `http://127.0.0.1:${port}`;

      const connA = await testServerConnection('local', addrA);
      const connB = await testServerConnection('local', addrB);
      assert.equal(connA.ok, true);
      assert.equal(connB.ok, true);

      // Client A registers the business & signs in on localhost
      const regA = await registerOrLoginBusiness({
        mode: 'register',
        serverUrl: addrA,
        businessId: 'main-biz',
        businessName: 'Main Traders',
        username: 'owner',
        password: 'pw1',
        role: 'owner',
      });
      assert.equal(regA.ok, true);
      if (!regA.ok) throw new Error('Client A register failed');

      // Activate annual AMC for main-biz
      const amcKey = srv.issueAmcKey('main-biz').key;
      const redeemed = await redeemAmcKey(regA.session, amcKey);
      assert.equal(redeemed.ok, true);

      // Client B registers as second user on the SAME business via 127.0.0.1
      const regB = await registerOrLoginBusiness({
        mode: 'register',
        serverUrl: addrB,
        businessId: 'main-biz',
        username: 'staff1',
        password: 'pw2',
        role: 'staff',
      });
      assert.equal(regB.ok, true);
      if (!regB.ok) throw new Error('Client B register failed');

      const backendA = createMemoryBackend();
      const backendB = createMemoryBackend();
      await saveAuthSessionForProfile('local', addrA, regA.session, backendA);
      await saveAuthSessionForProfile('local', addrB, regB.session, backendB);

      const storeA = createDurableStore(
        backendA,
        getScopedStoreKey('local', addrA, regA.session.businessId),
      );
      const storeB = createDurableStore(
        backendB,
        getScopedStoreKey('local', addrB, regB.session.businessId),
      );

      let snapA = (await storeA.loadOrSeed()).ok
        ? createCleanBusinessSnapshot({ serverUrl: addrA })
        : createCleanBusinessSnapshot({ serverUrl: addrA });
      let snapB = (await storeB.loadOrSeed()).ok
        ? createCleanBusinessSnapshot({ serverUrl: addrB })
        : createCleanBusinessSnapshot({ serverUrl: addrB });
      await storeA.persistSnapshot(snapA);
      await storeB.persistSnapshot(snapB);

      // Keep both clients subscribed to real-time SSE updates (auto-pull without manual refresh)
      let bSawCreate = false;
      let aSawEdit = false;
      let resolveBCreate!: () => void;
      let resolveAEdit!: () => void;
      const bCreateDone = new Promise<void>((r) => {
        resolveBCreate = r;
      });
      const aEditDone = new Promise<void>((r) => {
        resolveAEdit = r;
      });

      const subB = subscribeToRealtimeUpdates(regB.session, async () => {
        const pulled = await pullRemoteBusinessState(regB.session, snapB);
        if (pulled.ok) {
          snapB = pulled.snapshot;
          await storeB.persistSnapshot(snapB);
          if (snapB.accounts.some((a) => a.id === 'acc-bi-1' && a.name === 'Bidirectional Traders')) {
            bSawCreate = true;
            resolveBCreate();
          }
        }
      });

      const subA = subscribeToRealtimeUpdates(regA.session, async () => {
        const pulled = await pullRemoteBusinessState(regA.session, snapA);
        if (pulled.ok) {
          snapA = pulled.snapshot;
          await storeA.persistSnapshot(snapA);
          if (
            snapA.accounts.some(
              (a) => a.id === 'acc-bi-1' && a.name === 'Bidirectional Traders Pvt Ltd',
            )
          ) {
            aSawEdit = true;
            resolveAEdit();
          }
        }
      });

      try {
        await new Promise((r) => setTimeout(r, 80));

        // 1. Client A creates a customer -> Client B receives it without manual refresh
        snapA.pendingMutations.push({
          mutationId: createMutationId(),
          baseGeneration: snapA.dataGeneration,
          kind: 'upsertAccount',
          payload: {
            record: {
              id: 'acc-bi-1',
              name: 'Bidirectional Traders',
              nickname: 'BT',
              group: 'Debtors',
              phoneNumbers: ['9876543210'],
              openingBalancePaise: 0,
              isFavorite: true,
            },
            openingBalancePaise: 0,
          },
        });
        const flushA1 = await flushPendingMutationsToServer(regA.session, snapA);
        assert.equal(flushA1.status, 'synced');
        snapA = flushA1.snapshot;
        await storeA.persistSnapshot(snapA);

        await Promise.race([
          bCreateDone,
          new Promise((_, rej) => setTimeout(() => rej(new Error('Timeout waiting for Client B SSE create')), 2000)),
        ]);
        assert.equal(bSawCreate, true);
        assert.equal(snapB.accounts.length, 1);
        assert.equal(snapB.accounts[0].id, 'acc-bi-1');
        assert.equal(snapB.accounts[0].name, 'Bidirectional Traders');

        // 2. Client B edits the customer -> Client A receives the update without manual refresh
        const editedRecord = {
          ...snapB.accounts[0],
          name: 'Bidirectional Traders Pvt Ltd',
        };
        snapB.pendingMutations.push({
          mutationId: createMutationId(),
          baseGeneration: snapB.dataGeneration,
          kind: 'upsertAccount',
          payload: {
            record: editedRecord,
            openingBalancePaise: 0,
          },
        });
        const flushB1 = await flushPendingMutationsToServer(regB.session, snapB);
        assert.equal(flushB1.status, 'synced');
        snapB = flushB1.snapshot;
        await storeB.persistSnapshot(snapB);

        await Promise.race([
          aEditDone,
          new Promise((_, rej) => setTimeout(() => rej(new Error('Timeout waiting for Client A SSE edit')), 2000)),
        ]);
        assert.equal(aSawEdit, true);
        assert.equal(snapA.accounts.length, 1);
        assert.equal(snapA.accounts[0].id, 'acc-bi-1');
        assert.equal(snapA.accounts[0].name, 'Bidirectional Traders Pvt Ltd');

        // 3. Switching Client A from localhost to 127.0.0.1 keeps the same business & session
        const nextProfiles: ConnectionProfilesState = {
          activeProfile: 'local',
          localUrl: addrB,
          officeUrl: 'https://203.0.113.10',
        };
        await saveConnectionProfiles(nextProfiles, backendA);
        const reloadedProfiles = await loadConnectionProfiles(backendA);
        assert.equal(reloadedProfiles.localUrl, addrB);
        const reloadedSessionA = await loadAuthSessionForProfile('local', addrB, backendA);
        assert.ok(reloadedSessionA);
        assert.equal(reloadedSessionA.businessId, 'main-biz');
        assert.equal(reloadedSessionA.serverUrl, addrB);
      } finally {
        subA.close();
        subB.close();
      }

      // 4. Change queued during a disconnect reaches the server exactly once after reconnecting
      await srv.stop();
      const queuedMutation = {
        mutationId: createMutationId(),
        baseGeneration: snapA.dataGeneration,
        kind: 'upsertAccount',
        payload: {
          record: {
            id: 'acc-offline-1',
            name: 'Queued Offline Party',
            nickname: '',
            group: 'Creditors',
            phoneNumbers: [],
            openingBalancePaise: 0,
            isFavorite: false,
          },
          openingBalancePaise: 0,
        },
      };
      snapA.pendingMutations = [queuedMutation];
      await storeA.persistSnapshot(snapA);

      // While disconnected, flush keeps it queued as pending
      const offlineFlush = await flushPendingMutationsToServer(regA.session, snapA);
      assert.equal(offlineFlush.status, 'pending');
      assert.equal(offlineFlush.snapshot.pendingMutations.length, 1);

      // Reconnect: start server back up on the SAME disposable DB and flush twice (retry safety)
      const srvReconnected = createAkhataServer({ dbPath: disposableDbPath, host: '0.0.0.0' });
      try {
        const port2 = await srvReconnected.start(0);
        const reconnectedSessionA = { ...regA.session, serverUrl: `http://localhost:${port2}` };
        const flush1 = await flushPendingMutationsToServer(reconnectedSessionA, snapA);
        assert.equal(flush1.status, 'synced');
        assert.equal(flush1.snapshot.pendingMutations.length, 0);
        assert.equal(
          flush1.snapshot.accounts.filter((a) => a.id === 'acc-offline-1').length,
          1,
        );

        // Retrying the exact same queued mutationId again must remain idempotent (still 1 record)
        const snapRetry = {
          ...flush1.snapshot,
          pendingMutations: [queuedMutation],
        };
        const flush2 = await flushPendingMutationsToServer(reconnectedSessionA, snapRetry);
        assert.equal(flush2.status, 'synced');
        assert.equal(
          flush2.snapshot.accounts.filter((a) => a.id === 'acc-offline-1').length,
          1,
        );
      } finally {
        await srvReconnected.stop();
      }
    } finally {
      await srv.stop();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
