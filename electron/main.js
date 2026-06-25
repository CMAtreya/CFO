const { app, BrowserWindow, ipcMain } = require('electron');
const { Notification, Tray, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

// ─── Paths ─────────────────────────────────────────────────────────────────────
const userDataPath = app.getPath('userData');
const dbDir = path.join(userDataPath, 'data');
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });
const DB_PATH = path.join(dbDir, 'mycfo.db');

// ─── sql.js setup ──────────────────────────────────────────────────────────────
const initSqlJs = require('sql.js');
let db = null;

async function openDatabase() {
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }
  createSchema();
  console.log('SQLite ready at:', DB_PATH);
}

function saveDatabase() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

function createSchema() {
  db.run(`
    -- Core tables
    CREATE TABLE IF NOT EXISTS owners (
      id TEXT PRIMARY KEY, name TEXT NOT NULL,
      relationship TEXT DEFAULT 'Self', is_primary INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    
    CREATE TABLE IF NOT EXISTS savings (
      id TEXT PRIMARY KEY, bankName TEXT, branch TEXT,
      owner_id TEXT, nominee TEXT, accountNo TEXT, balance REAL DEFAULT 0
    );
    
    CREATE TABLE IF NOT EXISTS fd (
      id TEXT PRIMARY KEY, bankName TEXT, category TEXT, fdNo TEXT,
      owner_id TEXT, nominee TEXT, principal REAL DEFAULT 0,
      maturityAmt REAL DEFAULT 0, rate REAL DEFAULT 0, cumulative INTEGER DEFAULT 1,
      investedDate TEXT, maturityDate TEXT
    );
    
    CREATE TABLE IF NOT EXISTS stocks (
      id TEXT PRIMARY KEY, owner_id TEXT, symbol TEXT, companyName TEXT,
      isin TEXT, qty REAL DEFAULT 0, avgCost REAL DEFAULT 0,
      cmp REAL DEFAULT 0, realizedPL REAL DEFAULT 0
    );
    
    CREATE TABLE IF NOT EXISTS mf (
      id TEXT PRIMARY KEY, owner_id TEXT, folioNo TEXT, isin TEXT,
      fundHouse TEXT, schemeName TEXT, costValue REAL DEFAULT 0,
      unitBalance REAL DEFAULT 0, navDate TEXT, nav REAL DEFAULT 0,
      marketValue REAL DEFAULT 0,
      fundType TEXT DEFAULT 'Equity',
      fundSubType TEXT DEFAULT 'Large Cap'
    );
    
    CREATE TABLE IF NOT EXISTS retirals (
      id TEXT PRIMARY KEY, owner_id TEXT, category TEXT,
      trustEpfo TEXT, currentAmount REAL DEFAULT 0, roi REAL DEFAULT 0
    );
    
    CREATE TABLE IF NOT EXISTS bonds (
      id TEXT PRIMARY KEY, owner_id TEXT, bondType TEXT,
      securityName TEXT, valueAtCost REAL DEFAULT 0, valueAtMarket REAL DEFAULT 0
    );
    
    CREATE TABLE IF NOT EXISTS property (
      id TEXT PRIMARY KEY, owner_id TEXT, propertyName TEXT, type TEXT,
      location TEXT, area REAL DEFAULT 0, areaUnit TEXT DEFAULT 'sq ft',
      purchaseDate TEXT, purchaseValue REAL DEFAULT 0, marketValue REAL DEFAULT 0
    );
    
    CREATE TABLE IF NOT EXISTS loans (
      id TEXT PRIMARY KEY, owner_id TEXT, loanType TEXT, lender TEXT,
      accountNo TEXT, principal REAL DEFAULT 0, outstanding REAL DEFAULT 0,
      rate REAL DEFAULT 0, emi REAL DEFAULT 0, tenure INTEGER DEFAULT 0,
      startDate TEXT, endDate TEXT
    );
    
    CREATE TABLE IF NOT EXISTS insurance (
      id TEXT PRIMARY KEY, owner_id TEXT, policyNo TEXT, insurer TEXT,
      type TEXT, planName TEXT, sumAssured REAL DEFAULT 0, premium REAL DEFAULT 0,
      premiumFreq TEXT DEFAULT 'Annual', startDate TEXT, endDate TEXT,
      nominee TEXT, nextPremiumDate TEXT
    );
    
    -- NEW in v2
    CREATE TABLE IF NOT EXISTS commodities (
      id TEXT PRIMARY KEY, owner_id TEXT, commodityType TEXT,
      grams REAL DEFAULT 0, ratePerGram REAL DEFAULT 0, amount REAL DEFAULT 0
    );
    
    CREATE TABLE IF NOT EXISTS pms (
      id TEXT PRIMARY KEY, owner_id TEXT, investmentType TEXT,
      company TEXT, pmsName TEXT, investedDate TEXT,
      investedAmount REAL DEFAULT 0, currentAmount REAL DEFAULT 0,
      gain REAL DEFAULT 0, gainPct REAL DEFAULT 0
    );
    
    CREATE TABLE IF NOT EXISTS snapshots (
      id TEXT PRIMARY KEY, snapshotDate TEXT, ownerFilter TEXT,
      netWorth REAL, totalAssets REAL, totalLiabilities REAL,
      savings REAL, fd REAL, stocks REAL, mf REAL, retirals REAL,
      bonds REAL, commodities REAL, pms REAL, property REAL,
      loans REAL, notes TEXT
    );
    
    CREATE TABLE IF NOT EXISTS auth (
      username TEXT PRIMARY KEY, passwordHash TEXT,
      secretQuestion TEXT, secretAnswer TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP
    );
    
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY, value TEXT
    );
  `);
  saveDatabase();
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) { rows.push(stmt.getAsObject()); }
  stmt.free();
  return rows;
}

