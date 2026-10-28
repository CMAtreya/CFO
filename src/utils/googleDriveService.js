// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Google Drive Cloud Backup & Migration Service
// ═══════════════════════════════════════════════════════════════════════════════

const DEFAULT_CLIENT_ID = '998585889750-cccfu24rksnfu5gqv6ma482quuot5dja.apps.googleusercontent.com';
const DEFAULT_CLIENT_SECRET = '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';
const STORAGE_KEY_CLIENT_ID = 'mycfo_google_client_id';
const STORAGE_KEY_CLIENT_SECRET = 'mycfo_google_client_secret';
const GDRIVE_FOLDER_NAME = 'MyCFO Backups';
const GDRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

let gDriveTokenClient = null;
let currentAccessToken = null;
let tokenExpiresAt = 0;

export function hasConfiguredGoogleClientId() {
  if (typeof localStorage !== 'undefined') {
    const custom = localStorage.getItem(STORAGE_KEY_CLIENT_ID);
    return Boolean(custom && custom.trim().length > 0 && !custom.includes('placeholder'));
  }
  return true;
}

/**
 * Get configured Google OAuth Client ID
 */
export function getGoogleClientId() {
  if (typeof localStorage !== 'undefined') {
    const custom = localStorage.getItem(STORAGE_KEY_CLIENT_ID);
    if (custom && custom.trim().length > 0 && !custom.includes('placeholder')) {
      if (custom.includes('qsril31tdq7art385m2ctgj5e9rl9acj')) {
        localStorage.removeItem(STORAGE_KEY_CLIENT_ID);
      } else {
        return custom.trim();
      }
    }
  }
  return DEFAULT_CLIENT_ID;
}

/**
 * Set custom Google OAuth Client ID
 */
export function setGoogleClientId(clientId) {
  if (typeof localStorage !== 'undefined') {
    if (clientId && clientId.trim().length > 0) {
      localStorage.setItem(STORAGE_KEY_CLIENT_ID, clientId.trim());
    } else {
      localStorage.removeItem(STORAGE_KEY_CLIENT_ID);
    }
  }
  // Reset token client to re-initialize with new client ID
  gDriveTokenClient = null;
  currentAccessToken = null;
  tokenExpiresAt = 0;
}

/**
 * Get configured Google OAuth Client Secret
 */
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

/**
 * Set custom Google OAuth Client Secret
 */
export function setGoogleClientSecret(clientSecret) {
  if (typeof localStorage !== 'undefined') {
    if (clientSecret && clientSecret.trim().length > 0) {
      localStorage.setItem(STORAGE_KEY_CLIENT_SECRET, clientSecret.trim());
    } else {
      localStorage.removeItem(STORAGE_KEY_CLIENT_SECRET);
    }
  }
  currentAccessToken = null;
  tokenExpiresAt = 0;
}

export function hasConfiguredGoogleClientSecret() {
  if (typeof localStorage !== 'undefined') {
    const custom = localStorage.getItem(STORAGE_KEY_CLIENT_SECRET);
    return Boolean(custom && custom.trim().length > 0);
  }
  return false;
}

/**
 * Asynchronously load Google Identity Services SDK script
 */
export function loadGoogleIdentityScript() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return reject(new Error('Window is undefined'));
    if (window.google?.accounts?.oauth2) return resolve(window.google);

    const existingScript = document.getElementById('google-gis-script');
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(window.google));
      existingScript.addEventListener('error', (e) => reject(e));
      return;
    }

    const script = document.createElement('script');
    script.id = 'google-gis-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google);
    script.onerror = () => reject(new Error('Failed to load Google Identity Services library. Please check your internet connection.'));
    document.head.appendChild(script);
  });
}

/**
 * Request OAuth 2.0 Access Token from user with drive.file scope
 */
