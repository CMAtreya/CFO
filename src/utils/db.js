// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Database Abstraction Layer (Per-Account Isolated Databases)
// ═══════════════════════════════════════════════════════════════════════════════

import { SNAPSHOT_TRIGGER_TABLES, captureAutomaticSnapshot } from './snapshotEngine.js';

const isElectron = typeof window !== "undefined" && !!(window.electronAPI || window.api);

export const TRACKED_PAGES = [
  { id: 'stocks', label: 'Stocks & Equities', icon: 'trending_up', table: 'stocks', section: 'stocks', tab: 'portfolio' },
  { id: 'mf', label: 'Mutual Funds', icon: 'pie_chart', table: 'mf', section: 'mf', tab: 'portfolio' },
  { id: 'fd', label: 'Fixed Deposits', icon: 'savings', table: 'fd', section: 'fd', tab: 'portfolio' },
  { id: 'bonds', label: 'Bonds & Debentures', icon: 'receipt_long', table: 'bonds', section: 'bonds', tab: 'portfolio' },
  { id: 'commodities', label: 'Commodities (Gold & Silver)', icon: 'toll', table: 'commodities', section: 'commodities', tab: 'portfolio' },
  { id: 'pms', label: 'PMS & Alternatives', icon: 'business_center', table: 'pms', section: 'pms', tab: 'portfolio' },
  { id: 'property', label: 'Real Estate & Land', icon: 'apartment', table: 'property', section: 'property', tab: 'portfolio' },
  { id: 'loans', label: 'Loans & Liabilities', icon: 'account_balance', table: 'loans', section: 'loans', tab: 'loan' },
  { id: 'insurance', label: 'Insurance Policies', icon: 'health_and_safety', table: 'insurance', section: 'insurance', tab: 'insurance' },
  { id: 'retirals', label: 'Retirement Benefits (EPF/NPS)', icon: 'work_history', table: 'retirals', section: 'retirals', tab: 'portfolio' },
  { id: 'savings', label: 'Savings Accounts', icon: 'credit_card', table: 'savings', section: 'savings', tab: 'portfolio' },
  { id: 'custom_assets', label: 'Custom Assets & Private Equity', icon: 'diamond', table: 'custom_asset_holdings', section: 'assets', tab: 'assets' }
];

function notifyDataChange(key) {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent('mycfo:data-changed', { detail: { key } }));
    } catch {}
  }
}

function normalizeSnapshotRow(row) {
  if (!row || typeof row !== 'object') return row;
  const norm = { ...row };

  // Parse JSON fields if they are strings
  if (typeof norm.totals_json === 'string') {
    try { norm.totals = JSON.parse(norm.totals_json); } catch {}
  }
  if (typeof norm.by_owner_json === 'string') {
    try { norm.byOwner = JSON.parse(norm.by_owner_json); } catch {}
  }
  if (typeof norm.data_json === 'string') {
    try { norm.data = JSON.parse(norm.data_json); } catch {}
  }

  // Ensure numeric fields
  norm.netWorth = Number(norm.netWorth ?? norm.totals?.netWorth ?? 0);
  norm.totalAssets = Number(norm.totalAssets ?? norm.totals?.totalAssets ?? 0);
  norm.totalLiabilities = Number(norm.totalLiabilities ?? norm.totals?.totalLiabilities ?? norm.loans ?? 0);
  norm.savings = Number(norm.savings ?? norm.totals?.savings ?? 0);
  norm.fd = Number(norm.fd ?? norm.totals?.fd ?? 0);
  norm.stocks = Number(norm.stocks ?? norm.totals?.stocks ?? 0);
  norm.mf = Number(norm.mf ?? norm.totals?.mf ?? 0);
  norm.retirals = Number(norm.retirals ?? norm.totals?.retirals ?? 0);
  norm.bonds = Number(norm.bonds ?? norm.totals?.bonds ?? 0);
  norm.commodities = Number(norm.commodities ?? norm.totals?.commodities ?? 0);
  norm.pms = Number(norm.pms ?? norm.totals?.pms ?? 0);
  norm.property = Number(norm.property ?? norm.totals?.property ?? 0);
  norm.loans = Number(norm.loans ?? norm.totals?.loans ?? 0);
  norm.insurance = Number(norm.insurance ?? norm.totals?.insurance ?? 0);

  if (!norm.totals || typeof norm.totals !== 'object') {
    norm.totals = {
      netWorth: norm.netWorth,
      totalAssets: norm.totalAssets,
      totalLiabilities: norm.totalLiabilities,
      savings: norm.savings,
      fd: norm.fd,
      stocks: norm.stocks,
      mf: norm.mf,
      retirals: norm.retirals,
      bonds: norm.bonds,
      commodities: norm.commodities,
      pms: norm.pms,
      property: norm.property,
      loans: norm.loans,
      insurance: norm.insurance
    };
  }

  if (!norm.byOwner || typeof norm.byOwner !== 'object') {
    norm.byOwner = {};
  }

  return norm;
}

class Database {
  constructor() {
    this._cache = {};
    this._currentUser = typeof localStorage !== 'undefined' ? localStorage.getItem('mycfo_current_user') : null;
    this._isTakingAutoSnapshot = false;
    this._isClearing = false;
  }

