const { app, BrowserWindow, ipcMain, dialog, Notification, Tray, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

// ─── Storage & Drive Safety Engine ──────────────────────────────────────────
const defaultUserDataPath = app.getPath('userData');
const defaultConfigPath = path.join(defaultUserDataPath, 'storage_config.json');

function resolveStorageDirectory() {
  // 1. Check user-configured custom storage path in storage_config.json
  try {
    if (fs.existsSync(defaultConfigPath)) {
      const config = JSON.parse(fs.readFileSync(defaultConfigPath, 'utf8'));
      if (config && config.customStoragePath && typeof config.customStoragePath === 'string') {
        const customPath = path.resolve(config.customStoragePath);
        if (fs.existsSync(customPath)) {
          return customPath;
        }
      }
    }
  } catch (err) {
    console.error('[Storage] Error reading storage_config.json:', err);
  }

  // 2. Check if running as Portable Executable (process.env.PORTABLE_EXECUTABLE_DIR)
  if (process.env.PORTABLE_EXECUTABLE_DIR) {
    const portableDataDir = path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'data');
    if (!fs.existsSync(portableDataDir)) {
      try { fs.mkdirSync(portableDataDir, { recursive: true }); } catch {}
    }
    return portableDataDir;
  }

  // 3. Check if installed on a non-C drive (e.g. D:\MyCFO\MyCFO.exe)
  try {
    const exePath = app.getPath('exe');
    const exeDir = path.dirname(exePath);
    const driveLetter = exePath.slice(0, 2).toUpperCase();
    if (driveLetter && driveLetter !== 'C:' && !exeDir.toLowerCase().includes('appdata') && !exeDir.toLowerCase().includes('temp')) {
      const localDataDir = path.join(exeDir, 'data');
      if (!fs.existsSync(localDataDir)) {
        try { fs.mkdirSync(localDataDir, { recursive: true }); } catch {}
      }
      return localDataDir;
    }
  } catch {}

  // 4. Default fallback: userData directory
  return defaultUserDataPath;
}

let currentStorageDir = resolveStorageDirectory();
let usersDir = path.join(currentStorageDir, 'users');
if (!fs.existsSync(usersDir)) {
  fs.mkdirSync(usersDir, { recursive: true });
}

const Database = require('better-sqlite3');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { checkPdfEncrypted, parseCASBuffer } = require('./casParser');

let registryDbPath = path.join(currentStorageDir, 'registry.db');
let registryDb = new Database(registryDbPath);
registryDb.pragma('journal_mode = WAL');
registryDb.pragma('foreign_keys = ON');
registryDb.pragma('busy_timeout = 5000');

