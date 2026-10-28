// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Google Account Sign-In, Auto Google Drive Cloud Sync & Restore Engine
// ═══════════════════════════════════════════════════════════════════════════════

import { DB } from './db.js';
import { exportFullDatabasePackage, restoreFullDatabasePackage, BACKUP_TABLES } from './backupEngine.js';

const STORAGE_KEY_CLIENT_ID = 'mycfo_google_client_id';
const STORAGE_KEY_CLIENT_SECRET = 'mycfo_google_client_secret';
const STORAGE_KEY_USER_PROFILE = 'mycfo_google_user_profile';
const STORAGE_KEY_AUTO_SYNC = 'mycfo_google_auto_sync_enabled';
const STORAGE_KEY_LAST_SYNC = 'mycfo_google_last_synced_at';
const STORAGE_KEY_SYNC_META = 'mycfo_google_last_sync_meta';

// Pre-configured default Client ID & Secret (standard drive.file scope)
const DEFAULT_CLIENT_ID = '998585889750-cccfu24rksnfu5gqv6ma482quuot5dja.apps.googleusercontent.com';
const DEFAULT_CLIENT_SECRET = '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';
const GDRIVE_FOLDER_NAME = 'MyCFO Backups';
const GDRIVE_LATEST_SYNC_FILENAME = 'mycfo_latest_cloud_sync.json';
const GDRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email';

const userAccessTokens = new Map(); // normalizedUsername -> { token, expiresAt }
let syncDebounceTimer = null;
let syncListeners = new Set();
let currentSyncStatus = 'IDLE'; // 'IDLE' | 'SYNCING' | 'SYNCED' | 'ERROR' | 'DISCONNECTED'
let lastSyncError = null;

// ─── Multi-User Storage Scoping Helpers ──────────────────────────────────────

export function getActiveUser(customUser = null) {
  if (customUser && typeof customUser === 'string' && customUser.trim().length > 0) {
    return customUser.trim();
  }
  if (typeof DB !== 'undefined' && DB.getCurrentUser) {
    const dbUser = DB.getCurrentUser();
    if (dbUser && typeof dbUser === 'string' && dbUser.trim().length > 0) {
      return dbUser.trim();
    }
  }
  if (typeof localStorage !== 'undefined') {
    const stored = localStorage.getItem('mycfo_current_user');
    if (stored && stored.trim().length > 0) return stored.trim();
  }
  return '';
}

function getUserProfileKey(username = null) {
  const u = getActiveUser(username).toLowerCase();
  return u ? `mycfo_google_user_profile_${u}` : STORAGE_KEY_USER_PROFILE;
}

function getAutoSyncKey(username = null) {
  const u = getActiveUser(username).toLowerCase();
  return u ? `mycfo_google_auto_sync_${u}` : STORAGE_KEY_AUTO_SYNC;
}

function getLastSyncKey(username = null) {
  const u = getActiveUser(username).toLowerCase();
  return u ? `mycfo_google_last_sync_${u}` : STORAGE_KEY_LAST_SYNC;
}

function getLastSyncMetaKey(username = null) {
  const u = getActiveUser(username).toLowerCase();
  return u ? `mycfo_google_sync_meta_${u}` : STORAGE_KEY_SYNC_META;
}

// ─── Event Subscriptions for UI ──────────────────────────────────────────────

export function subscribeToSyncStatus(listener) {
  if (typeof listener === 'function') {
    syncListeners.add(listener);
    // Send immediate current state
    listener(getSyncState());
    return () => syncListeners.delete(listener);
  }
  return () => {};
}

function notifySyncListeners() {
  const state = getSyncState();
  syncListeners.forEach(fn => {
    try { fn(state); } catch (e) { console.error('Error in sync listener:', e); }
  });
}

function setSyncStatus(status, error = null) {
  currentSyncStatus = status;
  lastSyncError = error;
  notifySyncListeners();
}

/**
 * Switch the active Google Drive sync session to a new user account
 */
export function switchUserSyncSession(newUsername = '') {
  if (syncDebounceTimer) {
    clearTimeout(syncDebounceTimer);
    syncDebounceTimer = null;
  }
  currentSyncStatus = 'IDLE';
  lastSyncError = null;
  notifySyncListeners();
}

export function getSyncState(customUser = null) {
  const profile = getGoogleUserProfile(customUser);
  const isConnected = Boolean(profile && profile.email);
  const autoSyncEnabled = isAutoSyncEnabled(customUser);
  const lastSyncedAt = getLastSyncedAt(customUser);
  const lastSyncMeta = getLastSyncMeta(customUser);

  return {
    status: isConnected ? currentSyncStatus : 'DISCONNECTED',
    isConnected,
    userProfile: profile,
    autoSyncEnabled,
    lastSyncedAt,
    lastSyncMeta,
    error: lastSyncError
  };
}

// ─── Google Client ID & Secret Management ────────────────────────────────────

export function getGoogleClientId() {
  if (typeof localStorage !== 'undefined') {
    const custom = localStorage.getItem(STORAGE_KEY_CLIENT_ID);
    if (custom && custom.trim().length > 0) {
      if (custom.includes('qsril31tdq7art385m2ctgj5e9rl9acj') || custom.includes('placeholder')) {
        localStorage.removeItem(STORAGE_KEY_CLIENT_ID);
      } else {
        return custom.trim();
      }
    }
  }
  return DEFAULT_CLIENT_ID;
}

export function setGoogleClientId(clientId) {
  if (typeof localStorage !== 'undefined') {
    if (clientId && clientId.trim().length > 0) {
      localStorage.setItem(STORAGE_KEY_CLIENT_ID, clientId.trim());
    } else {
      localStorage.removeItem(STORAGE_KEY_CLIENT_ID);
    }
  }
  userAccessTokens.clear();
  notifySyncListeners();
}

export function getGoogleClientSecret() {
  if (typeof localStorage !== 'undefined') {
    const custom = localStorage.getItem(STORAGE_KEY_CLIENT_SECRET);
    if (custom && custom.trim().length > 0) {
      if (custom.includes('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')) {
        localStorage.removeItem(STORAGE_KEY_CLIENT_SECRET);
      } else {
        return custom.trim();
      }
    }
  }
  return DEFAULT_CLIENT_SECRET;
}