export async function getGoogleDriveAccessToken() {
  const now = Date.now();
  if (currentAccessToken && tokenExpiresAt > now + 60000) {
    return currentAccessToken;
  }

  const clientId = getGoogleClientId();
  const clientSecret = getGoogleClientSecret();

  // 1. If running in Electron Desktop App, try native Loopback PKCE flow first
  const api = typeof window !== 'undefined' ? (window.api || window.electronAPI) : null;
  if (api && api.google && api.google.login) {
    try {
      const result = await api.google.login({ clientId, clientSecret });
      if (result && result.accessToken) {
        currentAccessToken = result.accessToken;
        tokenExpiresAt = Date.now() + ((Number(result.expiresIn) || 3600) * 1000);
        return currentAccessToken;
      }
    } catch (electronErr) {
      console.warn('[GoogleDriveService] Electron loopback auth error:', electronErr.message);
      if (api.isElectron || (typeof navigator !== 'undefined' && navigator.userAgent?.includes('Electron'))) {
        throw electronErr;
      }
    }
  }

  // 2. Web browser GIS flow
  await loadGoogleIdentityScript();

  return new Promise((resolve, reject) => {
    try {
      if (!window.google?.accounts?.oauth2) {
        return reject(new Error('Google Identity Services client not loaded.'));
      }

      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: GDRIVE_SCOPE,
        callback: (response) => {
          if (response.error) {
            return reject(new Error(`Google Authentication failed: ${response.error_description || response.error}`));
          }
          currentAccessToken = response.access_token;
          tokenExpiresAt = Date.now() + ((Number(response.expires_in) || 3600) * 1000);
          resolve(currentAccessToken);
        },
        error_callback: (err) => {
          reject(new Error(err?.message || 'Google Sign-In popup closed or blocked.'));
        }
      });

      tokenClient.requestAccessToken({ prompt: '' });
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Find or create the dedicated "MyCFO Backups" folder on Google Drive
 */
async function getOrCreateBackupsFolder(accessToken) {
  // 1. Search for existing folder
  const query = encodeURIComponent(`mimeType = 'application/vnd.google-apps.folder' and name = '${GDRIVE_FOLDER_NAME}' and trashed = false`);
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`;

  const searchRes = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!searchRes.ok) {
    const errData = await searchRes.json().catch(() => ({}));
    const message = errData.error?.message || searchRes.statusText || String(searchRes.status);
    console.error('[GoogleDriveService] Folder search failed:', errData);
    if (searchRes.status === 401) {
      currentAccessToken = null;
      throw new Error('Google authorization expired. Please sign in again.');
    }
    if (searchRes.status === 403 && (message.includes('API') || message.includes('disabled') || message.includes('not been used'))) {
      throw new Error('Google Drive API is not enabled in your Google Cloud project. Please go to Google Cloud Console -> APIs & Services -> Enable "Google Drive API".');
    }
    throw new Error(`Failed to search Google Drive folder: ${message}`);
  }

  const searchData = await searchRes.json();
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  // 2. Create folder if not found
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
    console.error('[GoogleDriveService] Folder create failed:', errData);
    throw new Error(`Failed to create Google Drive folder: ${message}`);
  }

  const folderData = await createRes.json();
  return folderData.id;
}

/**
 * Upload a complete MyCFO database backup payload to Google Drive
 */
export async function uploadBackupToGoogleDrive(backupPayload, customFilename = null) {
  const token = await getGoogleDriveAccessToken();
  const folderId = await getOrCreateBackupsFolder(token);

  const now = new Date();
  const dateTag = now.toISOString().replace(/[:.]/g, '-').slice(0, 16);
  const fileName = customFilename || `MyCFO_Backup_${dateTag}.json`;
  const fileContent = JSON.stringify(backupPayload, null, 2);

  // Use multipart upload to send metadata + content together
  const boundary = '-------314159265358979323846';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const metadata = {
    name: fileName,
    parents: [folderId],
    mimeType: 'application/json',
    description: `MyCFO Private Wealth Backup containing ${backupPayload.totalRecords || 0} records across ${Object.keys(backupPayload.data?.tables || {}).length} tables.`
  };

  const multipartRequestBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    'Content-Type: application/json\r\n\r\n' +
    fileContent +
    closeDelimiter;

  const uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,size,createdTime', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body: multipartRequestBody
  });

  if (!uploadRes.ok) {
    const errJson = await uploadRes.json().catch(() => ({}));
    throw new Error(`Google Drive upload failed: ${errJson.error?.message || uploadRes.statusText}`);
  }

  const uploadedFile = await uploadRes.json();
  return {
    success: true,
    fileId: uploadedFile.id,
    fileName: uploadedFile.name,
    webViewLink: uploadedFile.webViewLink,
    createdTime: uploadedFile.createdTime,
    totalRecords: backupPayload.totalRecords
  };
}

/**
 * List all available MyCFO backup files in Google Drive
 */
export async function listGoogleDriveBackups() {
  const token = await getGoogleDriveAccessToken();

  const query = encodeURIComponent(`mimeType != 'application/vnd.google-apps.folder' and name contains 'MyCFO_Backup' and trashed = false`);
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=createdTime desc&fields=files(id,name,size,createdTime,modifiedTime,description,webViewLink)`;

  const res = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(`Failed to list Google Drive backups: ${errJson.error?.message || res.statusText}`);
  }

  const data = await res.json();
  return data.files || [];
}

/**
 * Download a backup file's contents from Google Drive
 */
export async function downloadBackupFromGoogleDrive(fileId) {
  const token = await getGoogleDriveAccessToken();
  const downloadUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;

  const res = await fetch(downloadUrl, {
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!res.ok) {
    throw new Error(`Failed to download backup from Google Drive: ${res.statusText}`);
  }

  const json = await res.json();
  return json;
}
