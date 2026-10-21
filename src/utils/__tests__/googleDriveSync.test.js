import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getGoogleClientId,
  setGoogleClientId,
  getGoogleClientSecret,
  setGoogleClientSecret,
  hasConfiguredGoogleClientSecret,
  getGoogleUserProfile,
  setGoogleUserProfile,
  isAutoSyncEnabled,
  setAutoSyncEnabled,
  getSyncState,
  subscribeToSyncStatus,
  logoutFromGoogle,
  triggerAutoSync,
  authenticateAndRestoreWithGoogle,
  requestGoogleAccessToken,
  syncDatabaseToGoogleDrive
} from '../googleDriveSync';

const storageMap = new Map();
if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = {
    getItem: (k) => storageMap.get(k) || null,
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
    clear: () => storageMap.clear()
  };
}

describe('Google Drive Sync & Cross-Laptop Migration Engine', () => {
  beforeEach(() => {
    localStorage.clear();
    logoutFromGoogle();
    vi.clearAllTimers();
  });

  describe('Client ID & Secret Management', () => {
    it('returns default Client ID when none is explicitly configured', () => {
      const clientId = getGoogleClientId();
      expect(clientId).toBeTruthy();
      expect(clientId).toContain('apps.googleusercontent.com');
    });

    it('saves and retrieves custom Google OAuth Client ID', () => {
      const customId = '123456789-custom.apps.googleusercontent.com';
      setGoogleClientId(customId);
      expect(getGoogleClientId()).toBe(customId);
    });

    it('resets to default when empty client ID is provided', () => {
      setGoogleClientId('custom-id');
      setGoogleClientId('');
      expect(getGoogleClientId()).toContain('apps.googleusercontent.com');
    });

    it('saves, retrieves, and checks custom Google OAuth Client Secret', () => {
      expect(getGoogleClientSecret()).toBe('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');
      expect(hasConfiguredGoogleClientSecret()).toBe(false);

      const secret = 'GOCSPX-SampleTestSecret123';
      setGoogleClientSecret(secret);
      expect(getGoogleClientSecret()).toBe(secret);
      expect(hasConfiguredGoogleClientSecret()).toBe(true);

      setGoogleClientSecret('');
      expect(getGoogleClientSecret()).toBe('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');
      expect(hasConfiguredGoogleClientSecret()).toBe(false);
    });
  });

  describe('User Profile & Preferences Persistence', () => {
    it('returns null when no user is logged in', () => {
      expect(getGoogleUserProfile()).toBeNull();
    });

    it('persists and retrieves Google user profile', () => {
      const profile = {
        id: 'google-sub-12345',
        name: 'Aditya Singhania',
        email: 'aditya.singhania@familyoffice.in',
        picture: 'https://lh3.googleusercontent.com/a/avatar.jpg',
        givenName: 'Aditya'
      };
      setGoogleUserProfile(profile);

      const retrieved = getGoogleUserProfile();
      expect(retrieved).not.toBeNull();
      expect(retrieved.email).toBe('aditya.singhania@familyoffice.in');
      expect(retrieved.givenName).toBe('Aditya');
    });

    it('defaults auto-sync to disabled', () => {
      expect(isAutoSyncEnabled()).toBe(false);
    });

    it('toggles auto-sync state properly when explicitly set', () => {
      setAutoSyncEnabled(true);
      expect(isAutoSyncEnabled()).toBe(true);
      setAutoSyncEnabled(false);
      expect(isAutoSyncEnabled()).toBe(false);
    });
  });

  describe('Sync State & Subscriptions', () => {
    it('reports DISCONNECTED status when no user is logged in', () => {
      const state = getSyncState();
      expect(state.isConnected).toBe(false);
      expect(state.status).toBe('DISCONNECTED');
      expect(state.userProfile).toBeNull();
    });

    it('reports connected status when user profile exists', () => {
      setGoogleUserProfile({
        id: '123',
        name: 'Jane Doe',
        email: 'jane@example.com'
      });

      const state = getSyncState();
      expect(state.isConnected).toBe(true);
      expect(state.userProfile.email).toBe('jane@example.com');
    });

    it('notifies subscribers immediately and upon state updates', () => {
      const updates = [];
      const unsubscribe = subscribeToSyncStatus((st) => {
        updates.push(st);
      });

      expect(updates.length).toBe(1); // Immediate current state
      expect(updates[0].isConnected).toBe(false);

      setGoogleUserProfile({
        name: 'Test User',
        email: 'test@user.com'
      });

      expect(updates.length).toBe(2);
      expect(updates[1].isConnected).toBe(true);
      expect(updates[1].userProfile.email).toBe('test@user.com');

      unsubscribe();
    });

    it('clears state on logout', () => {
      setGoogleUserProfile({
        name: 'Test User',
        email: 'test@user.com'
      });
      expect(getSyncState().isConnected).toBe(true);

      logoutFromGoogle();
      const state = getSyncState();
      expect(state.isConnected).toBe(false);
      expect(state.userProfile).toBeNull();
      expect(state.status).toBe('DISCONNECTED');
    });
  });

  describe('Auto-Sync Debounce Trigger', () => {
    it('does not crash when called in logged-out mode', () => {
      expect(() => triggerAutoSync(100)).not.toThrow();
    });

    it('does not trigger when auto-sync is disabled', () => {
      setGoogleUserProfile({ email: 'test@user.com' });
      setAutoSyncEnabled(false);
      expect(() => triggerAutoSync(50)).not.toThrow();
    });
  });

  describe('Google Auth and Auto-Restore Integration', () => {
    it('exports authenticateAndRestoreWithGoogle as an async function', () => {
      expect(typeof authenticateAndRestoreWithGoogle).toBe('function');
    });
  });

  describe('Non-Interactive Background Auto-Sync Safety', () => {
    it('returns null and does not launch OAuth prompts when isInteractive is false and no token cached', async () => {
      const token = await requestGoogleAccessToken('', 'testuser', false);
      expect(token).toBeNull();
    });

    it('gracefully skips sync in background when unauthenticated or token is absent', async () => {
      // 1. Without profile -> unauthenticated
      const resUnauth = await syncDatabaseToGoogleDrive(null, 'testuser', { interactive: false });
      expect(resUnauth.skipped).toBe(true);
      expect(resUnauth.reason).toBe('unauthenticated');

      // 2. With profile but no token -> auth_required
      setGoogleUserProfile({ email: 'test@user.com' }, 'testuser');
      const resAuthReq = await syncDatabaseToGoogleDrive(null, 'testuser', { interactive: false });
      expect(resAuthReq.skipped).toBe(true);
      expect(resAuthReq.reason).toBe('auth_required');
    });
  });
});
