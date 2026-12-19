import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createCleanBusinessSnapshot,
} from '../storage';
import {
  changeLoginPasswordOnServer,
  createMutationId,
  flushPendingMutationsToServer,
  listActiveSessions,
  ownerResetUserPasswordOnServer,
  pullRemoteBusinessState,
  redeemAmcKey,
  registerOrLoginBusiness,
  restoreServerSession,
  revokeBusinessSession,
  subscribeToRealtimeUpdates,
  verifyExportWithServer,
} from '../syncClient';

declare const require: (id: string) => unknown;

const fs = require('node:fs') as {
  mkdtempSync: (prefix: string) => string;
  rmSync: (p: string, opts: { recursive: boolean; force: boolean }) => void;
};
const os = require('node:os') as { tmpdir: () => string };
const path = require('node:path') as { join: (...parts: string[]) => string };
const {
  createAkhataServer,
  addOneCalendarYear,
} = require('../../../server/src/server.mjs') as {
  addOneCalendarYear: (fromMs: number) => number;
  createAkhataServer: (opts: {
    dbPath: string;
    host?: string;
    now?: () => number;
  }) => {
    issueAmcKey: (businessId: string) => { key: string };
    start: (port?: number) => Promise<number>;
    stop: () => Promise<void>;
  };
};

