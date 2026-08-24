// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Database Abstraction Layer (Per-Account Isolated Databases)
// ═══════════════════════════════════════════════════════════════════════════════

const isElectron = typeof window !== "undefined" && !!(window.electronAPI || window.api);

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
        
        // Fallback to legacy unpartitioned key if user partition is not found
        const legacyKey = 'mycfo_' + table;
        const legacyStored = localStorage.getItem(legacyKey);
        if (legacyStored !== null) {
          let parsed = JSON.parse(legacyStored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            if (table === 'snapshots') {
              parsed = parsed.map(normalizeSnapshotRow);
            }
            this._cache[table] = parsed;
            localStorage.setItem(key, JSON.stringify(parsed));
            return parsed;
          }
        }
      } catch (e) {
        console.error(`Error reading ${table} from storage:`, e);
      }
    }
    this._cache[table] = [];
    return [];
  }

  async set(table, data) {
    let safeData = Array.isArray(data) ? data : [];
    if (table === 'snapshots') {
      safeData = safeData.map(normalizeSnapshotRow);
    }
    this._cache[table] = safeData;
    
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
            // Check if user already has data in localStorage or legacy unpartitioned storage
            let existingLocal = null;
            if (typeof localStorage !== 'undefined') {
              const stored = localStorage.getItem(this._getStorageKey(table));
              if (stored) {
                try {
                  const parsed = JSON.parse(stored);
                  if (Array.isArray(parsed) && parsed.length > 0) {
                    existingLocal = table === 'snapshots' ? parsed.map(normalizeSnapshotRow) : parsed;
                  }
                } catch {}
              }
              if (!existingLocal) {
                const legacyStored = localStorage.getItem('mycfo_' + table);
                if (legacyStored) {
                  try {
                    const parsed = JSON.parse(legacyStored);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                      existingLocal = table === 'snapshots' ? parsed.map(normalizeSnapshotRow) : parsed;
                      localStorage.setItem(this._getStorageKey(table), JSON.stringify(existingLocal));
                    }
                  } catch {}
                }
              }
            }

            if (existingLocal && existingLocal.length > 0) {
              // Preserve existing user data and sync to SQLite!
              this._cache[table] = existingLocal;
              if (api.bulkInsert) {
                try {
                  const sqliteData = table === 'snapshots'
                    ? existingLocal.map(s => ({
                        ...s,
                        totals_json: typeof s.totals === 'object' ? JSON.stringify(s.totals) : (s.totals_json || null),
                        by_owner_json: typeof s.byOwner === 'object' ? JSON.stringify(s.byOwner) : (s.by_owner_json || null),
                        data_json: typeof s.data === 'object' ? JSON.stringify(s.data) : (s.data_json || null)
                      }))
                    : existingLocal;
                  await api.bulkInsert(table, sqliteData);
                } catch (syncErr) { console.warn(`Could not sync ${table} to SQLite:`, syncErr); }
              }
            } else {
              // Fresh account in SQLite: initialize empty table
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
              } else {
                this._cache[table] = [];
                if (typeof localStorage !== 'undefined') {
                  localStorage.setItem(this._getStorageKey(table), '[]');
                }
              }
            }
          }
        } catch (err) {
          console.error(`Error loading table ${table} from Electron DB:`, err);
          // Fallback to localStorage instead of resetting to empty!
          let fallback = [];
          if (typeof localStorage !== 'undefined') {
            try {
              const stored = localStorage.getItem(this._getStorageKey(table));
              if (stored) fallback = JSON.parse(stored);
            } catch {}
          }
          const safeFallback = Array.isArray(fallback) ? fallback : [];
          this._cache[table] = table === 'snapshots' ? safeFallback.map(normalizeSnapshotRow) : safeFallback;
        }
      }
      
      if (api.getSetting) {
        try {
          const retCfg = await api.getSetting("retirement_cfg");
          if (retCfg) this._cache["retirement_cfg"] = retCfg;
        } catch (err) {
          console.error("Error loading retirement_cfg:", err);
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
              this._cache[table] = parsed;
            } catch {
              this._cache[table] = [];
            }
          } else {
            // Check if legacy unpartitioned key exists from previous app version
            const legacyKey = 'mycfo_' + table;
            const legacyStored = localStorage.getItem(legacyKey);
            let migrated = false;

            if (legacyStored !== null) {
              try {
                let parsedLegacy = JSON.parse(legacyStored);
                if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
                  if (table === 'snapshots') {
                    parsedLegacy = parsedLegacy.map(normalizeSnapshotRow);
                  }
                  this._cache[table] = parsedLegacy;
                  localStorage.setItem(this._getStorageKey(table), JSON.stringify(parsedLegacy));
                  migrated = true;
                }
              } catch (e) {
                console.warn('Error reading legacy storage for', table, e);
              }
            }

            if (!migrated) {
              if (table === 'owners') {
                const currentU = this.getCurrentUser() || 'CFO Executive';
                const defaultOwner = [{ id: 'owner_1', name: currentU, relationship: 'Self', is_primary: 1, age: 35 }];
                this._cache['owners'] = defaultOwner;
                localStorage.setItem(this._getStorageKey('owners'), JSON.stringify(defaultOwner));
              } else {
                this._cache[table] = [];
                localStorage.setItem(this._getStorageKey(table), '[]');
              }
            }
          }
        } else {
          this._cache[table] = [];
        }
      }
    }
  }

  // ─── Browser Fallback Multi-User Registry ────────────────────────────────────
  
  async registerWebUser({ username, password, secretQuestion = 'Favorite City', secretAnswer = 'Mumbai' }) {
    if (!username || username.trim().length < 3) {
      return { success: false, error: 'Username must be at least 3 characters.' };
    }
    if (!password || password.length < 4) {
      return { success: false, error: 'Password must be at least 4 characters.' };
    }

    const cleanUser = username.trim();
    const registryKey = 'mycfo_web_users_registry';
    let users = [];
    try {
      const raw = localStorage.getItem(registryKey);
      if (raw) users = JSON.parse(raw);
    } catch {}

    const existing = users.find(u => u.username.toLowerCase() === cleanUser.toLowerCase());
    if (existing) {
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
      passwordHash,
      secretQuestion,
      secretAnswer: secretAnswer.toLowerCase().trim(),
      createdAt: new Date().toISOString()
    };
    users.push(newUser);
    localStorage.setItem(registryKey, JSON.stringify(users));

    // Initialize tables for this account (migrating legacy unpartitioned data if available)
    const safeUser = cleanUser.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const tables = ["savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
    tables.forEach(t => {
      const legacy = localStorage.getItem(`mycfo_${t}`);
      if (legacy && legacy !== '[]') {
        localStorage.setItem(`mycfo_u_${safeUser}_${t}`, legacy);
      } else if (!localStorage.getItem(`mycfo_u_${safeUser}_${t}`)) {
        localStorage.setItem(`mycfo_u_${safeUser}_${t}`, '[]');
      }
    });

    const legacyOwners = localStorage.getItem('mycfo_owners');
    if (legacyOwners && legacyOwners !== '[]') {
      localStorage.setItem(`mycfo_u_${safeUser}_owners`, legacyOwners);
    } else if (!localStorage.getItem(`mycfo_u_${safeUser}_owners`)) {
      localStorage.setItem(`mycfo_u_${safeUser}_owners`, JSON.stringify([
        { id: 'owner_1', name: cleanUser, relationship: 'Self', is_primary: 1, age: 35 }
      ]));
    }

    return { success: true, message: 'Account created successfully. Please log in.' };
  }

  async loginWebUser({ username, password }) {
    if (!username || !password) {
      return { success: false, error: 'Username and password are required.' };
    }

    const cleanUser = username.trim();
    const registryKey = 'mycfo_web_users_registry';
    let users = [];
    try {
      const raw = localStorage.getItem(registryKey);
      if (raw) users = JSON.parse(raw);
    } catch {}

    let user = users.find(u => u.username.toLowerCase() === cleanUser.toLowerCase());
    
    // Auto-create initial demo account if empty
    if (!user && users.length === 0) {
      let hash = 0;
      for (let i = 0; i < password.length; i++) {
        hash = ((hash << 5) - hash) + password.charCodeAt(i);
        hash |= 0;
      }
      user = {
        username: cleanUser,
        passwordHash: `web_${hash}_${password.length}`,
        secretQuestion: 'Default',
        secretAnswer: 'default',
        createdAt: new Date().toISOString()
      };
      users.push(user);
      localStorage.setItem(registryKey, JSON.stringify(users));
      
      const safeUser = cleanUser.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      const tables = ["savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
      tables.forEach(t => {
        if (!localStorage.getItem(`mycfo_u_${safeUser}_${t}`)) {
          const legacy = localStorage.getItem(`mycfo_${t}`);
          if (legacy && legacy !== '[]') {
            localStorage.setItem(`mycfo_u_${safeUser}_${t}`, legacy);
          } else {
            localStorage.setItem(`mycfo_u_${safeUser}_${t}`, '[]');
          }
        }
      });
      if (!localStorage.getItem(`mycfo_u_${safeUser}_owners`)) {
        const legacyOwners = localStorage.getItem('mycfo_owners');
        if (legacyOwners && legacyOwners !== '[]') {
          localStorage.setItem(`mycfo_u_${safeUser}_owners`, legacyOwners);
        } else {
          localStorage.setItem(`mycfo_u_${safeUser}_owners`, JSON.stringify([
            { id: 'owner_1', name: cleanUser, relationship: 'Self', is_primary: 1, age: 35 }
          ]));
        }
      }
    }

    if (!user) {
      return { success: false, error: 'Invalid username or password' };
    }

    let hash = 0;
    for (let i = 0; i < password.length; i++) {
      hash = ((hash << 5) - hash) + password.charCodeAt(i);
      hash |= 0;
    }
    const expectedHash = `web_${hash}_${password.length}`;

    if (user.passwordHash !== expectedHash) {
      return { success: false, error: 'Invalid username or password' };
    }

    this.setCurrentUser(user.username);
    return { success: true, username: user.username };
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
    const api = (typeof window !== "undefined") && (window.electronAPI || window.api);
    if (api && api.exportAll) {
      try {
        return await api.exportAll();
      } catch (err) {
        console.error("Error in Electron exportAll:", err);
      }
    }
    const result = {};
    for (const t of tables) {
      result[t] = this.get(t);
    }
    return result;
  }

  async importAll(data) {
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
}

// Singleton instance
export const DB = new Database();
export const isElectronApp = isElectron;
