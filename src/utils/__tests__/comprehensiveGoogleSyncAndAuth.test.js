import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DB } from '../db.js';
import {
  authenticateAndRestoreWithGoogle,
  loginWithGoogle,
  logoutFromGoogle,
  syncDatabaseToGoogleDrive,
  restoreDatabaseFromGoogleDrive,
  completeGoogleBackupImport,
  inspectAndGroupDriveBackups,
  listAllDriveBackups,
  checkForExistingCloudBackup,
  getGoogleUserProfile,
  setGoogleUserProfile,
  getSyncState,
  switchUserSyncSession,
  isAutoSyncEnabled,
  setAutoSyncEnabled,
  triggerAutoSync,
  getActiveUser,
  requestGoogleAccessToken
} from '../googleDriveSync.js';
import { exportFullDatabasePackage, restoreFullDatabasePackage, BACKUP_TABLES, BACKUP_OBJECT_KEYS } from '../backupEngine.js';

// Setup Mock Storage
const storageMap = new Map();
if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = {
    getItem: (k) => storageMap.get(k) || null,
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
    clear: () => storageMap.clear()
  };
}
if (typeof globalThis.sessionStorage === 'undefined') {
  globalThis.sessionStorage = {
    getItem: (k) => storageMap.get(k) || null,
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
    clear: () => storageMap.clear()
  };
}

