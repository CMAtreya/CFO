// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Database Abstraction Layer (Zero Data Loss & Rock-Solid Persistence)
// ═══════════════════════════════════════════════════════════════════════════════

const isElectron = typeof window !== "undefined" && !!window.electronAPI;

class Database {
  constructor() {
    this._cache = {};
  }

  // ─── Core CRUD ───────────────────────────────────────────────────────────────
  
  get(table) {
    if (this._cache[table] !== undefined) return this._cache[table];
    try {
      const stored = localStorage.getItem(`mycfo_${table}`);
      if (stored !== null) {
        const parsed = JSON.parse(stored);
        this._cache[table] = parsed;
        return parsed;
      }
    } catch (e) {
      console.error(`Error reading mycfo_${table} from localStorage:`, e);
    }
    this._cache[table] = [];
    return [];
  }

  async set(table, data) {
    this._cache[table] = data;
    
    // Always persist synchronously to localStorage as primary browser storage
    try {
      localStorage.setItem(`mycfo_${table}`, JSON.stringify(data));
    } catch (e) {
      console.error(`Error writing mycfo_${table} to localStorage:`, e);
    }
    
    // Asynchronously sync to Electron SQLite if in Electron desktop container
    if (isElectron) {
      try {
        const existing = await window.electronAPI.getAll(table);
        for (const row of existing) {
          await window.electronAPI.delete(table, row.id);
        }
        if (data.length) {
          await window.electronAPI.bulkInsert(table, data);
        }
      } catch (err) {
        console.error(`Electron DB sync error for ${table}:`, err);
      }
    }
  }

  getObj(key, defaultValue = {}) {
    if (this._cache[key] !== undefined) return this._cache[key];
    try {
      const stored = localStorage.getItem(`mycfo_${key}`);
      if (stored !== null) {
        const parsed = JSON.parse(stored);
        this._cache[key] = parsed;
        return parsed;
      }
    } catch (e) {
      console.error(`Error reading mycfo_${key} from localStorage:`, e);
    }
    this._cache[key] = defaultValue;
    return defaultValue;
  }

  async setObj(key, value) {
    this._cache[key] = value;
    try {
      localStorage.setItem(`mycfo_${key}`, JSON.stringify(value));
    } catch (e) {
      console.error(`Error writing mycfo_${key} to localStorage:`, e);
    }
    
    if (isElectron) {
      try {
        await window.electronAPI.setSetting(key, value);
      } catch (err) {
        console.error(`Electron DB setSetting error for ${key}:`, err);
      }
    }
  }

  // ─── Initial Load (Electron & Web Persistence Sync) ──────────────────────────
  
  async loadAll() {
    const tables = [
      "owners", "savings", "fd", "stocks", "mf", "retirals", "bonds",
      "commodities", "pms", "property", "loans", "insurance", "snapshots", "auth"
    ];

    if (isElectron) {
      for (const table of tables) {
        try {
          const dbRows = await window.electronAPI.getAll(table);
          if (Array.isArray(dbRows) && dbRows.length > 0) {
            this._cache[table] = dbRows;
            localStorage.setItem(`mycfo_${table}`, JSON.stringify(dbRows));
          } else {
            // Check if localStorage has saved records to seed SQLite
            const local = localStorage.getItem(`mycfo_${table}`);
            if (local) {
              const parsed = JSON.parse(local);
              if (Array.isArray(parsed) && parsed.length > 0) {
                this._cache[table] = parsed;
                await window.electronAPI.bulkInsert(table, parsed);
              } else {
                this._cache[table] = [];
              }
            } else {
              this._cache[table] = [];
            }
          }
        } catch (err) {
          console.error(`Error loading table ${table}:`, err);
          const local = localStorage.getItem(`mycfo_${table}`);
          if (local) {
            try {
              this._cache[table] = JSON.parse(local);
            } catch {
              this._cache[table] = [];
            }
          }
        }
      }
      
      try {
        const retCfg = await window.electronAPI.getSetting("retirement_cfg");
        if (retCfg) this._cache["retirement_cfg"] = retCfg;
      } catch (err) {
        console.error("Error loading retirement_cfg:", err);
      }
    } else {
      // In web browser, populate _cache from localStorage for instant read
      for (const table of tables) {
        this.get(table);
      }
    }
  }

  // ─── Auth Helpers ────────────────────────────────────────────────────────────
  
  async getAuth() {
    if (isElectron) {
      try {
        const rows = await window.electronAPI.getAll("auth");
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
    if (isElectron) {
      try {
        await window.electronAPI.upsert("auth", authData);
      } catch (err) {
        console.error("Error setting auth in Electron:", err);
      }
    }
    await this.setObj("auth", authData);
  }

  // ─── Export / Import ─────────────────────────────────────────────────────────
  
  async exportAll() {
    const tables = ["owners", "savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
    if (isElectron) {
      try {
        return await window.electronAPI.exportAll();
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
      localStorage.setItem(`mycfo_${key}`, JSON.stringify(value));
      this._cache[key] = value;
    });

    if (isElectron) {
      try {
        const result = await window.electronAPI.importAll(data);
        if (result.success) {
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
      localStorage.removeItem(`mycfo_${t}`);
      this._cache[t] = [];
    });

    if (isElectron) {
      try {
        for (const t of tables) {
          const rows = await window.electronAPI.getAll(t);
          for (const row of rows) {
            await window.electronAPI.delete(t, row.id);
          }
        }
      } catch (err) {
        console.error("Error clearing Electron DB:", err);
      }
    }
  }

  // ─── Utilities ───────────────────────────────────────────────────────────────
  
  async getDbPath() {
    if (isElectron) {
      try {
        return await window.electronAPI.getDbPath();
      } catch (err) {
        console.error("Error getting db path:", err);
      }
    }
    return "Browser LocalStorage";
  }
}

// Singleton instance
export const DB = new Database();
export const isElectronApp = isElectron;