export function setGoogleClientSecret(clientSecret) {
  if (typeof localStorage !== 'undefined') {
    if (clientSecret && clientSecret.trim().length > 0) {
      localStorage.setItem(STORAGE_KEY_CLIENT_SECRET, clientSecret.trim());
    } else {
      localStorage.removeItem(STORAGE_KEY_CLIENT_SECRET);
    }
  }
  userAccessTokens.clear();
  notifySyncListeners();
}

export function hasConfiguredGoogleClientSecret() {
  if (typeof localStorage !== 'undefined') {
    const custom = localStorage.getItem(STORAGE_KEY_CLIENT_SECRET);
    return Boolean(custom && custom.trim().length > 0);
  }
  return false;
}

// ─── User Profile & Preferences Persistence (Per-Account Isolated) ───────────

export function getGoogleUserProfile(customUser = null) {
  if (typeof localStorage !== 'undefined') {
    try {
      const key = getUserProfileKey(customUser);
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);

      // Backwards compatibility fallback only if no specific user account is targeted
      const u = getActiveUser(customUser);
      if (!u && !customUser) {
        const legacy = localStorage.getItem(STORAGE_KEY_USER_PROFILE);
        if (legacy) return JSON.parse(legacy);
      }
    } catch {}
  }
  return null;
}

export function setGoogleUserProfile(profile, customUser = null) {
  if (typeof localStorage !== 'undefined') {
    const key = getUserProfileKey(customUser);
    if (profile) {
      localStorage.setItem(key, JSON.stringify(profile));
      if (profile.name) {
        localStorage.setItem(`mycfo_google_user_profile_${profile.name.toLowerCase().trim()}`, JSON.stringify(profile));
      }
      localStorage.setItem(STORAGE_KEY_USER_PROFILE, JSON.stringify(profile));
    } else {
      localStorage.removeItem(key);
      const u = getActiveUser(customUser).toLowerCase();
      if (u) {
        localStorage.removeItem(`mycfo_google_user_profile_${u}`);
      }
      localStorage.removeItem(STORAGE_KEY_USER_PROFILE);
    }
  }
  notifySyncListeners();
}

export function isAutoSyncEnabled(customUser = null) {
  // Auto-sync is disabled per user preference. Sync is only performed explicitly on user click.
  if (typeof localStorage !== 'undefined') {
    const key = getAutoSyncKey(customUser);
    const val = localStorage.getItem(key);
    if (val !== null) return val === 'true';

    const legacyVal = localStorage.getItem(STORAGE_KEY_AUTO_SYNC);
    return legacyVal === 'true'; // Default disabled (false)
  }
  return false;
}

export function setAutoSyncEnabled(enabled, customUser = null) {
  if (typeof localStorage !== 'undefined') {
    const key = getAutoSyncKey(customUser);
    localStorage.setItem(key, String(enabled));
    localStorage.setItem(STORAGE_KEY_AUTO_SYNC, String(enabled));
  }
  notifySyncListeners();
}

export function getLastSyncedAt(customUser = null) {
  if (typeof localStorage !== 'undefined') {
    return localStorage.getItem(getLastSyncKey(customUser)) || localStorage.getItem(STORAGE_KEY_LAST_SYNC) || null;
  }
  return null;
}

export function getLastSyncMeta(customUser = null) {
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(getLastSyncMetaKey(customUser)) || localStorage.getItem(STORAGE_KEY_SYNC_META);
      if (raw) return JSON.parse(raw);
    } catch {}
  }
  return null;
}

// ─── Google Identity Services Script Loader ──────────────────────────────────

export function loadGoogleIdentityScript() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return reject(new Error('Window is undefined'));
    if (window.google?.accounts?.oauth2) return resolve(window.google);
    if (typeof document === 'undefined') return reject(new Error('Document is undefined'));

    const existingScript = document.getElementById('google-gis-script');
    if (existingScript) {
      if (window.google?.accounts?.oauth2) return resolve(window.google);
      const timer = setTimeout(() => {
        if (window.google?.accounts?.oauth2) resolve(window.google);
        else reject(new Error('Google Identity Services took too long to load. Please check your internet connection.'));
      }, 10000);
      existingScript.addEventListener('load', () => { clearTimeout(timer); resolve(window.google); });
      existingScript.addEventListener('error', (e) => { clearTimeout(timer); reject(e); });
      return;
    }

    const script = document.createElement('script');
    script.id = 'google-gis-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    const timer = setTimeout(() => {
      if (window.google?.accounts?.oauth2) resolve(window.google);
      else reject(new Error('Failed to load Google Identity Services library. Please check your internet connection.'));
    }, 10000);
    script.onload = () => { clearTimeout(timer); resolve(window.google); };
    script.onerror = () => { clearTimeout(timer); reject(new Error('Failed to load Google Identity Services library. Please check your internet connection.')); };
    document.head.appendChild(script);
  });
}

// ─── Google OAuth Sign-In & Token Acquisition ───────────────────────────────

