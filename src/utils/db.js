// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Database Abstraction Layer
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
      return JSON.parse(localStorage.getItem(`mycfo_${table}`) || "[]");
    } catch {
      return [];
    }
  }

  async set(table, data) {
    this._cache[table] = data;
    
    if (isElectron) {
      // Delete all, then bulk insert
      const existing = await window.electronAPI.getAll(table);
      for (const row of existing) {
        await window.electronAPI.delete(table, row.id);
      }
      if (data.length) {
        await window.electronAPI.bulkInsert(table, data);
      }
    } else {
      localStorage.setItem(`mycfo_${table}`, JSON.stringify(data));
    }
  }

  getObj(key, defaultValue = {}) {
    if (this._cache[key] !== undefined) return this._cache[key];
    try {
      return JSON.parse(localStorage.getItem(`mycfo_${key}`) || JSON.stringify(defaultValue));
    } catch {
      return defaultValue;
    }
  }

  async setObj(key, value) {
    this._cache[key] = value;
    
    if (isElectron) {
      await window.electronAPI.setSetting(key, value);
    } else {
      localStorage.setItem(`mycfo_${key}`, JSON.stringify(value));
    }
  }

  // ─── Initial Load (Electron only) ────────────────────────────────────────────
  
  async loadAll() {
    if (!isElectron) return;
    
    const tables = [
      "owners", "savings", "fd", "stocks", "mf", "retirals", "bonds",
      "commodities", "pms", "property", "loans", "insurance", "snapshots", "auth"
    ];
    
    for (const table of tables) {
      this._cache[table] = await window.electronAPI.getAll(table);
    }
    
    // Load settings
    const retCfg = await window.electronAPI.getSetting("retirement_cfg");
    if (retCfg) this._cache["retirement_cfg"] = retCfg;
  }

  // ─── Auth Helpers ────────────────────────────────────────────────────────────
  
  async getAuth() {
    if (isElectron) {
      const rows = await window.electronAPI.getAll("auth");
      return rows.length > 0 ? rows[0] : null;
    } else {
      const authVal = this.getObj("auth", null);
      if (Array.isArray(authVal)) {
        return authVal.length > 0 ? authVal[0] : null;
      }
      return authVal;
    }
  }

  async setAuth(authData) {
    if (isElectron) {
      await window.electronAPI.upsert("auth", authData);
      this._cache.auth = [authData];
    } else {
      await this.setObj("auth", authData);
    }
  }

  // ─── Export / Import ─────────────────────────────────────────────────────────
  
  async exportAll() {
    if (isElectron) {
      return await window.electronAPI.exportAll();
    } else {
      const tables = ["owners", "savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
      const result = {};
      for (const t of tables) {
        result[t] = this.get(t);
      }
      return result;
    }
  }

  async importAll(data) {
    if (isElectron) {
      const result = await window.electronAPI.importAll(data);
      if (result.success) {
        await this.loadAll();
      }
      return result;
    } else {
      Object.entries(data).forEach(([key, value]) => {
        localStorage.setItem(`mycfo_${key}`, JSON.stringify(value));
        this._cache[key] = value;
      });
      return { success: true };
    }
  }

  async clearAll() {
    const tables = ["owners", "savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
    
    if (isElectron) {
      for (const t of tables) {
        const rows = await window.electronAPI.getAll(t);
        for (const row of rows) {
          await window.electronAPI.delete(t, row.id);
        }
        this._cache[t] = [];
      }
    } else {
      tables.forEach(t => {
        localStorage.removeItem(`mycfo_${t}`);
        this._cache[t] = [];
      });
    }
  }

  // ─── Utilities ───────────────────────────────────────────────────────────────
  
  async getDbPath() {
    if (isElectron) {
      return await window.electronAPI.getDbPath();
    }
    return "Browser LocalStorage";
  }
}

// Singleton instance
export const DB = new Database();
export const isElectronApp = isElectron;
