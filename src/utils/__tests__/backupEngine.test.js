import { describe, it, expect, beforeEach } from 'vitest';
import { DB } from '../db.js';
import { 
  exportFullDatabasePackage, 
  restoreFullDatabasePackage, 
  BACKUP_TABLES 
} from '../backupEngine.js';

describe('Universal Database Backup & Migration Engine', () => {
  beforeEach(() => {
    DB.clearMemoryCache();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
  });

  it('exports all 14+ database tables and settings into a structured package', async () => {
    await DB.set('stocks', [{ id: 's1', symbol: 'TCS', qty: 25, cmp: 3800 }]);
    await DB.set('mf', [{ id: 'm1', schemeName: 'Parag Parikh Flexi Cap', marketValue: 120000 }]);
    await DB.set('fd', [{ id: 'f1', bank: 'HDFC Bank', principal: 500000 }]);
    await DB.setObj('retirement_assumptions', { retirementAge: 60, inflationRate: 0.06 });

    const backup = exportFullDatabasePackage(DB);

    expect(backup.schemaVersion).toBe('2.0.0');
    expect(backup.app).toContain('MyCFO');
    expect(backup.exportedAt).toBeDefined();
    expect(backup.totalRecords).toBeGreaterThanOrEqual(3);
    
    expect(backup.data.tables.stocks).toHaveLength(1);
    expect(backup.data.tables.mf).toHaveLength(1);
    expect(backup.data.tables.fd).toHaveLength(1);
    expect(backup.data.settings.retirement_assumptions.retirementAge).toBe(60);

    // Verify all BACKUP_TABLES are present
    BACKUP_TABLES.forEach(table => {
      expect(backup.data.tables[table]).toBeDefined();
    });
  });

  it('restores a full backup package into a fresh database instance', async () => {
    const mockBackup = {
      schemaVersion: '2.0.0',
      exportedAt: new Date().toISOString(),
      exportedBy: 'TestUser',
      data: {
        tables: {
          stocks: [{ id: 's100', symbol: 'INFY', qty: 50 }],
          loans: [{ id: 'l1', bankName: 'SBI Home Loan', outstanding: 2500000 }],
          insurance: [{ id: 'ins1', policyName: 'Max Life Term', sumAssured: 10000000 }]
        },
        settings: {
          retirement_assumptions: { currentAge: 32, retirementAge: 55 },
          income_sources: [{ id: 'inc_1', name: 'Annual Salary', amount: 3600000 }]
        }
      }
    };

    const res = await restoreFullDatabasePackage(mockBackup, DB);
    expect(res.success).toBe(true);
    expect(res.restoredTablesCount).toBe(3);
    expect(res.restoredRecordsCount).toBe(3);

    expect(DB.get('stocks')).toHaveLength(1);
    expect(DB.get('stocks')[0].symbol).toBe('INFY');
    expect(DB.get('loans')).toHaveLength(1);
    expect(DB.get('insurance')).toHaveLength(1);
    expect(DB.getObj('retirement_assumptions').retirementAge).toBe(55);
    expect(DB.getObj('income_sources')).toHaveLength(1);
  });

  it('rejects corrupt or invalid backup packages with clear errors', async () => {
    await expect(restoreFullDatabasePackage(null, DB)).rejects.toThrow('Invalid backup package');
    await expect(restoreFullDatabasePackage({ foo: 'bar' }, DB)).rejects.toThrow('Missing data payload');
  });
});