export async function requestGoogleAccessToken(promptOption = '', customUser = null, isInteractive = true) {
  const userKey = getActiveUser(customUser).toLowerCase();
  let cached = userAccessTokens.get(userKey);
  const now = Date.now();

  if (cached && cached.expiresAt > now + 60000) {
    return cached.token;
  }

  // Check storage for unexpired token from this active session
  if (typeof sessionStorage !== 'undefined') {
    try {
      const stored = sessionStorage.getItem(`mycfo_google_token_${userKey}`) || (typeof localStorage !== 'undefined' ? localStorage.getItem(`mycfo_google_token_${userKey}`) : null);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.token && parsed.expiresAt > now + 60000) {
          cached = parsed;
          userAccessTokens.set(userKey, cached);
          return cached.token;
        }
      }
    } catch {}
  }

  // CRITICAL SAFEGUARD: If this is an automated background action (e.g. auto-sync after saving data),
  // NEVER open a browser window, prompt, or popup!
  if (!isInteractive) {
    console.log(`[GoogleSync] Background auto-sync skipped for '${userKey}': access token expired or not loaded. Interactive sign-in required.`);
    return null;
  }

  const clientId = getGoogleClientId();
  const clientSecret = getGoogleClientSecret();

  // 1. If running in Electron Desktop App, try native Loopback PKCE flow first
  const api = typeof window !== 'undefined' ? (window.api || window.electronAPI) : null;
  if (api && api.google && api.google.login) {
    try {
      const result = await api.google.login({ clientId, clientSecret });
      if (result && result.accessToken) {
        const expiresAt = Date.now() + ((Number(result.expiresIn) || 3600) * 1000);
        const tokenRecord = { token: result.accessToken, expiresAt };
        userAccessTokens.set(userKey, tokenRecord);
        try {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem(`mycfo_google_token_${userKey}`, JSON.stringify(tokenRecord));
          }
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(`mycfo_google_token_${userKey}`, JSON.stringify(tokenRecord));
          }
        } catch {}
        if (result.userProfile) {
          setGoogleUserProfile(result.userProfile, customUser);
          if (result.userProfile.name) {
            userAccessTokens.set(result.userProfile.name.toLowerCase().trim(), tokenRecord);
          }
        }
        setSyncStatus('IDLE');
        return result.accessToken;
      }
    } catch (electronErr) {
      console.warn('[GoogleSync] Electron loopback auth error:', electronErr.message);
      setSyncStatus('ERROR', electronErr.message);
      if (api.isElectron || (typeof navigator !== 'undefined' && navigator.userAgent?.includes('Electron'))) {
        throw electronErr;
      }
    }
  }

  // 2. Native Android / iOS Capacitor Native Credential Manager flow (Google Play Services 1-tap sheet)
  const isNativeCapacitor = typeof window !== 'undefined' && (
    (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) ||
    (window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform() !== 'web')
  );

  if (isNativeCapacitor) {
    try {
      const { SocialLogin } = await import('@capgo/capacitor-social-login');
      await SocialLogin.initialize({
        google: {
          webClientId: clientId,
          mode: 'online'
        }
      });
      const loginRes = await SocialLogin.login({
        provider: 'google',
        options: {
          scopes: ['email', 'profile', 'https://www.googleapis.com/auth/drive.file']
        }
      });
      if (loginRes?.result) {
        const r = loginRes.result;
        const accessToken = (typeof r.accessToken === 'string' ? r.accessToken : r.accessToken?.token) || r.idToken;
        const profile = {
          id: r.profile?.id || r.profile?.sub || '',
          name: r.profile?.name || `${r.profile?.givenName || ''} ${r.profile?.familyName || ''}`.trim() || 'Google User',
          email: r.profile?.email || '',
          picture: r.profile?.imageUrl || ''
        };
        const expiresAt = Date.now() + 3600000;
        const tokenRecord = { token: accessToken, expiresAt };
        userAccessTokens.set(userKey, tokenRecord);
        try {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem(`mycfo_google_token_${userKey}`, JSON.stringify(tokenRecord));
          }
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(`mycfo_google_token_${userKey}`, JSON.stringify(tokenRecord));
          }
        } catch {}
        setGoogleUserProfile(profile, customUser);
        if (profile.name) {
          userAccessTokens.set(profile.name.toLowerCase().trim(), tokenRecord);
        }
        setSyncStatus('IDLE');
        return accessToken;
      }
    } catch (nativeErr) {
      console.warn('[GoogleSync] Native Android Google Play Services error:', nativeErr);
      if (nativeErr.code === 'USER_CANCELLED' || String(nativeErr.message).includes('cancel')) {
        throw new Error('Google Sign-In cancelled.');
      }
      if (String(nativeErr.message).includes('10:') || String(nativeErr.message).includes('DEVELOPER_ERROR')) {
        throw new Error('Google Play Services error (Code 10): Ensure an Android OAuth Client ID with Package name com.mycfo.app and SHA-1 C6:3E:60:A2:9C:41:72:01:CA:C0:12:D4:7D:ED:DF:20:8D:68:74:15 is added in Google Cloud Console.');
      }
      throw nativeErr;
    }
  }

  // 3. Web Browser / PWA / GIS flow
  await loadGoogleIdentityScript();

  return new Promise((resolve, reject) => {
    try {
      if (!window.google?.accounts?.oauth2) {
        return reject(new Error('Google Identity Services client not loaded. Please check your internet connection.'));
      }

      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: GDRIVE_SCOPE,
        callback: async (response) => {
          if (response.error) {
            let desc = response.error_description || response.error;
            const origin = typeof window !== 'undefined' ? window.location.origin : '';
            if (response.error === 'invalid_client' || String(desc).includes('origin') || String(desc).includes('registered')) {
              desc = `Google OAuth Error: Origin '${origin}' is not registered in Google Cloud Console. Add '${origin}' to Authorized JavaScript origins for Client ID ${clientId}.`;
            }
            return reject(new Error(`Google Sign-In failed: ${desc}`));
          }
          const expiresAt = Date.now() + ((Number(response.expires_in) || 3600) * 1000);
          const tokenRecord = { token: response.access_token, expiresAt };
          userAccessTokens.set(userKey, tokenRecord);
          try {
            if (typeof sessionStorage !== 'undefined') {
              sessionStorage.setItem(`mycfo_google_token_${userKey}`, JSON.stringify(tokenRecord));
            }
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem(`mycfo_google_token_${userKey}`, JSON.stringify(tokenRecord));
            }
          } catch {}

          try {
            const profile = await fetchGoogleUserProfile(response.access_token);
            setGoogleUserProfile(profile, customUser);
            if (profile.name) {
              userAccessTokens.set(profile.name.toLowerCase().trim(), tokenRecord);
            }
            setSyncStatus('IDLE');
          } catch (e) {
            console.warn('Could not fetch user profile:', e);
          }

          resolve(response.access_token);
        },
        error_callback: (err) => {
          let msg = err?.message || err?.type || 'Google Sign-In popup closed or blocked.';
          const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
          if (err?.type === 'popup_blocked_by_browser' || String(err?.message).includes('blocked')) {
            msg = 'Google Sign-In popup was blocked by your browser. Please allow popups for MyCFO to connect your Google account.';
          } else if (err?.type === 'popup_closed') {
            msg = `Google Sign-In window closed. If you saw 'Error 401: invalid_client / no registered origin', add '${currentOrigin}' to Authorized JavaScript origins in Google Cloud Console.`;
          }
          reject(new Error(msg));
        }
      });

      tokenClient.requestAccessToken({ prompt: promptOption });
    } catch (err) {
      reject(err);
    }
  });
}

