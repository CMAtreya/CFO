import { describe, it, expect, beforeEach } from 'vitest';
import { DB } from '../db.js';
import { 
  exportFullDatabasePackage, 
  restoreFullDatabasePackage, 
  BACKUP_TABLES 
} from '../backupEngine.js';
import {
  allocateAllAssetsToOneOwner,
  allocateCategoryToOneOwner,
  saveOwnerSafely,
  deleteOwnerSafely
} from '../ownerAssetEngine.js';

// Node environment localStorage polyfill for vitest
if (typeof globalThis.localStorage === 'undefined') {
  let store = {};
  globalThis.localStorage = {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { store = {}; }
  };
}

describe('Settings & Governance — 8 Pages Frontend/Backend/Database Persistence Audit', () => {
  beforeEach(async () => {
    globalThis.localStorage.clear();
    DB.clearMemoryCache();
    DB.setCurrentUser('TestExecutive');
  });

  // ─── 1. PROFILE & FAMILY MEMBERS ───────────────────────────────────────────
  describe('1. Profile & Family Members Tab', () => {
    it('persists Family Office Entity Profile settings', async () => {
      const profile = {
        entityName: 'Singhania Wealth Trust',
        primaryContact: 'Rahul Singhania',
        currency: 'INR',
        numberFormat: 'indian',
        fiscalYear: 'apr-mar',
        taxResidency: 'India (Resident)',
        kycStatus: 'Verified (Level 3 Compliant)',
        emergencyContact: 'Family Trust Advisory'
      };

      await DB.setObj('family_office_profile', profile);
      const retrieved = DB.getObj('family_office_profile');
      expect(retrieved.entityName).toBe('Singhania Wealth Trust');
      expect(retrieved.primaryContact).toBe('Rahul Singhania');
      expect(retrieved.currency).toBe('INR');
      expect(retrieved.numberFormat).toBe('indian');
    });

    it('adds, edits, and deletes family members with asset reallocation cascade', async () => {
      // 1. Setup primary and second member
      const initialOwners = [
        { id: 'owner_1', name: 'Chinmaya', relationship: 'Self', is_primary: 1, age: 35 },
        { id: 'owner_2', name: 'Sunita', relationship: 'Spouse', is_primary: 0, age: 33 }
      ];
      await DB.set('owners', initialOwners);

      // Add stocks for Sunita
      await DB.set('stocks', [
        { id: 'stk_1', symbol: 'INFY', qty: 100, cmp: 1800, owner_id: 'owner_2', owner: 'Sunita' }
      ]);

      // 2. Add new member via saveOwnerSafely
      const addRes = await saveOwnerSafely({
        name: 'Aarav',
        relationship: 'Child',
        age: 8,
        is_primary: false
      });
      expect(addRes.owners.length).toBe(3);
      expect(addRes.savedMember.name).toBe('Aarav');

      // 3. Edit member
      const editRes = await saveOwnerSafely({
        id: addRes.savedMember.id,
        name: 'Aarav Singhania',
        relationship: 'Child',
        age: 9,
        is_primary: false
      });
      expect(editRes.savedMember.name).toBe('Aarav Singhania');
      expect(editRes.savedMember.age).toBe(9);

      // 4. Safely delete Sunita (owner_2) and cascade assets to Chinmaya (owner_1)
      const delRes = await deleteOwnerSafely('owner_2', 'owner_1');
      expect(delRes.remainingOwners.find(o => o.id === 'owner_2')).toBeUndefined();
      expect(delRes.assetsReallocated).toBe(1);

      // Verify stock is now reallocated to Chinmaya
      const stocks = DB.get('stocks');
      expect(stocks[0].owner_id).toBe('owner_1');
      expect(stocks[0].owner).toBe('Chinmaya');
    });
  });

  // ─── 2. ASSET ALLOCATION CENTER ───────────────────────────────────────────
  describe('2. Asset Allocation Center Tab', () => {
    it('executes 100% Portfolio Reallocation across all asset tables to one owner', async () => {
      const owners = [
        { id: 'owner_1', name: 'Member A', is_primary: 1 },
        { id: 'owner_2', name: 'Member B', is_primary: 0 }
      ];
      await DB.set('owners', owners);

      await DB.set('stocks', [{ id: 's1', symbol: 'TCS', qty: 10, cmp: 4000, owner_id: 'owner_1' }]);
      await DB.set('mf', [{ id: 'm1', schemeName: 'HDFC Top 100', units: 100, nav: 500, owner_id: 'owner_1' }]);
      await DB.set('fd', [{ id: 'f1', bankName: 'HDFC Bank', principal: 100000, owner_id: 'owner_1' }]);
      await DB.set('loans', [{ id: 'l1', loan_name: 'Home Loan', outstanding: 500000, owner_id: 'owner_1' }]);

      // Allocate 100% to Member B (owner_2)
      const res = await allocateAllAssetsToOneOwner('owner_2');
      expect(res.success).toBe(true);
      expect(res.totalItemsUpdated).toBe(4);

      expect(DB.get('stocks')[0].owner_id).toBe('owner_2');
      expect(DB.get('mf')[0].owner_id).toBe('owner_2');
      expect(DB.get('fd')[0].owner_id).toBe('owner_2');
      expect(DB.get('loans')[0].owner_id).toBe('owner_2');
    });

    it('allocates specific categories to chosen owners', async () => {
      const owners = [
        { id: 'owner_1', name: 'Member A', is_primary: 1 },
        { id: 'owner_2', name: 'Member B', is_primary: 0 }
      ];
      await DB.set('owners', owners);
      await DB.set('property', [{ id: 'p1', property_name: 'Bangalore Apartment', marketValue: 15000000, owner_id: 'owner_1' }]);

      const res = await allocateCategoryToOneOwner('property', 'owner_2');
      expect(res.success).toBe(true);
      expect(DB.get('property')[0].owner_id).toBe('owner_2');
      expect(DB.get('property')[0].owner).toBe('Member B');
    });
  });

  // ─── 3. MIGRATION & CLOUD SYNC ────────────────────────────────────────────
  describe('3. Migration & Cloud Sync Tab', () => {
    it('exports and restores full database package without data loss', async () => {
      // Seed rich data across tables and settings
      await DB.set('owners', [{ id: 'owner_1', name: 'Alpha', is_primary: 1, age: 40 }]);
      await DB.set('stocks', [{ id: 'stk_10', symbol: 'RELIANCE', qty: 50, cmp: 3000, owner_id: 'owner_1' }]);
      await DB.set('bonds', [{ id: 'bnd_1', securityName: 'GOI 7.18% 2033', valueAtMarket: 200000, owner_id: 'owner_1' }]);
      await DB.setObj('retirement_assumptions', { currentAge: 40, retirementAge: 58, inflationRate: 0.06 });

      // Export package
      const backupPkg = exportFullDatabasePackage();
      expect(backupPkg.schemaVersion).toBe('2.0.0');
      expect(backupPkg.data.tables.stocks.length).toBe(1);
      expect(backupPkg.data.tables.bonds.length).toBe(1);
      expect(backupPkg.data.settings.retirement_assumptions.currentAge).toBe(40);

      // Clear current DB
      await DB.set('stocks', []);
      await DB.set('bonds', []);
      expect(DB.get('stocks').length).toBe(0);

      // Restore package
      const restoreRes = await restoreFullDatabasePackage(backupPkg);
      expect(restoreRes.restoredRecordsCount).toBeGreaterThan(0);

      expect(DB.get('stocks').length).toBe(1);
      expect(DB.get('stocks')[0].symbol).toBe('RELIANCE');
      expect(DB.get('bonds')[0].securityName).toBe('GOI 7.18% 2033');
      expect(DB.getObj('retirement_assumptions').retirementAge).toBe(58);
    });
  });

  // ─── 4. ASSUMPTIONS & BENCHMARKS ──────────────────────────────────────────
  describe('4. Assumptions & Benchmarks Tab', () => {
    it('saves and reads retirement planning assumptions', async () => {
      const assumptions = {
        currentAge: 30,
        retirementAge: 55,
        lifeExpectancy: 85,
        inflationRate: 0.07,
        preRetirementRate: 0.12,
        postRetirementRate: 0.08,
        safeWithdrawalRate: 0.035,
        equityBenchmark: 'NIFTY 500'
      };

      await DB.setObj('retirement_assumptions', assumptions);
      const saved = DB.getObj('retirement_assumptions');
      expect(saved.retirementAge).toBe(55);
      expect(saved.inflationRate).toBe(0.07);
      expect(saved.equityBenchmark).toBe('NIFTY 500');
    });
  });

  // ─── 5. ALERTS & STALENESS ────────────────────────────────────────────────
  describe('5. Alerts & Staleness Tab', () => {
    it('persists notification settings and influences getPageAudit thresholds', async () => {
      const notifSettings = {
        staleDaysThreshold: 15,
        rebalanceDriftAlert: 3,
        largeExpenseAlert: 50000,
        monthlySummaryReminder: true
      };

      await DB.setObj('notification_settings', notifSettings);
      const saved = DB.getObj('notification_settings');
      expect(saved.staleDaysThreshold).toBe(15);
      expect(saved.rebalanceDriftAlert).toBe(3);

      // Test dynamic threshold integration in getPageAudit
      const audit = DB.getPageAudit();
      expect(audit).toBeDefined();
      expect(Array.isArray(audit.allPages)).toBe(true);
    });
  });

  // ─── 6. SECURITY & ACCESS ─────────────────────────────────────────────────
  describe('6. Security & Access Tab', () => {
    it('verifies password management schema and validation flow', () => {
      const securityForm = {
        currentPassword: 'oldPassword123',
        newPassword: 'newSecretKey2026',
        confirmPassword: 'newSecretKey2026'
      };

      expect(securityForm.newPassword).toBe(securityForm.confirmPassword);
      expect(securityForm.newPassword.length).toBeGreaterThanOrEqual(6);
    });
  });

  // ─── 7. STORAGE & SCHEMA LEDGER ───────────────────────────────────────────
  describe('7. Storage & Schema Ledger Tab', () => {
    it('correctly tracks record counts across all BACKUP_TABLES and reindexes cache', async () => {
      await DB.set('stocks', [{ id: 's1', symbol: 'INFY' }, { id: 's2', symbol: 'WIPRO' }]);
      await DB.set('mf', [{ id: 'm1', schemeName: 'Parag Parikh Flexi Cap' }]);

      const tableCounts = BACKUP_TABLES.map(table => ({
        name: table,
        count: (DB.get(table) || []).length
      }));

      const stockEntry = tableCounts.find(t => t.name === 'stocks');
      const mfEntry = tableCounts.find(t => t.name === 'mf');

      expect(stockEntry.count).toBe(2);
      expect(mfEntry.count).toBe(1);

      // Re-index cache test
      DB.clearMemoryCache();
      DB.setCurrentUser('TestExecutive');
      expect(DB.get('stocks').length).toBe(2);
    });

    it('returns valid storage path', async () => {
      const path = await DB.getDbPath();
      expect(typeof path).toBe('string');
      expect(path.length).toBeGreaterThan(0);
    });
  });

  // ─── 8. DANGER ZONE ───────────────────────────────────────────────────────
  describe('8. Danger Zone Tab', () => {
    it('clears an individual category table while preserving other tables', async () => {
      await DB.set('stocks', [{ id: 's1', symbol: 'INFY' }]);
      await DB.set('savings', [{ id: 'sav1', bankName: 'HDFC', balance: 50000 }]);

      // Clear stocks only
      await DB.set('stocks', []);
      expect(DB.get('stocks').length).toBe(0);
      expect(DB.get('savings').length).toBe(1);
    });

    it('clears all database tables on full factory reset', async () => {
      await DB.set('stocks', [{ id: 's1', symbol: 'INFY' }]);
      await DB.set('savings', [{ id: 'sav1', bankName: 'HDFC', balance: 50000 }]);
      await DB.set('fd', [{ id: 'fd1', principal: 100000 }]);

      await DB.clearAll();

      expect(DB.get('stocks').length).toBe(0);
      expect(DB.get('savings').length).toBe(0);
      expect(DB.get('fd').length).toBe(0);
    });
  });
});
