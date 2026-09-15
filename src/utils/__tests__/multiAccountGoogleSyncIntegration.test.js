import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DB } from '../db.js';
import {
  getGoogleUserProfile,
  setGoogleUserProfile,
  getSyncState,
  switchUserSyncSession,
  isAutoSyncEnabled,
  setAutoSyncEnabled,
  logoutFromGoogle,
  getActiveUser
} from '../googleDriveSync.js';
import { exportFullDatabasePackage, restoreFullDatabasePackage } from '../backupEngine.js';

const storageMap = new Map();
if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = {
    getItem: (k) => storageMap.get(k) || null,
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
    clear: () => storageMap.clear()
  };
}

describe('Multi-Account Google Sync & Auto-Restore Integration', () => {
  beforeEach(async () => {
    localStorage.clear();
    DB.clearMemoryCache();
    logoutFromGoogle();
    vi.clearAllTimers();
  });

  it('maintains strict profile and sync state isolation across multiple accounts', async () => {
    // 1. User "alice" logs in and connects Google
    DB.setCurrentUser('alice');
    expect(getActiveUser()).toBe('alice');

    const aliceProfile = {
      id: 'g-alice-123',
      name: 'alice',
      email: 'alice@familyoffice.com',
      picture: 'https://lh3.google.com/alice.png'
    };
    setGoogleUserProfile(aliceProfile, 'alice');
    setAutoSyncEnabled(true, 'alice');

    // Verify Alice's state
    const aliceState = getSyncState('alice');
    expect(aliceState.isConnected).toBe(true);
    expect(aliceState.userProfile.email).toBe('alice@familyoffice.com');

    // 2. Alice adds stock investments to her vault
    await DB.loadAll('alice');
    await DB.set('stocks', [
      { id: 'stk_1', symbol: 'RELIANCE', shares: 100, price: 2500 }
    ]);
    const aliceDbExport = exportFullDatabasePackage();
    expect(aliceDbExport.exportedBy).toBe('alice');
    expect(aliceDbExport.data.tables.stocks.length).toBe(1);

    // 3. User switches / logs out of Alice, and user "bob" signs in / creates account
    switchUserSyncSession('bob');
    DB.setCurrentUser('bob');
    expect(getActiveUser()).toBe('bob');

    // Bob should NOT inherit Alice's Google Sync state or profile!
    const bobState = getSyncState('bob');
    expect(bobState.isConnected).toBe(false);
    expect(bobState.userProfile).toBeNull();

    // 4. Bob connects his own Google account
    const bobProfile = {
      id: 'g-bob-456',
      name: 'bob',
      email: 'bob@enterprise.com',
      picture: 'https://lh3.google.com/bob.png'
    };
    setGoogleUserProfile(bobProfile, 'bob');
    setAutoSyncEnabled(true, 'bob');

    const bobUpdatedState = getSyncState('bob');
    expect(bobUpdatedState.isConnected).toBe(true);
    expect(bobUpdatedState.userProfile.email).toBe('bob@enterprise.com');

    // 5. Verify Alice's stored Google profile is still intact and isolated
    const aliceCheck = getGoogleUserProfile('alice');
    expect(aliceCheck).not.toBeNull();
    expect(aliceCheck.email).toBe('alice@familyoffice.com');

    // 6. Switch back to Alice
    switchUserSyncSession('alice');
    DB.setCurrentUser('alice');
    const aliceRestoredState = getSyncState('alice');
    expect(aliceRestoredState.isConnected).toBe(true);
    expect(aliceRestoredState.userProfile.email).toBe('alice@familyoffice.com');
  });

  it('correctly exports, verifies, and restores portfolio packages on cross-account restore', async () => {
    // Simulate user "aditya" cloud backup package
    const mockCloudPackage = {
      schemaVersion: '2.0.0',
      app: 'MyCFO Private Wealth Operating System',
      exportedAt: new Date().toISOString(),
      exportedBy: 'aditya',
      totalRecords: 3,
      data: {
        tables: {
          owners: [{ id: 'owner_1', name: 'Aditya Singhania', relationship: 'Self', is_primary: 1, age: 38 }],
          mf: [{ id: 'mf_1', scheme_name: 'Mirae Asset Large Cap', units: 500, nav: 95.5 }],
          fd: [{ id: 'fd_1', bank_name: 'HDFC Bank', principal: 1000000, interest_rate: 7.5 }]
        },
        settings: {
          family_office_profile: { entityName: 'Singhania Family Office' }
        }
      }
    };

    // User signs in with Google as "aditya" on a new device
    DB.setCurrentUser('aditya');
    await DB.loadAll('aditya');

    // Restore full cloud database package
    const restoreResult = await restoreFullDatabasePackage(mockCloudPackage);
    expect(restoreResult.restoredTablesCount).toBe(3);
    expect(restoreResult.restoredRecordsCount).toBe(3);

    // Verify restored records in DB
    const owners = DB.get('owners');
    expect(owners.length).toBe(1);
    expect(owners[0].name).toBe('Aditya Singhania');

    const mfs = DB.get('mf');
    expect(mfs.length).toBe(1);
    expect(mfs[0].scheme_name).toBe('Mirae Asset Large Cap');

    const fds = DB.get('fd');
    expect(fds.length).toBe(1);
    expect(fds[0].principal).toBe(1000000);

    const profileObj = DB.getObj('family_office_profile');
    expect(profileObj.entityName).toBe('Singhania Family Office');
  });

  it('properly cleans up session on Google disconnect without affecting other users', async () => {
    DB.setCurrentUser('charlie');
    setGoogleUserProfile({ email: 'charlie@gmail.com', name: 'charlie' }, 'charlie');

    DB.setCurrentUser('david');
    setGoogleUserProfile({ email: 'david@gmail.com', name: 'david' }, 'david');

    expect(getGoogleUserProfile('charlie').email).toBe('charlie@gmail.com');
    expect(getGoogleUserProfile('david').email).toBe('david@gmail.com');

    // Logout charlie
    DB.setCurrentUser('charlie');
    logoutFromGoogle('charlie');

    expect(getGoogleUserProfile('charlie')).toBeNull();
    // David should remain connected
    expect(getGoogleUserProfile('david')).not.toBeNull();
    expect(getGoogleUserProfile('david').email).toBe('david@gmail.com');
  });
});
