// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Universal Full Database Backup & Cross-Laptop Migration Engine
// ═══════════════════════════════════════════════════════════════════════════════

import { DB } from './db.js';

export const BACKUP_TABLES = [
  'owners',
  'savings',
  'fd',
  'stocks',
  'mf',
  'retirals',
  'bonds',
  'commodities',
  'pms',
  'property',
  'loans',
  'insurance',
  'snapshots',
  'custom_asset_types',
  'custom_asset_holdings',
  'custom_assets',
  'family_office_profile'
];

export const BACKUP_OBJECT_KEYS = [
  'retirement_assumptions',
  'income_sources',
  'expense_categories',
  'life_events',
  'page_import_timestamps',
  'mycfo_dashboard_layout',
  'mycfo_risk_profile'
];

/**
 * Generate a complete, self-contained backup package of the entire application database.
 */
export function exportFullDatabasePackage(customDb = null) {
  const db = customDb || DB;
  const now = new Date();
  const isoDate = now.toISOString();
  const currentUser = db.getCurrentUser ? db.getCurrentUser() : 'CFO Executive';

  const tablesData = {};
  const tableSummary = {};
  let totalRecords = 0;

  BACKUP_TABLES.forEach(table => {
    const rows = db.get(table) || [];
    const safeRows = Array.isArray(rows) ? rows : [];
    tablesData[table] = safeRows;
    tableSummary[table] = safeRows.length;
    totalRecords += safeRows.length;
  });

  const objectsData = {};
  BACKUP_OBJECT_KEYS.forEach(key => {
    const val = db.getObj(key, null);
    if (val !== null && val !== undefined) {
      objectsData[key] = val;
    }
  });

  const backupPackage = {
    schemaVersion: '2.0.0',
    app: 'MyCFO Private Wealth Operating System',
    exportedAt: isoDate,
    exportedBy: currentUser,
    totalRecords,
    tableSummary,
    data: {
      tables: tablesData,
      settings: objectsData
    }
  };

  return backupPackage;
}

/**
 * Restore an entire database backup package into the active application storage.
 */
export async function restoreFullDatabasePackage(backupPackage, customDb = null) {
  const db = customDb || DB;

  if (!backupPackage || typeof backupPackage !== 'object') {
    throw new Error('Invalid backup package: Expected a valid JSON object.');
  }

  const { data, schemaVersion } = backupPackage;
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid backup format: Missing data payload.');
  }

  const { tables = {}, settings = {} } = data;
  let restoredTablesCount = 0;
  let restoredRecordsCount = 0;

  // 1. Restore all primary data tables
  for (const [table, rows] of Object.entries(tables)) {
    if (Array.isArray(rows)) {
      await db.set(table, rows);
      restoredTablesCount++;
      restoredRecordsCount += rows.length;
    }
  }

  // 2. Restore all settings and objects
  for (const [key, value] of Object.entries(settings)) {
    if (value !== undefined && value !== null) {
      await db.setObj(key, value);
    }
  }

  // 3. Mark import timestamps refreshed
  if (db.recordPageImport) {
    Object.keys(tables).forEach(table => {
      db.recordPageImport(table, { count: tables[table]?.length || 0 });
    });
  }

  return {
    success: true,
    schemaVersion: schemaVersion || '2.0.0',
    restoredTablesCount,
    restoredRecordsCount,
    exportedAt: backupPackage.exportedAt,
    exportedBy: backupPackage.exportedBy
  };
}

/**
 * Download the backup package directly as a timestamped portable file (.mycfo or .json)
 */
export function downloadBackupFile(customDb = null) {
  const backup = exportFullDatabasePackage(customDb);
  const jsonStr = JSON.stringify(backup, null, 2);
  const now = new Date();
  const dateTag = now.toISOString().replace(/[:.]/g, '-').slice(0, 16);
  const filename = `MyCFO_Full_Backup_${dateTag}.mycfo`;

  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { filename, totalRecords: backup.totalRecords };
}

/**
 * Read and parse an uploaded backup file from input event or drag-drop.
 */
export function readBackupFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      return reject(new Error('No file selected'));
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result;
        const parsed = JSON.parse(text);
        
        // Basic schema validation
        if (!parsed.data && !parsed.owners && !parsed.stocks) {
          // Check if legacy raw-table backup format
          const legacyTables = {};
          let legacyCount = 0;
          BACKUP_TABLES.forEach(t => {
            if (Array.isArray(parsed[t])) {
              legacyTables[t] = parsed[t];
              legacyCount += parsed[t].length;
            }
          });

          if (legacyCount > 0) {
            return resolve({
              schemaVersion: '1.0.0 (Legacy)',
              app: 'MyCFO',
              exportedAt: new Date().toISOString(),
              totalRecords: legacyCount,
              data: { tables: legacyTables, settings: {} }
            });
          }

          return reject(new Error('Unrecognized backup format: No MyCFO data detected.'));
        }

        resolve(parsed);
      } catch (err) {
        reject(new Error('Failed to parse backup file. Please ensure it is a valid MyCFO .mycfo or .json file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsText(file);
  });
}