export async function fetchGoogleUserProfile(token) {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) {
      const data = await res.json();
      return {
        id: data.sub,
        name: data.name || data.email?.split('@')[0] || 'Google User',
        email: data.email,
        picture: data.picture || null,
        givenName: data.given_name || data.name,
        connectedAt: new Date().toISOString()
      };
    }
  } catch {}
  return {
    name: 'Google Account',
    email: 'Connected',
    picture: null,
    connectedAt: new Date().toISOString()
  };
}

export async function loginWithGoogle(customUser = null) {
  setSyncStatus('SYNCING');
  try {
    const activeUser = getActiveUser(customUser);
    const token = await requestGoogleAccessToken('select_account', activeUser);
    let profile = getGoogleUserProfile(activeUser);
    if (!profile || !profile.email || profile.email === 'Connected') {
      try {
        const fetched = await fetchGoogleUserProfile(token);
        if (fetched && fetched.email && fetched.email !== 'Connected') {
          profile = fetched;
          setGoogleUserProfile(profile, activeUser);
        }
      } catch {}
    }

    // Link Google Account to the active user session so future Google Sign-In finds this exact account
    if (activeUser && profile && (profile.id || profile.email)) {
      try {
        await DB.linkGoogleAccount({ googleProfile: profile, username: activeUser });
      } catch (linkErr) {
        console.warn('[GoogleSync] Account linking error in loginWithGoogle:', linkErr.message);
      }
    }
    
    let cloudCheck = { found: false, latestFile: null, totalBackups: 0 };
    try {
      cloudCheck = await checkForExistingCloudBackup(token, activeUser);
    } catch (checkErr) {
      console.warn('[GoogleSync] Existing cloud backup check skipped:', checkErr.message);
    }
    
    setSyncStatus('SYNCED');
    return {
      success: true,
      userProfile: profile,
      existingCloudBackup: cloudCheck
    };
  } catch (err) {
    setSyncStatus('ERROR', err.message);
    throw err;
  }
}

const STORAGE_KEY_SYSTEM_IMPORTED_PREFIX = 'mycfo_google_imported_sys_';

export function isGoogleBackupImportedOnSystem(accountIdentifier = null) {
  if (typeof localStorage === 'undefined') return false;
  const keyPart = (accountIdentifier || getActiveUser()).toLowerCase().trim();
  if (!keyPart) return false;
  return localStorage.getItem(`${STORAGE_KEY_SYSTEM_IMPORTED_PREFIX}${keyPart}`) === 'true';
}

export function markGoogleBackupImportedOnSystem(accountIdentifier = null) {
  if (typeof localStorage === 'undefined') return;
  const keyPart = (accountIdentifier || getActiveUser()).toLowerCase().trim();
  if (keyPart) {
    localStorage.setItem(`${STORAGE_KEY_SYSTEM_IMPORTED_PREFIX}${keyPart}`, 'true');
  }
}

export function resetGoogleBackupImportedOnSystem(accountIdentifier = null) {
  if (typeof localStorage === 'undefined') return;
  const keyPart = (accountIdentifier || getActiveUser()).toLowerCase().trim();
  if (keyPart) {
    localStorage.removeItem(`${STORAGE_KEY_SYSTEM_IMPORTED_PREFIX}${keyPart}`);
  }
}

/**
 * Standard frictionless Google Sign-In / Sign-Up with strict per-user database isolation
 */
