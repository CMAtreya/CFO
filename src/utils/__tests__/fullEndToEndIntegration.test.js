import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DB } from '../db.js';

describe('Full End-to-End Integration Suite: Storage, Auth & Database Engine', () => {
  beforeEach(() => {
    if (typeof globalThis.localStorage === 'undefined') {
      let store = {};
      globalThis.localStorage = {
        getItem: (k) => store[k] ?? null,
        setItem: (k, v) => { store[k] = String(v); },
        removeItem: (k) => { delete store[k]; },
        clear: () => { store = {}; }
      };
    } else {
      globalThis.localStorage.clear();
    }

    if (typeof globalThis.window === 'undefined') {
      globalThis.window = {};
    }
    delete globalThis.window.electronAPI;
    delete globalThis.window.api;
    DB.clearMemoryCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. Auth Lifecycle & Per-Account Database Isolation', () => {
    it('creates fresh clean account with zero cross-user pollution', async () => {
      const reg = await DB.registerWebUser({
        username: 'JohnDoe',
        password: 'securePassword123',
        secretQuestion: 'City',
        secretAnswer: 'Bengaluru'
      });
      expect(reg.success).toBe(true);

      const loginRes = await DB.loginWebUser({
        username: 'JohnDoe',
        password: 'securePassword123'
      });
      expect(loginRes.success).toBe(true);
      expect(DB.getCurrentUser()).toBe('JohnDoe');

      // Stocks should be empty for new account
      const stocks = DB.get('stocks');
      expect(stocks).toEqual([]);

      // Owners should have JohnDoe as Self
      const owners = DB.get('owners');
      expect(owners.length).toBe(1);
      expect(owners[0].name).toBe('JohnDoe');
      expect(owners[0].relationship).toBe('Self');
      expect(owners[0].is_primary).toBe(1);
    });

    it('rejects duplicate username registration gracefully', async () => {
      await DB.registerWebUser({ username: 'Alice', password: 'pass1234' });
      const dup = await DB.registerWebUser({ username: 'Alice', password: 'otherpass' });
      expect(dup.success).toBe(false);
      expect(dup.error).toContain('already taken');
    });

    it('handles auth table get and set cleanly without errors', async () => {
      const sampleAuth = { id: 'auth_1', pin: '1234', registered: 1 };
      await DB.setAuth(sampleAuth);
      const retrieved = await DB.getAuth();
      expect(retrieved).toEqual(sampleAuth);
    });
  });

  describe('2. Non-C Drive Storage Controller & Database Relocation', () => {
    it('accurately identifies non-C drive security status', async () => {
      // Mock Electron desktop bridge
      globalThis.window.electronAPI = {
        storage: {
          getStorageInfo: vi.fn().mockResolvedValue({
            currentPath: 'D:\\MyCFO\\data',
            driveLetter: 'D:',
            isNonCDrive: true,
            isPortable: false,
            availableDrives: ['D:\\', 'E:\\']
          }),
          selectFolder: vi.fn().mockResolvedValue({
            canceled: false,
            selectedPath: 'E:\\MyCFO_Storage',
            driveLetter: 'E:',
            isNonCDrive: true
          }),
          relocateDatabase: vi.fn().mockResolvedValue({
            success: true,
            message: 'Database successfully relocated to E:\\MyCFO_Storage',
            newPath: 'E:\\MyCFO_Storage',
            driveLetter: 'E:',
            isNonCDrive: true
          }),
          openStorageFolder: vi.fn().mockResolvedValue({ success: true })
        }
      };

      const info = await DB.getStorageInfo();
      expect(info.isNonCDrive).toBe(true);
      expect(info.driveLetter).toBe('D:');

      const selected = await DB.selectStorageFolder();
      expect(selected.canceled).toBe(false);
      expect(selected.selectedPath).toBe('E:\\MyCFO_Storage');
      expect(selected.isNonCDrive).toBe(true);

      const relocate = await DB.relocateDatabase('E:\\MyCFO_Storage');
      expect(relocate.success).toBe(true);
      expect(relocate.newPath).toBe('E:\\MyCFO_Storage');
    });

    it('handles C: drive risk detection properly in browser & desktop', async () => {
      globalThis.window.electronAPI = {
        storage: {
          getStorageInfo: vi.fn().mockResolvedValue({
            currentPath: 'C:\\Users\\User\\AppData\\Roaming\\mycfo',
            driveLetter: 'C:',
            isNonCDrive: false,
            isPortable: false,
            availableDrives: ['C:\\', 'D:\\']
          })
        }
      };

      const info = await DB.getStorageInfo();
      expect(info.isNonCDrive).toBe(false);
      expect(info.driveLetter).toBe('C:');
    });
  });

  describe('3. Financial Asset Operations & Timestamps Integrity', () => {
    it('tracks updates and records timestamps per section', async () => {
      DB.setCurrentUser('InvestorOne');
      const testStocks = [
        { id: 'stk_1', symbol: 'INFY', companyName: 'Infosys', qty: 50, avgCost: 1400, cmp: 1600 }
      ];

      await DB.set('stocks', testStocks);
      expect(DB.get('stocks')).toEqual(testStocks);

      const timestamps = DB.getPageTimestamps();
      expect(timestamps.stocks).toBeDefined();
      expect(timestamps.stocks.action).toBe('update');
      expect(timestamps.stocks.count).toBe(1);

      const audit = DB.getPageAudit();
      const stockAudit = audit.allPages.find(p => p.id === 'stocks');
      expect(stockAudit).toBeDefined();
      expect(stockAudit.status).toBe('CURRENT');
      expect(stockAudit.isOverdue).toBe(false);
    });

    it('exports and imports complete dataset accurately', async () => {
      DB.setCurrentUser('InvestorOne');
      await DB.set('savings', [{ id: 'sav_1', bankName: 'HDFC', balance: 500000 }]);
      await DB.set('fd', [{ id: 'fd_1', bankName: 'SBI', principal: 1000000, rate: 7.2 }]);

      const exported = await DB.exportAll();
      expect(exported.savings.length).toBe(1);
      expect(exported.fd.length).toBe(1);

      // Clear and re-import
      await DB.clearAll();
      expect(DB.get('savings')).toEqual([]);
      expect(DB.get('fd')).toEqual([]);

      const impResult = await DB.importAll(exported);
      expect(impResult.success).toBe(true);
      expect(DB.get('savings').length).toBe(1);
      expect(DB.get('fd').length).toBe(1);
    });
  });
});
