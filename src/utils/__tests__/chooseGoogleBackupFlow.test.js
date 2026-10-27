import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DB } from '../db.js';
import { 
  groupAndDeduplicateBackups, 
  restoreDatabaseFromGoogleDrive,
  inspectAndGroupDriveBackups 
} from '../googleDriveSync.js';

// Polyfill localStorage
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

if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
    location: { reload: vi.fn() },
    api: {
      google: {
        login: vi.fn().mockResolvedValue({
          accessToken: 'mock_access_token_123',
          userProfile: { name: 'Dr. Ramesh', email: 'ramesh@hospital.org' }
        })
      }
    }
  };
} else {
  globalThis.window.api = {
    google: {
      login: vi.fn().mockResolvedValue({
        accessToken: 'mock_access_token_123',
        userProfile: { name: 'Dr. Ramesh', email: 'ramesh@hospital.org' }
      })
    }
  };
}

if (typeof globalThis.CustomEvent === 'undefined') {
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, eventInitDict) {
      this.type = type;
      this.detail = eventInitDict?.detail;
    }
  };
}

describe('Google Backup Listing & User Selection Flow', () => {
  beforeEach(() => {
    localStorage.clear();
    DB.clearMemoryCache();
  });

  describe('1. groupAndDeduplicateBackups Engine', () => {
    it('correctly processes and groups multiple Google Drive backup files into distinct versions', () => {
      const mockDriveFiles = [
        {
          id: 'file_latest_1',
          name: 'MyCFO_Backup_2026-09-13T10-00-00.json',
          modifiedTime: '2026-09-13T10:00:00.000Z',
          createdTime: '2026-09-13T10:00:00.000Z',
          size: '150000',
          description: 'Total Records: 45'
        },
        {
          id: 'file_yesterday_2',
          name: 'MyCFO_Backup_2026-09-12T15-30-00.json',
          modifiedTime: '2026-09-12T15:30:00.000Z',
          createdTime: '2026-09-12T15:30:00.000Z',
          size: '120000',
          description: 'Total Records: 30'
        },
        {
          id: 'file_last_week_3',
          name: 'MyCFO_Backup_2026-09-06T09-00-00.json',
          modifiedTime: '2026-09-06T09:00:00.000Z',
          createdTime: '2026-09-06T09:00:00.000Z',
          size: '95000',
          description: 'Total Records: 18'
        }
      ];

      const mockPayloads = {
        'file_latest_1': {
          totalRecords: 45,
          tableSummary: { stocks: 20, mf: 15, real_estate: 5, loans: 5 },
          exportedBy: 'Chinmaya Atreya',
          data: {
            tables: {
              owners: [{ id: 'o1', name: 'Chinmaya Atreya' }, { id: 'o2', name: 'Anita Atreya' }],
              stocks: new Array(20).fill({ id: 's1' }),
              mf: new Array(15).fill({ id: 'm1' })
            }
          }
        },
        'file_yesterday_2': {
          totalRecords: 30,
          tableSummary: { stocks: 15, mf: 10, real_estate: 3, loans: 2 },
          exportedBy: 'Chinmaya Atreya',
          data: {
            tables: {
              owners: [{ id: 'o1', name: 'Chinmaya Atreya' }],
              stocks: new Array(15).fill({ id: 's1' }),
              mf: new Array(10).fill({ id: 'm1' })
            }
          }
        },
        'file_last_week_3': {
          totalRecords: 18,
          tableSummary: { stocks: 10, mf: 5, loans: 3 },
          exportedBy: 'Chinmaya Atreya',
          data: {
            tables: {
              owners: [{ id: 'o1', name: 'Chinmaya Atreya' }],
              stocks: new Array(10).fill({ id: 's1' }),
              mf: new Array(5).fill({ id: 'm1' })
            }
          }
        }
      };

      const result = groupAndDeduplicateBackups(mockDriveFiles, mockPayloads);

      expect(result.totalFiles).toBe(3);
      expect(result.distinctVersionsCount).toBe(3);
      expect(result.allIdentical).toBe(false);

      // Verify newest is marked as latest
      expect(result.distinctVersions[0].id).toBe('file_latest_1');
      expect(result.distinctVersions[0].isLatest).toBe(true);
      expect(result.distinctVersions[0].totalRecords).toBe(45);
      expect(result.distinctVersions[0].members).toContain('Chinmaya Atreya');
      expect(result.distinctVersions[0].members).toContain('Anita Atreya');
      expect(result.distinctVersions[0].tableSummary.stocks).toBe(20);

      // Verify second version
      expect(result.distinctVersions[1].id).toBe('file_yesterday_2');
      expect(result.distinctVersions[1].isLatest).toBe(false);
      expect(result.distinctVersions[1].totalRecords).toBe(30);

      // Verify third version
      expect(result.distinctVersions[2].id).toBe('file_last_week_3');
      expect(result.distinctVersions[2].totalRecords).toBe(18);
    });

    it('handles identical duplicate backup snapshots gracefully', () => {
      const mockDuplicateFiles = [
        {
          id: 'file_dup_1',
          name: 'mycfo_latest_cloud_sync.json',
          modifiedTime: '2026-09-13T10:00:00.000Z',
          size: '100000',
          md5Checksum: 'hash_abc123'
        },
        {
          id: 'file_dup_2',
          name: 'MyCFO_Backup_2026-09-13T09-59-00.json',
          modifiedTime: '2026-09-13T09-59:00.000Z',
          size: '100000',
          md5Checksum: 'hash_abc123'
        }
      ];

      const payloads = {
        'file_dup_1': {
          totalRecords: 25,
          tableSummary: { stocks: 15, mf: 10 },
          data: { tables: { stocks: new Array(15).fill({}), mf: new Array(10).fill({}) } }
        },
        'file_dup_2': {
          totalRecords: 25,
          tableSummary: { stocks: 15, mf: 10 },
          data: { tables: { stocks: new Array(15).fill({}), mf: new Array(10).fill({}) } }
        }
      };

      const result = groupAndDeduplicateBackups(mockDuplicateFiles, payloads);
      expect(result.totalFiles).toBe(2);
      expect(result.distinctVersionsCount).toBe(1);
      expect(result.allIdentical).toBe(true);
      expect(result.distinctVersions[0].duplicateCount).toBe(1);
    });
  });

  describe('2. User Selection and Selective Restoration', () => {
    it('restores the exact selected backup package when a specific backup ID is chosen', async () => {
      // Setup mock fetch for Google Drive API
      const selectedFileId = 'chosen_backup_snapshot_id';
      const chosenPayload = {
        format: 'MYCFO_ENTERPRISE_BACKUP_V2',
        exportedAt: '2026-09-10T12:00:00.000Z',
        exportedBy: 'Dr. Ramesh',
        totalRecords: 2,
        data: {
          tables: {
            owners: [{ id: 'o_ramesh', name: 'Dr. Ramesh', is_primary: true }],
            stocks: [{ id: 'stk_1', symbol: 'INFY', qty: 50, avg_price: 1500, cmp: 1600 }],
            mf: [{ id: 'mf_1', schemeName: 'Parag Parikh Flexi Cap', units: 500, nav: 70 }]
          },
          snapshots: [],
          assumptions: {},
          theme: 'dark'
        }
      };

      globalThis.fetch = vi.fn(async (url) => {
        if (url.includes(selectedFileId)) {
          return {
            ok: true,
            status: 200,
            json: async () => chosenPayload
          };
        }
        return { ok: false, status: 404 };
      });

      // Execute restore for chosen backup
      const res = await restoreDatabaseFromGoogleDrive(selectedFileId, DB, 'Dr. Ramesh');

      expect(res.success).toBe(true);
      expect(res.restoredTablesCount).toBeGreaterThan(0);

      // Verify the active vault contains the restored data
      expect(DB.getCurrentUser()).toBe('Dr. Ramesh');
      const restoredStocks = DB.get('stocks');
      expect(restoredStocks).toHaveLength(1);
      expect(restoredStocks[0].symbol).toBe('INFY');

      const restoredMf = DB.get('mf');
      expect(restoredMf).toHaveLength(1);
      expect(restoredMf[0].schemeName).toBe('Parag Parikh Flexi Cap');

      const restoredOwners = DB.get('owners');
      expect(restoredOwners[0].name).toBe('Dr. Ramesh');
    });

    it('restores any user-selected backup when multiple backups are available on the homescreen', async () => {
      // Multiple backups in Google Drive
      const backupA = {
        format: 'MYCFO_ENTERPRISE_BACKUP_V2',
        exportedAt: '2026-10-25T10:00:00.000Z',
        exportedBy: 'Chinmaya',
        totalRecords: 1,
        data: {
          tables: {
            owners: [{ id: 'o1', name: 'Chinmaya', is_primary: true }],
            stocks: [{ id: 'stk_old', symbol: 'WIPRO', qty: 200, avg_price: 450 }]
          }
        }
      };

      const backupB = {
        format: 'MYCFO_ENTERPRISE_BACKUP_V2',
        exportedAt: '2026-10-27T18:00:00.000Z',
        exportedBy: 'Chinmaya',
        totalRecords: 2,
        data: {
          tables: {
            owners: [{ id: 'o1', name: 'Chinmaya', is_primary: true }],
            stocks: [
              { id: 'stk_1', symbol: 'TCS', qty: 50, avg_price: 3500 },
              { id: 'stk_2', symbol: 'RELIANCE', qty: 30, avg_price: 2400 }
            ]
          }
        }
      };

      globalThis.fetch = vi.fn(async (url) => {
        if (url.includes('backup_file_A')) {
          return { ok: true, status: 200, json: async () => backupA };
        }
        if (url.includes('backup_file_B')) {
          return { ok: true, status: 200, json: async () => backupB };
        }
        return { ok: false, status: 404 };
      });

      // Emulate unauthenticated homescreen state
      DB.setCurrentUser('');
      sessionStorage.clear();

      // User selects backup A (the older 1-stock backup instead of backup B)
      const resA = await restoreDatabaseFromGoogleDrive('backup_file_A');
      expect(resA.success).toBe(true);

      const stocksAfterA = DB.get('stocks');
      expect(stocksAfterA).toHaveLength(1);
      expect(stocksAfterA[0].symbol).toBe('WIPRO');

      // Now user selects backup B
      const resB = await restoreDatabaseFromGoogleDrive('backup_file_B');
      expect(resB.success).toBe(true);

      const stocksAfterB = DB.get('stocks');
      expect(stocksAfterB).toHaveLength(2);
      expect(stocksAfterB[0].symbol).toBe('TCS');
      expect(stocksAfterB[1].symbol).toBe('RELIANCE');
    });
  });
});