  // ─── Current User Management ────────────────────────────────────────────────
  
  setCurrentUser(username) {
    const cleanUser = username ? String(username).trim() : null;
    this._currentUser = cleanUser;
    this._cache = {}; // Clear in-memory cache on user switch
    if (typeof localStorage !== 'undefined') {
      if (cleanUser) {
        localStorage.setItem('mycfo_current_user', cleanUser);
      } else {
        localStorage.removeItem('mycfo_current_user');
      }
    }
  }

  getCurrentUser() {
    return this._currentUser || (typeof localStorage !== 'undefined' ? localStorage.getItem('mycfo_current_user') : null);
  }

  clearMemoryCache() {
    this._cache = {};
    this._currentUser = null;
  }

  _getStorageKey(key) {
    const user = this.getCurrentUser();
    const safeUser = user ? user.toLowerCase().replace(/[^a-z0-9_-]/g, '_') : 'guest';
    return `mycfo_u_${safeUser}_${key}`;
  }

  // ─── Core CRUD ───────────────────────────────────────────────────────────────
  
  get(table) {
    if (this._cache[table] !== undefined) return this._cache[table];
    if (typeof localStorage !== 'undefined') {
      try {
        const key = this._getStorageKey(table);
        const stored = localStorage.getItem(key);
        if (stored !== null) {
          let parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            if (table === 'snapshots') {
              parsed = parsed.map(normalizeSnapshotRow);
            }
            this._cache[table] = parsed;
            return parsed;
          }
        }
      } catch (e) {
        console.error(`Error reading ${table} from storage:`, e);
      }
    }