describe('Comprehensive Google Sync & Google Sign-In / Sign-Up Test Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    DB.clearMemoryCache();
    logoutFromGoogle();
    vi.clearAllTimers();
    vi.restoreAllMocks();
  });

  describe('1. Sign In & Sign Up with Google (authenticateAndRestoreWithGoogle)', () => {
    it('successfully signs up a brand new user with Google Account', async () => {
      // Mock window.api to simulate Electron environment
      const mockGoogleProfile = {
        id: 'google_uid_1001',
        name: 'Arjun Mehta',
        email: 'arjun.mehta@wealth.in',
        picture: 'https://lh3.googleusercontent.com/arjun.jpg'
      };

      globalThis.window = {
        api: {
          google: {
            login: vi.fn().mockResolvedValue({
              accessToken: 'mock_token_arjun',
              expiresIn: 3600,
              userProfile: mockGoogleProfile
            })
          },
          googleAuth: vi.fn().mockResolvedValue({
            success: true,
            username: 'Arjun Mehta',
            email: 'arjun.mehta@wealth.in',
            isNewUser: true
          })
        }
      };

      // Mock userinfo fetch
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          sub: mockGoogleProfile.id,
          name: mockGoogleProfile.name,
          email: mockGoogleProfile.email,
          picture: mockGoogleProfile.picture
        })
      });

      const progressLogs = [];
      const result = await authenticateAndRestoreWithGoogle({
        isSignUp: true,
        onProgress: (msg) => progressLogs.push(msg)
      });

      expect(result.success).toBe(true);
      expect(result.username).toBe('Arjun Mehta');
      expect(result.isNewSignup).toBe(true);
      expect(progressLogs.length).toBeGreaterThan(0);

      // Verify active user in DB
      expect(DB.getCurrentUser()).toBe('Arjun Mehta');

      // Verify isolated profile and sync state
      const profile = getGoogleUserProfile('Arjun Mehta');
      expect(profile).not.toBeNull();
      expect(profile.email).toBe('arjun.mehta@wealth.in');

      const syncState = getSyncState('Arjun Mehta');
      expect(syncState.isConnected).toBe(true);
    });

    it('successfully signs in an existing user with Google without creating duplicate accounts', async () => {
      const mockGoogleProfile = {
        id: 'google_uid_1002',
        name: 'Priya Sharma',
        email: 'priya.sharma@familyoffice.com'
      };

      globalThis.window = {
        api: {
          google: {
            login: vi.fn().mockResolvedValue({
              accessToken: 'mock_token_priya',
              expiresIn: 3600,
              userProfile: mockGoogleProfile
            })
          },
          googleAuth: vi.fn().mockResolvedValue({
            success: true,
            username: 'Priya Sharma',
            email: 'priya.sharma@familyoffice.com',
            isNewUser: false
          })
        }
      };

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          sub: mockGoogleProfile.id,
          name: mockGoogleProfile.name,
          email: mockGoogleProfile.email
        })
      });

      const result = await authenticateAndRestoreWithGoogle({
        isSignUp: false
      });

      expect(result.success).toBe(true);
      expect(result.username).toBe('Priya Sharma');
      expect(result.isNewSignup).toBe(false);
      expect(DB.getCurrentUser()).toBe('Priya Sharma');
    });

    it('works flawlessly in Web (browser) mode using DB.googleAuthWebUser fallback', async () => {
      // No window.api present (simulating Web browser)
      delete globalThis.window.api;

      const mockProfile = {
        id: 'google_web_user_555',
        name: 'Rohit Verma',
        email: 'rohit@techventures.co'
      };

      // Mock GIS script and token client
      globalThis.window.google = {
        accounts: {
          oauth2: {
            initTokenClient: vi.fn().mockImplementation((config) => ({
              requestAccessToken: vi.fn().mockImplementation(() => {
                config.callback({
                  access_token: 'web_token_rohit',
                  expires_in: 3600
                });
              })
            }))
          }
        }
      };

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          sub: mockProfile.id,
          name: mockProfile.name,
          email: mockProfile.email
        })
      });

      const result = await authenticateAndRestoreWithGoogle({ isSignUp: true });
      expect(result.success).toBe(true);
      expect(result.username).toBe('Rohit Verma');
      expect(DB.getCurrentUser()).toBe('Rohit Verma');
    });
  });

  describe('2. Backup Creation & Storage Integrity', () => {
    it('creates a complete database backup package covering all 17 tables and 7 settings keys', async () => {
      DB.setCurrentUser('TestInvestor');
      await DB.loadAll('TestInvestor');

      // Populate test data across multiple tables
      await DB.set('owners', [
        { id: 'owner_1', name: 'TestInvestor', relationship: 'Self', is_primary: 1 }
      ]);
      await DB.set('stocks', [
        { id: 'stk_1', symbol: 'TCS', shares: 50, avgPrice: 3800, cmp: 4100 },
        { id: 'stk_2', symbol: 'INFY', shares: 100, avgPrice: 1450, cmp: 1600 }
      ]);
      await DB.set('mf', [
        { id: 'mf_1', schemeName: 'Mirae Asset Large Cap', investedCost: 200000, marketValue: 260000 }
      ]);
      await DB.set('fd', [
        { id: 'fd_1', bankName: 'HDFC Bank', amount: 500000, interestRate: 7.2 }
      ]);
      await DB.set('loans', [
        { id: 'ln_1', bankName: 'SBI', principal: 4500000, outstandingBalance: 3200000 }
      ]);
      await DB.setObj('retirement_assumptions', {
        currentAge: 35,
        retirementAge: 55,
        targetAge: 85,
        monthlyExpenseAtRetirement: 120000
      });

      const backupPackage = exportFullDatabasePackage();

      // Verify schema structure
      expect(backupPackage.schemaVersion).toBe('2.0.0');
      expect(backupPackage.app).toContain('MyCFO');
      expect(backupPackage.exportedBy).toBe('TestInvestor');
      expect(backupPackage.totalRecords).toBeGreaterThanOrEqual(5);

      // Verify all tables are represented
      BACKUP_TABLES.forEach(table => {
        expect(backupPackage.data.tables).toHaveProperty(table);
        expect(Array.isArray(backupPackage.data.tables[table])).toBe(true);
      });

      // Verify settings keys
      expect(backupPackage.data.settings).toHaveProperty('retirement_assumptions');
      expect(backupPackage.data.settings.retirement_assumptions.retirementAge).toBe(55);
    });

    it('uploads backup to Google Drive with proper multipart metadata and folder hierarchy', async () => {
      DB.setCurrentUser('SyncUser');
      setGoogleUserProfile({ email: 'sync@user.com', name: 'SyncUser' }, 'SyncUser');

      let uploadedPayload = null;
      let uploadedHeaders = null;

      globalThis.fetch = vi.fn().mockImplementation(async (url, opts = {}) => {
        // 1. Folder search
        if (url.includes('mimeType =') && url.includes('files?q=')) {
          return {
            ok: true,
            json: async () => ({ files: [{ id: 'mock_folder_id', name: 'MyCFO Backups' }] })
          };
        }
        // 2. Existing file search
        if (url.includes('files?q=') && url.includes('mycfo_latest_cloud_sync.json')) {
          return {
            ok: true,
            json: async () => ({ files: [] }) // No existing file, will create new
          };
        }
        // 3. File upload
        if (url.includes('upload/drive/v3/files')) {
          uploadedPayload = opts.body;
          uploadedHeaders = opts.headers;
          return {
            ok: true,
            json: async () => ({
              id: 'new_drive_file_id_789',
              name: 'mycfo_latest_cloud_sync.json',
              modifiedTime: new Date().toISOString()
            })
          };
        }
        return { ok: true, json: async () => ({}) };
      });

      // Provide mock token
      globalThis.window = {
        api: {
          google: {
            login: vi.fn().mockResolvedValue({
              accessToken: 'mock_sync_token',
              userProfile: { email: 'sync@user.com' }
            })
          }
        }
      };

      const syncResult = await syncDatabaseToGoogleDrive(null, 'SyncUser', { interactive: true });
      expect(syncResult.success).toBe(true);
      expect(syncResult.fileId).toBe('new_drive_file_id_789');
      expect(uploadedPayload).toContain('mycfo_latest_cloud_sync.json');
      expect(uploadedPayload).toContain('MyCFO Cloud Database Sync');
      expect(getSyncState('SyncUser').status).toBe('SYNCED');
    });
  });

  describe('3. Cloud Backup Inspection, Deduplication & Restoration', () => {
    it('inspects, groups, and summarizes Google Drive backups for user selection', async () => {
      const mockDriveFiles = [
        {
          id: 'cloud_backup_file_1',
          name: 'MyCFO_Backup_2026-10-25T14-30-00.json',
          modifiedTime: '2026-10-25T14:30:00.000Z',
          createdTime: '2026-10-25T14:30:00.000Z',
          size: '128000',
          description: 'Total Records: 42'
        },
        {
          id: 'cloud_backup_file_2',
          name: 'mycfo_latest_cloud_sync.json',
          modifiedTime: '2026-10-27T18:00:00.000Z',
          createdTime: '2026-10-27T18:00:00.000Z',
          size: '135000',
          description: 'Total Records: 45'
        }
      ];

      const mockFileContents = {
        'cloud_backup_file_1': {
          schemaVersion: '2.0.0',
          exportedAt: '2026-10-25T14:30:00.000Z',
          exportedBy: 'Kavita Rao',
          totalRecords: 42,
          data: {
            tables: {
              owners: [{ id: 'o1', name: 'Kavita Rao' }],
              stocks: [{ id: 's1', symbol: 'HDFCBANK' }]
            }
          }
        },
        'cloud_backup_file_2': {
          schemaVersion: '2.0.0',
          exportedAt: '2026-10-27T18:00:00.000Z',
          exportedBy: 'Kavita Rao',
          totalRecords: 45,
          data: {
            tables: {
              owners: [{ id: 'o1', name: 'Kavita Rao' }],
              stocks: [{ id: 's1', symbol: 'HDFCBANK' }, { id: 's2', symbol: 'RELIANCE' }]
            }
          }
        }
      };

      globalThis.fetch = vi.fn().mockImplementation(async (url) => {
        const decodedUrl = decodeURIComponent(url);
        // Query folder
        if (decodedUrl.includes("mimeType = 'application/vnd.google-apps.folder'")) {
          return { ok: true, json: async () => ({ files: [{ id: 'folder_123' }] }) };
        }
        // List files in folder
        if (decodedUrl.includes('in parents')) {
          return { ok: true, json: async () => ({ files: mockDriveFiles }) };
        }
        // Download file content
        for (const [fId, content] of Object.entries(mockFileContents)) {
          if (url.includes(fId)) {
            return { ok: true, json: async () => content };
          }
        }
        return { ok: true, json: async () => ({}) };
      });

      const inspection = await inspectAndGroupDriveBackups('mock_token_kavita', 'Kavita Rao', true);
      expect(inspection).not.toBeNull();
      expect(inspection.totalFiles).toBe(2);
      expect(inspection.distinctVersions.length).toBe(2);

      // Verify newest backup is ranked first
      const newest = inspection.distinctVersions[0];
      expect(newest.id).toBe('cloud_backup_file_2');
      expect(newest.totalRecords).toBe(45);
      expect(newest.exportedBy).toBe('Kavita Rao');
      expect(newest.members).toContain('Kavita Rao');
    });

    it('successfully restores a selected cloud backup into active database tables', async () => {
      DB.setCurrentUser('RestoreTargetUser');
      await DB.loadAll('RestoreTargetUser');

      const mockPayload = {
        schemaVersion: '2.0.0',
        exportedAt: '2026-10-27T10:00:00.000Z',
        exportedBy: 'RestoreTargetUser',
        totalRecords: 2,
        data: {
          tables: {
            owners: [{ id: 'o1', name: 'RestoreTargetUser', relationship: 'Self', is_primary: 1 }],
            stocks: [{ id: 'stk_restored', symbol: 'TITAN', shares: 80, avgPrice: 3200 }]
          },
          settings: {
            retirement_assumptions: { currentAge: 40, retirementAge: 60 }
          }
        }
      };

      globalThis.fetch = vi.fn().mockImplementation(async (url) => {
        if (url.includes('files/target_file_id_999')) {
          return { ok: true, json: async () => mockPayload };
        }
        return { ok: true, json: async () => ({}) };
      });

      globalThis.window = {
        api: {
          google: {
            login: vi.fn().mockResolvedValue({
              accessToken: 'mock_restore_token',
              userProfile: { email: 'restore@target.com' }
            })
          }
        }
      };

      const restoreRes = await restoreDatabaseFromGoogleDrive('target_file_id_999', DB, 'RestoreTargetUser');
      expect(restoreRes.success).toBe(true);
      expect(restoreRes.restoredRecordsCount).toBe(2);

      // Check DB content
      const stocksInDb = DB.get('stocks');
      expect(stocksInDb.length).toBe(1);
      expect(stocksInDb[0].symbol).toBe('TITAN');

      const assumptions = DB.getObj('retirement_assumptions');
      expect(assumptions.retirementAge).toBe(60);
    });
  });

  describe('4. In-App Google Connection, Auto-Sync & Session Isolation', () => {
    it('connects Google account from Settings / Navbar (loginWithGoogle) and detects existing cloud backups', async () => {
      globalThis.window = {
        api: {
          google: {
            login: vi.fn().mockResolvedValue({
              accessToken: 'token_connected_user',
              userProfile: { name: 'Sunil Nair', email: 'sunil.nair@kerala.in' }
            })
          }
        }
      };

      globalThis.fetch = vi.fn().mockImplementation(async (url) => {
        if (url.includes('mimeType =') && url.includes('files?q=')) {
          return { ok: true, json: async () => ({ files: [{ id: 'fld_sunil' }] }) };
        }
        if (url.includes('files?q=')) {
          return {
            ok: true,
            json: async () => ({
              files: [
                {
                  id: 'file_sunil_backup',
                  name: 'mycfo_latest_cloud_sync.json',
                  modifiedTime: '2026-10-26T12:00:00.000Z',
                  size: '50000',
                  description: 'Total Records: 15'
                }
              ]
            })
          };
        }
        return { ok: true, json: async () => ({}) };
      });

      const res = await loginWithGoogle('Sunil Nair');
      expect(res.success).toBe(true);
      expect(res.userProfile.email).toBe('sunil.nair@kerala.in');
      expect(res.existingCloudBackup.found).toBe(true);
      expect(res.existingCloudBackup.totalBackups).toBe(1);
    });

    it('disconnects Google account completely on logout (logoutFromGoogle)', () => {
      setGoogleUserProfile({ email: 'disconnect@me.com', name: 'Disconnect User' }, 'DisconnectUser');
      setAutoSyncEnabled(true, 'DisconnectUser');

      expect(getSyncState('DisconnectUser').isConnected).toBe(true);

      logoutFromGoogle('DisconnectUser');

      const stateAfter = getSyncState('DisconnectUser');
      expect(stateAfter.isConnected).toBe(false);
      expect(stateAfter.userProfile).toBeNull();
      expect(stateAfter.status).toBe('DISCONNECTED');
    });

    it('enforces multi-user isolation when switching sessions', () => {
      // User 1: Dev
      setGoogleUserProfile({ email: 'dev@office.in', name: 'Dev' }, 'Dev');
      setAutoSyncEnabled(true, 'Dev');

      // User 2: Maya
      DB.setCurrentUser('Maya');
      switchUserSyncSession('Maya');
      expect(getActiveUser()).toBe('Maya');

      const mayaState = getSyncState('Maya');
      expect(mayaState.isConnected).toBe(false);
      expect(mayaState.userProfile).toBeNull();

      // Dev state unchanged
      const devState = getSyncState('Dev');
      expect(devState.isConnected).toBe(true);
      expect(devState.userProfile.email).toBe('dev@office.in');
    });
  });

  describe('4. User Experiment: In-Session Connect -> Sync -> Logout -> Sign in with Google Auto-Restore', () => {
    it('automatically restores latest synced cloud data on Google Sign-In when opening a fresh or empty account', async () => {
      // 1. Existing local user 'Chinmaya'
      DB.setCurrentUser('Chinmaya');
      await DB.set('owners', [{ id: 'owner_1', name: 'Chinmaya', relationship: 'Self', is_primary: 1 }]);
      await DB.set('stocks', [
        { id: 'stk_1', symbol: 'TCS', shares: 50, avg_price: 3500 },
        { id: 'stk_2', symbol: 'INFY', shares: 100, avg_price: 1500 }
      ]);
      await DB.set('mf', [
        { id: 'mf_1', scheme_name: 'Parag Parikh Flexi Cap', units: 500, nav: 68 }
      ]);

      const mockGoogleProfile = {
        id: 'google_uid_chinmaya_999',
        name: 'Chinmaya M',
        email: 'chinmaya@gmail.com'
      };

      const linkGoogleAccountMock = vi.fn().mockResolvedValue({ success: true, username: 'Chinmaya' });

      globalThis.window = {
        api: {
          google: {
            login: vi.fn().mockResolvedValue({
              accessToken: 'mock_token_chinmaya',
              expiresIn: 3600,
              userProfile: mockGoogleProfile
            })
          },
          linkGoogleAccount: linkGoogleAccountMock,
          googleAuth: vi.fn().mockImplementation(async ({ googleProfile }) => {
            // Emulate backend registry lookup: finding Chinmaya because googleId matches
            return {
              success: true,
              username: 'Chinmaya',
              email: googleProfile.email,
              isNewUser: false
            };
          })
        }
      };

      // Mock Google Drive API for folder and sync
      const mockBackupPackage = exportFullDatabasePackage(DB);
      let driveStorage = {
        folderId: 'fld_mycfo_chinmaya',
        fileId: 'file_cloud_sync_chinmaya',
        content: JSON.stringify(mockBackupPackage)
      };

      globalThis.fetch = vi.fn().mockImplementation(async (url) => {
        if (url.includes('mimeType =') && url.includes('files?q=')) {
          return { ok: true, json: async () => ({ files: [{ id: driveStorage.folderId }] }) };
        }
        if (url.includes('files?q=')) {
          return {
            ok: true,
            json: async () => ({
              files: [
                {
                  id: driveStorage.fileId,
                  name: 'mycfo_latest_cloud_sync.json',
                  modifiedTime: new Date().toISOString(),
                  size: String(driveStorage.content.length),
                  description: `Total Records: ${mockBackupPackage.totalRecords}`
                }
              ]
            })
          };
        }
        if (url.includes(driveStorage.fileId) && url.includes('alt=media')) {
          return {
            ok: true,
            json: async () => JSON.parse(driveStorage.content)
          };
        }
        return { ok: true, json: async () => ({ id: driveStorage.fileId }) };
      });

      // 2. In-session Google connection
      const connectRes = await loginWithGoogle('Chinmaya');
      expect(connectRes.success).toBe(true);
      expect(linkGoogleAccountMock).toHaveBeenCalledWith(expect.objectContaining({
        googleProfile: expect.objectContaining({ id: 'google_uid_chinmaya_999' }),
        username: 'Chinmaya'
      }));

      // 3. User logs out
      logoutFromGoogle('Chinmaya');
      DB.setCurrentUser('');

      // Simulate a fresh/empty local state (e.g., opened on another device or empty vault)
      DB.clearMemoryCache();
      DB.setCurrentUser('Chinmaya');
      await DB.set('owners', [{ id: 'owner_1', name: 'Chinmaya' }]);
      await DB.set('stocks', []);
      await DB.set('mf', []);

      // Verify currently empty
      expect(DB.get('stocks')).toEqual([]);

      // 4. User clicks "Sign in with Google"
      const authRes = await authenticateAndRestoreWithGoogle();
      expect(authRes.success).toBe(true);
      expect(authRes.username).toBe('Chinmaya');
      expect(authRes.autoRestored).toBe(true);
      expect(authRes.restoredCount).toBeGreaterThan(0);

      // Verify portfolio data was AUTOMATICALLY restored!
      const restoredStocks = DB.get('stocks');
      expect(restoredStocks).toHaveLength(2);
      expect(restoredStocks[0].symbol).toBe('TCS');

      const restoredMF = DB.get('mf');
      expect(restoredMF).toHaveLength(1);
      expect(restoredMF[0].scheme_name).toBe('Parag Parikh Flexi Cap');
    });

    it('links Google Account in Web Mode when connecting inside existing local session', async () => {
      // Setup web user registry
      const webUsers = [
        { username: 'Rohan', email: null, googleId: null, passwordHash: 'hash123' }
      ];
      localStorage.setItem('mycfo_web_users_registry', JSON.stringify(webUsers));
      delete globalThis.window.api; // Web mode

      DB.setCurrentUser('Rohan');
      const googleProfile = { id: 'gid_rohan_456', email: 'rohan@wealth.in', name: 'Rohan Sharma' };

      const linkRes = await DB.linkGoogleAccount({ googleProfile, username: 'Rohan' });
      expect(linkRes.success).toBe(true);

      const updatedUsers = JSON.parse(localStorage.getItem('mycfo_web_users_registry'));
      const rohanRecord = updatedUsers.find(u => u.username === 'Rohan');
      expect(rohanRecord.googleId).toBe('gid_rohan_456');
      expect(rohanRecord.email).toBe('rohan@wealth.in');

      // Now Google Auth in web mode finds Rohan
      const authRes = await DB.googleAuthWebUser({ googleProfile });
      expect(authRes.success).toBe(true);
      expect(authRes.username).toBe('Rohan');
      expect(authRes.isNewUser).toBe(false);
    });
  });

  describe('5. Cross-Platform Google Suite: macOS, PWA & Android APK', () => {
    it('authenticates and establishes isolated session on macOS Desktop', async () => {
      const mockProfile = {
        id: 'mac_uid_777',
        name: 'Kabir Singhania',
        email: 'kabir@familyoffice.in'
      };

      globalThis.window = {
        api: {
          isElectron: true,
          google: {
            login: vi.fn().mockResolvedValue({
              accessToken: 'mac_access_token_123',
              expiresIn: 3600,
              userProfile: mockProfile
            })
          },
          googleAuth: vi.fn().mockResolvedValue({
            success: true,
            username: 'Kabir Singhania',
            email: 'kabir@familyoffice.in',
            isNewUser: true
          }),
          linkGoogleAccount: vi.fn().mockResolvedValue({ success: true, username: 'Kabir Singhania' })
        }
      };

      globalThis.fetch = vi.fn().mockImplementation(async (url) => {
        if (url.includes('userinfo')) {
          return { ok: true, json: async () => ({ sub: mockProfile.id, name: mockProfile.name, email: mockProfile.email }) };
        }
        if (url.includes('files?q=')) {
          return { ok: true, json: async () => ({ files: [] }) };
        }
        return { ok: true, json: async () => ({}) };
      });

      const res = await authenticateAndRestoreWithGoogle({ isSignUp: true });
      expect(res.success).toBe(true);
      expect(res.username).toBe('Kabir Singhania');
      expect(window.api.google.login).toHaveBeenCalled();
      expect(window.api.googleAuth).toHaveBeenCalledWith(expect.objectContaining({
        googleProfile: expect.objectContaining({ email: 'kabir@familyoffice.in' })
      }));
    });

    it('persists Google tokens to both localStorage and sessionStorage for PWA app resumes', async () => {
      delete globalThis.window.api; // Web / PWA mode

      const mockGisToken = 'pwa_access_token_999';
      const mockProfile = {
        sub: 'pwa_sub_123',
        name: 'Priya Sharma',
        email: 'priya@mumbai.in'
      };

      // Mock GIS tokenClient
      globalThis.window.google = {
        accounts: {
          oauth2: {
            initTokenClient: vi.fn((config) => ({
              requestAccessToken: () => {
                config.callback({
                  access_token: mockGisToken,
                  expires_in: 3600
                });
              }
            }))
          }
        }
      };

      globalThis.fetch = vi.fn().mockImplementation(async (url) => {
        if (url.includes('userinfo')) {
          return { ok: true, json: async () => mockProfile };
        }
        return { ok: true, json: async () => ({ files: [] }) };
      });

      const token = await requestGoogleAccessToken('select_account', 'Priya');
      expect(token).toBe(mockGisToken);

      // Verify persistence in both sessionStorage and localStorage for PWA reliability
      const savedSession = sessionStorage.getItem('mycfo_google_token_priya');
      const savedLocal = localStorage.getItem('mycfo_google_token_priya');
      expect(savedSession).toBeTruthy();
      expect(savedLocal).toBeTruthy();
      expect(JSON.parse(savedLocal).token).toBe(mockGisToken);

      // Verify cached token retrieval without reopening GIS popup
      const cachedToken = await requestGoogleAccessToken('', 'Priya', false);
      expect(cachedToken).toBe(mockGisToken);
    });

    it('allows Google domains and executes cloud sync in Capacitor Android environment', async () => {
      // Simulate Capacitor runtime environment
      globalThis.window.Capacitor = {
        isNativePlatform: () => true,
        getPlatform: () => 'android'
      };
      delete globalThis.window.api; // Android uses standard Web APIs with Native Bridge

      DB.setCurrentUser('AndroidUser');
      await DB.set('owners', [{ id: 'o_droid', name: 'AndroidUser', is_primary: 1 }]);
      await DB.set('stocks', [{ id: 'stk_droid', symbol: 'HDFCBANK', qty: 100, avg_price: 1600 }]);

      setGoogleUserProfile({ name: 'AndroidUser', email: 'android.user@mycfo.app' }, 'AndroidUser');

      // Cache token
      const tokenRecord = { token: 'mock_droid_token_123', expiresAt: Date.now() + 3600000 };
      localStorage.setItem('mycfo_google_token_androiduser', JSON.stringify(tokenRecord));

      globalThis.fetch = vi.fn().mockImplementation(async (url) => {
        if (url.includes('mimeType =') && url.includes('files?q=')) {
          return { ok: true, json: async () => ({ files: [{ id: 'fld_droid' }] }) };
        }
        if (url.includes('files?q=')) {
          return { ok: true, json: async () => ({ files: [] }) };
        }
        return { ok: true, json: async () => ({ id: 'file_droid_synced_id' }) };
      });

      const syncRes = await syncDatabaseToGoogleDrive(DB, 'AndroidUser', { interactive: true });
      expect(syncRes.success).toBe(true);
      expect(syncRes.fileId).toBe('file_droid_synced_id');
      expect(syncRes.totalRecords).toBeGreaterThan(0);
    });

    it('restores multiple backups selectively in Android APK environment', async () => {
      delete globalThis.window.api;
      DB.setCurrentUser('AndroidUser');

      const backup1 = {
        format: 'MYCFO_ENTERPRISE_BACKUP_V2',
        exportedAt: '2026-10-26T12:00:00Z',
        exportedBy: 'AndroidUser',
        totalRecords: 1,
        data: {
          tables: {
            owners: [{ id: 'o1', name: 'AndroidUser' }],
            stocks: [{ id: 's1', symbol: 'SBIN', qty: 200, avg_price: 750 }]
          }
        }
      };

      const backup2 = {
        format: 'MYCFO_ENTERPRISE_BACKUP_V2',
        exportedAt: '2026-10-27T12:00:00Z',
        exportedBy: 'AndroidUser',
        totalRecords: 2,
        data: {
          tables: {
            owners: [{ id: 'o1', name: 'AndroidUser' }],
            stocks: [
              { id: 's1', symbol: 'SBIN', qty: 200, avg_price: 750 },
              { id: 's2', symbol: 'ICICIBANK', qty: 150, avg_price: 1100 }
            ]
          }
        }
      };

      const tokenRecord = { token: 'mock_droid_token_123', expiresAt: Date.now() + 3600000 };
      localStorage.setItem('mycfo_google_token_androiduser', JSON.stringify(tokenRecord));

      globalThis.fetch = vi.fn().mockImplementation(async (url) => {
        if (url.includes('backup_version_1')) {
          return { ok: true, json: async () => backup1 };
        }
        if (url.includes('backup_version_2')) {
          return { ok: true, json: async () => backup2 };
        }
        return { ok: false, status: 404 };
      });

      const res = await restoreDatabaseFromGoogleDrive('backup_version_2', DB, 'AndroidUser');
      expect(res.success).toBe(true);

      const stocks = DB.get('stocks');
      expect(stocks).toHaveLength(2);
      expect(stocks[1].symbol).toBe('ICICIBANK');
    });
  });
});