describe('Mandatory Auth, Remembered Sessions, & Annual AMC', () => {
  it('defines leap-day calendar year rule accurately', () => {
    const leap2024 = Date.UTC(2024, 1, 29, 10, 0, 0);
    const next2025 = new Date(addOneCalendarYear(leap2024));
    assert.equal(next2025.toISOString().slice(0, 10), '2025-02-28');

    const nonLeap2027 = Date.UTC(2027, 1, 28, 10, 0, 0);
    const next2028 = new Date(addOneCalendarYear(nonLeap2027));
    assert.equal(next2028.toISOString().slice(0, 10), '2028-02-28');

    const leap2028 = Date.UTC(2028, 1, 29, 10, 0, 0);
    const next2029 = new Date(addOneCalendarYear(leap2028));
    assert.equal(next2029.toISOString().slice(0, 10), '2029-02-28');
  });

  it('enforces unauthenticated block, HttpOnly cookies, restart restoration, device logout, session revocation, and business isolation', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akhata-auth-'));
    const dbPath = path.join(tmpDir, 'db.json');
    let serverNow = Date.UTC(2026, 3, 1, 9, 0, 0); // 2026-04-01

    const srv1 = createAkhataServer({
      dbPath,
      host: '127.0.0.1',
      now: () => serverNow,
    });
    const port1 = await srv1.start(0);
    const base1 = `http://127.0.0.1:${port1}`;

    try {
      // 1. Unauthenticated / direct-link access blocked
      const unauthMe = await restoreServerSession(base1);
      assert.equal(unauthMe.ok, false);
      if (!unauthMe.ok) {
        assert.equal(unauthMe.unauthorized, true);
      }
      const unauthPull = await pullRemoteBusinessState(
        {
          token: '',
          businessId: 'biz-1',
          businessName: 'Biz 1',
          username: 'owner',
          role: 'owner',
          serverUrl: base1,
        },
        createCleanBusinessSnapshot({ serverUrl: base1 }),
      );
      assert.equal(unauthPull.ok, false);
      if (!unauthPull.ok) {
        assert.equal(unauthPull.authExpired, true);
      }

      // 2. Register Biz 1 owner & test failed login
      const reg1 = await registerOrLoginBusiness({
        mode: 'register',
        serverUrl: base1,
        businessId: 'biz-1',
        businessName: 'Alpha Enterprises',
        username: 'owner1',
        password: 'correct-password',
        role: 'owner',
      });
      assert.equal(reg1.ok, true);
      if (!reg1.ok) throw new Error('reg1 failed');

      const badLogin = await registerOrLoginBusiness({
        mode: 'login',
        serverUrl: base1,
        businessId: 'biz-1',
        username: 'owner1',
        password: 'wrong-password',
      });
      assert.equal(badLogin.ok, false);

      // Verify HttpOnly cookie returned by /api/auth/login
      const rawLoginRes = await fetch(`${base1}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId: 'biz-1',
          username: 'owner1',
          password: 'correct-password',
          deviceLabel: 'Web Chrome',
        }),
      });
      assert.equal(rawLoginRes.status, 200);
      const setCookie = rawLoginRes.headers.get('set-cookie') ?? '';
      assert.equal(setCookie.includes('akhata_session='), true);
      assert.equal(setCookie.toLowerCase().includes('httponly'), true);
      const webCookie = setCookie.split(';')[0];

      // Second device (Android) logs in separately
      const androidLogin = await registerOrLoginBusiness({
        mode: 'login',
        serverUrl: base1,
        businessId: 'biz-1',
        username: 'owner1',
        password: 'correct-password',
        deviceLabel: 'Android Phone',
      });
      assert.equal(androidLogin.ok, true);
      if (!androidLogin.ok) throw new Error('androidLogin failed');

      // 3. Server restart on the SAME DB file -> both Web cookie and Android token restore
      await srv1.stop();
      const srv2 = createAkhataServer({
        dbPath,
        host: '127.0.0.1',
        now: () => serverNow,
      });
      const port2 = await srv2.start(0);
      const base2 = `http://127.0.0.1:${port2}`;

      try {
        // Web cookie restoration (no Authorization header)
        const webMe = await fetch(`${base2}/api/auth/me`, {
          method: 'GET',
          headers: { Cookie: webCookie },
        });
        assert.equal(webMe.status, 200);

        // Android Bearer restoration
        const androidSession2 = { ...androidLogin.session, serverUrl: base2 };
        const androidRestored = await restoreServerSession(base2, androidSession2.token);
        assert.equal(androidRestored.ok, true);

        // 4. Device-specific logout: Web logs out -> Web cookie rejected, Android stays signed in!
        const webLogout = await fetch(`${base2}/api/auth/logout`, {
          method: 'POST',
          headers: { Cookie: webCookie },
        });
        assert.equal(webLogout.status, 200);

        const webMeAfterLogout = await fetch(`${base2}/api/auth/me`, {
          method: 'GET',
          headers: { Cookie: webCookie },
        });
        assert.equal(webMeAfterLogout.status, 401);

        const androidStillOk = await restoreServerSession(base2, androidSession2.token);
        assert.equal(androidStillOk.ok, true);

        // 5. Admin revoking a compromised session
        const thirdDevice = await registerOrLoginBusiness({
          mode: 'login',
          serverUrl: base2,
          businessId: 'biz-1',
          username: 'owner1',
          password: 'correct-password',
          deviceLabel: 'Lost Tablet',
        });
        assert.equal(thirdDevice.ok, true);
        if (!thirdDevice.ok) throw new Error('thirdDevice failed');

        const sessList = await listActiveSessions(androidSession2);
        assert.equal(sessList.ok, true);
        if (!sessList.ok) throw new Error('listActiveSessions failed');
        const target = sessList.sessions.find((s) => s.deviceLabel === 'Lost Tablet');
        assert.ok(target);
        const revokeRes = await revokeBusinessSession(androidSession2, target.sessionId);
        assert.equal(revokeRes.ok, true);

        const thirdRestored = await restoreServerSession(base2, thirdDevice.session.token);
        assert.equal(thirdRestored.ok, false);

        // 6. Business isolation
        const regBiz2 = await registerOrLoginBusiness({
          mode: 'register',
          serverUrl: base2,
          businessId: 'biz-2',
          businessName: 'Beta Corp',
          username: 'owner2',
          password: 'pw2',
          role: 'owner',
        });
        assert.equal(regBiz2.ok, true);
        if (!regBiz2.ok) throw new Error('regBiz2 failed');

        // Activate biz-1 AMC and save an account; biz-2 stays unactivated/isolated
        const key1 = srv2.issueAmcKey('biz-1').key;
        const key1WrongBiz = await redeemAmcKey(regBiz2.session, key1);
        assert.equal(key1WrongBiz.ok, false);

        const key1Ok = await redeemAmcKey(androidSession2, key1);
        assert.equal(key1Ok.ok, true);

        const snap = createCleanBusinessSnapshot({ serverUrl: base2 });
        snap.pendingMutations.push({
          mutationId: createMutationId(),
          baseGeneration: 1,
          kind: 'upsertAccount',
          payload: {
            record: {
              id: 'acc-1',
              name: 'Secret Alpha Party',
              nickname: '',
              group: 'Debtors',
              phoneNumbers: [],
              openingBalancePaise: 0,
              isFavorite: false,
            },
            openingBalancePaise: 0,
          },
        });
        const flush1 = await flushPendingMutationsToServer(androidSession2, snap);
        assert.equal(flush1.status, 'synced');

        // Biz 2 still cannot access Biz 1's data or exports
        const pull2 = await pullRemoteBusinessState(
          regBiz2.session,
          createCleanBusinessSnapshot({ serverUrl: base2 }),
        );
        assert.equal(pull2.ok, false);
      } finally {
        await srv2.stop();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('enforces single-use AMC activation, early/late renewal, expiry blocking, and automatic SSE restoration across 3 users', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akhata-amc-'));
    const dbPath = path.join(tmpDir, 'db.json');
    let serverNow = Date.UTC(2026, 3, 1, 0, 0, 0); // 2026-04-01T00:00:00Z

    const srv = createAkhataServer({
      dbPath,
      host: '127.0.0.1',
      now: () => serverNow,
    });
    const port = await srv.start(0);
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const ownerReg = await registerOrLoginBusiness({
        mode: 'register',
        serverUrl: baseUrl,
        businessId: 'amc-biz',
        businessName: 'AMC Traders',
        username: 'owner',
        password: 'pw',
        role: 'owner',
      });
      const staff1Reg = await registerOrLoginBusiness({
        mode: 'register',
        serverUrl: baseUrl,
        businessId: 'amc-biz',
        username: 'staff1',
        password: 'pw',
        role: 'staff',
      });
      const staff2Reg = await registerOrLoginBusiness({
        mode: 'register',
        serverUrl: baseUrl,
        businessId: 'amc-biz',
        username: 'staff2',
        password: 'pw',
        role: 'staff',
      });
      assert.equal(ownerReg.ok && staff1Reg.ok && staff2Reg.ok, true);
      if (!ownerReg.ok || !staff1Reg.ok || !staff2Reg.ok) throw new Error('register failed');

      // Staff cannot redeem a key
      const firstKey = srv.issueAmcKey('amc-biz').key;
      const staffAttempt = await redeemAmcKey(staff1Reg.session, firstKey);
      assert.equal(staffAttempt.ok, false);

      // Concurrent duplicate redemption from two requests -> only one succeeds
      const [r1, r2] = await Promise.all([
        redeemAmcKey(ownerReg.session, firstKey),
        redeemAmcKey(ownerReg.session, firstKey),
      ]);
      assert.equal(Number(r1.ok) + Number(r2.ok), 1);
      const firstRes = r1.ok ? r1 : r2;
      if (!firstRes.ok) throw new Error('expected one redemption to succeed');
      assert.equal(firstRes.amc.expiresAt?.slice(0, 10), '2027-04-01');

      // Early renewal while active (2026-04-15) preserves remaining paid days -> 2028-04-01
      serverNow = Date.UTC(2026, 3, 15, 0, 0, 0); // 2026-04-15
      const earlyKey = srv.issueAmcKey('amc-biz').key;
      const earlyRes = await redeemAmcKey(ownerReg.session, earlyKey);
      assert.equal(earlyRes.ok, true);
      if (earlyRes.ok) {
        assert.equal(earlyRes.amc.expiresAt?.slice(0, 10), '2028-04-01');
      }

      // Sign in all 3 users shortly before expiry (2028-03-25), then advance server clock past expiry
      serverNow = Date.UTC(2028, 2, 25, 0, 0, 0); // 2028-03-25
      const oActive = await registerOrLoginBusiness({
        mode: 'login',
        serverUrl: baseUrl,
        businessId: 'amc-biz',
        username: 'owner',
        password: 'pw',
      });
      const s1Active = await registerOrLoginBusiness({
        mode: 'login',
        serverUrl: baseUrl,
        businessId: 'amc-biz',
        username: 'staff1',
        password: 'pw',
      });
      const s2Active = await registerOrLoginBusiness({
        mode: 'login',
        serverUrl: baseUrl,
        businessId: 'amc-biz',
        username: 'staff2',
        password: 'pw',
      });
      assert.equal(oActive.ok && s1Active.ok && s2Active.ok, true);
      if (!oActive.ok || !s1Active.ok || !s2Active.ok) throw new Error('re-login failed');

      // Advance server clock past AMC expiry -> blocks reads, writes, exports while preserving sessions
      serverNow = Date.UTC(2028, 3, 2, 0, 0, 0); // 2028-04-02 (expired!)
      const expiredPull = await pullRemoteBusinessState(
        s1Active.session,
        createCleanBusinessSnapshot({ serverUrl: baseUrl }),
      );
      assert.equal(expiredPull.ok, false);
      if (!expiredPull.ok) {
        assert.equal(expiredPull.amcExpired, true);
      }
      const expiredExport = await verifyExportWithServer(oActive.session);
      assert.equal(expiredExport.ok, false);
      if (!expiredExport.ok) {
        assert.equal(expiredExport.amcExpired, true);
      }

      // All 3 signed-in users open SSE while expired; owner redeems late renewal key -> all 3 restored!
      let restoredCount = 0;
      let resolveAll!: () => void;
      const allRestored = new Promise<void>((r) => {
        resolveAll = r;
      });
      const seen = new Set<string>();
      const onSse = (who: string) => (ev: { event: string; amc?: { isActive: boolean } }) => {
        if (ev.event === 'amc-updated' && ev.amc?.isActive && !seen.has(who)) {
          seen.add(who);
          restoredCount += 1;
          if (restoredCount === 3) resolveAll();
        }
      };

      const sOwner = subscribeToRealtimeUpdates(oActive.session, onSse('owner'));
      const sStaff1 = subscribeToRealtimeUpdates(s1Active.session, onSse('staff1'));
      const sStaff2 = subscribeToRealtimeUpdates(s2Active.session, onSse('staff2'));

      try {
        await new Promise((r) => setTimeout(r, 80));
        // Late renewal from 2028-04-02 -> grants 1 year from redemption (2029-04-02)
        const lateKey = srv.issueAmcKey('amc-biz').key;
        const lateRes = await redeemAmcKey(oActive.session, lateKey);
        assert.equal(lateRes.ok, true);
        if (lateRes.ok) {
          assert.equal(lateRes.amc.expiresAt?.slice(0, 10), '2029-04-02');
        }

        await Promise.race([
          allRestored,
          new Promise((_, rej) =>
            setTimeout(() => rej(new Error('Timeout waiting for all 3 users SSE restore')), 2500),
          ),
        ]);
        assert.equal(restoredCount, 3);

        const postRenewExport = await verifyExportWithServer(s2Active.session);
        assert.equal(postRenewExport.ok, true);
      } finally {
        sOwner.close();
        sStaff1.close();
        sStaff2.close();
      }
    } finally {
      await srv.stop();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('persists login password changes on server across fresh sign-in and server restart', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akhata-pwd-test-'));
    const dbPath = path.join(tmpDir, 'db.json');
    let srv = createAkhataServer({ dbPath });
    let port = await srv.start(0);
    let url = `http://127.0.0.1:${port}`;

    try {
      const ownerReg = await registerOrLoginBusiness({
        serverUrl: url,
        businessId: 'pwd-biz',
        businessName: 'Password Test Biz',
        username: 'owner.one',
        password: 'initial-password-1',
        mode: 'register',
      });
      assert.equal(ownerReg.ok, true);
      if (!ownerReg.ok) return;

      const staffReg = await registerOrLoginBusiness({
        serverUrl: url,
        businessId: 'pwd-biz',
        username: 'staff.one',
        password: 'staff-password-1',
        role: 'staff',
        mode: 'register',
      });
      assert.equal(staffReg.ok, true);
      if (!staffReg.ok) return;

      // Wrong current password must be rejected
      const badChange = await changeLoginPasswordOnServer(staffReg.session, {
        currentPassword: 'wrong-password',
        newPassword: 'staff-password-2',
      });
      assert.equal(badChange.ok, false);

      // Staff changes own password
      const okChange = await changeLoginPasswordOnServer(staffReg.session, {
        currentPassword: 'staff-password-1',
        newPassword: 'staff-password-2',
      });
      assert.equal(okChange.ok, true);

      // Fresh signed-out session in Client 2: old password fails, new password works
      const oldLogin = await registerOrLoginBusiness({
        serverUrl: url,
        businessId: 'pwd-biz',
        username: 'staff.one',
        password: 'staff-password-1',
        mode: 'login',
      });
      assert.equal(oldLogin.ok, false);

      const newLogin = await registerOrLoginBusiness({
        serverUrl: url,
        businessId: 'pwd-biz',
        username: 'staff.one',
        password: 'staff-password-2',
        mode: 'login',
      });
      assert.equal(newLogin.ok, true);

      // Staff cannot call owner-assisted reset
      const staffResetAttempt = await ownerResetUserPasswordOnServer(staffReg.session, {
        targetUsername: 'owner.one',
        newPassword: 'hacked-password',
      });
      assert.equal(staffResetAttempt.ok, false);

      // Owner-assisted reset updates staff password
      const ownerResetRes = await ownerResetUserPasswordOnServer(ownerReg.session, {
        targetUsername: 'staff.one',
        newPassword: 'staff-password-3',
      });
      assert.equal(ownerResetRes.ok, true);

      // Restart test server on the same DB file
      await srv.stop();
      srv = createAkhataServer({ dbPath });
      port = await srv.start(0);
      url = `http://127.0.0.1:${port}`;

      const prevLoginAfterRestart = await registerOrLoginBusiness({
        serverUrl: url,
        businessId: 'pwd-biz',
        username: 'staff.one',
        password: 'staff-password-2',
        mode: 'login',
      });
      assert.equal(prevLoginAfterRestart.ok, false);

      const newLoginAfterRestart = await registerOrLoginBusiness({
        serverUrl: url,
        businessId: 'pwd-biz',
        username: 'staff.one',
        password: 'staff-password-3',
        mode: 'login',
      });
      assert.equal(newLoginAfterRestart.ok, true);
    } finally {
      await srv.stop();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('hardens /api/auth/register, supports owner staff provisioning, and enforces single-writer DB lock', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akhata-sec-test-'));
    const dbPath = path.join(tmpDir, 'db.json');
    const srv = createAkhataServer({ dbPath });
    const port = await srv.start(0);
    const url = `http://127.0.0.1:${port}`;

    try {
      // Single-writer lock: second server on same dbPath must fail while first is running
      const srv2 = createAkhataServer({ dbPath });
      let lockBlocked = false;
      try {
        await srv2.start(0);
      } catch (err) {
        lockBlocked = /already using database/.test(String(err));
      }
      assert.equal(lockBlocked, true);

      // Register initial owner
      const ownerReg = await registerOrLoginBusiness({
        serverUrl: url,
        businessId: 'sec-biz',
        businessName: 'Sec Biz',
        username: 'arya',
        password: 'owner-secret-1',
        mode: 'register',
      });
      assert.equal(ownerReg.ok, true);
      if (!ownerReg.ok) return;

      // Existing account cannot be hijacked via /api/auth/register
      const hijackRes = await registerOrLoginBusiness({
        serverUrl: url,
        businessId: 'sec-biz',
        username: 'arya',
        password: 'wrong-password',
        mode: 'register',
      });
      assert.equal(hijackRes.ok, false);

      // Unauthenticated caller cannot grant itself owner on an existing business
      const rogueOwnerRes = await registerOrLoginBusiness({
        serverUrl: url,
        businessId: 'sec-biz',
        username: 'rogue',
        password: 'rogue-password',
        role: 'owner',
        mode: 'register',
      });
      assert.equal(rogueOwnerRes.ok, false);

      // Owner-only POST /api/auth/users provisions staff
      const provRes = await fetch(`${url}/api/auth/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerReg.session.token}`,
        },
        body: JSON.stringify({ username: 'jimmy', password: 'jimmy-password-1' }),
      });
      assert.equal(provRes.status, 201);

      const staffLogin = await registerOrLoginBusiness({
        serverUrl: url,
        businessId: 'sec-biz',
        username: 'jimmy',
        password: 'jimmy-password-1',
        mode: 'login',
      });
      assert.equal(staffLogin.ok, true);
      if (!staffLogin.ok) return;
      assert.equal(staffLogin.session.role, 'staff');

      // Staff cannot provision another user
      const staffProvRes = await fetch(`${url}/api/auth/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${staffLogin.session.token}`,
        },
        body: JSON.stringify({ username: 'extra', password: 'extra-password-1' }),
      });
      assert.equal(staffProvRes.status, 403);
    } finally {
      await srv.stop();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