function ensureRegistrySchema() {
  registryDb.prepare(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      last_login TEXT
    )
  `).run();

  try { registryDb.prepare("ALTER TABLE users ADD COLUMN email TEXT").run(); } catch(e){}
  try { registryDb.prepare("ALTER TABLE users ADD COLUMN google_id TEXT").run(); } catch(e){}
}
ensureRegistrySchema();

// ─── User ID Generation ──────────────────────────────────────────────────────
function generateUserId() {
  return 'user_' + crypto.randomBytes(12).toString('hex');
}

// ─── Active Session ──────────────────────────────────────────────────────────
let activeSession = {
  userId: null,
  username: null,
  userDb: null,
  loggedInAt: null,
  lastActivity: null,
  isLocked: false
};

// ─── Legacy Database Migration Engine ─────────────────────────────────────────
function findLegacyDatabasePaths() {
  const candidates = [
    path.join(defaultUserDataPath, 'mycfo.db'),
    path.join(defaultUserDataPath, 'data.db'),
    path.join(app.getPath('appData'), 'MyCFO', 'mycfo.db'),
    path.join(app.getPath('appData'), 'mycfo', 'mycfo.db'),
    path.join(app.getPath('appData'), 'MyCFO', 'data.db'),
    path.join(app.getPath('appData'), 'mycfo', 'data.db'),
  ];
  return [...new Set(candidates)].filter(p => {
    try {
      return fs.existsSync(p) && fs.statSync(p).isFile() && !p.includes(path.sep + 'users' + path.sep);
    } catch {
      return false;
    }
  });
}

function normalizeLegacyRow(tbl, row) {
  const norm = { ...row };
  if (tbl === 'savings_accounts' || tbl === 'savings') {
    if (row.bank_name && !norm.bankName) norm.bankName = row.bank_name;
    if (row.account_number && !norm.accountNo) norm.accountNo = row.account_number;
    if (row.accountNo && !norm.accountNo) norm.accountNo = row.accountNo;
    if (row.owner && !norm.owner_id) norm.owner_id = row.owner;
    if (row.account_type && !norm.accountType) norm.accountType = row.account_type;
    if (row.interest_rate !== undefined && norm.interestRate === undefined) norm.interestRate = row.interest_rate;
  }
  if (tbl === 'fixed_deposits' || tbl === 'fd') {
    if (row.bank_name && !norm.bankName) norm.bankName = row.bank_name;
    if (row.fd_number && !norm.fdNo) norm.fdNo = row.fd_number;
    if (row.fdNumber && !norm.fdNo) norm.fdNo = row.fdNumber;
    if (row.owner && !norm.owner_id) norm.owner_id = row.owner;
    if (row.interest_rate !== undefined && norm.rate === undefined) norm.rate = row.interest_rate;
    if (row.interestRate !== undefined && norm.rate === undefined) norm.rate = row.interestRate;
    if (row.maturity_amount !== undefined && norm.maturityAmt === undefined) norm.maturityAmt = row.maturity_amount;
    if (row.maturity_date && !norm.maturityDate) norm.maturityDate = row.maturity_date;
    if (row.maturityDate && !norm.maturityDate) norm.maturityDate = row.maturityDate;
    if (row.start_date && !norm.investedDate) norm.investedDate = row.start_date;
    if (row.startDate && !norm.investedDate) norm.investedDate = row.startDate;
    if (row.investedDate && !norm.investedDate) norm.investedDate = row.investedDate;
    if (row.tenure_months !== undefined && norm.tenureMonths === undefined) norm.tenureMonths = row.tenure_months;
    if (row.category && !norm.category) norm.category = row.category;
  }
  if (tbl === 'family_members' || tbl === 'owners') {
    if (row.relation && !norm.relationship) norm.relationship = row.relation;
    if (row.is_primary === undefined) norm.is_primary = (row.relation === 'Self' || row.relationship === 'Self') ? 1 : 0;
  }
  if (tbl === 'mutual_funds' || tbl === 'mf') {
    if (row.fund_name && !norm.schemeName) norm.schemeName = row.fund_name;
    if (row.folio_number && !norm.folioNo) norm.folioNo = row.folio_number;
    if (row.current_nav !== undefined && norm.nav === undefined) norm.nav = row.current_nav;
    if (row.avg_nav !== undefined && norm.avgPurchaseNav === undefined) norm.avgPurchaseNav = row.avg_nav;
  }
  if (norm.id !== undefined && norm.id !== null) {
    norm.id = String(norm.id);
  }
  return norm;
}

function migrateLegacyDataIfPresent(targetUserDb, userId, username) {
  try {
    // Check if target user db already has records in primary asset tables
    const tableChecks = ['stocks', 'savings', 'fd', 'mf', 'retirals', 'bonds', 'commodities', 'pms', 'property', 'loans', 'insurance'];
    let currentRecordCount = 0;
    for (const tbl of tableChecks) {
      try {
        const row = targetUserDb.prepare(`SELECT count(*) as cnt FROM ${tbl}`).get();
        if (row && row.cnt > 0) currentRecordCount += row.cnt;
      } catch {}
    }

    if (currentRecordCount > 0) {
      return false; // Target user db already has data
    }

    const legacyPaths = findLegacyDatabasePaths();
    if (legacyPaths.length === 0) {
      return false;
    }

    console.log(`[Migration] Checking ${legacyPaths.length} legacy database candidate(s) for user ${username || userId}...`);

    for (const legacyPath of legacyPaths) {
      let legacyDb = null;
      try {
        legacyDb = new Database(legacyPath, { readonly: true });
        const tables = legacyDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(t => t.name);

        if (tables.length === 0) {
          legacyDb.close();
          continue;
        }

        let migratedCount = 0;
        const allTablesToMigrate = [
          'owners', 'savings', 'fd', 'stocks', 'mf', 'retirals',
          'bonds', 'commodities', 'pms', 'property', 'loans',
          'insurance', 'snapshots', 'app_settings',
          'family_members', 'savings_accounts', 'fixed_deposits', 'mutual_funds'
        ];

        for (const tbl of allTablesToMigrate) {
          if (!tables.includes(tbl)) continue;

          try {
            const rows = legacyDb.prepare(`SELECT * FROM ${tbl}`).all();
            if (!rows || rows.length === 0) continue;

            let targetTable = tbl;
            if (tbl === 'savings_accounts') targetTable = 'savings';
            else if (tbl === 'fixed_deposits') targetTable = 'fd';
            else if (tbl === 'family_members') targetTable = 'owners';
            else if (tbl === 'mutual_funds') targetTable = 'mf';

            const targetTableInfo = targetUserDb.pragma(`table_info(${targetTable})`);
            const allowedCols = new Set(targetTableInfo.map(col => col.name));

            targetUserDb.transaction(() => {
              for (const r of rows) {
                const norm = normalizeLegacyRow(tbl, r);
                const cols = Object.keys(norm).filter(c => allowedCols.has(c));
                if (cols.length === 0) continue;
                const ph = cols.map(() => '?').join(', ');
                targetUserDb.prepare(`INSERT OR REPLACE INTO ${targetTable} (${cols.join(', ')}) VALUES (${ph})`)
                  .run(cols.map(c => norm[c]));
                migratedCount++;
              }
            })();

            console.log(`[Migration] Migrated ${rows.length} rows from legacy table '${tbl}' into '${targetTable}'`);
          } catch (tblErr) {
            console.error(`[Migration] Error migrating table ${tbl}:`, tblErr.message);
          }
        }

        legacyDb.close();

        if (migratedCount > 0) {
          console.log(`[Migration] Successfully restored ${migratedCount} total records from ${legacyPath} into user ${username || userId}!`);
          return true;
        }
      } catch (err) {
        if (legacyDb) try { legacyDb.close(); } catch {}
        console.error(`[Migration] Error checking legacy database ${legacyPath}:`, err.message);
      }
    }
  } catch (globalErr) {
    console.error('[Migration] Global migration exception:', globalErr);
  }
  return false;
}

// ─── User Database Initialization ────────────────────────────────────────────
function initializeUserDatabase(userId, username = null) {
  const userDbDir = path.join(usersDir, userId);
  if (!fs.existsSync(userDbDir)) {
    fs.mkdirSync(userDbDir, { recursive: true });
  }
  const userDbPath = path.join(userDbDir, 'mycfo.db');
  const userDb = new Database(userDbPath);
  userDb.pragma('journal_mode = WAL');
  userDb.pragma('foreign_keys = ON');
  userDb.pragma('busy_timeout = 5000');

  // Schema from Part 3 and original schema merged
  userDb.exec(`
    CREATE TABLE IF NOT EXISTS family_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      relation TEXT,
      dob TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS savings_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bank_name TEXT,
      account_number TEXT,
      account_type TEXT,
      owner TEXT,
      balance REAL DEFAULT 0,
      interest_rate REAL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fixed_deposits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bank_name TEXT,
      fd_number TEXT,
      owner TEXT,
      principal REAL,
      interest_rate REAL,
      tenure_months INTEGER,
      start_date TEXT,
      maturity_date TEXT,
      maturity_amount REAL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stocks (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      symbol TEXT,
      companyName TEXT,
      isin TEXT,
      qty REAL DEFAULT 0,
      avgCost REAL DEFAULT 0,
      cmp REAL DEFAULT 0,
      realizedPL REAL DEFAULT 0,
      stock_name TEXT,
      owner TEXT,
      quantity REAL,
      purchase_price REAL,
      purchase_date TEXT,
      current_price REAL,
      exchange TEXT DEFAULT 'NSE',
      purchaseDate TEXT,
      category TEXT DEFAULT 'Large Cap',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS mutual_funds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fund_name TEXT,
      category TEXT,
      owner TEXT,
      units REAL,
      purchase_nav REAL,
      current_nav REAL,
      investment_amount REAL,
      sip_amount REAL,
      purchase_date TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bonds (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      bondType TEXT,
      securityName TEXT,
      valueAtCost REAL DEFAULT 0,
      valueAtMarket REAL DEFAULT 0,
      bond_name TEXT,
      issuer TEXT,
      category TEXT,
      owner TEXT,
      face_value REAL,
      quantity REAL,
      purchase_price REAL,
      coupon_rate REAL,
      maturity_date TEXT,
      credit_rating TEXT,
      coupon REAL DEFAULT 0,
      yield REAL DEFAULT 0,
      maturityDate TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS commodities (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      commodityType TEXT,
      grams REAL DEFAULT 0,
      ratePerGram REAL DEFAULT 0,
      amount REAL DEFAULT 0,
      commodity_name TEXT,
      category TEXT,
      owner TEXT,
      quantity REAL,
      unit TEXT,
      purchase_rate REAL,
      current_rate REAL,
      purchase_date TEXT,
      storage_location TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS insurance (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      policyNo TEXT,
      insurer TEXT,
      type TEXT,
      planName TEXT,
      sumAssured REAL DEFAULT 0,
      premium REAL DEFAULT 0,
      premiumFreq TEXT DEFAULT 'Annual',
      startDate TEXT,
      endDate TEXT,
      nominee TEXT,
      nextPremiumDate TEXT,
      policy_name TEXT,
      policy_type TEXT,
      owner TEXT,
      sum_assured REAL,
      premium_amount REAL,
      premium_frequency TEXT,
      start_date TEXT,
      maturity_date TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS retirals (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      category TEXT,
      trustEpfo TEXT,
      currentAmount REAL DEFAULT 0,
      roi REAL DEFAULT 0,
      asset_name TEXT,
      asset_type TEXT,
      owner TEXT,
      corpus_amount REAL,
      monthly_contribution REAL,
      interest_rate REAL,
      target_amount REAL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pms_alternatives (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      investment_name TEXT,
      category TEXT,
      fund_manager TEXT,
      owner TEXT,
      invested_amount REAL,
      current_value REAL,
      investment_date TEXT,
      status TEXT DEFAULT 'Active',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS property (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      propertyName TEXT,
      type TEXT,
      location TEXT,
      area REAL DEFAULT 0,
      areaUnit TEXT DEFAULT 'sq ft',
      purchaseDate TEXT,
      purchaseValue REAL DEFAULT 0,
      marketValue REAL DEFAULT 0,
      property_name TEXT,
      property_type TEXT,
      owner TEXT,
      city TEXT,
      state TEXT,
      rental_income REAL,
      occupancy_status TEXT,
      purchase_date TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- Original tables that don't overlap with Part 3 names:
    CREATE TABLE IF NOT EXISTS owners (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      relationship TEXT DEFAULT 'Self',
      is_primary INTEGER DEFAULT 0,
      age INTEGER DEFAULT 35,
      photo TEXT,
      avatar TEXT,
      email TEXT,
      phone TEXT,
      pan TEXT,
      aadhaar TEXT,
      ckyc TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS savings (
      id TEXT PRIMARY KEY,
      bankName TEXT,
      branch TEXT,
      owner_id TEXT,
      nominee TEXT,
      accountNo TEXT,
      balance REAL DEFAULT 0,
      interestRate REAL DEFAULT 3.5
    );

    CREATE TABLE IF NOT EXISTS fd (
      id TEXT PRIMARY KEY,
      bankName TEXT,
      category TEXT,
      fdNo TEXT,
      owner_id TEXT,
      nominee TEXT,
      principal REAL DEFAULT 0,
      maturityAmt REAL DEFAULT 0,
      rate REAL DEFAULT 0,
      cumulative INTEGER DEFAULT 1,
      investedDate TEXT,
      maturityDate TEXT
    );

    CREATE TABLE IF NOT EXISTS mf (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      folioNo TEXT,
      isin TEXT,
      fundHouse TEXT,
      schemeName TEXT,
      costValue REAL DEFAULT 0,
      unitBalance REAL DEFAULT 0,
      navDate TEXT,
      nav REAL DEFAULT 0,
      marketValue REAL DEFAULT 0,
      fundType TEXT DEFAULT 'Equity',
      fundSubType TEXT DEFAULT 'Large Cap'
    );

    CREATE TABLE IF NOT EXISTS pms (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      joint_owner_id TEXT,
      name TEXT,
      investmentType TEXT,
      company TEXT,
      manager TEXT,
      pmsName TEXT,
      investedDate TEXT,
      investedAmount REAL DEFAULT 0,
      currentAmount REAL DEFAULT 0,
      gain REAL DEFAULT 0,
      gainPct REAL DEFAULT 0,
      xirr REAL DEFAULT 0,
      status TEXT DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS loans (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      name TEXT,
      loan_name TEXT,
      loanType TEXT,
      lender TEXT,
      accountNo TEXT,
      sanctionedAmount REAL DEFAULT 0,
      sanctioned_amount REAL DEFAULT 0,
      original_principal REAL DEFAULT 0,
      principal REAL DEFAULT 0,
      outstanding REAL DEFAULT 0,
      current_outstanding REAL DEFAULT 0,
      rate REAL DEFAULT 0,
      interest_rate REAL DEFAULT 0,
      emi REAL DEFAULT 0,
      dueDate INTEGER DEFAULT 5,
      tenure INTEGER DEFAULT 0,
      startDate TEXT,
      disbursement_date TEXT,
      endDate TEXT,
      maturity_date TEXT,
      status TEXT DEFAULT 'Active',
      collateral TEXT,
      notes TEXT,
      is_secured INTEGER DEFAULT 0,
      frequency TEXT DEFAULT 'Monthly'
    );

    CREATE TABLE IF NOT EXISTS snapshots (
      id TEXT PRIMARY KEY,
      snapshotDate TEXT,
      ownerFilter TEXT,
      netWorth REAL,
      totalAssets REAL,
      totalLiabilities REAL,
      savings REAL,
      fd REAL,
      stocks REAL,
      mf REAL,
      retirals REAL,
      bonds REAL,
      commodities REAL,
      pms REAL,
      property REAL,
      loans REAL,
      notes TEXT,
      totals_json TEXT,
      by_owner_json TEXT,
      data_json TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS insurance_policies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      policy_name TEXT,
      policy_type TEXT,
      owner TEXT,
      sum_assured REAL DEFAULT 0,
      premium_amount REAL DEFAULT 0,
      premium_frequency TEXT DEFAULT 'Annual',
      start_date TEXT,
      maturity_date TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS life_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_name TEXT,
      target_year INTEGER,
      estimated_cost REAL DEFAULT 0,
      owner TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS income_sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_name TEXT,
      amount REAL DEFAULT 0,
      frequency TEXT DEFAULT 'Monthly',
      owner TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expense_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_name TEXT,
      monthly_budget REAL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS retirement_assumptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      current_age INTEGER DEFAULT 35,
      retirement_age INTEGER DEFAULT 60,
      life_expectancy INTEGER DEFAULT 85,
      monthly_expense REAL DEFAULT 100000,
      inflation_rate REAL DEFAULT 6.0,
      pre_retirement_roi REAL DEFAULT 12.0,
      post_retirement_roi REAL DEFAULT 8.0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS custom_asset_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type_name TEXT NOT NULL,
      liquidity_class TEXT NOT NULL CHECK(liquidity_class IN ('Liquid', 'Non-Liquid')),
      sub_category TEXT,
      icon TEXT DEFAULT 'category',
      field_schema TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS custom_asset_holdings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_type_id INTEGER NOT NULL,
      owner TEXT,
      field_values TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (asset_type_id) REFERENCES custom_asset_types(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS custom_assets (
      id TEXT PRIMARY KEY,
      name TEXT,
      assetType TEXT,
      section TEXT,
      currentValue REAL DEFAULT 0,
      investedValue REAL DEFAULT 0,
      owner_id TEXT,
      icon TEXT,
      notes TEXT,
      items_json TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS auth (
      id TEXT PRIMARY KEY,
      pin TEXT,
      securityQuestion TEXT,
      securityAnswer TEXT,
      registered INTEGER DEFAULT 1,
      createdAt TEXT DEFAULT (datetime('now'))
    );
  `);

  try { userDb.prepare("ALTER TABLE stocks ADD COLUMN exchange TEXT DEFAULT 'NSE'").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE stocks ADD COLUMN purchaseDate TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE stocks ADD COLUMN category TEXT DEFAULT 'Large Cap'").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE bonds ADD COLUMN coupon REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE bonds ADD COLUMN yield REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE bonds ADD COLUMN maturityDate TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE pms ADD COLUMN name TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE pms ADD COLUMN manager TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE pms ADD COLUMN joint_owner_id TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE pms ADD COLUMN xirr REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE pms ADD COLUMN status TEXT DEFAULT 'ACTIVE'").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE owners ADD COLUMN age INTEGER DEFAULT 35").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE owners ADD COLUMN photo TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE owners ADD COLUMN avatar TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE owners ADD COLUMN email TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE owners ADD COLUMN phone TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE owners ADD COLUMN pan TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE owners ADD COLUMN aadhaar TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE owners ADD COLUMN ckyc TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE snapshots ADD COLUMN imageData TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE snapshots ADD COLUMN date_formatted TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE snapshots ADD COLUMN totals_json TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE snapshots ADD COLUMN by_owner_json TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE snapshots ADD COLUMN data_json TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE snapshots ADD COLUMN created_at TEXT DEFAULT (datetime('now'))").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE snapshots ADD COLUMN owner_name TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE snapshots ADD COLUMN lowRiskPct REAL").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE snapshots ADD COLUMN modRiskPct REAL").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE snapshots ADD COLUMN highRiskPct REAL").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE property ADD COLUMN appreciation REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE property ADD COLUMN rentalIncome REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE property ADD COLUMN rentalYield REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE property ADD COLUMN occupancyStatus TEXT DEFAULT 'Rented'").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE property ADD COLUMN taxAmount REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE savings ADD COLUMN interestRate REAL DEFAULT 3.5").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN name TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN loan_name TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN sanctionedAmount REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN sanctioned_amount REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN original_principal REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN current_outstanding REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN interest_rate REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN EMI REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN status TEXT DEFAULT 'Active'").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN dueDate INTEGER DEFAULT 5").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN disbursement_date TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN maturity_date TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN collateral TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN notes TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN is_secured INTEGER DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN frequency TEXT DEFAULT 'Monthly'").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE insurance ADD COLUMN maturityValue REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE insurance ADD COLUMN status TEXT DEFAULT 'Active'").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE insurance ADD COLUMN notes TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE fd ADD COLUMN category TEXT DEFAULT 'Bank FD'").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE fd ADD COLUMN nominee TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE fd ADD COLUMN cumulative INTEGER DEFAULT 1").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE fd ADD COLUMN investedDate TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE fd ADD COLUMN maturityDate TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE fd ADD COLUMN notes TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE fd ADD COLUMN tenureMonths INTEGER").run(); } catch(e){}

  // Ensure default owner is created for new user accounts with clean slate
  if (username) {
    try {
      const existing = userDb.prepare('SELECT count(*) as cnt FROM owners').get();
      if (!existing || existing.cnt === 0) {
        userDb.prepare("INSERT INTO owners (id, name, relationship, is_primary, age) VALUES (?, ?, 'Self', 1, 35)").run('owner_1', username);
      }
    } catch (e) {
      console.error('Error initializing default owner in user db:', e);
    }
  }

  return userDb;
}

// ─── Query Helpers ───────────────────────────────────────────────────────────
function queryAll(sql, params = []) {
  if (!activeSession.userDb) throw new Error('Not authenticated');
  return activeSession.userDb.prepare(sql).all(params);
}

function queryRun(sql, params = []) {
  if (!activeSession.userDb) throw new Error('Not authenticated');
  activeSession.userDb.prepare(sql).run(params);
}

// ─── Table Name Whitelist for SQL Security ──────────────────────────────────
const VALID_TABLES = new Set([
  'owners', 'family_members', 'savings', 'savings_accounts', 'fd', 'fixed_deposits',
  'stocks', 'mf', 'mutual_funds', 'retirals', 'bonds', 'commodities',
  'pms', 'pms_alternatives', 'property', 'loans', 'insurance', 'insurance_policies',
  'snapshots', 'app_settings', 'life_events', 'income_sources', 'expense_categories',
  'retirement_assumptions', 'auth', 'custom_asset_types', 'custom_asset_holdings', 'custom_assets'
]);

function isValidTable(table) {
  return typeof table === 'string' && VALID_TABLES.has(table.toLowerCase().trim());
}

// ─── Custom Assets IPC Handlers ───────────────────────────────────────────────
ipcMain.handle('customAssets:createType', async (event, { typeName, liquidityClass, subCategory, icon, fieldSchema }) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  try {
    const stmt = activeSession.userDb.prepare(`
      INSERT INTO custom_asset_types (type_name, liquidity_class, sub_category, icon, field_schema)
      VALUES (?, ?, ?, ?, ?)
    `);
    const result = stmt.run(typeName, liquidityClass, subCategory || '', icon || 'category', JSON.stringify(fieldSchema || []));
    return {
      success: true,
      assetType: { id: result.lastInsertRowid, typeName, liquidityClass, subCategory, icon, fieldSchema }
    };
  } catch (e) {
    console.error('customAssets:createType error:', e.message);
    return { success: false, error: e.message };
  }
});

ipcMain.handle('customAssets:getAllTypes', () => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  try {
    const types = activeSession.userDb.prepare('SELECT * FROM custom_asset_types ORDER BY created_at ASC').all();
    return {
      success: true,
      data: types.map(t => ({
        ...t,
        fieldSchema: typeof t.field_schema === 'string' ? JSON.parse(t.field_schema || '[]') : (t.field_schema || [])
      }))
    };
  } catch (e) {
    console.error('customAssets:getAllTypes error:', e.message);
    return { success: false, error: e.message, data: [] };
  }
});

ipcMain.handle('customAssets:deleteType', (event, typeId) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  try {
    activeSession.userDb.prepare('DELETE FROM custom_asset_holdings WHERE asset_type_id = ?').run(typeId);
    activeSession.userDb.prepare('DELETE FROM custom_asset_types WHERE id = ?').run(typeId);
    return { success: true };
  } catch (e) {
    console.error('customAssets:deleteType error:', e.message);
    return { success: false, error: e.message };
  }
});

ipcMain.handle('customAssets:addHolding', (event, { assetTypeId, owner, fieldValues }) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  try {
    const stmt = activeSession.userDb.prepare(`
      INSERT INTO custom_asset_holdings (asset_type_id, owner, field_values)
      VALUES (?, ?, ?)
    `);
    const result = stmt.run(assetTypeId, owner || '', JSON.stringify(fieldValues || {}));
    return { success: true, id: result.lastInsertRowid };
  } catch (e) {
    console.error('customAssets:addHolding error:', e.message);
    return { success: false, error: e.message };
  }
});

ipcMain.handle('customAssets:getHoldings', (event, assetTypeId) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  try {
    const query = assetTypeId 
      ? activeSession.userDb.prepare('SELECT * FROM custom_asset_holdings WHERE asset_type_id = ? ORDER BY created_at DESC')
      : activeSession.userDb.prepare('SELECT * FROM custom_asset_holdings ORDER BY created_at DESC');
    const holdings = assetTypeId ? query.all(assetTypeId) : query.all();
    return {
      success: true,
      data: holdings.map(h => ({
        ...h,
        fieldValues: typeof h.field_values === 'string' ? JSON.parse(h.field_values || '{}') : (h.field_values || {})
      }))
    };
  } catch (e) {
    console.error('customAssets:getHoldings error:', e.message);
    return { success: false, error: e.message, data: [] };
  }
});

ipcMain.handle('customAssets:updateHolding', (event, { holdingId, fieldValues, owner }) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  try {
    if (owner !== undefined) {
      activeSession.userDb.prepare(
        'UPDATE custom_asset_holdings SET field_values = ?, owner = ? WHERE id = ?'
      ).run(JSON.stringify(fieldValues || {}), owner || '', holdingId);
    } else {
      activeSession.userDb.prepare(
        'UPDATE custom_asset_holdings SET field_values = ? WHERE id = ?'
      ).run(JSON.stringify(fieldValues || {}), holdingId);
    }
    return { success: true };
  } catch (e) {
    console.error('customAssets:updateHolding error:', e.message);
    return { success: false, error: e.message };
  }
});

ipcMain.handle('customAssets:deleteHolding', (event, holdingId) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  try {
    activeSession.userDb.prepare('DELETE FROM custom_asset_holdings WHERE id = ?').run(holdingId);
    return { success: true };
  } catch (e) {
    console.error('customAssets:deleteHolding error:', e.message);
    return { success: false, error: e.message };
  }
});

// ─── Professional Tax Report IPC Handler ──────────────────────────────────────
ipcMain.handle('tax:generateReport', async (event, { financialYear, pdfBase64, customPath }) => {
  try {
    const fy = financialYear || '2025-26';
    const downloadsDir = app.getPath('downloads');
    const fileName = `MyCFO_Tax_Report_FY_${fy.replace(/-/g, '_')}.pdf`;
    const outputPath = customPath || path.join(downloadsDir, fileName);

    if (pdfBase64) {
      const buffer = Buffer.from(pdfBase64, 'base64');
      fs.writeFileSync(outputPath, buffer);
      return { success: true, filePath: outputPath, fileName };
    }

    return { success: false, error: 'No PDF payload provided' };
  } catch (e) {
    console.error('tax:generateReport error:', e.message);
    return { success: false, error: e.message };
  }
});

// ─── IPC Handlers ──────────────────────────────────────────────────────────────
ipcMain.handle('db:getAll', (event, table) => {
  if (!activeSession.userDb) return [];
  if (!isValidTable(table)) {
    console.error('db:getAll rejected invalid table name:', table);
    return [];
  }
  try { return queryAll(`SELECT * FROM ${table}`); }
  catch (e) {
    if (e.message && e.message.includes('no such table')) {
      return [];
    }
    console.error('db:getAll error', table, e.message);
    return [];
  }
});

ipcMain.handle('db:upsert', (event, { table, row }) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  if (!isValidTable(table)) return { success: false, error: 'Invalid table name' };
  try {
    const tableInfo = activeSession.userDb.pragma(`table_info(${table})`);
    const allowedCols = new Set(tableInfo.map(col => col.name));
    const cols = Object.keys(row).filter(c => allowedCols.has(c));
    if (!cols.length) return { success: true };
    const ph = cols.map(() => '?').join(', ');
    queryRun(`INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${ph})`, cols.map(c => row[c]));
    return { success: true };
  } catch (e) {
    console.error('db:upsert error', table, e.message);
    return { success: false, error: e.message };
  }
});

ipcMain.handle('db:delete', (event, { table, id }) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  if (!isValidTable(table)) return { success: false, error: 'Invalid table name' };
  try { queryRun(`DELETE FROM ${table} WHERE id = ?`, [id]); return { success: true }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('db:bulkInsert', (event, { table, rows }) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  if (!isValidTable(table)) return { success: false, error: 'Invalid table name' };
  try {
    if (!rows || !rows.length) return { success: true, count: 0 };
    const tableInfo = activeSession.userDb.pragma(`table_info(${table})`);
    const allowedCols = new Set(tableInfo.map(col => col.name));
    
    // Find all distinct valid columns across all objects in rows
    const colsSet = new Set();
    for (const r of rows) {
      if (r && typeof r === 'object') {
        Object.keys(r).forEach(k => {
          if (allowedCols.has(k)) colsSet.add(k);
        });
      }
    }
    const cols = Array.from(colsSet);
    if (!cols.length) return { success: true, count: 0 };
    const ph = cols.map(() => '?').join(', ');
    const sql = `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${ph})`;
    activeSession.userDb.transaction(() => {
      const stmt = activeSession.userDb.prepare(sql);
      for (const row of rows) {
        if (!row || typeof row !== 'object') continue;
        const vals = cols.map(c => row[c] !== undefined ? row[c] : null);
        stmt.run(vals);
      }
    })();
    return { success: true, count: rows.length };
  } catch (e) {
    console.error('db:bulkInsert error', table, e.message);
    return { success: false, error: e.message };
  }
});

ipcMain.handle('db:getSetting', (event, key) => {
  if (!activeSession.userDb) return null;
  try {
    const rows = queryAll('SELECT value FROM app_settings WHERE key = ?', [key]);
    return rows.length ? JSON.parse(rows[0].value) : null;
  } catch { return null; }
});

ipcMain.handle('db:setSetting', (event, { key, value }) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  try { queryRun('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', [key, JSON.stringify(value)]); return { success: true }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('db:exportAll', () => {
  if (!activeSession.userDb) return {};
  const tables = ['owners','savings','fd','stocks','mf','retirals','bonds','commodities','pms','property','loans','insurance','snapshots','app_settings'];
  const result = {};
  for (const t of tables) {
    try {
      result[t] = queryAll(`SELECT * FROM ${t}`);
    } catch {
      result[t] = [];
    }
  }
  return result;
});

ipcMain.handle('db:importAll', (event, data) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  try {
    const tables = ['owners','savings','fd','stocks','mf','retirals','bonds','commodities','pms','property','loans','insurance','snapshots','app_settings'];
    activeSession.userDb.transaction(() => {
      for (const table of tables) {
        if (!data[table]?.length) continue;
        activeSession.userDb.prepare(`DELETE FROM ${table}`).run();
        const tableInfo = activeSession.userDb.pragma(`table_info(${table})`);
        const allowedCols = new Set(tableInfo.map(col => col.name));
        const cols = Object.keys(data[table][0]).filter(c => allowedCols.has(c));
        if (!cols.length) continue;
        const ph = cols.map(() => '?').join(', ');
        const sql = `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${ph})`;
        const stmt = activeSession.userDb.prepare(sql);
        for (const row of data[table]) {
          stmt.run(cols.map(c => typeof row[c] === 'object' && row[c] !== null ? JSON.stringify(row[c]) : row[c]));
        }
      }
    })();
    return { success: true };
  } catch (e) {
    console.error('db:importAll error', e.message);
    return { success: false, error: e.message };
  }
});

ipcMain.handle('db:getPath', () => {
  if (activeSession.userId) {
    return path.join(usersDir, activeSession.userId, 'mycfo.db');
  }
  return path.join(currentStorageDir, 'registry.db');
});

// ─── Storage & Database Relocation IPC Handlers ──────────────────────────────
ipcMain.handle('storage:getStorageInfo', async () => {
  const driveLetter = (currentStorageDir.slice(0, 2) || '').toUpperCase();
  const isNonCDrive = (driveLetter !== 'C:' && driveLetter !== 'C' && driveLetter.length === 2);
  const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);
  
  const availableDrives = [];
  if (process.platform === 'win32') {
    const letters = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'C'];
    for (const l of letters) {
      const root = `${l}:\\`;
      try {
        if (fs.existsSync(root)) {
          availableDrives.push(root);
        }
      } catch {}
    }
  }

  return {
    currentPath: currentStorageDir,
    driveLetter,
    isNonCDrive,
    isPortable,
    availableDrives,
    usersDir,
    registryDbPath,
    activeUserDbPath: activeSession.userId ? path.join(usersDir, activeSession.userId, 'mycfo.db') : null
  };
});

ipcMain.handle('storage:selectFolder', async () => {
  if (!mainWindow) return { canceled: true };
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Non-C Drive Folder for MyCFO Database Storage',
      properties: ['openDirectory', 'createDirectory'],
      message: 'Choose a folder on D:\\, E:\\, or an external drive to safeguard your database.'
    });
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return { canceled: true };
    }
    const selected = result.filePaths[0];
    const drive = (selected.slice(0, 2) || '').toUpperCase();
    return {
      canceled: false,
      selectedPath: selected,
      driveLetter: drive,
      isNonCDrive: drive !== 'C:' && drive !== 'C'
    };
  } catch (err) {
    console.error('storage:selectFolder error:', err);
    return { canceled: true, error: err.message };
  }
});

ipcMain.handle('storage:relocateDatabase', async (event, { targetDir }) => {
  try {
    if (!targetDir || typeof targetDir !== 'string') {
      return { success: false, error: 'Target directory is required.' };
    }
    const cleanTarget = path.resolve(targetDir);
    if (!fs.existsSync(cleanTarget)) {
      fs.mkdirSync(cleanTarget, { recursive: true });
    }

    const driveLetter = (cleanTarget.slice(0, 2) || '').toUpperCase();

    // 1. Close current open databases
    if (activeSession.userDb) {
      try { activeSession.userDb.close(); } catch {}
      activeSession.userDb = null;
    }
    if (registryDb) {
      try { registryDb.close(); } catch {}
    }

    // 2. Recursive folder copy helper
    function copyFolderRecursive(src, dest) {
      if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
      const entries = fs.readdirSync(src, { withFileTypes: true });
      for (const entry of entries) {
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);
        if (entry.isDirectory()) {
          copyFolderRecursive(srcPath, destPath);
        } else if (entry.isFile()) {
          fs.copyFileSync(srcPath, destPath);
        }
      }
    }

    // 3. Copy existing database files & users directory to target
    if (fs.existsSync(currentStorageDir) && currentStorageDir !== cleanTarget) {
      const items = fs.readdirSync(currentStorageDir, { withFileTypes: true });
      for (const item of items) {
        if (item.isFile() && (item.name.endsWith('.db') || item.name.endsWith('.db-wal') || item.name.endsWith('.db-shm') || item.name === 'storage_config.json')) {
          fs.copyFileSync(path.join(currentStorageDir, item.name), path.join(cleanTarget, item.name));
        } else if (item.isDirectory() && item.name === 'users') {
          copyFolderRecursive(path.join(currentStorageDir, 'users'), path.join(cleanTarget, 'users'));
        }
      }
    }

    // 4. Save persistent configuration
    const configPayload = JSON.stringify({
      customStoragePath: cleanTarget,
      relocatedAt: new Date().toISOString(),
      driveLetter
    }, null, 2);

    try {
      fs.writeFileSync(defaultConfigPath, configPayload, 'utf8');
      fs.writeFileSync(path.join(cleanTarget, 'storage_config.json'), configPayload, 'utf8');
    } catch (cfgErr) {
      console.error('[Storage] Error writing storage_config.json:', cfgErr);
    }

    // 5. Update runtime pointers
    currentStorageDir = cleanTarget;
    usersDir = path.join(cleanTarget, 'users');
    if (!fs.existsSync(usersDir)) {
      fs.mkdirSync(usersDir, { recursive: true });
    }
    registryDbPath = path.join(cleanTarget, 'registry.db');
    registryDb = new Database(registryDbPath);
    registryDb.pragma('journal_mode = WAL');
    registryDb.pragma('foreign_keys = ON');
    registryDb.pragma('busy_timeout = 5000');
    ensureRegistrySchema();

    // 6. Re-open active session user DB if logged in
    if (activeSession.userId) {
      activeSession.userDb = initializeUserDatabase(activeSession.userId, activeSession.username);
    }

    return {
      success: true,
      message: `Database successfully relocated to ${cleanTarget}`,
      newPath: cleanTarget,
      driveLetter,
      isNonCDrive: driveLetter !== 'C:' && driveLetter !== 'C'
    };
  } catch (err) {
    console.error('storage:relocateDatabase error:', err);
    try {
      if (!registryDb || !registryDb.open) {
        registryDb = new Database(registryDbPath);
      }
      if (activeSession.userId && (!activeSession.userDb || !activeSession.userDb.open)) {
        activeSession.userDb = initializeUserDatabase(activeSession.userId, activeSession.username);
      }
    } catch {}
    return { success: false, error: err.message };
  }
});

ipcMain.handle('storage:openStorageFolder', async () => {
  try {
    if (fs.existsSync(currentStorageDir)) {
      await shell.openPath(currentStorageDir);
      return { success: true };
    }
    return { success: false, error: 'Storage folder does not exist on disk' };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('system:getInfo', () => {
  const interfaces = os.networkInterfaces();
  const connected = Object.values(interfaces).some((entries) =>
    (entries || []).some((entry) => entry && !entry.internal)
  );

  return {
    connected,
    hostname: os.hostname(),
    platform: os.platform(),
    cpuCount: os.cpus().length,
    totalMemBytes: os.totalmem(),
    freeMemBytes: os.freemem(),
    uptimeSec: os.uptime(),
    timestamp: Date.now(),
  };
});

ipcMain.handle('net:fetchUrl', async (event, { url, options = {} }) => {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeout || 15000);
    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      'Accept': '*/*',
      'Accept-Language': 'en-US,en;q=0.9',
      'Referer': url.includes('yahoo') ? 'https://finance.yahoo.com' : (url.includes('amfiindia') ? 'https://www.amfiindia.com' : undefined),
      ...options.headers
    };
    const response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal
    });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`HTTP error ${response.status}: ${response.statusText}`);
    const text = await response.text();
    return { success: true, text, status: response.status };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// ─── Location & Geolocation Detection ──────────────────────────────────────────
ipcMain.handle('geo:getUserLocation', async () => {
  try {
    const res = await fetch('https://ipapi.co/json/', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });
    if (res.ok) {
      const data = await res.json();
      return {
        success: true,
        city: data.city || 'Bengaluru',
        region: data.region || 'Karnataka',
        country: data.country_name || 'India',
        countryCode: data.country_code || 'IN',
        currency: data.currency || 'INR',
        ip: data.ip
      };
    }
  } catch (err) {
    console.warn('Geolocation lookup via ipapi fallback:', err.message);
  }

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const isIndia = tz.includes('Kolkata') || tz.includes('Calcutta') || tz.includes('India') || !tz;
  return {
    success: true,
    city: isIndia ? 'Bengaluru' : 'New York',
    region: isIndia ? 'Karnataka' : 'New York',
    country: isIndia ? 'India' : 'United States',
    countryCode: isIndia ? 'IN' : 'US',
    currency: isIndia ? 'INR' : 'USD'
  };
});

// ─── Commodities Live Pricing (Yahoo Finance) ──────────────────────────────────
const COMMODITY_TICKERS = {
  Gold: { yahooSymbol: 'GC=F', unit: 'USD_PER_TROY_OZ' },
  Silver: { yahooSymbol: 'SI=F', unit: 'USD_PER_TROY_OZ' },
  Platinum: { yahooSymbol: 'PL=F', unit: 'USD_PER_TROY_OZ' },
  Palladium: { yahooSymbol: 'PA=F', unit: 'USD_PER_TROY_OZ' },
  Copper: { yahooSymbol: 'HG=F', unit: 'USD_PER_LB' },
  'WTI Crude': { yahooSymbol: 'CL=F', unit: 'USD_PER_BARREL' },
  Brent: { yahooSymbol: 'BZ=F', unit: 'USD_PER_BARREL' },
  'Natural Gas': { yahooSymbol: 'NG=F', unit: 'USD_PER_MMBTU' }
};

const FX_TICKERS = {
  INR: 'USDINR=X',
  AED: 'USDAED=X',
  EUR: 'EURUSD=X',
  GBP: 'GBPUSD=X',
  SGD: 'USDSGD=X',
  CAD: 'USDCAD=X',
  AUD: 'USDAUD=X'
};

const TROY_OZ_TO_GRAMS = 31.1035;
const LB_TO_KG = 0.45359237;

let commodityPriceCache = { data: null, fxRates: null, timestamp: 0 };
const COMMODITY_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

async function fetchYahooQuote(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}`;
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
  });
  if (!response.ok) throw new Error(`Yahoo Finance HTTP error ${response.status} for ${symbol}`);
  const json = await response.json();
  const result = json.chart.result[0];
  const price = result.meta.regularMarketPrice;
  const previousClose = result.meta.chartPreviousClose || price;
  const changePercent = previousClose !== 0 ? ((price - previousClose) / previousClose) * 100 : 0;
  return {
    price,
    previousClose,
    changePercent
  };
}

ipcMain.handle('commodities:fetchLivePrices', async (_event, params = {}) => {
  const now = Date.now();
  const targetCurrency = params.currency || 'INR';

  if (commodityPriceCache.data && (now - commodityPriceCache.timestamp) < COMMODITY_CACHE_TTL_MS) {
    return {
      success: true,
      data: commodityPriceCache.data,
      fxRates: commodityPriceCache.fxRates,
      targetCurrency,
      cached: true
    };
  }

  try {
    // Fetch FX rates
    const fxRates = { USD: 1.0, INR: 86.5, AED: 3.6725, EUR: 0.92, GBP: 0.79, SGD: 1.34, CAD: 1.37, AUD: 1.52 };
    
    try {
      const inrQ = await fetchYahooQuote('USDINR=X');
      if (inrQ.price) fxRates.INR = inrQ.price;
    } catch {}

    try {
      const aedQ = await fetchYahooQuote('USDAED=X');
      if (aedQ.price) fxRates.AED = aedQ.price;
    } catch {}

    try {
      const eurQ = await fetchYahooQuote('EURUSD=X');
      if (eurQ.price) fxRates.EUR = 1 / eurQ.price;
    } catch {}

    try {
      const gbpQ = await fetchYahooQuote('GBPUSD=X');
      if (gbpQ.price) fxRates.GBP = 1 / gbpQ.price;
    } catch {}

    try {
      const sgdQ = await fetchYahooQuote('USDSGD=X');
      if (sgdQ.price) fxRates.SGD = sgdQ.price;
    } catch {}

    const results = {};
    const usdInrRate = fxRates.INR || 86.5;

    for (const [name, config] of Object.entries(COMMODITY_TICKERS)) {
      try {
        const quote = await fetchYahooQuote(config.yahooSymbol);
        let pricePerGramINR;
        let unitLabel = 'per gram';

        if (config.unit === 'USD_PER_TROY_OZ') {
          pricePerGramINR = (quote.price * usdInrRate) / TROY_OZ_TO_GRAMS;
          unitLabel = 'per gram';
        } else if (config.unit === 'USD_PER_LB') {
          pricePerGramINR = (quote.price * usdInrRate) / (LB_TO_KG * 1000);
          unitLabel = 'per gram';
        } else if (config.unit === 'USD_PER_BARREL') {
          pricePerGramINR = quote.price * usdInrRate;
          unitLabel = 'per barrel';
        } else if (config.unit === 'USD_PER_MMBTU') {
          pricePerGramINR = quote.price * usdInrRate;
          unitLabel = 'per MMBtu';
        } else {
          pricePerGramINR = quote.price * usdInrRate;
        }

        results[name] = {
          currentPriceINR: Math.round(pricePerGramINR * 100) / 100,
          changePercent: Math.round(quote.changePercent * 100) / 100,
          unit: unitLabel,
          usdPrice: quote.price,
          unitType: config.unit,
          fetchedAt: new Date().toISOString()
        };
      } catch (err) {
        console.warn(`Failed to fetch quote for ${name} (${config.yahooSymbol}):`, err.message);
        if (commodityPriceCache.data && commodityPriceCache.data[name]) {
          results[name] = commodityPriceCache.data[name];
        }
      }
    }

    if (Object.keys(results).length > 0) {
      commodityPriceCache = { data: results, fxRates, timestamp: now };
      return { success: true, data: results, fxRates, targetCurrency, cached: false };
    }
    throw new Error('No commodity quotes could be fetched');
  } catch (err) {
    console.error('commodities:fetchLivePrices error:', err.message);
    if (commodityPriceCache.data) {
      return {
        success: true,
        data: commodityPriceCache.data,
        fxRates: commodityPriceCache.fxRates,
        targetCurrency,
        cached: true,
        stale: true,
        error: 'Live fetch failed, showing cached quotes'
      };
    }
    return { success: false, error: 'Unable to fetch live commodity prices. Check your connection.' };
  }
});

// ─── GoodReturns City Gold & Silver Pricing ────────────────────────────────────
const GOODRETURNS_CITY_SLUGS = {
  'bengaluru': 'bangalore',
  'bangalore': 'bangalore',
  'mumbai': 'mumbai',
  'delhi': 'delhi',
  'delhi / ncr': 'delhi',
  'chennai': 'chennai',
  'hyderabad': 'hyderabad',
  'kolkata': 'kolkata',
  'ahmedabad': 'ahmedabad',
  'kochi': 'kerala',
  'kerala': 'kerala',
  'pune': 'pune',
  'jaipur': 'jaipur',
  'coimbatore': 'coimbatore',
  'surat': 'surat',
  'lucknow': 'lucknow',
  'patna': 'patna',
  'chandigarh': 'chandigarh',
  'vijayawada': 'vijayawada',
  'national': ''
};

let goodReturnsCache = {};

ipcMain.handle('commodities:fetchGoodReturnsRates', async (_event, params = {}) => {
  const city = (params.city || 'bengaluru').toLowerCase().trim();
  const citySlug = GOODRETURNS_CITY_SLUGS[city] ?? 'bangalore';
  const now = Date.now();

  if (goodReturnsCache[citySlug] && (now - goodReturnsCache[citySlug].timestamp) < COMMODITY_CACHE_TTL_MS) {
    return { success: true, data: goodReturnsCache[citySlug].data, cached: true };
  }

  const goldUrl = citySlug ? `https://www.goodreturns.in/gold-rates/${citySlug}.html` : 'https://www.goodreturns.in/gold-rates/';
  const silverUrl = citySlug ? `https://www.goodreturns.in/silver-rates/${citySlug}.html` : 'https://www.goodreturns.in/silver-rates/';

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
  };

  const results = {
    city: params.city || 'Bengaluru',
    citySlug,
    source: 'GoodReturns',
    gold: {
      purity24K: { per1g: 0, per8g: 0, per10g: 0, per100g: 0, perTola: 0 },
      purity22K: { per1g: 0, per8g: 0, per10g: 0, per100g: 0, perTola: 0 },
      purity18K: { per1g: 0, per8g: 0, per10g: 0, per100g: 0 },
      change24K: 0,
      change22K: 0
    },
    silver: {
      per1g: 0,
      per10g: 0,
      per100g: 0,
      per1kg: 0,
      change: 0
    },
    fetchedAt: new Date().toISOString()
  };

  try {
    const [goldRes, silverRes] = await Promise.all([
      fetch(goldUrl, { headers }),
      fetch(silverUrl, { headers })
    ]);

    if (goldRes.ok) {
      const goldHtml = await goldRes.text();
      const goldTable = (goldHtml.match(/<table[\s\S]*?<\/table>/gi) || [])[0];
      if (goldTable) {
        const rows = goldTable.match(/<tr[\s\S]*?<\/tr>/gi) || [];
        for (const row of rows) {
          const cells = (row.match(/<td[\s\S]*?<\/td>/gi) || []).map(td => td.replace(/<[^>]+>/g, '').replace(/&#x20b9;|\u20B9|₹|,|\s/g, '').trim());
          if (cells.length >= 4) {
            const grams = cells[0];
            const p24k = parseFloat(cells[1]);
            const p22k = parseFloat(cells[2]);
            const p18k = parseFloat(cells[3]);

            if (grams === '1') {
              results.gold.purity24K.per1g = p24k;
              results.gold.purity22K.per1g = p22k;
              results.gold.purity18K.per1g = p18k;
              results.gold.purity24K.perTola = Math.round(p24k * 11.6638);
              results.gold.purity22K.perTola = Math.round(p22k * 11.6638);
            } else if (grams === '8') {
              results.gold.purity24K.per8g = p24k;
              results.gold.purity22K.per8g = p22k;
              results.gold.purity18K.per8g = p18k;
            } else if (grams === '10') {
              results.gold.purity24K.per10g = p24k;
              results.gold.purity22K.per10g = p22k;
              results.gold.purity18K.per10g = p18k;
            } else if (grams === '100') {
              results.gold.purity24K.per100g = p24k;
              results.gold.purity22K.per100g = p22k;
              results.gold.purity18K.per100g = p18k;
            }
          }
        }
      }
    }

    if (silverRes.ok) {
      const silverHtml = await silverRes.text();
      const silverTable = (silverHtml.match(/<table[\s\S]*?<\/table>/gi) || [])[0];
      if (silverTable) {
        const rows = silverTable.match(/<tr[\s\S]*?<\/tr>/gi) || [];
        for (const row of rows) {
          const cells = (row.match(/<td[\s\S]*?<\/td>/gi) || []).map(td => td.replace(/<[^>]+>/g, '').replace(/&#x20b9;|\u20B9|₹|,|\s/g, '').trim());
          if (cells.length >= 2) {
            const grams = cells[0];
            const todayPrice = parseFloat(cells[1]);
            if (grams === '1') results.silver.per1g = todayPrice;
            else if (grams === '10') results.silver.per10g = todayPrice;
            else if (grams === '100') results.silver.per100g = todayPrice;
            else if (grams === '1000') results.silver.per1kg = todayPrice;
          }
        }
      }
    }

    if (results.gold.purity24K.per1g > 0) {
      goodReturnsCache[citySlug] = { data: results, timestamp: now };
      return { success: true, data: results, cached: false };
    }
    throw new Error('Could not parse GoodReturns data');
  } catch (err) {
    console.error('GoodReturns fetch error:', err.message);
    if (goodReturnsCache[citySlug]) {
      return { success: true, data: goodReturnsCache[citySlug].data, cached: true, stale: true };
    }
    return { success: false, error: err.message };
  }
});

// ─── Stocks & NSE Real-Time Market Data ───────────────────────────────────────
async function fetchYahooSearch(query) {
  if (!query || String(query).trim().length < 2) return { quotes: [] };
  const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=10&newsCount=0`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      'Accept': 'application/json',
      'Referer': 'https://finance.yahoo.com'
    }
  });
  if (!res.ok) return { quotes: [] };
  return await res.json();
}

// Comprehensive ICICI Direct & Broker mnemonic code to official NSE symbol mapping
const ICICI_TO_NSE_MAIN_MAP = {
  'INFTEC': 'INFY', 'HDFBAN': 'HDFCBANK', 'RELIND': 'RELIANCE', 'STABAN': 'SBIN',
  'LARTOU': 'LT', 'ICIBAN': 'ICICIBANK', 'AXIBAN': 'AXISBANK', 'KOTMAH': 'KOTAKBANK',
  'TATMOT': 'TATAMOTORS', 'TATMTR': 'TATAMOTORS', 'TATSTE': 'TATASTEEL', 'TATCON': 'TCS',
  'TATCNS': 'TCS', 'BHAAIR': 'BHARTIARTL', 'HINLEV': 'HINDUNILVR', 'ASIPAI': 'ASIANPAINT',
  'MARUTI': 'MARUTI', 'SUNPHA': 'SUNPHARMA', 'TITIND': 'TITAN', 'BAJFIN': 'BAJFINANCE',
  'BAFINS': 'BAJAJFINSV', 'MAHMAH': 'M&M', 'POWGRI': 'POWERGRID', 'NTPC': 'NTPC',
  'COALIN': 'COALINDIA', 'ULTCEM': 'ULTRACEMCO', 'NESIND': 'NESTLEIND', 'GRAIND': 'GRASIM',
  'ADAPOR': 'ADANIPORTS', 'ADAENT': 'ADANIENT', 'TECHMA': 'TECHM', 'HCLTEC': 'HCLTECH',
  'DIVLAB': 'DIVISLAB', 'DRREDD': 'DRREDDY', 'APOHOS': 'APOLLOHOSP', 'BAAUTO': 'BAJAJ-AUTO',
  'EICMOT': 'EICHERMOT', 'HERHON': 'HEROMOTOCO', 'BHAPET': 'BPCL', 'INDOIL': 'IOC',
  'ONGC': 'ONGC', 'HINDAL': 'HINDALCO', 'JSWSTE': 'JSWSTEEL', 'TATPOW': 'TATAPOWER',
  'BHAHEA': 'BHEL', 'WIPRO': 'WIPRO', 'CIPLA': 'CIPLA', 'ITC': 'ITC',
  'BANBAR': 'BANKBARODA', 'PUNNAT': 'PNB', 'CANBAN': 'CANBK', 'FEDBAN': 'FEDERALBNK',
  'INDBA': 'INDUSINDBK', 'IDFBAN': 'IDFCFIRSTB', 'YESBAN': 'YESBANK', 'CENTRA': 'CENTRALBK',
  'MAHBAN': 'MAHABANK', 'UCOBAN': 'UCOBANK', 'INDOVE': 'IOB', 'KARVYS': 'KARURVYSYA',
  'DCBBAN': 'DCBBANK', 'RBLBAN': 'RBLBANK', 'CSBBAN': 'CSBBANK', 'SOUIND': 'SOUTHBANK',
  'UTIBAN': 'AXISBANK', 'LICHOU': 'LICHSGFIN', 'L&TFH': 'LTF', 'LTF': 'LTF',
  'CHOMAN': 'CHOLAFIN', 'MUTFIN': 'MUTHOOTFIN', 'MANFIN': 'MANAPPURAM', 'POWFIN': 'PFC',
  'REC': 'RECLTD', 'RECLTD': 'RECLTD', 'IREDA': 'IREDA', 'JIOFIN': 'JIOFIN',
  'MAXFIN': 'MFSL', 'SBILIF': 'SBILIFE', 'HDCLIF': 'HDFCLIFE', 'ICIPRU': 'ICICIPRULI',
  'ICILOM': 'ICICIGI', 'LICI': 'LICI', 'STARHE': 'STARHEALTH', 'CDSL': 'CDSL',
  'BSE': 'BSE', 'MCX': 'MCX', 'CAMS': 'CAMS', 'KFIN': 'KFINTECH', 'ANGONE': 'ANGELONE',
  'MOTWAL': 'MOTILALOFS', 'EDELWE': 'EDELWEISS', 'NUVAMA': 'NUVAMA', 'GEOJIT': 'GEOJITFSL',
  'UTIAMC': 'UTIAMC', 'NAMIND': 'NAM-INDIA', 'HDFCAM': 'HDFCAMC', 'PRUSHA': 'PRUDENT',
  'ANANDR': 'ANANDRATHI', 'IIFL': 'IIFL', 'TRENT': 'TRENT', 'AVEUPR': 'DMART',
  'DMART': 'DMART', 'PAGEIN': 'PAGEIND', 'BATAIN': 'BATAINDIA', 'RELAXO': 'RELAXO',
  'VARBEV': 'VBL', 'VBL': 'VBL', 'JUBLFO': 'JUBLFOOD', 'DEVINT': 'DEVYANI',
  'RESTAU': 'RBA', 'WESTLI': 'WESTLIFE', 'TATACO': 'TATACONSUM', 'DABUR': 'DABUR',
  'GODCP': 'GODREJCP', 'GODCON': 'GODREJCP', 'MARICO': 'MARICO', 'COLPAL': 'COLPAL',
  'BRITAN': 'BRITANNIA', 'EMAMIL': 'EMAMILTD', 'JYOLAB': 'JYOTHYLAB', 'PGHH': 'PGHH',
  'GILLET': 'GILLETTE', 'BHARAT': 'BHARATFORG', 'MOTSUM': 'MOTHERSON', 'SAMMOT': 'MOTHERSON',
  'MOTHER': 'MOTHERSON', 'BOSCH': 'BOSCHLTD', 'MRF': 'MRF', 'BALIND': 'BALKRISIND',
  'APOTYR': 'APOLLOTYRE', 'EXIIND': 'EXIDEIND', 'AMARAJ': 'ARE&M', 'SONACO': 'SONACOMS',
  'CEAT': 'CEATLTD', 'JKTYRE': 'JKTYRE', 'TIINDI': 'TIINDIA', 'PERSYS': 'PERSISTENT',
  'COFORG': 'COFORGE', 'NIITTE': 'COFORGE', 'MPHASI': 'MPHASIS', 'LTTS': 'LTTS',
  'LTIM': 'LTIM', 'LTINFO': 'LTIM', 'KPITTE': 'KPITTECH', 'TATTEC': 'TATATECH',
  'CYIENT': 'CYIENT', 'TATELX': 'TATAELXSI', 'HAPPIS': 'HAPPSTMNDS', 'BSOFT': 'BSOFT',
  'ZENSAR': 'ZENSARTECH', 'SONATA': 'SONATSOFTW', 'INTTEL': 'INTELLECT', 'TANLA': 'TANLA',
  'ZOMATO': 'ZOMATO', 'PAYTM': 'PAYTM', 'ONE97': 'PAYTM', 'NYKAA': 'NYKAA',
  'FSNECO': 'NYKAA', 'DELHIV': 'DELHIVERY', 'LUPIN': 'LUPIN', 'AUROPH': 'AUROPHARMA',
  'TORPHA': 'TORNTPHARM', 'ALKEM': 'ALKEM', 'ZYDUS': 'ZYDUSLIFE', 'CADHEA': 'ZYDUSLIFE',
  'MANPHA': 'MANKIND', 'BIOCON': 'BIOCON', 'GLENMA': 'GLENMARK', 'IPCALA': 'IPCALAB',
  'LAURUS': 'LAURUSLABS', 'SYNGEN': 'SYNGENE', 'KIMS': 'KIMS', 'MEDANT': 'MEDANTA',
  'MAXHEA': 'MAXHEALTH', 'FORTIS': 'FORTIS', 'NARHRU': 'NH', 'DRLAL': 'LALPATHLAB',
  'DEENEW': 'DEEPAKNTR', 'DEENIT': 'DEEPAKNTR', 'CHAMBL': 'CHAMBLFERT', 'COROMA': 'COROMANDEL',
  'GUJFLU': 'FLUOROCHEM', 'SRF': 'SRF', 'AARIND': 'AARTIIND', 'ATUL': 'ATUL',
  'VINATI': 'VINATIORGA', 'NAVIN': 'NAVINFLUOR', 'PIIND': 'PIIND', 'UPL': 'UPL',
  'SOLAR': 'SOLARINDS', 'POLCAB': 'POLYCAB', 'HAVELL': 'HAVELLS', 'PIDIND': 'PIDILITIND',
  'BERPAI': 'BERGEPAINT', 'INDIA': 'INDIGOPNTS', 'KANSAI': 'KANSAINER', 'ASTRAL': 'ASTRAL',
  'SUPIND': 'SUPREMEIND', 'FINPIP': 'FINPIPE', 'KAIIND': 'KAJARIACER', 'AMBUJA': 'AMBUJACEM',
  'AMBCE': 'AMBUJACEM', 'ACC': 'ACC', 'SHRCEM': 'SHREECEM', 'DALBHA': 'DALBHARAT',
  'RAMCEM': 'RAMCOCEM', 'JKCEME': 'JKCEMENT', 'JINDAL': 'JINDALSTEL', 'SAIL': 'SAIL',
  'NMDC': 'NMDC', 'NATALU': 'NATIONALUM', 'HINZIN': 'HINDZINC', 'APLAPO': 'APLAPOLLO',
  'VEDLIM': 'VEDL', 'VEDANT': 'VEDL', 'GODPRO': 'GODREJPROP', 'DLF': 'DLF',
  'OBEROI': 'OBEROIRLTY', 'PHOENI': 'PHOENIXLTD', 'PRESTI': 'PRESTIGE', 'BRIENT': 'BRIGADE',
  'SOBHA': 'SOBHA', 'MACPRO': 'LODHA', 'RVNL': 'RVNL', 'RAILVI': 'RVNL',
  'IRCON': 'IRCON', 'RAILTE': 'RAILTEL', 'TITAGA': 'TITAGARH', 'HAL': 'HAL',
  'BEL': 'BEL', 'BEML': 'BEML', 'MAZDOC': 'MAZDOCK', 'COCHIN': 'COCHINSHIP',
  'IRCTC': 'IRCTC', 'CONCOR': 'CONCOR', 'SIEMEN': 'SIEMENS', 'SIELTD': 'SIEMENS',
  'ABB': 'ABB', 'CUMIND': 'CUMMINSIND', 'VOLTAS': 'VOLTAS', 'THERMA': 'THERMAX',
  'SUZLON': 'SUZLON', 'INOXWI': 'INOXWIND', 'NHPC': 'NHPC', 'SJVN': 'SJVN',
  'TORPOW': 'TORNTPOWER', 'CESC': 'CESC', 'JSP': 'JSWENERGY', 'JSWPOW': 'JSWENERGY',
  'ADAGRE': 'ADANIGREEN', 'ADATRA': 'ADANIENSOL', 'ADAPOW': 'ADANIPOWER', 'ATGL': 'ATGL',
  'ADWIL': 'AWL', 'GAIL': 'GAIL', 'PETLNG': 'PETRONET', 'GUJGAS': 'GUJGASLTD',
  'INDPET': 'HINDPETRO', 'MANGAS': 'MGL', 'INDGAS': 'IGL', 'OILIND': 'OIL',
  'INTAVI': 'INDIGO', 'PVRINO': 'PVRINOX', 'ZEEENT': 'ZEEL', 'SUNTV': 'SUNTV',
  'TATCOM': 'TATACOMM', 'TATINV': 'TATAINVEST', 'HONAUT': 'HONAUT', '3MIND': '3MINDIA'
};

const ISIN_TO_STOCK_MAIN_MAP = {
  'INE002A01018': 'RELIANCE', 'INE009A01021': 'INFY', 'INE040A01034': 'HDFCBANK',
  'INE467B01029': 'TCS', 'INE062A01020': 'SBIN', 'INE018A01030': 'LT',
  'INE090A01021': 'ICICIBANK', 'INE397D01024': 'BHARTIARTL', 'INE238A01034': 'AXISBANK',
  'INE237A01028': 'KOTAKBANK', 'INE155A01022': 'TATAMOTORS', 'INE081A01012': 'TATASTEEL',
  'INE030A01027': 'HINDUNILVR', 'INE154A01025': 'ITC', 'INE075A01022': 'WIPRO',
  'INE296A01024': 'BAJFINANCE', 'INE918I01018': 'BAJAJFINSV', 'INE101A01026': 'M&M',
  'INE021A01026': 'ASIANPAINT', 'INE585B01010': 'MARUTI', 'INE044A01036': 'SUNPHARMA',
  'INE280A01028': 'TITAN', 'INE752E01010': 'POWERGRID', 'INE733E01010': 'NTPC',
  'INE522F01014': 'COALINDIA', 'INE481G01011': 'ULTRACEMCO', 'INE239A01016': 'NESTLEIND',
  'INE047A01021': 'GRASIM', 'INE742F01042': 'ADANIPORTS', 'INE423A01024': 'ADANIENT',
  'INE669C01036': 'TECHM', 'INE860A01027': 'HCLTECH', 'INE361B01024': 'DIVISLAB',
  'INE089A01023': 'DRREDDY', 'INE437A01024': 'APOLLOHOSP', 'INE917I01010': 'BAJAJ-AUTO',
  'INE066A01013': 'EICHERMOT', 'INE158A01026': 'HEROMOTOCO', 'INE029A01011': 'BPCL',
  'INE242A01010': 'IOC', 'INE213A01029': 'ONGC', 'INE038A01020': 'HINDALCO',
  'INE019A01038': 'JSWSTEEL', 'INE245A01021': 'TATAPOWER', 'INE257A01026': 'BHEL',
  'INE059A01026': 'CIPLA', 'INE028A01039': 'BANKBARODA', 'INE160A01022': 'PNB',
  'INE476A01014': 'CANBK', 'INE171A01029': 'FEDERALBNK', 'INE095A01012': 'INDUSINDBK',
  'INE092T01019': 'IDFCFIRSTB', 'INE528G01035': 'YESBANK', 'INE758T01015': 'ZOMATO',
  'INE982J01020': 'PAYTM', 'INE388Y01029': 'NYKAA', 'INE148I01020': 'DELHIVERY',
  'INE455K01017': 'POLYCAB', 'INE176B01034': 'HAVELLS', 'INE318A01026': 'PIDILITIND',
  'INE463A01038': 'BERGEPAINT', 'INE003A01024': 'SIEMENS', 'INE117A01022': 'ABB',
  'INE299A01018': 'CUMMINSIND', 'INE226A01021': 'VOLTAS', 'INE192A01025': 'TATACONSUM',
  'INE016A01026': 'DABUR', 'INE102D01028': 'GODREJCP', 'INE196A01026': 'MARICO',
  'INE182A01018': 'COLPAL', 'INE216A01030': 'BRITANNIA', 'INE200M01021': 'VBL',
  'INE646L01027': 'INDIGO', 'INE335Y01020': 'IRCTC', 'INE111A01025': 'CONCOR',
  'INE066F01012': 'HAL', 'INE263A01024': 'BEL', 'INE258A01016': 'BEML',
  'INE249Z01012': 'MAZDOCK', 'INE704P01017': 'COCHINSHIP', 'INE465A01025': 'BHARATFORG',
  'INE775A01035': 'MOTHERSON', 'INE323A01026': 'BOSCHLTD', 'INE883A01011': 'MRF',
  'INE787D01026': 'BALKRISIND', 'INE438A01022': 'APOLLOTYRE', 'INE302A01020': 'EXIDEIND',
  'INE885A01032': 'ARE&M', 'INE115A01026': 'LICHSGFIN', 'INE498L01015': 'LTF',
  'INE121A01024': 'CHOLAFIN', 'INE414G01012': 'MUTHOOTFIN', 'INE522D01027': 'MANAPPURAM',
  'INE134E01011': 'PFC', 'INE020B01018': 'RECLTD', 'INE202E01016': 'IREDA',
  'INE758E01017': 'JIOFIN', 'INE180A01020': 'MFSL', 'INE123W01016': 'SBILIFE',
  'INE795G01014': 'HDFCLIFE', 'INE726G01019': 'ICICIPRULI', 'INE765G01017': 'ICICIGI',
  'INE324A01024': 'LICI', 'INE575P01011': 'STARHEALTH', 'INE849A01020': 'TRENT',
  'INE192R01011': 'DMART', 'INE761H01022': 'PAGEIND', 'INE176A01028': 'BATAINDIA',
  'INE180R01018': 'JUBLFOOD', 'INE326A01037': 'LUPIN', 'INE406A01037': 'AUROPHARMA',
  'INE685A01028': 'TORNTPHARM', 'INE540L01014': 'ALKEM', 'INE010B01027': 'ZYDUSLIFE',
  'INE634S01028': 'MANKIND', 'INE376G01013': 'BIOCON', 'INE935A01035': 'GLENMARK',
  'INE571A01038': 'IPCALAB', 'INE947Q01028': 'LAURUSLABS', 'INE398R01022': 'SYNGENE',
  'INE262H01013': 'PERSISTENT', 'INE591G01017': 'COFORGE', 'INE356A01018': 'MPHASIS',
  'INE672K01025': 'LTTS', 'INE214T01019': 'LTIM', 'INE04NK01011': 'KPITTECH',
  'INE142Z01019': 'TATATECH', 'INE643A01025': 'CYIENT', 'INE670A01012': 'TATAELXSI',
  'INE043D01016': 'SUZLON', 'INE066P01011': 'INOXWIND', 'INE288B01029': 'DEEPAKNTR',
  'INE647O01011': 'SRF', 'INE769A01020': 'AARTIIND', 'INE100A01010': 'ATUL',
  'INE410B01037': 'VINATIORGA', 'INE048G01026': 'NAVINFLUOR', 'INE603J01030': 'PIIND',
  'INE628A01036': 'UPL', 'INE343H01029': 'SOLARINDS', 'INE006I01046': 'ASTRAL',
  'INE578A01017': 'SUPREMEIND', 'INE455A01022': 'KAJARIACER', 'INE079A01024': 'AMBUJACEM',
  'INE012A01025': 'ACC', 'INE070A01015': 'SHREECEM', 'INE00R701025': 'DALBHARAT',
  'INE785M01013': 'JKCEMENT', 'INE749A01030': 'JINDALSTEL', 'INE114A01011': 'SAIL',
  'INE584A01023': 'NMDC', 'INE139A01034': 'NATIONALUM', 'INE267A01025': 'HINDZINC',
  'INE702C01027': 'APLAPOLLO', 'INE205A01025': 'VEDL', 'INE484J01027': 'GODREJPROP',
  'INE271C01023': 'DLF', 'INE093I01010': 'OBEROIRLTY', 'INE211B01039': 'PHOENIXLTD',
  'INE411H01032': 'RVNL', 'INE562Z01011': 'IRCON', 'INE073L01015': 'RAILTEL',
  'INE615H01020': 'TITAGARH', 'INE813H01021': 'NHPC', 'INE002L01015': 'SJVN',
  'INE814H01011': 'TORNTPOWER', 'INE486A01021': 'CESC', 'INE121E01018': 'JSWENERGY',
  'INE364U01010': 'ADANIGREEN', 'INE931S01010': 'ADANIENSOL', 'INE814A01012': 'ADANIPOWER',
  'INE399G01023': 'ATGL', 'INE699H01024': 'AWL', 'INE129A01019': 'GAIL',
  'INE348B01021': 'PETRONET', 'INE844O01030': 'GUJGASLTD', 'INE094A01015': 'HINDPETRO',
  'INE002S01010': 'MGL', 'INE203G01027': 'IGL', 'INE274J01014': 'OIL',
  'INE735W01017': 'CDSL', 'INE118H01025': 'BSE', 'INE745G01035': 'MCX',
  'INE596I01012': 'CAMS', 'INE138Y01010': 'KFINTECH', 'INE732I01013': 'ANGELONE',
  'INE338I01027': 'MOTILALOFS', 'INE298J01013': 'NAM-INDIA', 'INE127D01025': 'HDFCAMC',
  'INE179A01014': 'PGHH', 'INE151A01013': 'TATACOMM', 'INE672A01018': 'TATAINVEST'
};

async function resolveAndFetchStockPrice(symbol, exchange = 'NSE') {
  if (!symbol || !String(symbol).trim()) {
    return { success: false, error: 'Symbol is required' };
  }

  let clean = String(symbol).trim().toUpperCase();
  const ex = String(exchange || 'NSE').trim().toUpperCase();

  // 1. Check direct ICICI Direct / Broker Code translation
  if (ICICI_TO_NSE_MAIN_MAP[clean]) {
    clean = ICICI_TO_NSE_MAIN_MAP[clean];
  }

  // 2. Check direct ISIN Dictionary Mapping
  if (ISIN_TO_STOCK_MAIN_MAP[clean]) {
    clean = ISIN_TO_STOCK_MAIN_MAP[clean];
  } else if (/^IN[E|F|A-Z0-9]{9}\d$/i.test(clean)) {
    // Valid 12-char Indian ISIN - resolve ticker via Yahoo search strictly for Indian equities
    try {
      const searchRes = await fetchYahooSearch(clean);
      if (searchRes.quotes && searchRes.quotes.length > 0) {
        const indianQuote = searchRes.quotes.find(q => q.symbol && (q.symbol.endsWith('.NS') || q.symbol.endsWith('.BO')));
        if (indianQuote) {
          clean = indianQuote.symbol;
        }
      }
    } catch {}
  }

  // Build candidate ticker suffixes
  const candidates = [];
  if (clean.includes('.') || clean.includes('=') || clean.startsWith('^')) {
    candidates.push(clean);
  } else if (ex === 'BSE' || ex === 'BOM') {
    candidates.push(`${clean}.BO`, `${clean}.NS`);
  } else if (ex === 'NASDAQ' || ex === 'NYSE' || ex === 'NYQ' || ex === 'NMS') {
    candidates.push(clean);
  } else {
    // Default to NSE first (.NS), then BSE (.BO) - DO NOT add naked symbol for Indian exchanges to avoid hitting foreign ADRs
    candidates.push(`${clean}.NS`, `${clean}.BO`);
  }

  let lastError = null;
  for (const sym of candidates) {
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&range=1d`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Accept': 'application/json',
          'Referer': 'https://finance.yahoo.com'
        }
      });
      if (res.ok) {
        const json = await res.json();
        const result = json.chart?.result?.[0];
        if (result && result.meta) {
          const meta = result.meta;
          let latestPrice = meta.regularMarketPrice;
          if (!latestPrice || latestPrice === 0) {
            const quote = result.indicators?.quote?.[0];
            if (quote?.close) {
              const validPrices = quote.close.filter(p => p !== null && p !== undefined);
              if (validPrices.length > 0) latestPrice = validPrices[validPrices.length - 1];
            }
          }
          if (!latestPrice || latestPrice === 0) {
            latestPrice = meta.chartPreviousClose || meta.previousClose;
          }
          if (latestPrice && Number(latestPrice) > 0) {
            // Guard against wrong currency: if exchange is NSE/BSE, ensure INR
            const currency = meta.currency || (sym.endsWith('.NS') || sym.endsWith('.BO') ? 'INR' : 'USD');
            if ((ex === 'NSE' || ex === 'BSE') && currency !== 'INR' && !sym.endsWith('.NS') && !sym.endsWith('.BO')) {
              continue; // Skip non-INR quote for Indian equity
            }

            const prevClose = Number(meta.chartPreviousClose ?? meta.previousClose ?? latestPrice);
            const dayChange = Math.round((Number(latestPrice) - prevClose) * 100) / 100;
            const dayChangePercent = prevClose > 0 ? Math.round(((Number(latestPrice) - prevClose) / prevClose) * 10000) / 100 : 0;
            return {
              success: true,
              data: {
                symbol: meta.symbol || sym,
                cleanSymbol: (meta.symbol || sym).replace('.NS', '').replace('.BO', ''),
                name: meta.longName || meta.shortName || symbol,
                price: Number(latestPrice),
                previousClose: prevClose,
                dayChange,
                dayChangePercent,
                dayHigh: Number(meta.regularMarketDayHigh || meta.dayHigh || latestPrice),
                dayLow: Number(meta.regularMarketDayLow || meta.dayLow || latestPrice),
                currency: currency,
                exchange: meta.exchangeName || ex || 'NSE',
                marketState: meta.marketState || 'REGULAR',
                lastUpdated: new Date(meta.regularMarketTime ? meta.regularMarketTime * 1000 : Date.now()).toISOString()
              }
            };
          }
        }
      }
    } catch (err) {
      lastError = err.message;
    }
  }

  // Fallback: If direct candidates failed, query search for matching NSE/BSE ticker
  try {
    const searchRes = await fetchYahooSearch(clean || symbol);
    if (searchRes.quotes && searchRes.quotes.length > 0) {
      // Strictly look for Indian quotes (.NS or .BO) to prevent foreign ADRs with wrong currency
      const topQuote = searchRes.quotes.find(q => q.symbol && (q.symbol.endsWith('.NS') || q.symbol.endsWith('.BO') || q.exchange === 'NSI' || q.exchange === 'BSE'));
      if (topQuote && topQuote.symbol && !candidates.includes(topQuote.symbol)) {
        return await resolveAndFetchStockPrice(topQuote.symbol, topQuote.exchange || exchange);
      }
    }
  } catch {}

  return { success: false, error: lastError || `No price data available for ${symbol}` };
}

ipcMain.handle('stocks:fetchPrice', async (_event, { symbol, exchange = 'NSE' }) => {
  return await resolveAndFetchStockPrice(symbol, exchange);
});

ipcMain.handle('stocks:batchUpdate', async (_event, { stocks = [] }) => {
  if (!Array.isArray(stocks) || stocks.length === 0) {
    return { updated: [], failed: [], stats: { total: 0, successCount: 0, failedCount: 0 } };
  }

  const updated = [];
  const failed = [];

  for (let i = 0; i < stocks.length; i++) {
    const stock = stocks[i];
    const sym = stock.symbol || stock.isin || '';
    const ex = stock.exchange || 'NSE';
    const res = await resolveAndFetchStockPrice(sym, ex);

    if (res.success && res.data && res.data.price > 0) {
      updated.push({
        ...stock,
        cmp: Number(res.data.price),
        previousClose: res.data.previousClose ? Number(res.data.previousClose) : stock.previousClose,
        dayChange: res.data.dayChange !== undefined ? Number(res.data.dayChange) : stock.dayChange,
        dayChangePercent: res.data.dayChangePercent !== undefined ? Number(res.data.dayChangePercent) : stock.dayChangePercent,
        dayHigh: res.data.dayHigh ? Number(res.data.dayHigh) : stock.dayHigh,
        dayLow: res.data.dayLow ? Number(res.data.dayLow) : stock.dayLow,
        lastPriceUpdated: new Date().toISOString()
      });
    } else {
      failed.push({
        ...stock,
        error: res.error || 'Failed to fetch live price'
      });
    }

    if (i < stocks.length - 1) {
      await new Promise(r => setTimeout(r, 100));
    }
  }

  return {
    updated,
    failed,
    stats: {
      total: stocks.length,
      successCount: updated.length,
      failedCount: failed.length
    }
  };
});

ipcMain.handle('stocks:fetchIndices', async () => {
  const indexConfigs = [
    { name: "Nifty 50", ticker: "^NSEI", defaultPrice: 24800 },
    { name: "Sensex", ticker: "^BSESN", defaultPrice: 81500 },
    { name: "Nifty Bank", ticker: "^NSEBANK", defaultPrice: 51200 },
    { name: "Nifty IT", ticker: "^CNXIT", defaultPrice: 41800 }
  ];

  const results = await Promise.all(
    indexConfigs.map(async (idx) => {
      try {
        const res = await resolveAndFetchStockPrice(idx.ticker);
        if (res.success && res.data && res.data.price > 0) {
          return {
            name: idx.name,
            ticker: idx.ticker,
            price: res.data.price,
            change: res.data.dayChangePercent || 0,
            dayChange: res.data.dayChange || 0,
            previousClose: res.data.previousClose || res.data.price
          };
        }
      } catch (err) {}
      return {
        name: idx.name,
        ticker: idx.ticker,
        price: idx.defaultPrice,
        change: 0,
        dayChange: 0,
        previousClose: idx.defaultPrice
      };
    })
  );

  return results;
});

ipcMain.handle('stocks:search', async (_event, { query }) => {
  try {
    const res = await fetchYahooSearch(query);
    return res.quotes
      ? res.quotes
          .filter(q => q.quoteType === 'EQUITY' || q.typeDisp === 'Equity' || (q.symbol && (q.symbol.includes('.NS') || q.symbol.includes('.BO'))))
          .map(q => ({
            symbol: q.symbol,
            name: q.longname || q.shortname || q.symbol,
            exchange: q.exchange,
            typeDisp: q.typeDisp || 'Equity'
          }))
      : [];
  } catch (err) {
    return [];
  }
});

// ─── Mutual Funds & AMFI Master Daily NAV ────────────────────────────────────
let amfiNavCache = {
  dataByCode: new Map(),
  dataByIsin: new Map(),
  dataByName: [],
  timestamp: 0
};
const AMFI_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

async function loadAmfiMasterNavs() {
  const now = Date.now();
  if (amfiNavCache.dataByCode.size > 0 && (now - amfiNavCache.timestamp) < AMFI_CACHE_TTL_MS) {
    return amfiNavCache;
  }

  try {
    const res = await fetch('https://www.amfiindia.com/spages/NAVAll.txt', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    if (res.ok) {
      const text = await res.text();
      const lines = text.split('\n');
      const byCode = new Map();
      const byIsin = new Map();
      const byName = [];

      for (const line of lines) {
        const parts = line.split(';');
        if (parts.length >= 8) {
          const schemeCode = parts[0].trim();
          const isinGrowth = parts[1].trim();
          const isinDiv = parts[2].trim();
          const schemeName = parts[3].trim();
          const plan = parts[4] ? parts[4].trim() : '';
          const option = parts[5] ? parts[5].trim() : '';
          const fullName = [schemeName, plan, option].filter(Boolean).join(' - ');
          const navStr = parts[6].trim();
          const dateStr = parts[7].trim();
          const nav = parseFloat(navStr);

          if (!isNaN(nav) && nav > 0 && schemeCode) {
            const entry = { schemeCode, schemeName: fullName, baseName: schemeName, nav, date: dateStr, isinGrowth, isinDiv };
            byCode.set(schemeCode, entry);
            if (isinGrowth && isinGrowth !== '-') byIsin.set(isinGrowth.toUpperCase(), entry);
            if (isinDiv && isinDiv !== '-') byIsin.set(isinDiv.toUpperCase(), entry);
            byName.push(entry);
          }
        }
      }

      if (byCode.size > 0) {
        amfiNavCache = {
          dataByCode: byCode,
          dataByIsin: byIsin,
          dataByName: byName,
          timestamp: now
        };
        console.log(`[AMFI] Master NAV feed loaded: ${byCode.size} schemes, ${byIsin.size} ISINs.`);
      }
    }
  } catch (err) {
    console.warn('[AMFI] Master NAV fetch fallback:', err.message);
  }

  return amfiNavCache;
}

async function resolveAndFetchMfNav(identifier) {
  if (!identifier) return { success: false, error: 'Scheme identifier is required' };
  const cleanId = String(identifier).trim();

  // 1. Check AMFI Cache first
  const amfi = await loadAmfiMasterNavs();

  // Match by numeric Scheme Code
  if (/^\d+$/.test(cleanId) && amfi.dataByCode.has(cleanId)) {
    const item = amfi.dataByCode.get(cleanId);
    return {
      success: true,
      data: {
        schemeCode: item.schemeCode,
        schemeName: item.schemeName,
        nav: item.nav,
        date: item.date
      }
    };
  }

  // Match by ISIN
  const upperClean = cleanId.toUpperCase();
  if (amfi.dataByIsin.has(upperClean)) {
    const item = amfi.dataByIsin.get(upperClean);
    return {
      success: true,
      data: {
        schemeCode: item.schemeCode,
        schemeName: item.schemeName,
        nav: item.nav,
        date: item.date
      }
    };
  }

  // 2. Direct query to MFAPI.in if numeric code
  if (/^\d+$/.test(cleanId)) {
    try {
      const mfUrl = `https://api.mfapi.in/mf/${cleanId}`;
      const res = await fetch(mfUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (res.ok) {
        const json = await res.json();
        if (json.meta && json.data && json.data.length > 0) {
          return {
            success: true,
            data: {
              schemeCode: json.meta.scheme_code,
              schemeName: json.meta.scheme_name,
              nav: Number(json.data[0].nav),
              date: json.data[0].date
            }
          };
        }
      }
    } catch {}
  }

  // 3. Name matching in AMFI master list
  if (amfi.dataByName.length > 0) {
    const qTokens = cleanId.toLowerCase().replace(/[^a-z0-9]/g, ' ').split(/\s+/).filter(t => t.length > 1 && !['fund', 'plan', 'option', 'scheme'].includes(t));
    let best = null;
    let bestScore = 0;

    for (const item of amfi.dataByName) {
      const itemLower = item.schemeName.toLowerCase();
      let matchCount = 0;
      for (const t of qTokens) {
        if (itemLower.includes(t)) matchCount++;
      }
      const score = matchCount / Math.max(qTokens.length, 1);
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }

    if (best && bestScore >= 0.6) {
      return {
        success: true,
        data: {
          schemeCode: best.schemeCode,
          schemeName: best.schemeName,
          nav: best.nav,
          date: best.date
        }
      };
    }
  }

  // 4. MFAPI search fallback
  try {
    const searchTerms = cleanId.replace(/[-–]/g, ' ').replace(/\s+/g, ' ').trim();
    const sUrl = `https://api.mfapi.in/mf/search?q=${encodeURIComponent(searchTerms.split(' ').slice(0, 4).join(' '))}`;
    const sRes = await fetch(sUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (sRes.ok) {
      const sJson = await sRes.json();
      if (Array.isArray(sJson) && sJson.length > 0 && sJson[0].schemeCode) {
        const topCode = sJson[0].schemeCode;
        const dRes = await fetch(`https://api.mfapi.in/mf/${topCode}`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (dRes.ok) {
          const dJson = await dRes.json();
          if (dJson.meta && dJson.data && dJson.data.length > 0) {
            return {
              success: true,
              data: {
                schemeCode: dJson.meta.scheme_code,
                schemeName: dJson.meta.scheme_name,
                nav: Number(dJson.data[0].nav),
                date: dJson.data[0].date
              }
            };
          }
        }
      }
    }
  } catch {}

  return { success: false, error: `Unable to fetch NAV for ${cleanId}` };
}

ipcMain.handle('mf:fetchNav', async (_event, { identifier }) => {
  return await resolveAndFetchMfNav(identifier);
});

ipcMain.handle('mf:batchUpdate', async (_event, { funds = [] }) => {
  if (!Array.isArray(funds) || funds.length === 0) {
    return { updated: [], failed: [], stats: { total: 0, successCount: 0, failedCount: 0 } };
  }

  // Warm up AMFI master table
  await loadAmfiMasterNavs();

  const updated = [];
  const failed = [];

  for (let i = 0; i < funds.length; i++) {
    const fund = funds[i];
    const identifier = fund.schemeCode || fund.isin || fund.schemeName;
    const res = await resolveAndFetchMfNav(identifier);

    if (res.success && res.data && res.data.nav > 0) {
      const units = Number(fund.unitBalance ?? fund.units ?? fund.qty ?? 0);
      const cost = Number(fund.costValue ?? fund.investedAmount ?? 0);
      const newNav = Number(res.data.nav);
      const newMarketValue = units > 0 ? units * newNav : (Number(fund.marketValue) || 0);
      const newGain = cost > 0 ? newMarketValue - cost : 0;
      const newGainPct = cost > 0 ? (newGain / cost) * 100 : 0;

      updated.push({
        ...fund,
        nav: newNav,
        marketValue: newMarketValue,
        gain: newGain,
        gainPct: newGainPct,
        navDate: res.data.date || new Date().toISOString().split('T')[0],
        lastNavUpdated: new Date().toISOString()
      });
    } else {
      failed.push({
        ...fund,
        error: res.error || 'Failed to fetch live NAV'
      });
    }

    if (i < funds.length - 1) {
      await new Promise(r => setTimeout(r, 50));
    }
  }

  return {
    updated,
    failed,
    stats: {
      total: funds.length,
      successCount: updated.length,
      failedCount: failed.length
    }
  };
});

ipcMain.handle('mf:search', async (_event, { query }) => {
  try {
    const amfi = await loadAmfiMasterNavs();
    if (amfi.dataByName.length > 0 && query && query.length >= 2) {
      const qLower = query.toLowerCase();
      const matches = amfi.dataByName
        .filter(item => item.schemeName.toLowerCase().includes(qLower))
        .slice(0, 15)
        .map(item => ({
          schemeCode: item.schemeCode,
          schemeName: item.schemeName,
          nav: item.nav,
          date: item.date
        }));
      if (matches.length > 0) return matches;
    }

    const url = `https://api.mfapi.in/mf/search?q=${encodeURIComponent(query)}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (res.ok) {
      const json = await res.json();
      return Array.isArray(json) ? json.map(item => ({ schemeCode: item.schemeCode, schemeName: item.schemeName })) : [];
    }
    return [];
  } catch (err) {
    return [];
  }
});


// ─── Window ────────────────────────────────────────────────────────────────────
let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    title: 'MyCFO V10.1 — Family Financial Office',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Handle external links and Google OAuth popups smoothly
  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    if (targetUrl.startsWith('https://accounts.google.com')) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true
          }
        }
      };
    }
    shell.openExternal(targetUrl);
    return { action: 'deny' };
  });

  // Open using the full available display area and keep layout adaptive.
  mainWindow.maximize();
  
  if (process.env.NODE_ENV === 'development') {
    const devPort = process.env.VITE_PORT || 5174;
    mainWindow.loadURL(`http://localhost:${devPort}`);
    // Comment out or remove this line to hide the warning:
    // mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();
  // create tray
  try {
    const trayIcon = path.join(__dirname, 'icon.png');
    const tray = new Tray(trayIcon);
    const contextMenu = Menu.buildFromTemplate([
      { label: 'Open MyCFO', click: () => { if (mainWindow) mainWindow.show(); } },
      { label: 'Quit', role: 'quit' }
    ]);
    tray.setToolTip('MyCFO');
    tray.setContextMenu(contextMenu);
  } catch (e) { console.warn('Tray not created', e.message); }
});

// schedule a single notification now or in future
ipcMain.handle('notify:schedule', (event, { id, when, title, body }) => {
  try {
    const whenTs = new Date(when).getTime();
    const delay = whenTs - Date.now();
    if (delay <= 0) {
      new Notification({ title: title || 'MyCFO', body: body || '' }).show();
      return { scheduled: false };
    }
    setTimeout(() => {
      new Notification({ title: title || 'MyCFO', body: body || '' }).show();
    }, delay);
    return { scheduled: true };
  } catch (e) { return { error: e.message }; }
});

ipcMain.handle('notify:exportIcs', (event, { title, description, dtstart }) => {
  try {
    const uid = `mycfo-${Date.now()}`;
    const dt = new Date(dtstart).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const ics = `BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:${uid}\nDTSTAMP:${dt}\nDTSTART:${dt}\nSUMMARY:${title}\nDESCRIPTION:${description}\nEND:VEVENT\nEND:VCALENDAR`;
    const tmp = path.join(app.getPath('temp'), `${uid}.ics`);
    fs.writeFileSync(tmp, ics);
    shell.openPath(tmp);
    return { success: true, path: tmp };
  } catch (e) { return { success: false, error: e.message }; }
});

// ─── PDF & CAS Statement Parsing Handlers ─────────────────────────────────────
ipcMain.handle('pdf:checkEncrypted', async (event, data) => {
  try {
    let buffer;
    if (typeof data === 'string') {
      buffer = fs.readFileSync(data);
    } else if (data && data.filePath) {
      buffer = fs.readFileSync(data.filePath);
    } else if (data && data.buffer) {
      buffer = Buffer.from(data.buffer);
    } else if (Buffer.isBuffer(data)) {
      buffer = data;
    } else {
      return false;
    }
    return await checkPdfEncrypted(buffer);
  } catch (err) {
    console.error('checkPdfEncrypted error:', err);
    return false;
  }
});

ipcMain.handle('pdf:parseCAS', async (event, { filePath, password }) => {
  try {
    if (!filePath || !fs.existsSync(filePath)) {
      return { success: false, error: 'PDF file not found on disk.' };
    }
    const buffer = fs.readFileSync(filePath);
    return await parseCASBuffer(buffer, password);
  } catch (err) {
    console.error('parseCAS error:', err);
    return { success: false, error: err.message || 'Failed to process CAS PDF.' };
  }
});

ipcMain.handle('pdf:parseCASBuffer', async (event, { buffer, password }) => {
  try {
    if (!buffer) {
      return { success: false, error: 'No PDF data received.' };
    }
    const buf = Buffer.from(buffer);
    return await parseCASBuffer(buf, password);
  } catch (err) {
    console.error('parseCASBuffer error:', err);
    return { success: false, error: err.message || 'Failed to process CAS PDF.' };
  }
});

// ─── Auth IPC Handlers ────────────────────────────────────────────────────────
const failedAttempts = new Map();

ipcMain.handle('auth:register', async (event, { username, email, password }) => {
  try {
    if (!username || username.trim().length < 3) {
      return { success: false, error: 'Username must be at least 3 characters.' };
    }
    if (!password || password.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters.' };
    }

    const trimmedUsername = username.trim();
    const cleanEmail = (email || (trimmedUsername.includes('@') ? trimmedUsername : '')).trim().toLowerCase();

    // Check registry.db for existing username or email (Strict 1 email = 1 account rule)
    let existing;
    if (cleanEmail) {
      existing = registryDb.prepare('SELECT id, email, username FROM users WHERE email = ? COLLATE NOCASE OR username = ? COLLATE NOCASE').get(cleanEmail, trimmedUsername);
    } else {
      existing = registryDb.prepare('SELECT id, username FROM users WHERE username = ? COLLATE NOCASE').get(trimmedUsername);
    }

    if (existing) {
      if (cleanEmail && existing.email && existing.email.toLowerCase() === cleanEmail) {
        return { success: false, error: 'An account with this email address already exists. Please sign in or use another email.' };
      }
      return { success: false, error: 'Username or email already taken. Please choose another.' };
    }

    const userId = generateUserId();
    const passwordHash = await bcrypt.hash(password, 12);

    // Initialize user DB folder and schema with user's initial owner
    const userDb = initializeUserDatabase(userId, trimmedUsername);
    userDb.close(); // Close it immediately after initializing schema

    // Insert user into registry.db
    registryDb.prepare('INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)')
      .run(userId, trimmedUsername, cleanEmail || null, passwordHash);

    return { success: true, message: 'Account created successfully. Please log in.' };
  } catch (e) {
    console.error('Registration error:', e);
    return { success: false, error: 'Registration failed: ' + e.message };
  }
});

ipcMain.handle('auth:login', async (event, { username, password }) => {
  try {
    if (!username || !password) {
      return { success: false, error: 'Username or Email and password are required.' };
    }

    const trimmedUsername = username.trim();

    // Rate limiting check
    const failedData = failedAttempts.get(trimmedUsername.toLowerCase()) || { count: 0, lockoutUntil: 0 };
    if (failedData.lockoutUntil > Date.now()) {
      const minutesLeft = Math.ceil((failedData.lockoutUntil - Date.now()) / 60000);
      return { success: false, error: `Too many attempts. Try again in ${minutesLeft} minute(s).` };
    }

    // Look up username or email in registry.db
    const user = registryDb.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE OR (email IS NOT NULL AND email = ? COLLATE NOCASE)').get(trimmedUsername, trimmedUsername.toLowerCase());
    if (!user) {
      failedData.count += 1;
      if (failedData.count >= 3) {
        failedData.lockoutUntil = Date.now() + 15 * 60000;
      }
      failedAttempts.set(trimmedUsername.toLowerCase(), failedData);
      return { success: false, error: 'Invalid username/email or password.' };
    }

    // Compare password
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      failedData.count += 1;
      if (failedData.count >= 3) {
        failedData.lockoutUntil = Date.now() + 15 * 60000;
      }
      failedAttempts.set(trimmedUsername.toLowerCase(), failedData);
      return { success: false, error: 'Invalid username/email or password.' };
    }

    // Success: Login!
    // Close activeSession.userDb if one is already open
    if (activeSession.userDb) {
      try { activeSession.userDb.close(); } catch {}
    }

    // Open user's mycfo.db (ensuring all schemas are up-to-date)
    const userDb = initializeUserDatabase(user.id, user.username);

    activeSession = {
      userId: user.id,
      username: user.username,
      userDb,
      loggedInAt: Date.now(),
      lastActivity: Date.now(),
      isLocked: false
    };

    // Clear failed attempts for this username
    failedAttempts.delete(trimmedUsername.toLowerCase());

    // Update last_login in registry.db
    registryDb.prepare('UPDATE users SET last_login = ? WHERE id = ?')
      .run(new Date().toISOString(), user.id);

    return { success: true, username: user.username };
  } catch (e) {
    console.error('Login error:', e);
    return { success: false, error: 'Login failed: ' + e.message };
  }
});

ipcMain.handle('auth:googleAuth', async (event, { googleProfile } = {}) => {
  try {
    if (!googleProfile || (!googleProfile.email && !googleProfile.name)) {
      return { success: false, error: 'Google profile information is missing.' };
    }

    const email = googleProfile.email ? googleProfile.email.trim().toLowerCase() : null;
    const googleId = googleProfile.id || null;
    let preferredUsername = (googleProfile.name || googleProfile.email?.split('@')[0] || 'Google User').trim();

    // Look up strictly by google_id or email (Never loosely match unrelated usernames!)
    let user = null;
    if (googleId) {
      user = registryDb.prepare('SELECT * FROM users WHERE google_id = ?').get(googleId);
    }
    if (!user && email) {
      user = registryDb.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email);
    }

    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      const userId = generateUserId();
      const randomPassword = crypto.randomBytes(32).toString('hex');
      const passwordHash = await bcrypt.hash(randomPassword, 12);

      // Ensure unique username for this new account
      let finalUsername = preferredUsername;
      const usernameExists = registryDb.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(finalUsername);
      if (usernameExists) {
        finalUsername = `${preferredUsername}_${Math.floor(1000 + Math.random() * 9000)}`;
      }

      // Initialize isolated database schema with default owner
      const userDb = initializeUserDatabase(userId, finalUsername);
      userDb.close();

      registryDb.prepare('INSERT INTO users (id, username, email, google_id, password_hash) VALUES (?, ?, ?, ?, ?)')
        .run(userId, finalUsername, email, googleId, passwordHash);

      user = { id: userId, username: finalUsername, email, google_id: googleId };
    } else {
      // If user exists by email, verify Google ID association (Strict 1-to-1 Google linking rule)
      if (googleId && user.google_id && user.google_id !== googleId) {
        return {
          success: false,
          error: 'This email is already associated with a different Google account. Please use the original linked Google account.'
        };
      }

      // Link Google ID and email if not already populated on this exact matching account
      try {
        if (googleId && !user.google_id) {
          registryDb.prepare('UPDATE users SET google_id = ? WHERE id = ?').run(googleId, user.id);
        }
        if (email && !user.email) {
          registryDb.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, user.id);
        }
      } catch (e) {
        console.warn('Error updating linked Google info:', e.message);
      }
    }

    // Close any previous active session database
    if (activeSession.userDb) {
      try { activeSession.userDb.close(); } catch {}
    }

    // Open active user database
    const userDb = initializeUserDatabase(user.id, user.username);
    activeSession = {
      userId: user.id,
      username: user.username,
      userDb,
      loggedInAt: Date.now(),
      lastActivity: Date.now(),
      isLocked: false
    };

    // Update last_login in registry.db
    registryDb.prepare('UPDATE users SET last_login = ? WHERE id = ?')
      .run(new Date().toISOString(), user.id);

    return { success: true, username: user.username, email: user.email || email, isNewUser };
  } catch (e) {
    console.error('Google Auth login error:', e);
    return { success: false, error: 'Google authentication failed: ' + e.message };
  }
});

ipcMain.handle('auth:linkGoogleAccount', async (event, { googleProfile, username } = {}) => {
  try {
    if (!googleProfile) {
      return { success: false, error: 'Google profile information is missing.' };
    }
    const email = googleProfile.email ? googleProfile.email.trim().toLowerCase() : null;
    const googleId = googleProfile.id || null;
    const targetUsername = (username || activeSession.username || '').trim();

    if (!targetUsername) {
      return { success: false, error: 'No active user session to link.' };
    }

    const user = registryDb.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(targetUsername);
    if (!user) {
      return { success: false, error: `User "${targetUsername}" not found.` };
    }

    // Verify Google ID association so two different users don't conflict
    if (googleId) {
      const existing = registryDb.prepare('SELECT * FROM users WHERE google_id = ? AND id != ?').get(googleId, user.id);
      if (existing) {
        return {
          success: false,
          error: `This Google account is already linked to user "${existing.username}".`
        };
      }
    }

    if (email) {
      const existingEmail = registryDb.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE AND id != ?').get(email, user.id);
      if (existingEmail) {
        return {
          success: false,
          error: `The email ${email} is already associated with user "${existingEmail.username}".`
        };
      }
    }

    if (googleId && email) {
      registryDb.prepare('UPDATE users SET google_id = ?, email = COALESCE(email, ?) WHERE id = ?').run(googleId, email, user.id);
    } else if (googleId) {
      registryDb.prepare('UPDATE users SET google_id = ? WHERE id = ?').run(googleId, user.id);
    } else if (email) {
      registryDb.prepare('UPDATE users SET email = COALESCE(email, ?) WHERE id = ?').run(email, user.id);
    }

    return { success: true, username: user.username };
  } catch (err) {
    console.error('Link Google account error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('auth:restoreSession', async (event, { username, email = null, googleId = null } = {}) => {
  try {
    const targetUsername = (username || 'CFO Executive').trim();
    let user = null;
    if (googleId) {
      user = registryDb.prepare('SELECT * FROM users WHERE google_id = ?').get(googleId);
    }
    if (!user && email) {
      user = registryDb.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email);
    }
    if (!user) {
      user = registryDb.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(targetUsername);
    }

    if (!user) {
      const userId = generateUserId();
      const randomPassword = crypto.randomBytes(32).toString('hex');
      const passwordHash = await bcrypt.hash(randomPassword, 12);
      const userDb = initializeUserDatabase(userId, targetUsername);
      userDb.close();

      registryDb.prepare('INSERT INTO users (id, username, email, google_id, password_hash) VALUES (?, ?, ?, ?, ?)')
        .run(userId, targetUsername, email, googleId, passwordHash);

      user = { id: userId, username: targetUsername, email, google_id: googleId };
    } else {
      if (googleId && !user.google_id) {
        try { registryDb.prepare('UPDATE users SET google_id = ? WHERE id = ?').run(googleId, user.id); } catch {}
      }
      if (email && !user.email) {
        try { registryDb.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, user.id); } catch {}
      }
    }

    if (activeSession.userDb) {
      try { activeSession.userDb.close(); } catch {}
    }

    const userDb = initializeUserDatabase(user.id, user.username);
    activeSession = {
      userId: user.id,
      username: user.username,
      userDb,
      loggedInAt: Date.now(),
      lastActivity: Date.now(),
      isLocked: false
    };

    registryDb.prepare('UPDATE users SET last_login = ? WHERE id = ?')
      .run(new Date().toISOString(), user.id);

    return { success: true, username: user.username, userId: user.id };
  } catch (err) {
    console.error('auth:restoreSession error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('auth:deleteAccount', async (event, { username, password } = {}) => {
  try {
    const targetUsername = username || activeSession.username;
    if (!targetUsername && !activeSession.userId) {
      return { success: false, error: 'No active account specified to delete.' };
    }

    let user = null;
    if (activeSession.userId) {
      user = registryDb.prepare('SELECT * FROM users WHERE id = ?').get(activeSession.userId);
    }
    if (!user && targetUsername) {
      user = registryDb.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE').get(targetUsername, targetUsername.toLowerCase());
    }

    if (!user) {
      return { success: false, error: 'Account not found in registry.' };
    }

    // If a password is provided (and user is not a pure Google OAuth user), verify it
    if (password && user.password_hash && !user.password_hash.startsWith('google_oauth')) {
      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) {
        return { success: false, error: 'Incorrect password. Account deletion aborted.' };
      }
    }

    // 1. Close open database connection
    if (activeSession.userDb && (activeSession.userId === user.id || activeSession.username === user.username)) {
      try {
        activeSession.userDb.close();
      } catch (err) {
        console.warn('Error closing userDb during deletion:', err.message);
      }
      activeSession.userDb = null;
    }

    // 2. Delete user folder and SQLite database files from disk
    const userDbDir = path.join(usersDir, user.id);
    if (fs.existsSync(userDbDir)) {
      try {
        fs.rmSync(userDbDir, { recursive: true, force: true });
      } catch (rmErr) {
        console.error('Error removing user directory:', rmErr.message);
      }
    }

    // 3. Delete user row from registry.db
    registryDb.prepare('DELETE FROM users WHERE id = ?').run(user.id);

    // 4. Reset active session
    activeSession = {
      userId: null,
      username: null,
      userDb: null,
      loggedInAt: null,
      lastActivity: null,
      isLocked: false
    };

    console.log(`[Account Deletion] Successfully wiped and deleted account for user ID ${user.id} (${user.username})`);
    return { success: true, message: 'Account and all associated private vault data have been permanently deleted.' };
  } catch (e) {
    console.error('Delete account error:', e);
    return { success: false, error: 'Failed to delete account: ' + e.message };
  }
});

ipcMain.handle('auth:logout', () => {
  if (activeSession.userDb) {
    try { activeSession.userDb.close(); } catch {}
  }
  activeSession = {
    userId: null,
    username: null,
    userDb: null,
    loggedInAt: null,
    lastActivity: null,
    isLocked: false
  };
  return { success: true };
});

ipcMain.handle('auth:unlock', async (event, { password }) => {
  if (!activeSession.userId) {
    return { success: false, error: 'No active session.' };
  }
  try {
    const user = registryDb.prepare('SELECT password_hash FROM users WHERE id = ?').get(activeSession.userId);
    if (!user) {
      return { success: false, error: 'User not found.' };
    }
    const valid = await bcrypt.compare(password, user.password_hash);
    if (valid) {
      activeSession.isLocked = false;
      activeSession.lastActivity = Date.now();
      return { success: true };
    } else {
      return { success: false, error: 'Incorrect password.' };
    }
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('auth:updatePassword', async (event, { username, oldPassword, newPassword }) => {
  try {
    const targetUsername = username || activeSession.username;
    if (!targetUsername) {
      return { success: false, error: 'No active user specified.' };
    }
    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'New password must be at least 6 characters.' };
    }

    const user = registryDb.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(targetUsername);
    if (!user) {
      return { success: false, error: 'User account not found.' };
    }

    if (oldPassword) {
      const valid = await bcrypt.compare(oldPassword, user.password_hash);
      if (!valid) {
        return { success: false, error: 'Current password is incorrect.' };
      }
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    registryDb.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, user.id);

    return { success: true, message: 'Password updated successfully.' };
  } catch (e) {
    console.error('Password update error:', e);
    return { success: false, error: 'Password update failed: ' + e.message };
  }
});

ipcMain.handle('auth:activity', () => {
  if (activeSession.userId && !activeSession.isLocked) {
    activeSession.lastActivity = Date.now();
  }
  return { success: true };
});

ipcMain.handle('auth:getSession', () => {
  if (activeSession.userId && activeSession.userDb) {
    const isExpired = (Date.now() - activeSession.lastActivity > 30 * 60000);
    if (isExpired) {
      activeSession.isLocked = true;
    }
    return {
      authenticated: true,
      isLocked: activeSession.isLocked,
      userId: activeSession.userId,
      username: activeSession.username
    };
  }
  return { authenticated: false };
});

// ─── Session Auto-Lock Timer ────────────────────────────────────────────────
setInterval(() => {
  if (activeSession.userId && !activeSession.isLocked) {
    if (Date.now() - activeSession.lastActivity > 30 * 60000) { // 30 minutes
      activeSession.isLocked = true;
      if (mainWindow) {
        mainWindow.webContents.send('auth:sessionExpired');
      }
    }
  }
}, 60000);

// ─── Native Google OAuth 2.0 Loopback Engine for Desktop (Electron with PKCE) ─
const http = require('http');
const url = require('url');

const GDRIVE_OAUTH_SCOPE = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email';

let googleAuthServer = null;

function base64UrlEncode(buffer) {
  return buffer.toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

function generateCodeVerifier() {
  return base64UrlEncode(crypto.randomBytes(32));
}

function generateCodeChallenge(verifier) {
  return base64UrlEncode(crypto.createHash('sha256').update(verifier).digest());
}

const DEFAULT_GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '998585889750-cccfu24rksnfu5gqv6ma482quuot5dja.apps.googleusercontent.com';
const DEFAULT_GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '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';

ipcMain.handle('google:login', async (_event, { clientId, clientSecret } = {}) => {
  const activeClientId = (clientId && clientId.trim()) || DEFAULT_GOOGLE_CLIENT_ID;
  const activeClientSecret = (clientSecret && clientSecret.trim()) || DEFAULT_GOOGLE_CLIENT_SECRET;

  if (!activeClientId) {
    throw new Error('Google OAuth Client ID is not configured.');
  }

  // Close any previously hanging auth server
  if (googleAuthServer) {
    try { googleAuthServer.close(); } catch {}
    googleAuthServer = null;
  }

  const codeVerifier = generateCodeVerifier();
  const codeChallenge = generateCodeChallenge(codeVerifier);

  return new Promise((resolve, reject) => {
    let hasResolved = false;

    const cleanup = () => {
      if (googleAuthServer) {
        try { googleAuthServer.close(); } catch {}
        googleAuthServer = null;
      }
    };

    const timeout = setTimeout(() => {
      if (!hasResolved) {
        hasResolved = true;
        cleanup();
        reject(new Error('Google Sign-In timed out. Please try again.'));
      }
    }, 180000); // 3 minutes timeout

    googleAuthServer = http.createServer(async (req, res) => {
      try {
        const parsedUrl = url.parse(req.url, true);
        const pathname = parsedUrl.pathname;

        if (pathname === '/callback') {
          const code = parsedUrl.query.code;
          const error = parsedUrl.query.error || parsedUrl.query.error_description;

          if (error) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>MyCFO Google Sign-In</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;background:#f8faf6;color:#191c1a;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;}.card{background:white;border:1px solid #bec9c2;border-radius:24px;padding:40px;text-align:center;max-width:420px;box-shadow:0 12px 36px rgba(0,0,0,0.06);}</style>
</head>
<body>
  <div class="card">
    <div style="font-size:44px;margin-bottom:12px;">⚠️</div>
    <h2 style="margin:0 0 8px;font-weight:800;color:#ba1a1a;">Authorization Incomplete</h2>
    <p style="font-size:13px;color:#404944;margin:0 0 16px;">${error}</p>
    <p style="font-size:12px;color:#6f7973;margin:0;">You can close this tab and try again from MyCFO.</p>
  </div>
</body></html>`);
            if (!hasResolved) {
              hasResolved = true;
              clearTimeout(timeout);
              cleanup();
              reject(new Error(`Google Sign-In Error: ${error}`));
            }
            return;
          }

          if (!code) {
            res.writeHead(400, { 'Content-Type': 'text/plain' });
            res.end('Missing authorization code');
            return;
          }

          const port = googleAuthServer ? googleAuthServer.address()?.port : null;
          const redirectUri = `http://127.0.0.1:${port}/callback`;

          // Exchange authorization code for tokens via Google OAuth token endpoint (PKCE)
          const tokenParams = {
            client_id: activeClientId.trim(),
            code: code,
            code_verifier: codeVerifier,
            grant_type: 'authorization_code',
            redirect_uri: redirectUri
          };
          if (activeClientSecret && activeClientSecret.trim()) {
            tokenParams.client_secret = activeClientSecret.trim();
          }

          const tokenBody = new URLSearchParams(tokenParams);

          const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: tokenBody.toString()
          });

          if (!tokenRes.ok) {
            const errText = await tokenRes.text();
            console.error('[GoogleOAuth] Token exchange error:', errText);

            let isMissingSecret = false;
            let displayMessage = errText;
            try {
              const parsed = JSON.parse(errText);
              if (parsed.error_description?.includes('client_secret is missing') || parsed.error === 'invalid_request') {
                isMissingSecret = true;
                displayMessage = 'Google OAuth authentication failed (client_secret missing for Web Application OAuth credentials).';
              } else if (parsed.error_description) {
                displayMessage = parsed.error_description;
              }
            } catch {}

            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>MyCFO Google Sign-In Error</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8faf6; color: #191c1a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
    .card { background: white; border: 1px solid #bec9c2; border-radius: 24px; padding: 36px; text-align: left; max-width: 520px; box-shadow: 0 12px 36px rgba(0,0,0,0.06); }
    h2 { margin: 0 0 12px; color: #ba1a1a; font-size: 20px; font-weight: 800; display: flex; align-items: center; gap: 8px; }
    p { font-size: 13px; line-height: 1.6; color: #404944; margin: 0 0 14px; }
  </style>
</head>
<body>
  <div class="card">
    <h2>❌ Google Sign-In Failed</h2>
    <p>${displayMessage}</p>
    <p style="font-size: 12px; color: #6f7973; margin-top: 16px;">You can close this tab and return to the MyCFO app.</p>
  </div>
</body>
</html>`);
            if (!hasResolved) {
              hasResolved = true;
              clearTimeout(timeout);
              cleanup();
              reject(new Error(displayMessage));
            }
            return;
          }

          const tokenData = await tokenRes.json();
          const accessToken = tokenData.access_token;
          const expiresIn = Number(tokenData.expires_in) || 3600;

          // Serve success HTML to user's browser
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>MyCFO Google Sign-In</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8faf6; color: #002d1f; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
    .card { background: white; border: 1px solid #bec9c2; border-radius: 24px; padding: 40px; text-align: center; max-width: 420px; box-shadow: 0 12px 36px rgba(0,0,0,0.06); }
  </style>
</head>
<body>
  <div class="card">
    <div style="font-size: 48px; margin-bottom: 12px;">✅</div>
    <h2 style="margin: 0 0 8px; font-weight: 800; color: #004532;">Google Sign-In Successful!</h2>
    <p style="font-size: 13px; color: #404944; margin: 0 0 16px;">Your Google Account is securely connected to MyCFO.</p>
    <p style="font-size: 12px; color: #6f7973; margin: 0;">You can close this browser tab and return to the MyCFO app.</p>
  </div>
  <script>setTimeout(() => { window.close(); }, 3000);</script>
</body>
</html>`);

          // Fetch user profile info
          let userProfile = { name: 'Google User', email: 'Connected', picture: null };
          try {
            const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${accessToken}` }
            });
            if (profileRes.ok) {
              const data = await profileRes.json();
              userProfile = {
                id: data.sub,
                name: data.name || data.email?.split('@')[0] || 'Google User',
                email: data.email,
                picture: data.picture || null,
                givenName: data.given_name || data.name,
                connectedAt: new Date().toISOString()
              };
            }
          } catch (profileErr) {
            console.warn('[GoogleOAuth] Could not fetch profile:', profileErr);
          }

          if (!hasResolved) {
            hasResolved = true;
            clearTimeout(timeout);
            cleanup();

            if (mainWindow) {
              if (mainWindow.isMinimized()) mainWindow.restore();
              mainWindow.show();
              mainWindow.focus();
              if (process.platform === 'darwin') {
                try {
                  app.dock?.show();
                  app.focus({ steal: true });
                } catch {}
              }
            }

            resolve({
              accessToken,
              expiresIn,
              userProfile
            });
          }
          return;
        }

        res.writeHead(404);
        res.end('Not Found');
      } catch (err) {
        console.error('[GoogleOAuth] Loopback error:', err);
        if (!hasResolved) {
          hasResolved = true;
          clearTimeout(timeout);
          cleanup();
          reject(err);
        }
      }
    });

    googleAuthServer.listen(0, '127.0.0.1', () => {
      const port = googleAuthServer.address().port;
      const redirectUri = `http://127.0.0.1:${port}/callback`;
      const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
        `client_id=${encodeURIComponent(activeClientId.trim())}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&response_type=code` +
        `&scope=${encodeURIComponent(GDRIVE_OAUTH_SCOPE)}` +
        `&code_challenge=${encodeURIComponent(codeChallenge)}` +
        `&code_challenge_method=S256` +
        `&prompt=select_account` +
        `&access_type=offline`;

      console.log(`[GoogleOAuth] Started PKCE loopback auth on ${redirectUri}`);
      shell.openExternal(authUrl);
    });

    googleAuthServer.on('error', (err) => {
      console.error('[GoogleOAuth] Server socket error:', err);
      if (!hasResolved) {
        hasResolved = true;
        clearTimeout(timeout);
        cleanup();
        reject(err);
      }
    });
  });
});

ipcMain.handle('google:logout', () => {
  if (googleAuthServer) {
    try { googleAuthServer.close(); } catch {}
    googleAuthServer = null;
  }
  return { success: true };
});

app.on('window-all-closed', () => {
  if (activeSession.userDb) {
    try { activeSession.userDb.close(); } catch {}
  }
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