export async function authenticateAndRestoreWithGoogle({ isSignUp = false, onProgress = () => {} } = {}) {
  setSyncStatus('SYNCING');
  try {
    onProgress('Connecting with Google Account...');
    const token = await requestGoogleAccessToken('select_account', '');
    let profile = await fetchGoogleUserProfile(token);
    if (!profile?.email || profile.email === 'Connected') {
      const cached = getGoogleUserProfile();
      if (cached?.email && cached.email !== 'Connected') {
        profile = cached;
      }
    }

    const email = profile?.email ? profile.email.trim().toLowerCase() : '';
    const username = (profile?.name || profile?.email?.split('@')[0] || 'Google User').trim();
    let finalUsername = username;

    // 1. Establish isolated session in Backend (Electron SQLite or Web LocalStorage)
    const api = typeof window !== 'undefined' ? (window.api || window.electronAPI) : null;
    let authSucceeded = false;

    if (api) {
      onProgress('Opening private vault...');
      
      // Attempt first-class googleAuth IPC handler
      if (api.googleAuth) {
        try {
          const authRes = await api.googleAuth({ googleProfile: profile });
          if (authRes && authRes.success) {
            finalUsername = authRes.username || username;
            authSucceeded = true;
          }
        } catch (authErr) {
          console.warn('[GoogleAuth] api.googleAuth error, falling back:', authErr.message);
        }
      }

      // Resilient fallback to register/login IPC
      if (!authSucceeded && api.register && api.login) {
        try {
          await api.register({
            username,
            email,
            password: 'google_oauth_session_key'
          });
        } catch {}

        try {
          const loginRes = await api.login({
            username,
            password: 'google_oauth_session_key'
          });
          if (loginRes && loginRes.success) {
            finalUsername = loginRes.username || username;
            authSucceeded = true;
          }
        } catch (loginErr) {
          console.warn('[GoogleAuth] Fallback login error:', loginErr.message);
        }
      }
    }

    if (!authSucceeded) {
      if (DB && DB.googleAuthWebUser) {
        const webAuthRes = await DB.googleAuthWebUser({ googleProfile: profile });
        finalUsername = webAuthRes.username || username;
      } else {
        // Web Mode Session fallback
        const registryKey = 'mycfo_web_users_registry';
        let users = [];
        try {
          const raw = localStorage.getItem(registryKey);
          if (raw) users = JSON.parse(raw);
        } catch {}

        let existing = users.find(u => 
          (email && u.email && u.email.toLowerCase() === email) ||
          u.username.toLowerCase() === username.toLowerCase()
        );
        if (!existing) {
          users.push({
            username,
            email: email || null,
            passwordHash: 'google_oauth_session',
            secretQuestion: 'Google Connected Account',
            secretAnswer: 'google',
            createdAt: new Date().toISOString()
          });
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(registryKey, JSON.stringify(users));
          }
        }
        DB.setCurrentUser(username);
      }
    }

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('mycfo_current_user', finalUsername);
    }

    // Bind Google Profile and Token to the final active username
    setGoogleUserProfile(profile, finalUsername);
    userAccessTokens.set(finalUsername.toLowerCase(), { token, expiresAt: Date.now() + 3600000 });

    // 2. Load isolated database tables strictly for this user account
    DB.setCurrentUser(finalUsername);
    await DB.loadAll(finalUsername);

    // 3. Inspect Google Drive for latest previously synced cloud backup
    onProgress('Checking for latest cloud backup from Google Drive...');
    let cloudCheck = { found: false, latestFile: null };
    try {
      cloudCheck = await checkForExistingCloudBackup(token, finalUsername);
    } catch (checkErr) {
      console.warn('[GoogleAuth] Cloud backup check error:', checkErr.message);
    }

    let autoRestored = false;
    let restoredCount = 0;

    if (cloudCheck.found && (cloudCheck.latestFile?.id || cloudCheck.latestVersion?.id)) {
      const fileId = cloudCheck.latestVersion?.id || cloudCheck.latestFile?.id;

      // Count non-owner local asset and liability records
      const tablesToCheck = Array.isArray(BACKUP_TABLES) ? BACKUP_TABLES : [];
      const nonOwnerRecords = tablesToCheck
        .filter(t => t !== 'owners')
        .reduce((sum, t) => sum + (Array.isArray(DB.get(t)) ? DB.get(t).length : 0), 0);
      const isLocalEmpty = nonOwnerRecords === 0;

      const localSyncTime = typeof localStorage !== 'undefined' ? localStorage.getItem(getLastSyncKey(finalUsername)) : null;
      const cloudModifiedTime = cloudCheck.latestVersion?.modifiedTime || cloudCheck.latestFile?.modifiedTime;
      const cloudIsNewer = Boolean(
        !localSyncTime ||
        (cloudModifiedTime && new Date(cloudModifiedTime).getTime() > new Date(localSyncTime).getTime())
      );

      // Auto-restore whenever local vault has zero assets/liabilities, or cloud backup is newer, or isSignUp
      if (isLocalEmpty || cloudIsNewer || isSignUp) {
        try {
          onProgress('Restoring your latest portfolio data from Google Drive...');
          const restoreRes = await restoreDatabaseFromGoogleDrive(fileId, DB, finalUsername);
          await DB.loadAll(finalUsername);
          markGoogleBackupImportedOnSystem(finalUsername);
          if (email) markGoogleBackupImportedOnSystem(email);
          autoRestored = true;
          restoredCount = restoreRes.restoredRecordsCount || 0;
          console.log(`[GoogleAuth] Successfully auto-restored ${restoredCount} records for ${finalUsername}.`);
        } catch (restoreErr) {
          console.warn('[GoogleAuth] Auto-restore from Google Drive failed:', restoreErr.message);
        }
      }
    }

    let owners = DB.get('owners');
    if (!Array.isArray(owners) || owners.length === 0) {
      const initialOwner = [{ id: 'owner_1', name: finalUsername, relationship: 'Self', is_primary: 1, age: 35 }];
      await DB.set('owners', initialOwner);
    }

    if (autoRestored && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('mycfo:owners-updated', { detail: DB.get('owners') }));
    }

    setSyncStatus('SYNCED');

    return {
      success: true,
      username: finalUsername,
      userProfile: profile,
      isNewSignup: isSignUp && !autoRestored,
      autoRestored,
      restoredCount
    };
  } catch (err) {
    setSyncStatus('ERROR', err.message);
    throw err;
  }
}

/**
 * Complete the initial Google backup import selection on this system
 */
export async function completeGoogleBackupImport({
  fileId = null,
  username = null,
  accountId = null,
  skipRestore = false,
  customDb = null
} = {}) {
  const activeUser = username || getActiveUser();
  const idToMark = accountId || activeUser;

  if (skipRestore || !fileId) {
    // User chose to start fresh
    await DB.loadAll(activeUser);
    let owners = DB.get('owners');
    if (!Array.isArray(owners) || owners.length === 0) {
      const initialOwner = [{ id: 'owner_1', name: activeUser, relationship: 'Self', is_primary: 1, age: 35 }];
      await DB.set('owners', initialOwner);
    }
    markGoogleBackupImportedOnSystem(idToMark);
    markGoogleBackupImportedOnSystem(activeUser);
    return { success: true, restored: false, username: activeUser };
  }

  // Restore the selected backup file
  const restoreRes = await restoreDatabaseFromGoogleDrive(fileId, customDb, activeUser);
  markGoogleBackupImportedOnSystem(idToMark);
  markGoogleBackupImportedOnSystem(activeUser);
  setSyncStatus('SYNCED');

  return {
    success: true,
    restored: true,
    username: activeUser,
    restoredRecordsCount: restoreRes.restoredRecordsCount,
    restoredTablesCount: restoreRes.restoredTablesCount
  };
}

export function logoutFromGoogle(customUser = null) {
  const userKey = getActiveUser(customUser).toLowerCase();
  const cached = userAccessTokens.get(userKey);

  const api = typeof window !== 'undefined' ? (window.api || window.electronAPI) : null;
  if (api && api.google && api.google.logout) {
    try { api.google.logout(); } catch {}
  }
  if (cached?.token && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(cached.token, () => {});
    } catch {}
  }

  if (userKey) {
    userAccessTokens.delete(userKey);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(`mycfo_google_token_${userKey}`);
      }
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(`mycfo_google_token_${userKey}`);
      }
    } catch {}
  } else {
    userAccessTokens.clear();
  }

  setGoogleUserProfile(null, customUser);
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(getLastSyncKey(customUser));
    localStorage.removeItem(getLastSyncMetaKey(customUser));
  }
  setSyncStatus('DISCONNECTED');
  return { success: true };
}

