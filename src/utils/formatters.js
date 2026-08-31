// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Formatters & Utilities
// ═══════════════════════════════════════════════════════════════════════════════

export const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);

export const today = () => new Date().toISOString().split("T")[0];

export const formatINR = (amount, compact = false, forceDecimals = true) => {
  const n = Number(amount) || 0;
  const absNum = Math.abs(n);
  const prefix = n < 0 ? '−' : '';
  const decimalOpts = forceDecimals
    ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
    : { maximumFractionDigits: 2 };

  if (compact) {
    if (absNum >= 1e7) {
      const cr = absNum / 1e7;
      return `${prefix}₹${cr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr`;
    }
    if (absNum >= 1e5) {
      const l = absNum / 1e5;
      return `${prefix}₹${l.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`;
    }
    return `${prefix}₹${absNum.toLocaleString('en-IN', decimalOpts)}`;
  }
  return `${prefix}₹${absNum.toLocaleString('en-IN', decimalOpts)}`;
};

export const fmtCurr = (v, compact = false, forceDecimals = true) => {
  return formatINR(v, compact, forceDecimals);
};

export const fmtPct = (v, includeSign = false) => {
  if (v === null || v === undefined || isNaN(Number(v))) return '—';
  const n = Number(v);
  if (n === 0) return '0.00%';
  if (n < 0) {
    return `−${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
  }
  const sign = includeSign ? '+' : '';
  return `${sign}${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
};

export const formatPL = (amount, includeSymbol = true) => {
  if (amount === null || amount === undefined || isNaN(Number(amount))) return '—';
  const n = Number(amount);
  const abs = Math.abs(n);
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  const sym = includeSymbol ? '₹' : '';
  return `${sign}${sym}${abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const fmtDate = (dateStr) => {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
};

export const fmtDateTime = (dateVal) => {
  if (!dateVal) return "—";
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    const datePart = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    const hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    const displayHours = hours % 12 || 12;
    return `${datePart}, ${displayHours}:${minutes} ${ampm}`;
  } catch {
    return String(dateVal);
  }
};

export const fmtSnapshotDateTime = (snapshot) => {
  if (!snapshot) return "—";
  const timeSource = snapshot.created_at || snapshot.timestamp;
  const dateSource = snapshot.snapshotDate || snapshot.date_formatted || timeSource;

  if (timeSource) {
    const d = new Date(timeSource);
    if (!isNaN(d.getTime())) {
      const datePart = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
      const hours = d.getHours();
      const minutes = String(d.getMinutes()).padStart(2, "0");
      const ampm = hours >= 12 ? "PM" : "AM";
      const displayHours = hours % 12 || 12;
      return `${datePart} • ${displayHours}:${minutes} ${ampm}`;
    }
  }

  if (dateSource) {
    const d = new Date(dateSource);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    }
    return String(dateSource);
  }

  return snapshot.date_formatted || "Milestone Snapshot";
};

export const calcDateDiff = (dateStr) => {
  if (!dateStr) return null;
  const target = new Date(dateStr);
  const now = new Date();
  const diff = target - now;
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  return days;
};

// Calculate next premium date based on start date and frequency
export const calcNextPremiumDate = (startDate, frequency) => {
  if (!startDate || !frequency) return null;
  
  const start = new Date(startDate);
  const now = new Date();
  
  let monthsToAdd;
  switch (frequency) {
    case "Monthly": monthsToAdd = 1; break;
    case "Quarterly": monthsToAdd = 3; break;
    case "Semi-Annual": monthsToAdd = 6; break;
    case "Annual": monthsToAdd = 12; break;
    case "Single": return null; // one-time payment
    default: return null;
  }
  
  let nextDate = new Date(start);
  while (nextDate < now) {
    nextDate.setMonth(nextDate.getMonth() + monthsToAdd);
  }
  
  return nextDate.toISOString().split("T")[0];
};

// Simple password hash (for demo; use bcrypt in production)
export const hashPassword = async (password) => {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
};

export const verifyPassword = async (password, hash) => {
  const computed = await hashPassword(password);
  return computed === hash;
};

// Parse CSV line with proper quote handling
export const parseCSVLine = (line) => {
  const result = [];
  let current = "";
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

// Calculate gain percentage
export const calcGainPct = (current, cost) => {
  const c = Number(current) || 0;
  const p = Number(cost) || 0;
  if (p === 0) return 0;
  return ((c - p) / p) * 100;
};

// Days until date (for alerts)
export const daysUntil = (dateStr) => {
  if (!dateStr) return null;
  try {
    const target = new Date(dateStr);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    target.setHours(0, 0, 0, 0);
    const diff = target - now;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  } catch {
    return null;
  }
};

// Format days until for display
export const fmtDaysUntil = (days) => {
  if (days === null || days === undefined) return "";
  if (days < 0) return "Overdue";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days <= 7) return `In ${days} days`;
  if (days <= 30) return `In ${Math.ceil(days / 7)} weeks`;
  if (days <= 60) return `In ${Math.ceil(days / 30)} month`;
  return `In ${Math.ceil(days / 30)} months`;
};

// ─── Validation Utilities ──────────────────────────────────────────────────────

/**
 * Validate form fields
 * @param {Object} form - Form data
 * @param {Array} required - Array of required field names
 * @returns {Object} { valid: boolean, errors: string[] }
 */
export const validateForm = (form, required) => {
  const errors = [];
  required.forEach(field => {
    const value = form[field];
    if (value === null || value === undefined || value === '' || (typeof value === 'string' && value.trim() === '')) {
      // Convert field name to readable label
      const label = field.replace(/_/g, ' ').replace(/([A-Z])/g, ' $1').trim();
      const capitalizedLabel = label.charAt(0).toUpperCase() + label.slice(1);
      errors.push(`${capitalizedLabel} is required`);
    }
  });
  return { valid: errors.length === 0, errors };
};

/**
 * Check if unique key already exists
 * @param {Array} data - Existing data
 * @param {string|string[]} keyField - Field name(s) to check (e.g., 'accountNo' or ['symbol', 'owner_id'])
 * @param {string|string[]} keyValue - Value(s) to check
 * @param {string} currentId - ID of record being edited (to exclude from check)
 * @returns {boolean} true if duplicate exists
 */
export const isDuplicate = (data, keyField, keyValue, currentId = null) => {
  if (!keyValue) return false;
  
  if (Array.isArray(keyField) && Array.isArray(keyValue)) {
    // Composite key check
    return data.some(item => {
      const matches = keyField.every((field, index) => 
        item[field] && 
        item[field].toString().toLowerCase() === keyValue[index].toString().toLowerCase()
      );
      return matches && item.id !== currentId;
    });
  } else {
    // Single key check
    return data.some(item => 
      item[keyField] && 
      item[keyField].toString().toLowerCase() === keyValue.toString().toLowerCase() &&
      item.id !== currentId
    );
  }
};

/**
 * Validate that numeric fields are positive
 * @param {Object} form - Form data
 * @param {Array} numericFields - Array of field names that should be positive numbers
 * @returns {string[]} Array of error messages
 */
export const validatePositiveNumbers = (form, numericFields) => {
  const errors = [];
  numericFields.forEach(field => {
    const value = Number(form[field]);
    if (!isNaN(value) && value <= 0) {
      const label = field.replace(/_/g, ' ').replace(/([A-Z])/g, ' $1').trim();
      const capitalizedLabel = label.charAt(0).toUpperCase() + label.slice(1);
      errors.push(`${capitalizedLabel} Should be a positive number greater than 0`);
    }
  });
  return errors;
};