function queryRun(sql, params = []) {
  db.run(sql, params);
  saveDatabase();
}

// ─── IPC Handlers ──────────────────────────────────────────────────────────────
ipcMain.handle('db:getAll', (event, table) => {
  try { return queryAll(`SELECT * FROM ${table}`); }
  catch (e) { console.error('db:getAll error', table, e.message); return []; }
});

ipcMain.handle('db:upsert', (event, { table, row }) => {
  try {
    const cols = Object.keys(row);
    const ph = cols.map(() => '?').join(', ');
    queryRun(`INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${ph})`, cols.map(c => row[c]));
    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('db:delete', (event, { table, id }) => {
  try { queryRun(`DELETE FROM ${table} WHERE id = ?`, [id]); return { success: true }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('db:bulkInsert', (event, { table, rows }) => {
  try {
    if (!rows.length) return { success: true, count: 0 };
    const cols = Object.keys(rows[0]);
    const ph = cols.map(() => '?').join(', ');
    const sql = `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${ph})`;
    db.run('BEGIN TRANSACTION');
    for (const row of rows) db.run(sql, cols.map(c => row[c]));
    db.run('COMMIT');
    saveDatabase();
    return { success: true, count: rows.length };
  } catch (e) { db.run('ROLLBACK'); return { success: false, error: e.message }; }
});

ipcMain.handle('db:getSetting', (event, key) => {
  try {
    const rows = queryAll('SELECT value FROM app_settings WHERE key = ?', [key]);
    return rows.length ? JSON.parse(rows[0].value) : null;
  } catch { return null; }
});

ipcMain.handle('db:setSetting', (event, { key, value }) => {
  try { queryRun('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', [key, JSON.stringify(value)]); return { success: true }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('db:exportAll', () => {
  const tables = ['owners','savings','fd','stocks','mf','retirals','bonds','commodities','pms','property','loans','insurance','snapshots'];
  const result = {};
  for (const t of tables) result[t] = queryAll(`SELECT * FROM ${t}`);
  return result;
});

ipcMain.handle('db:importAll', (event, data) => {
  try {
    const tables = ['owners','savings','fd','stocks','mf','retirals','bonds','commodities','pms','property','loans','insurance','snapshots'];
    db.run('BEGIN TRANSACTION');
    for (const table of tables) {
      if (!data[table]?.length) continue;
      db.run(`DELETE FROM ${table}`);
      const cols = Object.keys(data[table][0]);
      const ph = cols.map(() => '?').join(', ');
      const sql = `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${ph})`;
      for (const row of data[table]) db.run(sql, cols.map(c => row[c]));
    }
    db.run('COMMIT');
    saveDatabase();
    return { success: true };
  } catch (e) { db.run('ROLLBACK'); return { success: false, error: e.message }; }
});

ipcMain.handle('db:getPath', () => DB_PATH);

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

app.whenReady().then(async () => {
  await openDatabase();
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

  // schedule existing reminders from settings
  try {
    const rows = queryAll('SELECT value FROM app_settings WHERE key = ?', ['fd_maturity_reminders']);
    if (rows.length) {
      const reminders = JSON.parse(rows[0].value || '[]');
      for (const r of reminders) {
        const when = new Date(r.when).getTime();
        const delay = when - Date.now();
        if (delay <= 0) continue;
        setTimeout(() => {
          new Notification({ title: r.note || 'FD Maturity', body: `Reminder: ${r.note || ''}` }).show();
        }, delay);
      }
    }
  } catch (e) { console.warn('Failed to schedule saved reminders', e.message); }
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

app.on('window-all-closed', () => {
  if (db) db.close();
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