// ─── Google Drive API Operations ─────────────────────────────────────────────

async function getOrCreateBackupsFolder(accessToken) {
  const query = encodeURIComponent(`mimeType = 'application/vnd.google-apps.folder' and name = '${GDRIVE_FOLDER_NAME}' and trashed = false`);
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`;

  const searchRes = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!searchRes.ok) {
    const errData = await searchRes.json().catch(() => ({}));
    const message = errData.error?.message || searchRes.statusText || String(searchRes.status);
    console.error('[GoogleDriveSync] Folder search failed:', errData);
    if (searchRes.status === 401) {
      userAccessTokens.clear();
      throw new Error('Google authorization expired. Please click Google Sync to reconnect.');
    }
    if (searchRes.status === 403 && (message.includes('API') || message.includes('disabled') || message.includes('not been used'))) {
      throw new Error('Google Drive API is not enabled in your Google Cloud project. Please go to Google Cloud Console -> APIs & Services -> Enable "Google Drive API".');
    }
    throw new Error(`Failed to access Google Drive: ${message}`);
  }

  const searchData = await searchRes.json();
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  // Create folder
  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name: GDRIVE_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder'
    })
  });

  if (!createRes.ok) {
    const errData = await createRes.json().catch(() => ({}));
    const message = errData.error?.message || createRes.statusText || String(createRes.status);
    console.error('[GoogleDriveSync] Folder create failed:', errData);
    throw new Error(`Failed to create Google Drive folder: ${message}`);
  }

  const folderData = await createRes.json();
  return folderData.id;
}

/**
 * Upload or overwrite the latest continuous cloud sync database package
 */
export async function syncDatabaseToGoogleDrive(customDb = null, customUser = null, options = {}) {
  const isInteractive = typeof options === 'boolean' ? options : Boolean(options?.interactive);
  const activeUser = getActiveUser(customUser);
  const profile = getGoogleUserProfile(activeUser);
  if (!profile) {
    if (!isInteractive) return { skipped: true, reason: 'unauthenticated' };
    throw new Error('Please sign in with your Google Account to sync data.');
  }

  // Ensure active user is permanently linked with Google Profile in user registry
  if (activeUser && profile && (profile.id || profile.email)) {
    try {
      await DB.linkGoogleAccount({ googleProfile: profile, username: activeUser });
    } catch (linkErr) {
      console.warn('[GoogleSync] Account linking error in syncDatabaseToGoogleDrive:', linkErr.message);
    }
  }

  const token = await requestGoogleAccessToken('', activeUser, isInteractive);
  if (!token) {
    if (!isInteractive) {
      console.log(`[GoogleSync] Auto-sync skipped for '${activeUser}': interactive login required.`);
      return { skipped: true, reason: 'auth_required' };
    }
    throw new Error('Please sign in with your Google Account to sync data.');
  }

  setSyncStatus('SYNCING');
  try {
    const folderId = await getOrCreateBackupsFolder(token);

    const backupPayload = exportFullDatabasePackage(customDb);
    const fileContent = JSON.stringify(backupPayload, null, 2);

    // 1. Search if mycfo_latest_cloud_sync.json already exists
    const searchFileQuery = encodeURIComponent(`'${folderId}' in parents and name = '${GDRIVE_LATEST_SYNC_FILENAME}' and trashed = false`);
    const searchRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${searchFileQuery}&fields=files(id,name)`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    let existingFileId = null;
    if (searchRes.ok) {
      const searchJson = await searchRes.json();
      if (searchJson.files && searchJson.files.length > 0) {
        existingFileId = searchJson.files[0].id;
      }
    }

    let uploadRes;
    const boundary = '-------314159265358979323846';
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;

    const metadata = {
      name: GDRIVE_LATEST_SYNC_FILENAME,
      parents: existingFileId ? undefined : [folderId],
      mimeType: 'application/json',
      description: `MyCFO Cloud Database Sync (${activeUser}) — Total Records: ${backupPayload.totalRecords} (Updated: ${new Date().toLocaleString('en-IN')})`
    };

    const multipartRequestBody =
      delimiter +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) +
      delimiter +
      'Content-Type: application/json\r\n\r\n' +
      fileContent +
      closeDelimiter;

    if (existingFileId) {
      // Update existing file
      uploadRes = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart&fields=id,name,modifiedTime`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`
        },
        body: multipartRequestBody
      });
    } else {
      // Create new file
      uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`
        },
        body: multipartRequestBody
      });
    }

    if (!uploadRes.ok) {
      const errJson = await uploadRes.json().catch(() => ({}));
      throw new Error(`Google Drive sync failed: ${errJson.error?.message || uploadRes.statusText}`);
    }

    const uploaded = await uploadRes.json();
    const nowIso = new Date().toISOString();

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getLastSyncKey(activeUser), nowIso);
      localStorage.setItem(getLastSyncMetaKey(activeUser), JSON.stringify({
        totalRecords: backupPayload.totalRecords,
        tableCount: Object.keys(backupPayload.data?.tables || {}).length,
        fileId: uploaded.id,
        user: activeUser
      }));
      localStorage.setItem(STORAGE_KEY_LAST_SYNC, nowIso);
    }

    setSyncStatus('SYNCED');
    return {
      success: true,
      fileId: uploaded.id,
      syncedAt: nowIso,
      totalRecords: backupPayload.totalRecords,
      user: activeUser
    };
  } catch (err) {
    setSyncStatus('ERROR', err.message);
    throw err;
  }
}

/**
 * Format bytes to readable size string
 */
export function formatBackupSize(bytes) {
  if (!bytes || isNaN(bytes) || bytes <= 0) return '0 KB';
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

/**
 * Group and deduplicate raw Google Drive backup files.
 * Identifies duplicate files with identical contents/checksums/tables,
 * and collapses them while preserving distinct version options.
 */
export function groupAndDeduplicateBackups(files = [], filePayloads = {}) {
  if (!Array.isArray(files) || files.length === 0) {
    return {
      totalFiles: 0,
      distinctVersions: [],
      distinctVersionsCount: 0,
      allIdentical: true,
      latestVersion: null
    };
  }

  // Sort files by modifiedTime descending (newest first)
  const sortedFiles = [...files].sort((a, b) => {
    const timeA = new Date(a.modifiedTime || a.createdTime || 0).getTime();
    const timeB = new Date(b.modifiedTime || b.createdTime || 0).getTime();
    return timeB - timeA;
  });

  const groups = new Map();

  for (const file of sortedFiles) {
    const payload = filePayloads[file.id];
    let signature = null;

    if (payload && payload.data) {
      // High-precision payload fingerprint (tables, rows count, and settings)
      const tableKeys = Object.keys(payload.data.tables || {}).sort();
      const tableSummaryStr = tableKeys.map(k => `${k}:${(payload.data.tables[k] || []).length}`).join(',');
      const exportedRecords = payload.totalRecords || 0;
      const tablesContentStr = JSON.stringify(payload.data.tables || {});
      signature = `payload_${exportedRecords}_${tableSummaryStr}_${tablesContentStr.length}`;
    } else if (file.md5Checksum) {
      signature = `md5_${file.md5Checksum}`;
    } else {
      // Fallback: description parsing or file size + records
      let parsedRecords = '';
      if (file.description && file.description.includes('Total Records:')) {
        const match = file.description.match(/Total Records:\s*(\d+)/);
        if (match) parsedRecords = match[1];
      }
      signature = `meta_${file.size || 0}_${parsedRecords}`;
    }

    if (!groups.has(signature)) {
      groups.set(signature, []);
    }
    groups.get(signature).push(file);
  }

  // Build distinct versions list
  const distinctVersions = [];
  let index = 0;

  for (const [sig, groupFiles] of groups.entries()) {
    const primaryFile = groupFiles[0]; // Most recent among duplicates
    const payload = filePayloads[primaryFile.id] || null;

    // Parse description if available
    let parsedRecords = null;
    if (primaryFile.description && primaryFile.description.includes('Total Records:')) {
      const match = primaryFile.description.match(/Total Records:\s*(\d+)/);
      if (match) parsedRecords = parseInt(match[1], 10);
    }

    const totalRecords = payload?.totalRecords ?? (parsedRecords !== null ? parsedRecords : null);
    const tableSummary = payload?.tableSummary || (payload?.data?.tables ? Object.fromEntries(Object.entries(payload.data.tables).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0])) : null);
    const tableCount = tableSummary ? Object.keys(tableSummary).length : null;

    // Extract member names from owners table if available
    const members = Array.isArray(payload?.data?.tables?.owners)
      ? payload.data.tables.owners.map(o => o.name).filter(Boolean)
      : [];

    distinctVersions.push({
      id: primaryFile.id,
      name: primaryFile.name,
      signature: sig,
      modifiedTime: primaryFile.modifiedTime || primaryFile.createdTime,
      createdTime: primaryFile.createdTime,
      sizeBytes: primaryFile.size ? parseInt(primaryFile.size, 10) : 0,
      sizeFormatted: formatBackupSize(primaryFile.size),
      totalRecords: totalRecords !== null ? totalRecords : 'Available',
      tableCount: tableCount !== null ? tableCount : (tableSummary ? Object.keys(tableSummary).length : 17),
      tableSummary: tableSummary || {},
      members,
      exportedBy: payload?.exportedBy || null,
      exportedAt: payload?.exportedAt || primaryFile.modifiedTime,
      duplicateCount: groupFiles.length - 1,
      duplicateFiles: groupFiles.slice(1),
      isLatest: index === 0,
      isIdenticalToLatest: index === 0,
      rawFile: primaryFile
    });
    index++;
  }

  const allIdentical = distinctVersions.length <= 1;

  return {
    totalFiles: sortedFiles.length,
    distinctVersions,
    distinctVersionsCount: distinctVersions.length,
    allIdentical,
    latestVersion: distinctVersions[0] || null
  };
}

/**
 * Fetch and group all Google Drive backup files with optional deep content inspection
 */
export async function inspectAndGroupDriveBackups(token = null, customUser = null, fetchDeepPreviews = true) {
  try {
    const effectiveToken = token || await requestGoogleAccessToken('', customUser);
    const folderId = await getOrCreateBackupsFolder(effectiveToken);

    const query = encodeURIComponent(`'${folderId}' in parents and (name = '${GDRIVE_LATEST_SYNC_FILENAME}' or name contains 'MyCFO_Backup') and trashed = false`);
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=modifiedTime desc&fields=files(id,name,size,modifiedTime,createdTime,description,md5Checksum,webViewLink)`, {
      headers: { Authorization: `Bearer ${effectiveToken}` }
    });

    if (!res.ok) {
      throw new Error(`Failed to list backups from Google Drive: ${res.statusText}`);
    }

    const data = await res.json();
    const files = data.files || [];

    if (files.length === 0) {
      return {
        totalFiles: 0,
        distinctVersions: [],
        distinctVersionsCount: 0,
        allIdentical: true,
        latestVersion: null
      };
    }

    const filePayloads = {};

    if (fetchDeepPreviews && files.length > 0) {
      // Download content for files to get exact table summaries (limit to first 6 for performance)
      const filesToFetch = files.slice(0, 6);
      await Promise.all(filesToFetch.map(async (f) => {
        try {
          const downloadUrl = `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`;
          const downloadRes = await fetch(downloadUrl, {
            headers: { Authorization: `Bearer ${effectiveToken}` }
          });
          if (downloadRes.ok) {
            const payload = await downloadRes.json();
            filePayloads[f.id] = payload;
          }
        } catch (fetchErr) {
          console.warn(`[GoogleDriveSync] Preview download failed for ${f.id}:`, fetchErr.message);
        }
      }));
    }

    return groupAndDeduplicateBackups(files, filePayloads);
  } catch (err) {
    console.error('[GoogleDriveSync] inspectAndGroupDriveBackups error:', err);
    throw err;
  }
}

