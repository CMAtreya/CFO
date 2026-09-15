import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DB } from '../db.js';

const storageMap = new Map();
if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = {
    getItem: (k) => storageMap.get(k) || null,
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
    clear: () => storageMap.clear(),
    key: (i) => Array.from(storageMap.keys())[i] || null,
    get length() {
      return storageMap.size;
    }
  };
}

describe('Strict 1-to-1 Email Account Policy & Permanent Account Deletion', () => {
  beforeEach(() => {
    localStorage.clear();
    DB.clearMemoryCache();
  });

  describe('1. Strict 1 Email = 1 Account Policy (Registration)', () => {
    it('prevents multiple accounts from registering with the exact same email address', async () => {
      const res1 = await DB.registerWebUser({
        username: 'UserOne',
        email: 'investor@familyoffice.com',
        password: 'password123'
      });
      expect(res1.success).toBe(true);

      // Attempt second registration with same email under a different username
      const res2 = await DB.registerWebUser({
        username: 'UserTwo',
        email: 'investor@familyoffice.com',
        password: 'password456'
      });
      expect(res2.success).toBe(false);
      expect(res2.error).toContain('already exists');
    });

    it('prevents registering when username equals an existing registered email', async () => {
      const res1 = await DB.registerWebUser({
        username: 'testuser',
        email: 'test@example.com',
        password: 'password123'
      });
      expect(res1.success).toBe(true);

      // Attempt to register with username matching the email
      const res2 = await DB.registerWebUser({
        username: 'test@example.com',
        password: 'password456'
      });
      expect(res2.success).toBe(false);
      expect(res2.error).toContain('already exists');
    });
  });

  describe('2. Strict Google Account 1-to-1 Association & Isolation', () => {
    it('does not latch onto an unrelated account just because display names match', async () => {
      // User 1 registers with display name "Alexander" and email alex@one.com
      await DB.registerWebUser({
        username: 'Alexander',
        email: 'alex@one.com',
        password: 'password123'
      });
      DB.setCurrentUser('Alexander');
      await DB.set('stocks', [{ id: 's1', symbol: 'RELIANCE', qty: 100 }]);

      // Google user signs in with display name "Alexander" but DIFFERENT email alex@two.com
      const googleRes = await DB.googleAuthWebUser({
        googleProfile: {
          id: 'google_uid_alex2',
          email: 'alex@two.com',
          name: 'Alexander'
        }
      });

      expect(googleRes.success).toBe(true);
      expect(googleRes.isNewUser).toBe(true);
      // New user receives an isolated unique username, not stealing Alexander's account
      expect(googleRes.username).not.toBe('Alexander');
      expect(googleRes.username).toContain('Alexander');

      // The new user must have empty stocks
      expect(DB.get('stocks')).toEqual([]);

      // Switching back to original Alexander verifies his data is intact and separate
      DB.setCurrentUser('Alexander');
      expect(DB.get('stocks').length).toBe(1);
      expect(DB.get('stocks')[0].symbol).toBe('RELIANCE');
    });

    it('rejects Google sign-in if email is already linked to a different Google ID', async () => {
      // User connects initially with Google ID A
      const firstGoogle = await DB.googleAuthWebUser({
        googleProfile: {
          id: 'google_uid_AAA',
          email: 'chief@cfo.org',
          name: 'Chief Officer'
        }
      });
      expect(firstGoogle.success).toBe(true);

      // Another Google session attempts to authenticate same email with a DIFFERENT Google ID BBB
      const secondGoogle = await DB.googleAuthWebUser({
        googleProfile: {
          id: 'google_uid_BBB',
          email: 'chief@cfo.org',
          name: 'Chief Officer'
        }
      });

      expect(secondGoogle.success).toBe(false);
      expect(secondGoogle.error).toContain('already associated with a different Google account');
    });
  });

  describe('3. Permanent Account Deletion & Vault Purging', () => {
    it('completely deletes an account from the registry and wipes all partitioned localStorage data', async () => {
      // 1. Create account and populate portfolio data
      const reg = await DB.registerWebUser({
        username: 'DeleteMeUser',
        email: 'deleteme@example.com',
        password: 'mypassword123'
      });
      expect(reg.success).toBe(true);

      DB.setCurrentUser('DeleteMeUser');
      await DB.loadAll('DeleteMeUser');
      await DB.set('stocks', [{ id: 'stk_1', symbol: 'INFY', qty: 50 }]);
      await DB.set('loans', [{ id: 'ln_1', name: 'Car Loan', current_outstanding: 200000 }]);

      expect(DB.get('stocks').length).toBe(1);
      expect(DB.get('loans').length).toBe(1);

      // Verify user is in registry
      const registryKey = 'mycfo_web_users_registry';
      let users = JSON.parse(localStorage.getItem(registryKey) || '[]');
      expect(users.some(u => u.username === 'DeleteMeUser')).toBe(true);

      // 2. Execute deleteAccount
      const delRes = await DB.deleteAccount('DeleteMeUser');
      expect(delRes.success).toBe(true);

      // 3. Verify user is removed from registry
      users = JSON.parse(localStorage.getItem(registryKey) || '[]');
      expect(users.some(u => u.username === 'DeleteMeUser')).toBe(false);

      // 4. Verify user's partitioned localStorage keys are completely deleted
      const safeKey = 'deletemeuser';
      expect(localStorage.getItem(`mycfo_u_${safeKey}_stocks`)).toBe(null);
      expect(localStorage.getItem(`mycfo_u_${safeKey}_loans`)).toBe(null);
      expect(localStorage.getItem(`mycfo_u_${safeKey}_owners`)).toBe(null);
      expect(localStorage.getItem('mycfo_current_user')).toBe(null);

      // 5. Verify attempting to login to deleted account fails
      const loginAttempt = await DB.loginWebUser({
        username: 'DeleteMeUser',
        password: 'mypassword123'
      });
      expect(loginAttempt.success).toBe(false);
    });

    it('requires correct password when password validation option is passed', async () => {
      await DB.registerWebUser({
        username: 'ProtectedUser',
        email: 'protected@example.com',
        password: 'correctPassword'
      });

      // Attempt deletion with wrong password
      const wrongPassRes = await DB.deleteAccount('ProtectedUser', { password: 'wrongPassword' });
      expect(wrongPassRes.success).toBe(false);
      expect(wrongPassRes.error).toContain('Incorrect password');

      // Attempt deletion with correct password
      const correctPassRes = await DB.deleteAccount('ProtectedUser', { password: 'correctPassword' });
      expect(correctPassRes.success).toBe(true);
    });
  });
});
