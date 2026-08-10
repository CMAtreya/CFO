const { app, BrowserWindow, ipcMain } = require('electron');
const { Notification, Tray, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

// ─── Paths & Registry Setup ───────────────────────────────────────────────────
const userDataPath = app.getPath('userData');
const usersDir = path.join(userDataPath, 'users');
if (!fs.existsSync(usersDir)) {
  fs.mkdirSync(usersDir, { recursive: true });
}

const Database = require('better-sqlite3');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const registryDbPath = path.join(userDataPath, 'registry.db');
const registryDb = new Database(registryDbPath);
registryDb.pragma('journal_mode = WAL');
registryDb.pragma('foreign_keys = ON');

registryDb.prepare(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    last_login TEXT
  )
`).run();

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

// ─── User Database Initialization ────────────────────────────────────────────
function initializeUserDatabase(userId) {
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
      loanType TEXT,
      lender TEXT,
      accountNo TEXT,
      principal REAL DEFAULT 0,
      outstanding REAL DEFAULT 0,
      rate REAL DEFAULT 0,
      emi REAL DEFAULT 0,
      tenure INTEGER DEFAULT 0,
      startDate TEXT,
      endDate TEXT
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
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS auth (
      username TEXT PRIMARY KEY,
      passwordHash TEXT,
      secretQuestion TEXT,
      secretAnswer TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP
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
  try { userDb.prepare("ALTER TABLE snapshots ADD COLUMN imageData TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE snapshots ADD COLUMN date_formatted TEXT").run(); } catch(e){}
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
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN status TEXT DEFAULT 'Active'").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN dueDate INTEGER DEFAULT 5").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN collateral TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE loans ADD COLUMN notes TEXT").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE insurance ADD COLUMN maturityValue REAL DEFAULT 0").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE insurance ADD COLUMN status TEXT DEFAULT 'Active'").run(); } catch(e){}
  try { userDb.prepare("ALTER TABLE insurance ADD COLUMN notes TEXT").run(); } catch(e){}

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

// ─── IPC Handlers ──────────────────────────────────────────────────────────────
ipcMain.handle('db:getAll', (event, table) => {
  if (!activeSession.userDb) return [];
  try { return queryAll(`SELECT * FROM ${table}`); }
  catch (e) { console.error('db:getAll error', table, e.message); return []; }
});

ipcMain.handle('db:upsert', (event, { table, row }) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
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
  try { queryRun(`DELETE FROM ${table} WHERE id = ?`, [id]); return { success: true }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('db:bulkInsert', (event, { table, rows }) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  try {
    if (!rows.length) return { success: true, count: 0 };
    const tableInfo = activeSession.userDb.pragma(`table_info(${table})`);
    const allowedCols = new Set(tableInfo.map(col => col.name));
    const cols = Object.keys(rows[0]).filter(c => allowedCols.has(c));
    if (!cols.length) return { success: true, count: 0 };
    const ph = cols.map(() => '?').join(', ');
    const sql = `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${ph})`;
    activeSession.userDb.transaction(() => {
      const stmt = activeSession.userDb.prepare(sql);
      for (const row of rows) {
        stmt.run(cols.map(c => row[c]));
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
  const tables = ['owners','savings','fd','stocks','mf','retirals','bonds','commodities','pms','property','loans','insurance','snapshots'];
  const result = {};
  for (const t of tables) result[t] = queryAll(`SELECT * FROM ${t}`);
  return result;
});

ipcMain.handle('db:importAll', (event, data) => {
  if (!activeSession.userDb) return { success: false, error: 'Not authenticated' };
  try {
    const tables = ['owners','savings','fd','stocks','mf','retirals','bonds','commodities','pms','property','loans','insurance','snapshots'];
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
          stmt.run(cols.map(c => row[c]));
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
  return '';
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
    const response = await fetch(url, {
      ...options,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        ...options.headers
      }
    });
    if (!response.ok) throw new Error(`HTTP error ${response.status}`);
    const text = await response.text();
    return { success: true, text };
  } catch (e) {
    return { success: false, error: e.message };
  }
});


// ─── Window ────────────────────────────────────────────────────────────────────
let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    title: 'MyCFO — Family Financial Office',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Open using the full available display area and keep layout adaptive.
  mainWindow.maximize();
  
  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173');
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

// ─── Auth IPC Handlers ────────────────────────────────────────────────────────
const failedAttempts = new Map();

ipcMain.handle('auth:register', async (event, { username, password }) => {
  try {
    if (!username || username.trim().length < 3) {
      return { success: false, error: 'Username must be at least 3 characters.' };
    }
    if (!password || password.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters.' };
    }

    const trimmedUsername = username.trim();

    // Check registry.db for existing username
    const existing = registryDb.prepare('SELECT id FROM users WHERE username = ?').get(trimmedUsername);
    if (existing) {
      return { success: false, error: 'Username already taken. Please choose another.' };
    }

    const userId = generateUserId();
    const passwordHash = await bcrypt.hash(password, 12);

    // Initialize user DB folder and schema
    const userDb = initializeUserDatabase(userId);
    userDb.close(); // Close it immediately after initializing schema

    // Insert user into registry.db
    registryDb.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)')
      .run(userId, trimmedUsername, passwordHash);

    return { success: true, message: 'Account created successfully. Please log in.' };
  } catch (e) {
    console.error('Registration error:', e);
    return { success: false, error: 'Registration failed: ' + e.message };
  }
});

ipcMain.handle('auth:login', async (event, { username, password }) => {
  try {
    if (!username || !password) {
      return { success: false, error: 'Username and password are required.' };
    }

    const trimmedUsername = username.trim();

    // Rate limiting check
    const failedData = failedAttempts.get(trimmedUsername.toLowerCase()) || { count: 0, lockoutUntil: 0 };
    if (failedData.lockoutUntil > Date.now()) {
      const minutesLeft = Math.ceil((failedData.lockoutUntil - Date.now()) / 60000);
      return { success: false, error: `Too many attempts. Try again in ${minutesLeft} minute(s).` };
    }

    // Look up username in registry.db
    const user = registryDb.prepare('SELECT * FROM users WHERE username = ?').get(trimmedUsername);
    if (!user) {
      failedData.count += 1;
      if (failedData.count >= 3) {
        failedData.lockoutUntil = Date.now() + 15 * 60000;
      }
      failedAttempts.set(trimmedUsername.toLowerCase(), failedData);
      return { success: false, error: 'Invalid username or password.' };
    }

    // Compare password
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      failedData.count += 1;
      if (failedData.count >= 3) {
        failedData.lockoutUntil = Date.now() + 15 * 60000;
      }
      failedAttempts.set(trimmedUsername.toLowerCase(), failedData);
      return { success: false, error: 'Invalid username or password.' };
    }

    // Success: Login!
    // Close activeSession.userDb if one is already open
    if (activeSession.userDb) {
      try { activeSession.userDb.close(); } catch {}
    }

    // Open user's mycfo.db (ensuring all schemas are up-to-date)
    const userDb = initializeUserDatabase(user.id);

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

ipcMain.handle('auth:activity', () => {
  if (activeSession.userId && !activeSession.isLocked) {
    activeSession.lastActivity = Date.now();
  }
  return { success: true };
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

app.on('window-all-closed', () => {
  if (activeSession.userDb) {
    try { activeSession.userDb.close(); } catch {}
  }
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