/**
 * Check if a cloud sync backup exists in Google Drive
 */
export async function checkForExistingCloudBackup(token = null, customUser = null) {
  try {
    const effectiveToken = token || await requestGoogleAccessToken('', customUser);
    const inspection = await inspectAndGroupDriveBackups(effectiveToken, customUser, false);

    if (inspection && inspection.totalFiles > 0) {
      return {
        found: true,
        latestFile: inspection.latestVersion?.rawFile || null,
        totalBackups: inspection.totalFiles,
        distinctVersionsCount: inspection.distinctVersionsCount,
        allIdentical: inspection.allIdentical,
        distinctVersions: inspection.distinctVersions,
        latestVersion: inspection.latestVersion
      };
    }
  } catch (e) {
    console.warn('Check cloud backup error:', e);
  }
  return {
    found: false,
    latestFile: null,
    totalBackups: 0,
    distinctVersionsCount: 0,
    allIdentical: true,
    distinctVersions: [],
    latestVersion: null
  };
}

/**
 * Pull and restore the latest cloud database from Google Drive
 */
export async function restoreDatabaseFromGoogleDrive(customFileId = null, customDb = null, customUser = null) {
  setSyncStatus('SYNCING');
  try {
    const activeUser = getActiveUser(customUser);
    const token = await requestGoogleAccessToken('', activeUser);
    let fileIdToDownload = customFileId;

    if (!fileIdToDownload) {
      const folderId = await getOrCreateBackupsFolder(token);
      const query = encodeURIComponent(`'${folderId}' in parents and (name = '${GDRIVE_LATEST_SYNC_FILENAME}' or name contains 'MyCFO_Backup') and trashed = false`);
      const listRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=modifiedTime desc&fields=files(id,name)`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!listRes.ok) throw new Error('Failed to query Google Drive backup files.');
      const listData = await listRes.json();
      if (!listData.files || listData.files.length === 0) {
        throw new Error('No MyCFO cloud backups found in your Google Drive.');
      }
      fileIdToDownload = listData.files[0].id;
    }

    // Download content
    const downloadUrl = `https://www.googleapis.com/drive/v3/files/${fileIdToDownload}?alt=media`;
    const downloadRes = await fetch(downloadUrl, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!downloadRes.ok) {
      throw new Error(`Failed to download database backup: ${downloadRes.statusText}`);
    }

    const backupPayload = await downloadRes.json();
    const effectiveUser = activeUser || backupPayload.exportedBy || 'CFO Executive';
    const profile = getGoogleUserProfile(effectiveUser) || getGoogleUserProfile();

    // Establish restore session to guarantee database tables are open & ready in Electron or Web
    if (typeof DB !== 'undefined' && DB.establishRestoreSession) {
      try {
        await DB.establishRestoreSession({
          username: effectiveUser,
          email: profile?.email && profile.email !== 'Connected' ? profile.email : null,
          googleId: profile?.id || null
        });
      } catch (sessErr) {
        console.warn('[GoogleSync] establishRestoreSession warning:', sessErr.message);
      }
    }

    if (effectiveUser && typeof DB !== 'undefined' && DB.setCurrentUser) {
      DB.setCurrentUser(effectiveUser);
    }
    const restoreResult = await restoreFullDatabasePackage(backupPayload, customDb);
    if (typeof DB !== 'undefined' && DB.loadAll) {
      await DB.loadAll(effectiveUser);
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('mycfo:owners-updated', { detail: DB.get('owners') }));
    }

    const nowIso = new Date().toISOString();
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getLastSyncKey(activeUser), nowIso);
      localStorage.setItem(getLastSyncMetaKey(activeUser), JSON.stringify({
        totalRecords: restoreResult.restoredRecordsCount,
        restoredFromCloud: true,
        user: activeUser
      }));
      localStorage.setItem(STORAGE_KEY_LAST_SYNC, nowIso);
    }

    setSyncStatus('SYNCED');
    return {
      success: true,
      restoredRecordsCount: restoreResult.restoredRecordsCount,
      restoredTablesCount: restoreResult.restoredTablesCount,
      exportedAt: backupPayload.exportedAt
    };
  } catch (err) {
    setSyncStatus('ERROR', err.message);
    throw err;
  }
}