    // Default clean initial owner if not set
    if (table === 'owners') {
      const user = this.getCurrentUser() || 'CFO Executive';
      const defaultOwner = [{ id: 'owner_1', name: user, relationship: 'Self', is_primary: 1, age: 35 }];
      this._cache['owners'] = defaultOwner;
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this._getStorageKey('owners'), JSON.stringify(defaultOwner));
      }
      return defaultOwner;
    }

    // Default clean initial family office profile if not set
    if (table === 'family_office_profile') {
      const user = this.getCurrentUser() || 'Family Office';
      const defaultProfile = [{
        officeName: `${user} Family Office`,
        entityType: 'Joint Family Office',
        baseCurrency: 'INR (₹)',
        taxJurisdiction: 'India (Resident)',
        tier: 'Private Wealth Tier'
      }];
      this._cache['family_office_profile'] = defaultProfile;
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this._getStorageKey('family_office_profile'), JSON.stringify(defaultProfile));
      }
      return defaultProfile;
    }

    this._cache[table] = [];
    return [];
  }

  async set(table, data, options = {}) {
    let safeData = Array.isArray(data) ? data : [];
    if (table === 'snapshots') {
      safeData = safeData.map(normalizeSnapshotRow);
    }
    this._cache[table] = safeData;
    
    // Automatically record timestamp on modification/import in database
    this._updatePageTimestamp(table, { count: safeData.length, action: 'update' });

    // Always persist synchronously to per-user localStorage
    if (typeof localStorage !== 'undefined') {
      try {
        const key = this._getStorageKey(table);
        localStorage.setItem(key, JSON.stringify(safeData));
      } catch (e) {
        console.error(`Error writing ${table} to storage:`, e);
      }
    }
    
    // Asynchronously sync to Electron SQLite if in Electron desktop container
    // Note: custom_asset_types, custom_asset_holdings, and custom_assets use dedicated customAssets:* IPC channels or local storage
    if (table === 'custom_asset_types' || table === 'custom_asset_holdings' || table === 'custom_assets') {
      if (options?.triggerAutoSnapshot && SNAPSHOT_TRIGGER_TABLES[table] && !this._isTakingAutoSnapshot && !this._isClearing) {
        await captureAutomaticSnapshot(table, this, options);
      }
      notifyDataChange(table);
      return;
    }

    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.getAll && api.delete && api.bulkInsert) {
      try {
        const existing = await api.getAll(table);
        if (Array.isArray(existing)) {
          for (const row of existing) {
            if (row && row.id) {
              await api.delete(table, row.id);
            }
          }
        }
        if (safeData.length > 0) {
          const sqliteData = table === 'snapshots'
            ? safeData.map(s => ({
                ...s,
                totals_json: typeof s.totals === 'object' ? JSON.stringify(s.totals) : (s.totals_json || null),
                by_owner_json: typeof s.byOwner === 'object' ? JSON.stringify(s.byOwner) : (s.by_owner_json || null),
                data_json: typeof s.data === 'object' ? JSON.stringify(s.data) : (s.data_json || null)
              }))
            : safeData;
          await api.bulkInsert(table, sqliteData);
        }
      } catch (err) {
        console.error(`Electron DB sync error for ${table}:`, err);
      }
    }

    // Only capture automatic snapshot if explicitly requested via options.triggerAutoSnapshot
    if (options?.triggerAutoSnapshot && SNAPSHOT_TRIGGER_TABLES[table] && !this._isTakingAutoSnapshot && !this._isClearing) {
      await captureAutomaticSnapshot(table, this, options);
    }

    // Trigger background cloud auto-sync if connected
    notifyDataChange(table);
  }

  getObj(key, defaultValue = {}) {
    if (this._cache[key] !== undefined) return this._cache[key];
    if (typeof localStorage !== 'undefined') {
      try {
        const storageKey = this._getStorageKey(key);
        const stored = localStorage.getItem(storageKey);
        if (stored !== null) {
          const parsed = JSON.parse(stored);
          this._cache[key] = parsed;
          return parsed;
        }
      } catch (e) {
        console.error(`Error reading ${key} from storage:`, e);
      }
    }
    this._cache[key] = defaultValue;
    return defaultValue;
  }

  async setObj(key, value) {
    this._cache[key] = value;
    this._updatePageTimestamp(key, { count: Array.isArray(value) ? value.length : 1, action: 'update' });

    if (typeof localStorage !== 'undefined') {
      try {
        const storageKey = this._getStorageKey(key);
        localStorage.setItem(storageKey, JSON.stringify(value));
      } catch (e) {
        console.error(`Error writing ${key} to storage:`, e);
      }
    }
    
    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.setSetting) {
      try {
        await api.setSetting(key, value);
      } catch (err) {
        console.error(`Electron DB setSetting error for ${key}:`, err);
      }
    }

    if (key !== 'page_import_timestamps') {
      notifyDataChange(key);
    }
  }

  // ─── Import & Timestamp Tracking ───────────────────────────────────────────

  _updatePageTimestamp(table, meta = {}) {
    if (!table || table === 'page_import_timestamps') return;
    try {
      const timestamps = this.getPageTimestamps();
      timestamps[table] = {
        lastUpdated: new Date().toISOString(),
        count: typeof meta.count === 'number' ? meta.count : undefined,
        action: meta.action || 'update'
      };
      const key = this._getStorageKey('page_import_timestamps');
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, JSON.stringify(timestamps));
      }
      this._cache['page_import_timestamps'] = timestamps;
    } catch (e) {
      console.warn('Failed to update page timestamp:', e);
    }
  }

  getPageTimestamps() {
    if (this._cache['page_import_timestamps']) return this._cache['page_import_timestamps'];
    if (typeof localStorage !== 'undefined') {
      try {
        const key = this._getStorageKey('page_import_timestamps');
        const stored = localStorage.getItem(key);
        if (stored) {
          const parsed = JSON.parse(stored);
          this._cache['page_import_timestamps'] = parsed;
          return parsed;
        }
      } catch (e) {}
    }
    const def = {};
    this._cache['page_import_timestamps'] = def;
    return def;
  }

  recordPageImport(table, meta = {}) {
    this._updatePageTimestamp(table, { ...meta, action: 'import' });
  }

  markAllPagesUpdatedToday() {
    const now = new Date().toISOString();
    const timestamps = this.getPageTimestamps();
    TRACKED_PAGES.forEach(p => {
      const existing = timestamps[p.table] || {};
      timestamps[p.table] = {
        ...existing,
        lastUpdated: now,
        action: 'manual_refresh'
      };
    });
    const key = this._getStorageKey('page_import_timestamps');
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(timestamps));
    }
    this._cache['page_import_timestamps'] = timestamps;
    return timestamps;
  }

  markPageUpdatedToday(table) {
    this._updatePageTimestamp(table, { action: 'manual_refresh' });
  }

  getPageAudit(staleDaysThreshold = null) {
    const defaultThreshold = this.getObj('notification_settings', {})?.staleDaysThreshold || 30;
    const effectiveThreshold = (staleDaysThreshold !== null && staleDaysThreshold !== undefined) ? staleDaysThreshold : defaultThreshold;
    const timestamps = this.getPageTimestamps();
    const now = Date.now();

    const auditResults = TRACKED_PAGES.map(page => {
      const tableData = this.get(page.table) || [];
      const recordCount = Array.isArray(tableData) ? tableData.length : 0;
      const tsEntry = timestamps[page.table];

      let lastUpdated = tsEntry?.lastUpdated || null;
      // If table has records but no explicit timestamp yet, check newest item date or initialize
      if (!lastUpdated && recordCount > 0) {
        for (const row of tableData) {
          const rowDate = row.updated_at || row.imported_at || row.created_at || row.date || row.purchaseDate;
          if (rowDate && (!lastUpdated || new Date(rowDate).getTime() > new Date(lastUpdated).getTime())) {
            lastUpdated = new Date(rowDate).toISOString();
          }
        }
        if (!lastUpdated) {
          lastUpdated = new Date().toISOString();
          this._updatePageTimestamp(page.table, { count: recordCount, action: 'initial_sync' });
        }
      }

      let daysAgo = null;
      let isOverdue = false;
      let status = 'NEVER_UPDATED'; // 'NEVER_UPDATED' | 'OVERDUE' | 'DUE_SOON' | 'CURRENT'
      let statusText = 'No data imported yet';

      if (!lastUpdated || recordCount === 0) {
        isOverdue = true;
        status = 'NEVER_UPDATED';
        statusText = 'Import required (No records)';
      } else {
        const updateTime = new Date(lastUpdated).getTime();
        daysAgo = Math.max(0, Math.floor((now - updateTime) / (1000 * 60 * 60 * 24)));
        if (daysAgo === 0) {
          status = 'CURRENT';
          statusText = 'Updated today';
          isOverdue = false;
        } else if (daysAgo <= 20) {
          status = 'CURRENT';
          statusText = `Updated ${daysAgo}d ago`;
          isOverdue = false;
        } else if (daysAgo < effectiveThreshold) {
          status = 'DUE_SOON';
          statusText = `Due in ${effectiveThreshold - daysAgo}d (${daysAgo}d ago)`;
          isOverdue = false;
        } else {
          status = 'OVERDUE';
          statusText = `Overdue: Updated ${daysAgo}d ago`;
          isOverdue = true;
        }
      }

      return {
        ...page,
        recordCount,
        lastUpdated,
        daysAgo,
        isOverdue,
        status,
        statusText,
        lastAction: tsEntry?.action || 'none'
      };
    });

    const needingUpdate = auditResults.filter(r => r.isOverdue);
    const upToDate = auditResults.filter(r => !r.isOverdue);

    return {
      needingUpdate,
      upToDate,
      allPages: auditResults,
      totalOverdue: needingUpdate.length,
      isFullyUpToDate: needingUpdate.length === 0
    };
  }

  // ─── Initial Load (Electron & Web Persistence Sync) ──────────────────────────
  
  async loadAll(username = null) {
    if (username) {
      this.setCurrentUser(username);
    }
    
    // Clear in-memory cache to guarantee zero cross-account data leakage
    this._cache = {};

    const tables = [
      "owners", "savings", "fd", "stocks", "mf", "retirals", "bonds",
      "commodities", "pms", "property", "loans", "insurance", "snapshots", "auth"
    ];

    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);

    if (api && api.getAll) {
      for (const table of tables) {
        try {
          let dbRows = await api.getAll(table);
          if (Array.isArray(dbRows) && dbRows.length > 0) {
            if (table === 'snapshots') {
              dbRows = dbRows.map(normalizeSnapshotRow);
            }
            this._cache[table] = dbRows;
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem(this._getStorageKey(table), JSON.stringify(dbRows));
            }
          } else {
            // Fresh account in SQLite: initialize clean empty table
            if (table === 'owners') {
              const currentU = this.getCurrentUser() || 'CFO Executive';
              const defaultOwner = [{ id: 'owner_1', name: currentU, relationship: 'Self', is_primary: 1, age: 35 }];
              this._cache['owners'] = defaultOwner;
              if (typeof localStorage !== 'undefined') {
                localStorage.setItem(this._getStorageKey('owners'), JSON.stringify(defaultOwner));
              }
              if (api.bulkInsert) {
                try { await api.bulkInsert('owners', defaultOwner); } catch {}
              }
            } else if (table === 'family_office_profile') {
              const currentU = this.getCurrentUser() || 'Family Office';
              const defaultProfile = [{
                officeName: `${currentU} Family Office`,
                entityType: 'Joint Family Office',
                baseCurrency: 'INR (₹)',
                taxJurisdiction: 'India (Resident)',
                tier: 'Private Wealth Tier'
              }];
              this._cache['family_office_profile'] = defaultProfile;
              if (typeof localStorage !== 'undefined') {
                localStorage.setItem(this._getStorageKey('family_office_profile'), JSON.stringify(defaultProfile));
              }
            } else {
              this._cache[table] = [];
              if (typeof localStorage !== 'undefined') {
                localStorage.setItem(this._getStorageKey(table), '[]');
              }
            }
          }
        } catch (err) {
          console.error(`Error loading table ${table} from Electron DB:`, err);
          this._cache[table] = [];
        }
      }
      
      // ─── Load all App Settings & Retirement Engine data from SQLite ───
      try {
        const settingsRows = await api.getAll("app_settings");
        if (Array.isArray(settingsRows) && settingsRows.length > 0) {
          for (const row of settingsRows) {
            if (row && row.key) {
              try {
                const parsedVal = typeof row.value === 'string' ? JSON.parse(row.value) : row.value;
                this._cache[row.key] = parsedVal;
                if (typeof localStorage !== 'undefined') {
                  localStorage.setItem(this._getStorageKey(row.key), JSON.stringify(parsedVal));
                }
              } catch (e) {
                this._cache[row.key] = row.value;
              }
            }
          }
        }
      } catch (err) {
        console.error("Error loading app_settings from Electron DB:", err);
      }

      if (api.getSetting) {
        const knownSettings = [
          "retirement_assumptions", "income_sources", "expense_categories",
          "life_events", "family_office_profile", "custom_asset_types",
          "custom_asset_holdings", "page_import_timestamps", "retirement_cfg",
          "retirement_simulation_results"
        ];
        for (const k of knownSettings) {
          if (this._cache[k] === undefined) {
            try {
              const val = await api.getSetting(k);
              if (val !== null && val !== undefined) {
                this._cache[k] = val;
                if (typeof localStorage !== 'undefined') {
                  localStorage.setItem(this._getStorageKey(k), JSON.stringify(val));
                }
              }
            } catch (err) {
              // ignore
            }
          }
        }
      }
    } else {
      // In web browser mode: load user's isolated local storage tables
      for (const table of tables) {
        if (typeof localStorage !== 'undefined') {
          const stored = localStorage.getItem(this._getStorageKey(table));
          if (stored !== null) {
            try {
              let parsed = JSON.parse(stored);
              if (Array.isArray(parsed) && table === 'snapshots') {
                parsed = parsed.map(normalizeSnapshotRow);
              }
              this._cache[table] = Array.isArray(parsed) ? parsed : [];
            } catch {
              this._cache[table] = [];
            }
          } else {
            if (table === 'owners') {
              const currentU = this.getCurrentUser() || 'CFO Executive';
              const defaultOwner = [{ id: 'owner_1', name: currentU, relationship: 'Self', is_primary: 1, age: 35 }];
              this._cache['owners'] = defaultOwner;
              localStorage.setItem(this._getStorageKey('owners'), JSON.stringify(defaultOwner));
            } else if (table === 'family_office_profile') {
              const currentU = this.getCurrentUser() || 'Family Office';
              const defaultProfile = [{
                officeName: `${currentU} Family Office`,
                entityType: 'Joint Family Office',
                baseCurrency: 'INR (₹)',
                taxJurisdiction: 'India (Resident)',
                tier: 'Private Wealth Tier'
              }];
              this._cache['family_office_profile'] = defaultProfile;
              localStorage.setItem(this._getStorageKey('family_office_profile'), JSON.stringify(defaultProfile));
            } else {
              this._cache[table] = [];
              localStorage.setItem(this._getStorageKey(table), '[]');
            }
          }
        } else {
          this._cache[table] = [];
        }
      }

      // Load all settings & retirement objects in web mode
      const settingKeys = [
        "retirement_assumptions", "income_sources", "expense_categories", "life_events",
        "family_office_profile", "custom_asset_types", "custom_asset_holdings", "page_import_timestamps",
        "retirement_simulation_results"
      ];
      for (const key of settingKeys) {
        if (typeof localStorage !== 'undefined') {
          const stored = localStorage.getItem(this._getStorageKey(key));
          if (stored !== null) {
            try {
              this._cache[key] = JSON.parse(stored);
            } catch (e) {
              // ignore
            }
          }
        }
      }
    }
  }

  // ─── Browser Fallback Multi-User Registry ────────────────────────────────────
  
  async registerWebUser({ username, email, password, secretQuestion = 'Favorite City', secretAnswer = 'Mumbai' }) {
    if (!username || username.trim().length < 3) {
      return { success: false, error: 'Username must be at least 3 characters.' };
    }
    if (!password || password.length < 4) {
      return { success: false, error: 'Password must be at least 4 characters.' };
    }

    const cleanUser = username.trim();
    const cleanEmail = (email || (cleanUser.includes('@') ? cleanUser : '')).trim().toLowerCase();
    const registryKey = 'mycfo_web_users_registry';
    let users = [];
    try {
      const raw = localStorage.getItem(registryKey);
      if (raw) users = JSON.parse(raw);
    } catch {}

    // Strict 1 email = 1 account check
    if (cleanEmail) {
      const emailTaken = users.find(u => 
        (u.email && u.email.toLowerCase() === cleanEmail) ||
        u.username.toLowerCase() === cleanEmail
      );
      if (emailTaken) {
        return { success: false, error: 'An account with this email address already exists. Please sign in or use another email.' };
      }
    }

    const usernameTaken = users.find(u => u.username.toLowerCase() === cleanUser.toLowerCase());
    if (usernameTaken) {
      return { success: false, error: 'Username already taken. Please choose another.' };
    }

    // Simple hash for web fallback
    let hash = 0;
    for (let i = 0; i < password.length; i++) {
      hash = ((hash << 5) - hash) + password.charCodeAt(i);
      hash |= 0;
    }
    const passwordHash = `web_${hash}_${password.length}`;

    const newUser = {
      username: cleanUser,
      email: cleanEmail || null,
      passwordHash,
      secretQuestion,
      secretAnswer: secretAnswer.toLowerCase().trim(),
      createdAt: new Date().toISOString()
    };
    users.push(newUser);
    localStorage.setItem(registryKey, JSON.stringify(users));

    // Initialize completely fresh isolated database tables for this new account
    const safeUser = cleanUser.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const tables = ["savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
    tables.forEach(t => {
      localStorage.setItem(`mycfo_u_${safeUser}_${t}`, '[]');
    });

    // Initialize sole primary family member with the new user's username
    localStorage.setItem(`mycfo_u_${safeUser}_owners`, JSON.stringify([
      { id: 'owner_1', name: cleanUser, relationship: 'Self', is_primary: 1, age: 35 }
    ]));

    // Initialize default clean family office profile
    localStorage.setItem(`mycfo_u_${safeUser}_family_office_profile`, JSON.stringify([
      {
        officeName: `${cleanUser} Family Office`,
        entityType: 'Joint Family Office',
        baseCurrency: 'INR (₹)',
        taxJurisdiction: 'India (Resident)',
        tier: 'Private Wealth Tier'
      }
    ]));

    this.clearMemoryCache();

    return { success: true, message: 'Account created successfully. Please log in.' };
  }

  async loginWebUser({ username, password }) {
    if (!username || !password) {
      return { success: false, error: 'Username or Email and password are required.' };
    }

    const cleanUser = username.trim();
    const searchVal = cleanUser.toLowerCase();
    const registryKey = 'mycfo_web_users_registry';
    let users = [];
    try {
      const raw = localStorage.getItem(registryKey);
      if (raw) users = JSON.parse(raw);
    } catch {}

    let user = users.find(u => 
      u.username.toLowerCase() === searchVal || 
      (u.email && u.email.toLowerCase() === searchVal)
    );

    if (!user) {
      return { success: false, error: 'Invalid username/email or password' };
    }

    let hash = 0;
    for (let i = 0; i < password.length; i++) {
      hash = ((hash << 5) - hash) + password.charCodeAt(i);
      hash |= 0;
    }
    const expectedHash = `web_${hash}_${password.length}`;

    if (user.passwordHash !== expectedHash) {
      return { success: false, error: 'Invalid username/email or password' };
    }

    this.setCurrentUser(user.username);
    return { success: true, username: user.username, email: user.email };
  }

  async googleAuthWebUser({ googleProfile } = {}) {
    if (!googleProfile) return { success: false, error: 'Missing profile' };
    const email = googleProfile.email ? googleProfile.email.trim().toLowerCase() : null;
    const googleId = googleProfile.id || null;
    const preferredUsername = (googleProfile.name || googleProfile.email?.split('@')[0] || 'Google User').trim();
    
    const registryKey = 'mycfo_web_users_registry';
    let users = [];
    try {
      const raw = localStorage.getItem(registryKey);
      if (raw) users = JSON.parse(raw);
    } catch {}

    // Look up strictly by googleId or email (Strict 1 email = 1 account isolation)
    let user = users.find(u => 
      (googleId && u.googleId === googleId) ||
      (email && u.email && u.email.toLowerCase() === email) ||
      (email && u.username.toLowerCase() === email)
    );

    let isNewUser = false;
    if (!user) {
      isNewUser = true;
      let finalUsername = preferredUsername;
      if (users.some(u => u.username.toLowerCase() === finalUsername.toLowerCase())) {
        finalUsername = `${preferredUsername}_${Math.floor(1000 + Math.random() * 9000)}`;
      }

      user = {
        username: finalUsername,
        email,
        googleId,
        passwordHash: 'google_oauth_session',
        secretQuestion: 'Google Connected Account',
        secretAnswer: 'google',
        createdAt: new Date().toISOString()
      };
      users.push(user);
      localStorage.setItem(registryKey, JSON.stringify(users));

      const safeUser = finalUsername.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      const tables = ["savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
      tables.forEach(t => {
        if (!localStorage.getItem(`mycfo_u_${safeUser}_${t}`)) {
          localStorage.setItem(`mycfo_u_${safeUser}_${t}`, '[]');
        }
      });
      if (!localStorage.getItem(`mycfo_u_${safeUser}_owners`)) {
        localStorage.setItem(`mycfo_u_${safeUser}_owners`, JSON.stringify([
          { id: 'owner_1', name: finalUsername, relationship: 'Self', is_primary: 1, age: 35 }
        ]));
      }
    } else {
      // If user exists by email, verify Google ID association (Strict 1-to-1 Google linking rule)
      if (googleId && user.googleId && user.googleId !== googleId) {
        return {
          success: false,
          error: 'This email is already associated with a different Google account. Please use the original linked Google account.'
        };
      }

      // Link Google info
      if (googleId && !user.googleId) user.googleId = googleId;
      if (email && !user.email) user.email = email;
      localStorage.setItem(registryKey, JSON.stringify(users));
    }

    this.setCurrentUser(user.username);
    return { success: true, username: user.username, email: user.email || email, isNewUser };
  }

  async linkGoogleAccount({ googleProfile, username = null } = {}) {
    if (!googleProfile) return { success: false, error: 'Missing profile' };
    const email = googleProfile.email ? googleProfile.email.trim().toLowerCase() : null;
    const googleId = googleProfile.id || null;
    const targetUser = (username || this.getCurrentUser() || '').trim();
    if (!targetUser) return { success: false, error: 'No active user account specified.' };

    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.linkGoogleAccount) {
      try {
        return await api.linkGoogleAccount({ googleProfile, username: targetUser });
      } catch (err) {
        console.error('Electron linkGoogleAccount error:', err);
        return { success: false, error: err.message };
      }
    }

    // Web Mode Session fallback
    const registryKey = 'mycfo_web_users_registry';
    let users = [];
    try {
      const raw = localStorage.getItem(registryKey);
      if (raw) users = JSON.parse(raw);
    } catch {}

    const user = users.find(u => u.username.toLowerCase() === targetUser.toLowerCase());
    if (!user) {
      return { success: false, error: `User "${targetUser}" not found in registry.` };
    }

    if (googleId) {
      const existing = users.find(u => u.googleId === googleId && u.username.toLowerCase() !== targetUser.toLowerCase());
      if (existing) {
        return { success: false, error: `This Google account is already linked to user "${existing.username}".` };
      }
    }

    if (email) {
      const existingEmail = users.find(u => u.email && u.email.toLowerCase() === email && u.username.toLowerCase() !== targetUser.toLowerCase());
      if (existingEmail) {
        return { success: false, error: `The email ${email} is already associated with user "${existingEmail.username}".` };
      }
    }

    if (googleId) user.googleId = googleId;
    if (email && !user.email) user.email = email;
    try {
      localStorage.setItem(registryKey, JSON.stringify(users));
    } catch {}

    return { success: true, username: user.username };
  }

  async establishRestoreSession({ username, email = null, googleId = null } = {}) {
    const targetUser = (username || this.getCurrentUser() || 'CFO Executive').trim();
    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.restoreSession) {
      try {
        const res = await api.restoreSession({ username: targetUser, email, googleId });
        if (res && res.success) {
          this.setCurrentUser(res.username || targetUser);
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('mycfo_current_user', res.username || targetUser);
          }
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem('mycfo_session', 'true');
          }
          return res;
        }
      } catch (err) {
        console.warn('Electron restoreSession error:', err);
      }
    }

    // Web Mode Session fallback
    const registryKey = 'mycfo_web_users_registry';
    let users = [];
    try {
      const raw = localStorage.getItem(registryKey);
      if (raw) users = JSON.parse(raw);
    } catch {}

    let user = users.find(u =>
      (googleId && u.googleId === googleId) ||
      (email && u.email && u.email.toLowerCase() === email.toLowerCase()) ||
      u.username.toLowerCase() === targetUser.toLowerCase()
    );

    if (!user) {
      user = {
        username: targetUser,
        email: email || null,
        googleId: googleId || null,
        passwordHash: 'restored_session',
        secretQuestion: 'Restored from Backup',
        secretAnswer: 'restored',
        createdAt: new Date().toISOString()
      };
      users.push(user);
    } else {
      if (googleId && !user.googleId) user.googleId = googleId;
      if (email && !user.email) user.email = email;
    }

    try {
      localStorage.setItem(registryKey, JSON.stringify(users));
      localStorage.setItem('mycfo_current_user', user.username);
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('mycfo_session', 'true');
      }
    } catch {}

    this.setCurrentUser(user.username);
    return { success: true, username: user.username };
  }

  async deleteAccount(customUser = null, options = {}) {
    const targetUser = (customUser || this.getCurrentUser() || '').trim();
    if (!targetUser) {
      return { success: false, error: 'No active user account specified.' };
    }

    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.deleteAccount) {
      try {
        const res = await api.deleteAccount({ username: targetUser, password: options?.password });
        if (res && res.success) {
          this._purgeLocalUserData(targetUser);
          return res;
        }
        return res || { success: false, error: 'Failed to delete account in Electron backend.' };
      } catch (err) {
        console.error('Electron deleteAccount error:', err);
        return { success: false, error: err.message };
      }
    }

    // Web Fallback Deletion
    const registryKey = 'mycfo_web_users_registry';
    let users = [];
    try {
      const raw = localStorage.getItem(registryKey);
      if (raw) users = JSON.parse(raw);
    } catch {}

    const targetLower = targetUser.toLowerCase();
    const userIndex = users.findIndex(u => 
      u.username.toLowerCase() === targetLower || 
      (u.email && u.email.toLowerCase() === targetLower)
    );

    if (userIndex !== -1) {
      const user = users[userIndex];
      // If password provided and user has passwordHash, check password
      if (options?.password && user.passwordHash && !user.passwordHash.startsWith('google_oauth')) {
        let hash = 0;
        const pass = options.password;
        for (let i = 0; i < pass.length; i++) {
          hash = ((hash << 5) - hash) + pass.charCodeAt(i);
          hash |= 0;
        }
        const expectedHash = `web_${hash}_${pass.length}`;
        if (user.passwordHash !== expectedHash) {
          return { success: false, error: 'Incorrect password. Account deletion aborted.' };
        }
      }

      // Remove from registry
      users.splice(userIndex, 1);
      localStorage.setItem(registryKey, JSON.stringify(users));
    }

    // Purge all partitioned storage keys
    this._purgeLocalUserData(targetUser);

    return { success: true, message: 'Account and all associated private vault data have been permanently deleted.' };
  }

  _purgeLocalUserData(username) {
    if (typeof localStorage === 'undefined') return;
    const safeUser = username.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const uPrefix = `mycfo_u_${safeUser}_`;
    const googleProfileKey = `mycfo_google_user_profile_${safeUser}`;
    const googleAutoSyncKey = `mycfo_google_auto_sync_${safeUser}`;
    const googleLastSyncKey = `mycfo_google_last_sync_${safeUser}`;
    const googleSyncMetaKey = `mycfo_google_sync_meta_${safeUser}`;
    const googleSysImportKey = `mycfo_google_imported_sys_${safeUser}`;
    const onboardingKey = `mycfo_u_${safeUser}_onboarding_completed`;

    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(uPrefix) || k.includes(safeUser))) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.push(
      googleProfileKey,
      googleAutoSyncKey,
      googleLastSyncKey,
      googleSyncMetaKey,
      googleSysImportKey,
      onboardingKey
    );

    keysToRemove.forEach(k => {
      try { localStorage.removeItem(k); } catch {}
    });

    if (localStorage.getItem('mycfo_current_user') === username) {
      localStorage.removeItem('mycfo_current_user');
    }
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem('mycfo_session');
      sessionStorage.removeItem('mycfo_active_section');
      sessionStorage.removeItem('mycfo_active_tab');
    }

    this.clearMemoryCache();
  }

  // ─── Auth Helpers ────────────────────────────────────────────────────────────
  
  async getAuth() {
    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.getAll) {
      try {
        const rows = await api.getAll("auth");
        if (rows && rows.length > 0) return rows[0];
      } catch (err) {
        console.error("Error getting auth from Electron:", err);
      }
    }
    const authVal = this.getObj("auth", null);
    if (Array.isArray(authVal)) {
      return authVal.length > 0 ? authVal[0] : null;
    }
    return authVal;
  }

  async setAuth(authData) {
    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.upsert) {
      try {
        await api.upsert("auth", authData);
      } catch (err) {
        console.error("Error setting auth in Electron:", err);
      }
    }
    await this.setObj("auth", authData);
  }

  // ─── Export / Import ─────────────────────────────────────────────────────────
  
  async exportAll() {
    const tables = ["owners", "savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
    const settingKeys = [
      "retirement_assumptions", "income_sources", "expense_categories",
      "life_events", "family_office_profile", "custom_asset_types",
      "custom_asset_holdings", "page_import_timestamps", "retirement_simulation_results"
    ];
    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.exportAll) {
      try {
        const exported = await api.exportAll();
        settingKeys.forEach(k => {
          if (!exported[k] && this._cache[k] !== undefined) {
            exported[k] = this._cache[k];
          }
        });
        return exported;
      } catch (err) {
        console.error("Error in Electron exportAll:", err);
      }
    }
    const result = {};
    for (const t of tables) {
      result[t] = this.get(t);
    }
    for (const k of settingKeys) {
      result[k] = this.getObj(k, null);
    }
    return result;
  }

  async importAll(data) {
    if (!data || typeof data !== 'object') return { success: false, error: 'Invalid data' };
    const tables = ["owners", "savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
    Object.entries(data).forEach(([key, value]) => {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this._getStorageKey(key), JSON.stringify(value));
      }
      this._cache[key] = value;
    });

    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.importAll) {
      try {
        const result = await api.importAll(data);
        if (result && result.success) {
          await this.loadAll();
        }
        return result;
      } catch (err) {
        console.error("Error in Electron importAll:", err);
      }
    }
    return { success: true };
  }

  async clearAll() {
    this._isClearing = true;
    try {
      const tables = ["owners", "savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
      
      tables.forEach(t => {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(this._getStorageKey(t));
        }
        this._cache[t] = [];
      });

      const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
      if (api && api.getAll && api.delete) {
        try {
          for (const t of tables) {
            const rows = await api.getAll(t);
            if (Array.isArray(rows)) {
              for (const row of rows) {
                if (row && row.id) {
                  await api.delete(t, row.id);
                }
              }
            }
          }
        } catch (err) {
          console.error("Error clearing Electron DB:", err);
        }
      }
    } finally {
      this._isClearing = false;
    }
  }

  // ─── Utilities ───────────────────────────────────────────────────────────────
  
  async getDbPath() {
    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.getDbPath) {
      try {
        return await api.getDbPath();
      } catch (err) {
        console.error("Error getting db path:", err);
      }
    }
    return "Browser LocalStorage (Per-User Partitioned)";
  }

  async getStorageInfo() {
    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.storage && api.storage.getStorageInfo) {
      try {
        return await api.storage.getStorageInfo();
      } catch (err) {
        console.error("Error getting storage info:", err);
      }
    }
    return {
      currentPath: "Browser LocalStorage",
      driveLetter: "Web",
      isNonCDrive: true,
      isPortable: false,
      availableDrives: []
    };
  }

  async selectStorageFolder() {
    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.storage && api.storage.selectFolder) {
      try {
        return await api.storage.selectFolder();
      } catch (err) {
        console.error("Error selecting storage folder:", err);
      }
    }
    return { canceled: true };
  }

  async relocateDatabase(targetDir) {
    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.storage && api.storage.relocateDatabase) {
      try {
        return await api.storage.relocateDatabase(targetDir);
      } catch (err) {
        console.error("Error relocating database:", err);
        return { success: false, error: err.message };
      }
    }
    return { success: false, error: "Database relocation is only available in the desktop application." };
  }

  async openStorageFolder() {
    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.storage && api.storage.openStorageFolder) {
      try {
        return await api.storage.openStorageFolder();
      } catch (err) {
        console.error("Error opening storage folder:", err);
      }
    }
  }
}

// Singleton instance
export const DB = new Database();
export const isElectronApp = isElectron;
