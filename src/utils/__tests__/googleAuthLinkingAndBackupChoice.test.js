import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DB } from '../db.js';
import {
  isGoogleBackupImportedOnSystem,
  markGoogleBackupImportedOnSystem,
  resetGoogleBackupImportedOnSystem,
  completeGoogleBackupImport
} from '../googleDriveSync.js';

const storageMap = new Map();
if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = {
    getItem: (k) => storageMap.get(k) || null,
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
    clear: () => storageMap.clear()
  };
}

describe('Google Auth Linking & One-Time System Cloud Backup Import', () => {
  beforeEach(() => {
    localStorage.clear();
    DB.clearMemoryCache();
  });

  describe('1. Web Registry Email & Username Dual-Auth Linking', () => {
    it('allows user registration with an email and login via either username or email', async () => {
      const regRes = await DB.registerWebUser({
        username: 'JohnDoe',
        email: 'john.doe@example.com',
        password: 'securePassword123'
      });
      expect(regRes.success).toBe(true);

      // Login using username
      const loginByUsername = await DB.loginWebUser({
        username: 'JohnDoe',
        password: 'securePassword123'
      });
      expect(loginByUsername.success).toBe(true);
      expect(loginByUsername.username).toBe('JohnDoe');

      // Login using email
      const loginByEmail = await DB.loginWebUser({
        username: 'john.doe@example.com',
        password: 'securePassword123'
      });
      expect(loginByEmail.success).toBe(true);
      expect(loginByEmail.username).toBe('JohnDoe');
    });

    it('links Google Sign-In to an existing email account seamlessly', async () => {
      // Step 1: User creates account with email & password
      await DB.registerWebUser({
        username: 'FinanceGuru',
        email: 'guru@familyoffice.com',
        password: 'password999'
      });

      // Step 2: User clicks "Sign In With Google" using guru@familyoffice.com
      const googleRes = await DB.googleAuthWebUser({
        googleProfile: {
          id: 'google_uid_987654',
          email: 'guru@familyoffice.com',
          name: 'Finance Guru'
        }
      });

      expect(googleRes.success).toBe(true);
      expect(googleRes.username).toBe('FinanceGuru');
      expect(googleRes.isNewUser).toBe(false);

      // Verify the active current user is set to the linked vault
      expect(DB.getCurrentUser()).toBe('FinanceGuru');
    });

    it('creates a fresh vault when a brand new Google user signs in', async () => {
      const googleRes = await DB.googleAuthWebUser({
        googleProfile: {
          id: 'google_uid_new_111',
          email: 'newuser@invest.in',
          name: 'New Investor'
        }
      });

      expect(googleRes.success).toBe(true);
      expect(googleRes.username).toBe('New Investor');
      expect(googleRes.isNewUser).toBe(true);
      expect(DB.getCurrentUser()).toBe('New Investor');
    });
  });

  describe('2. System-Level One-Time Import Tracking Flag', () => {
    it('detects un-imported status for a new Google account on this system', () => {
      const email = 'client@wealth.com';
      expect(isGoogleBackupImportedOnSystem(email)).toBe(false);
    });

    it('marks and persists system import status correctly', () => {
      const email = 'client@wealth.com';
      markGoogleBackupImportedOnSystem(email);
      expect(isGoogleBackupImportedOnSystem(email)).toBe(true);

      resetGoogleBackupImportedOnSystem(email);
      expect(isGoogleBackupImportedOnSystem(email)).toBe(false);
    });
  });

  describe('3. completeGoogleBackupImport Helper', () => {
    it('initializes a fresh vault and marks system import complete when user skips backup', async () => {
      const accountId = 'user@fresh.com';
      const username = 'FreshUser';

      const res = await completeGoogleBackupImport({
        username,
        accountId,
        skipRestore: true
      });

      expect(res.success).toBe(true);
      expect(res.restored).toBe(false);
      expect(isGoogleBackupImportedOnSystem(accountId)).toBe(true);
      expect(isGoogleBackupImportedOnSystem(username)).toBe(true);

      // Ensure primary owner was created
      const owners = DB.get('owners');
      expect(owners.length).toBeGreaterThan(0);
      expect(owners[0].name).toBe(username);
    });
  });

  describe('4. Strict Per-Account Data & Table Isolation', () => {
    it('ensures User A and User B have completely separate tables and zero data leakage', async () => {
      // User A logs in and adds stocks and mutual funds
      await DB.registerWebUser({ username: 'Alice', email: 'alice@google.com', password: 'password123' });
      DB.setCurrentUser('Alice');
      await DB.loadAll('Alice');
      await DB.set('stocks', [{ id: 's1', symbol: 'TCS', qty: 10, cmp: 4000 }]);
      await DB.set('mf', [{ id: 'mf1', schemeName: 'HDFC Top 100', units: 100, nav: 950 }]);

      expect(DB.get('stocks').length).toBe(1);
      expect(DB.get('stocks')[0].symbol).toBe('TCS');
      expect(DB.get('mf').length).toBe(1);

      // User B logs in
      await DB.registerWebUser({ username: 'Bob', email: 'bob@google.com', password: 'password456' });
      DB.setCurrentUser('Bob');
      await DB.loadAll('Bob');

      // Bob MUST have empty tables and Bob as the primary owner
      expect(DB.get('stocks')).toEqual([]);
      expect(DB.get('mf')).toEqual([]);
      expect(DB.get('loans')).toEqual([]);
      expect(DB.get('insurance')).toEqual([]);
      const bobOwners = DB.get('owners');
      expect(bobOwners.length).toBe(1);
      expect(bobOwners[0].name).toBe('Bob');

      // Bob adds a loan
      await DB.set('loans', [{ id: 'l1', name: 'Home Loan', current_outstanding: 5000000 }]);
      expect(DB.get('loans').length).toBe(1);

      // Switch back to Alice
      DB.setCurrentUser('Alice');
      await DB.loadAll('Alice');

      // Alice's data remains intact, with 0 loans from Bob
      expect(DB.get('stocks').length).toBe(1);
      expect(DB.get('stocks')[0].symbol).toBe('TCS');
      expect(DB.get('loans')).toEqual([]);
    });
  });
});
