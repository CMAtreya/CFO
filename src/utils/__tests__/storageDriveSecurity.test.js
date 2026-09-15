import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DB } from '../db.js';

describe('Storage & Non-C Drive Security Engine', () => {
  beforeEach(() => {
    if (typeof globalThis.window === 'undefined') {
      globalThis.window = {};
    }
    delete globalThis.window.electronAPI;
    delete globalThis.window.api;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete globalThis.window.electronAPI;
    delete globalThis.window.api;
  });

  describe('Browser Web Fallback Mode', () => {
    it('returns web storage info when no electronAPI is present', async () => {
      const info = await DB.getStorageInfo();
      expect(info).toBeDefined();
      expect(info.currentPath).toBe('Browser LocalStorage');
      expect(info.driveLetter).toBe('Web');
      expect(info.isNonCDrive).toBe(true);
      expect(info.isPortable).toBe(false);
      expect(Array.isArray(info.availableDrives)).toBe(true);
    });

    it('returns canceled when selectStorageFolder is called in browser mode', async () => {
      const res = await DB.selectStorageFolder();
      expect(res).toEqual({ canceled: true });
    });

    it('returns desktop-only error when relocateDatabase is called in browser mode', async () => {
      const res = await DB.relocateDatabase('D:\\MyCFO\\Data');
      expect(res.success).toBe(false);
      expect(res.error).toContain('desktop application');
    });
  });

  describe('Desktop Electron Mode Integration', () => {
    it('queries electronAPI.storage.getStorageInfo for drive health metadata', async () => {
      const mockStorageInfo = {
        currentPath: 'D:\\MyCFO\\data',
        driveLetter: 'D:',
        isNonCDrive: true,
        isPortable: false,
        availableDrives: ['D:\\', 'E:\\'],
        usersDir: 'D:\\MyCFO\\data\\users',
        registryDbPath: 'D:\\MyCFO\\data\\registry.db'
      };

      globalThis.window.electronAPI = {
        storage: {
          getStorageInfo: vi.fn().mockResolvedValue(mockStorageInfo)
        }
      };

      const info = await DB.getStorageInfo();
      expect(globalThis.window.electronAPI.storage.getStorageInfo).toHaveBeenCalled();
      expect(info.currentPath).toBe('D:\\MyCFO\\data');
      expect(info.driveLetter).toBe('D:');
      expect(info.isNonCDrive).toBe(true);
    });

    it('delegates folder selection to electronAPI.storage.selectFolder', async () => {
      const mockFolderResult = {
        canceled: false,
        selectedPath: 'E:\\FinanceVault',
        driveLetter: 'E:',
        isNonCDrive: true
      };

      globalThis.window.electronAPI = {
        storage: {
          selectFolder: vi.fn().mockResolvedValue(mockFolderResult)
        }
      };

      const result = await DB.selectStorageFolder();
      expect(globalThis.window.electronAPI.storage.selectFolder).toHaveBeenCalled();
      expect(result.canceled).toBe(false);
      expect(result.selectedPath).toBe('E:\\FinanceVault');
      expect(result.isNonCDrive).toBe(true);
    });

    it('delegates database relocation to electronAPI.storage.relocateDatabase', async () => {
      const mockRelocateResult = {
        success: true,
        message: 'Database successfully relocated to D:\\MyCFO\\data'
      };

      globalThis.window.electronAPI = {
        storage: {
          relocateDatabase: vi.fn().mockResolvedValue(mockRelocateResult)
        }
      };

      const result = await DB.relocateDatabase('D:\\MyCFO\\data');
      expect(globalThis.window.electronAPI.storage.relocateDatabase).toHaveBeenCalledWith('D:\\MyCFO\\data');
      expect(result.success).toBe(true);
      expect(result.message).toContain('D:\\MyCFO\\data');
    });

    it('handles electronAPI.storage.openStorageFolder cleanly', async () => {
      globalThis.window.electronAPI = {
        storage: {
          openStorageFolder: vi.fn().mockResolvedValue({ success: true })
        }
      };

      await DB.openStorageFolder();
      expect(globalThis.window.electronAPI.storage.openStorageFolder).toHaveBeenCalled();
    });
  });

  describe('Drive Letter Classification & Portable Mode Validation', () => {
    function classifyDrive(drivePath) {
      const drive = (drivePath.slice(0, 2) || '').toUpperCase();
      const isC = drive === 'C:' || drive === 'C';
      return {
        drive,
        isNonCDrive: !isC && drive.length === 2 && drive[1] === ':'
      };
    }

    it('identifies C: drive as not non-C', () => {
      expect(classifyDrive('C:\\Users\\Admin\\AppData').isNonCDrive).toBe(false);
      expect(classifyDrive('c:\\program files\\mycfo').isNonCDrive).toBe(false);
      expect(classifyDrive('C:/MyCFO').isNonCDrive).toBe(false);
    });

    it('identifies D:, E:, F:, and external drives as non-C secured drives', () => {
      expect(classifyDrive('D:\\MyCFO').isNonCDrive).toBe(true);
      expect(classifyDrive('e:\\FinanceVault\\data').isNonCDrive).toBe(true);
      expect(classifyDrive('F:\\PortableApps\\MyCFO').isNonCDrive).toBe(true);
      expect(classifyDrive('Z:\\NetworkShare\\Data').isNonCDrive).toBe(true);
    });

    it('resolves portable executable data directory relative to portable root', () => {
      const mockPortableDir = 'E:\\MyCFO-Portable';
      const expectedDataDir = `${mockPortableDir}\\data`;
      
      const resolvePortable = (portableEnv) => {
        if (portableEnv) {
          return `${portableEnv}\\data`;
        }
        return 'C:\\Users\\Default\\AppData\\Roaming\\mycfo';
      };

      const resolved = resolvePortable(mockPortableDir);
      expect(resolved).toBe(expectedDataDir);
      expect(classifyDrive(resolved).isNonCDrive).toBe(true);
    });
  });
});