/**
 * List all backup files in Google Drive for manual selection
 */
export async function listAllDriveBackups(customUser = null) {
  const token = await requestGoogleAccessToken('', customUser);
  const folderId = await getOrCreateBackupsFolder(token);

  const query = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=modifiedTime desc&fields=files(id,name,size,modifiedTime,createdTime,description,md5Checksum,webViewLink)`, {
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!res.ok) {
    throw new Error('Failed to fetch backup list from Google Drive.');
  }

  const data = await res.json();
  return data.files || [];
}

// ─── Priority-Based Automatic Background Sync Engine ──────────────────────────

export const TABLE_SYNC_PRIORITIES = {
  // High Priority: Direct Asset, Liability, Insurance, and Owner Modifications (1.5s rapid sync)
  stocks: 1500,
  mf: 1500,
  mutual_funds: 1500,
  fd: 1500,
  bonds: 1500,
  commodities: 1500,
  pms: 1500,
  property: 1500,
  loans: 1500,
  insurance: 1500,
  retirals: 1500,
  savings: 1500,
  custom_assets: 1500,
  custom_asset_holdings: 1500,
  custom_asset_types: 1500,
  owners: 1500,
  family_office_profile: 1500,

  // Normal Priority: Derived Snapshots, Analytics & Settings (3.0s sync)
  snapshots: 3000,
  retirement_plan: 3000,
  retirement_assumptions: 3000,
  app_settings: 3000,
  page_import_timestamps: 4000
};

// Auto-sync is completely disabled per user preference. Sync is only performed explicitly on user click.
export function triggerAutoSync(targetOrDelay = null) {
  // Safe no-op: Background auto-sync is disabled. Cloud sync only executes when the user clicks 'Sync Now'.
  return;
}

