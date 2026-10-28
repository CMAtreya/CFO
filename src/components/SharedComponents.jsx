// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Shared Components (FINAL - Auto Owner Field in Templates)
// All reusable UI components (Modal, Toast, Table, Forms, Charts, etc.)
// ═══════════════════════════════════════════════════════════════════════════════

import { createContext, useContext, useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { theme, icons } from '../utils/constants';
import { fmtCurr, fmtPct, genId, parseCSVLine } from '../utils/formatters';
import { formatCurrencyLocalized } from '../utils/localeConfig';
import { parseCAMSTextDirect, categorizeScheme, convertCasDateToISO, generateCandidatePasswords } from '../utils/casparser';

import { sanitizeNumericInput, formatIndianNumber } from '../utils/numberFormat';
export { useModalScrollLock } from '../hooks/useModalScrollLock';

// ─── Icon ──────────────────────────────────────────────────────────────────────
export const Icon = ({ name, size = 16 }) => (
  <span style={{ fontSize: size, lineHeight: 1 }}>{icons[name] || "·"}</span>
);

export const SectionNavigationContext = createContext({ goBack: null });

export const useSectionNavigation = () => useContext(SectionNavigationContext);

export const EdgeBackButton = () => {
  return null;
};

// ─── Toast ─────────────────────────────────────────────────────────────────────
export const Toast = ({ msg, type, onDone }) => {
  useEffect(() => {
    const t = setTimeout(onDone, 3000);
    return () => clearTimeout(t);
  }, [onDone]);
  
  return <div className={`toast toast-${type}`}>{msg}</div>;
};

// ─── Modal ─────────────────────────────────────────────────────────────────────
export const Modal = ({ title, onClose, children, wide }) => {
  const modalContent = (
    <div 
      className="modal-overlay" 
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(0, 31, 21, 0.72)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        overflowY: 'auto',
        overscrollBehavior: 'contain'
      }}
    >
      <div 
        className="modal" 
        style={{ 
          maxWidth: wide ? 760 : 580,
          width: '100%',
          backgroundColor: '#ffffff',
          borderRadius: 24,
          border: '1px solid rgba(190, 201, 194, 0.45)',
          boxShadow: '0 25px 50px -12px rgba(0, 31, 21, 0.35)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: 'min(92vh, calc(100dvh - 32px))',
          boxSizing: 'border-box',
          margin: 'auto'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(190, 201, 194, 0.3)', background: 'linear-gradient(to right, #f8faf6, #ffffff)', display: "flex", justifyContent: "space-between", alignItems: "center" }} className="shrink-0">
          <h2 className="text-lg sm:text-xl font-bold text-[#002d1f] m-0 tracking-tight">{title}</h2>
          <button 
            type="button"
            className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0" 
            onClick={onClose}
            aria-label="Close"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>
        <div style={{ padding: '24px', overflowY: 'auto', flex: 1 }} className="custom-scrollbar overscroll-contain">
          {children}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(modalContent, document.body)
    : modalContent;
};

// ─── Confirm Dialog ────────────────────────────────────────────────────────────
export const ConfirmDialog = ({ isOpen, title = "Confirm Delete", msg, onConfirm, onCancel }) => {
  if (isOpen === false) return null;

  const modalContent = (
    <div 
      className="modal-overlay" 
      style={{ 
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(0, 31, 21, 0.72)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        overflowY: 'auto',
        overscrollBehavior: 'contain'
      }}
      onClick={(e) => e.target === e.currentTarget && onCancel && onCancel()}
    >
      <div 
        className="modal" 
        style={{ 
          maxWidth: 420, 
          width: '100%',
          backgroundColor: '#ffffff',
          borderRadius: 24,
          border: '1px solid rgba(190, 201, 194, 0.45)',
          boxShadow: '0 25px 50px -12px rgba(0, 31, 21, 0.35)',
          padding: '28px 24px',
          textAlign: "center",
          margin: 'auto',
          boxSizing: 'border-box'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100 shadow-xs">
          <span className="material-symbols-outlined text-3xl">delete_forever</span>
        </div>
        <h3 className="text-xl font-bold text-[#002d1f] mb-2">{title}</h3>
        <p className="text-sm text-gray-600 mb-6 leading-relaxed">{msg}</p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
          <button 
            type="button" 
            className="px-5 py-2.5 rounded-xl font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 border-none cursor-pointer transition-colors" 
            onClick={onCancel}
          >
            Cancel
          </button>
          <button 
            type="button" 
            className="px-5 py-2.5 rounded-xl font-semibold text-white bg-rose-600 hover:bg-rose-700 border-none cursor-pointer transition-colors shadow-sm" 
            onClick={onConfirm}
          >
            Confirm Delete
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(modalContent, document.body)
    : modalContent;
};

// ─── Form Field ────────────────────────────────────────────────────────────────
export const Field = ({ label, children, col }) => (
  <div style={col ? { gridColumn: col } : {}}>
    <label className="form-label">{label}</label>
    {children}
  </div>
);

// ─── Indian Number Input ──────────────────────────────────────────────────────
export const IndianNumberInput = ({ value, onChange, placeholder, className, style, disabled, ...props }) => {
  const ref = useRef(null);
  const [display, setDisplay] = useState(formatIndianNumber(value));

  // Keep display in sync with external value
  useEffect(() => {
    const f = formatIndianNumber(value);
    if (f !== display) setDisplay(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const countNonCommas = (s, pos) => {
    let c = 0;
    for (let i = 0; i < pos && i < s.length; i++) if (s[i] !== ',') c++;
    return c;
  };

  const findPosInFormatted = (formatted, nonCommaCountTarget) => {
    let c = 0;
    for (let i = 0; i < formatted.length; i++) {
      if (formatted[i] !== ',') c++;
      if (c === nonCommaCountTarget) return i + 1; // caret after this char
    }
    return formatted.length;
  };

  const handleChange = (e) => {
    const el = e.target;
    const rawWithCommas = el.value;
    const selStart = el.selectionStart || 0;

    // Count non-comma chars before caret in the current value
    const nonCommaBefore = countNonCommas(rawWithCommas, selStart);

    // Sanitize and format
    const sanitized = sanitizeNumericInput(rawWithCommas);
    const formatted = formatIndianNumber(sanitized);

    // Update display and notify parent with sanitized (no commas)
    setDisplay(formatted);
    if (onChange) onChange(sanitized);

    // Compute new caret position in formatted value
    setTimeout(() => {
      try {
        const pos = findPosInFormatted(formatted, nonCommaBefore);
        if (ref.current && ref.current.setSelectionRange) {
          ref.current.setSelectionRange(pos, pos);
        }
      } catch {}
    }, 0);
  };

  return (
    <input
      ref={ref}
      type="text"
      inputMode="decimal"
      value={display}
      onChange={handleChange}
      placeholder={placeholder}
      className={className}
      style={style}
      disabled={disabled}
      {...props}
    />
  );
};

// ─── No Numbers Text Input ───────────────────────────────────────────────────
export const NoNumbersInput = ({ value, onChange, placeholder, style, disabled }) => {
  const handleChange = (e) => {
    const v = String(e.target.value || '');
    const sanitized = v.replace(/\d+/g, '');
    if (onChange) onChange(sanitized);
  };

  return (
    <input
      type="text"
      value={value || ''}
      onChange={handleChange}
      placeholder={placeholder}
      style={style}
      disabled={disabled}
    />
  );
};

// ─── Data Table ────────────────────────────────────────────────────────────────
export const DataTable = ({ cols, rows, onEdit, onDelete }) => {
  if (!rows.length) {
    return (
      <div className="empty-state">
        <div className="empty-icon">📂</div>
        <div className="empty-text">No records yet</div>
        <div className="empty-sub">Click "Add New" to get started</div>
      </div>
    );
  }

  return (
    <div style={{ overflowX: "auto", borderRadius: 12, border: `1px solid ${theme.border}` }}>
      <table>
        <thead>
          <tr>
            {cols.map(c => <th key={c.key}>{c.label}</th>)}
            <th style={{ width: 80 }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.id}>
              {cols.map(c => (
                <td key={c.key}>
                  {c.render ? c.render(row[c.key], row) : (row[c.key] ?? "—")}
                </td>
              ))}
              <td>
                <div style={{ display: "flex", gap: 6 }}>
                  <button className="btn btn-ghost btn-icon btn-sm" onClick={() => onEdit(row)} title="Edit">
                    <Icon name="edit" size={13} />
                  </button>
                  <button className="btn btn-ghost btn-icon btn-sm" style={{ color: theme.accentRed }} onClick={() => onDelete(row.id)} title="Delete">
                    <Icon name="del" size={13} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

// ─── Section Wrapper ───────────────────────────────────────────────────────────
export const SectionWrap = ({ title, icon, children, onAdd, total, totalLabel, importCfg, onExport }) => {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="section-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: 'wrap' }}>
          <Icon name={icon} size={20} />
          <h1 className="page-title">{title}</h1>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          {onExport && (
            <button className="btn btn-secondary" onClick={onExport} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Icon name="download" /> Export
            </button>
          )}
          {importCfg && <ExcelImportBtn {...importCfg} />}
          <button className="btn btn-primary" onClick={onAdd}>
            <Icon name="add" /> Add New
          </button>
        </div>
      </div>
      {total !== undefined && (
        <div className="stat-card" style={{ display: "inline-flex", gap: 20, alignSelf: "flex-start", borderLeft: `3px solid ${theme.accent}` }}>
          <div>
            <div className="stat-label">{totalLabel || "Total Value"}</div>
            <div className="page-stat" style={{ color: theme.accent }}>{fmtCurr(total)}</div>
          </div>
        </div>
      )}
      {children}
    </div>
  );
};

// ─── Excel Import with Smart Duplicate Detection & Owner Mapping ───────────────
export const ExcelImportBtn = ({ onImport, fields, sectionName, owners, existingData, uniqueKey }) => {
  const fileRef = useRef();
  const [preview, setPreview] = useState(null);

  const downloadTemplate = () => {
    // Auto-add Owner field to template if owners exist
    const allFields = owners && owners.length > 0 
      ? [...fields, { key: "owner", label: "Owner", example: owners[0]?.name || "Owner Name" }]
      : fields;
    
    const header = allFields.map(f => f.label).join(",");
    const example = allFields.map(f => f.example || "").join(",");
    const blob = new Blob([header + "\n" + example], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MyCFO_${sectionName}_template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target.result;
      const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
      const headers = parseCSVLine(lines[0]);
      const dataRows = lines.slice(1).filter(l => l.trim()).map(l => parseCSVLine(l));

      // Auto-map columns
      const mapping = {};
      fields.forEach(f => {
        const fKey = f.key.toLowerCase();
        const fLabel = f.label.toLowerCase();
        const idx = headers.findIndex(h => {
          const hh = h.toLowerCase().replace(/[\s_\-]/g, "");
          return hh === fKey.replace(/[\s_\-]/g, "") || hh === fLabel.replace(/[\s_\-]/g, "");
        });
        if (idx >= 0) mapping[f.key] = idx;
      });

      // Check for Owner column
      const ownerIdx = headers.findIndex(h => 
        h.toLowerCase().replace(/[\s_\-]/g, "") === "owner"
      );

      setPreview({ headers, dataRows, mapping, ownerIdx });
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const confirmImport = () => {
    const { dataRows, mapping, ownerIdx } = preview;
    const imported = [];
    const updated = [];

    dataRows.forEach(row => {
      const obj = {};
      
      // Map all fields
      fields.forEach(f => {
        const idx = mapping[f.key];
        obj[f.key] = idx !== undefined ? (row[idx] || "") : "";
      });

      // Handle owner mapping
      if (ownerIdx >= 0 && owners && owners.length > 0) {
        const ownerName = row[ownerIdx]?.trim();
        if (ownerName) {
          // Try to find matching owner (case-insensitive, partial match)
          const matchedOwner = owners.find(o => 
            o.name.toLowerCase().includes(ownerName.toLowerCase()) ||
            ownerName.toLowerCase().includes(o.name.toLowerCase())
          );
          if (matchedOwner) {
            obj.owner_id = matchedOwner.id;
          } else {
            obj.owner_id = ""; // Owner not found, leave blank
          }
        } else {
          obj.owner_id = ""; // No owner specified
        }
      } else {
        obj.owner_id = ""; // No owner column or no owners in system
      }

      // Smart duplicate detection using uniqueKey
      if (uniqueKey && existingData && obj[uniqueKey]) {
        const existingRecord = existingData.find(existing => 
          existing[uniqueKey] && 
          existing[uniqueKey].toString().toLowerCase() === obj[uniqueKey].toString().toLowerCase()
        );

        if (existingRecord) {
          // Update existing record
          obj.id = existingRecord.id;
          updated.push(obj);
        } else {
          // New record
          obj.id = genId();
          imported.push(obj);
        }
      } else {
        // No unique key or no existing data - treat as new
        obj.id = genId();
        imported.push(obj);
      }
    });

    // Merge with existing data
    let finalData = [...(existingData || [])];
    
    // Update existing records
    updated.forEach(updatedRecord => {
      const idx = finalData.findIndex(r => r.id === updatedRecord.id);
      if (idx >= 0) {
        finalData[idx] = updatedRecord;
      }
    });

    // Add new records
    finalData = [...finalData, ...imported];

    onImport(finalData, { imported: imported.length, updated: updated.length });
    setPreview(null);
  };

  return (
    <>
      <input ref={fileRef} type="file" accept=".csv,.txt" style={{ display: "none" }} onChange={handleFile} />
      <div style={{ display: "flex", gap: 6 }}>
        <button className="btn btn-secondary" onClick={() => fileRef.current.click()}>
          <Icon name="upload" /> Import CSV
        </button>
        <button className="btn btn-ghost btn-sm" onClick={downloadTemplate} style={{ fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: theme.textMuted }}>
          📥 Template
        </button>
      </div>

      {preview && (typeof document !== 'undefined' && document.body ? createPortal(
        <div 
          className="modal-overlay" 
          onClick={e => e.target === e.currentTarget && setPreview(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(0, 31, 21, 0.72)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            overflowY: 'auto',
            overscrollBehavior: 'contain'
          }}
        >
          <div 
            className="modal" 
            style={{ 
              maxWidth: 780,
              width: '100%',
              backgroundColor: '#ffffff',
              borderRadius: 24,
              border: '1px solid rgba(190, 201, 194, 0.45)',
              boxShadow: '0 25px 50px -12px rgba(0, 31, 21, 0.35)',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              maxHeight: '92vh'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(190, 201, 194, 0.3)', background: 'linear-gradient(to right, #f8faf6, #ffffff)', display: "flex", justifyContent: "space-between", alignItems: "center" }} className="shrink-0">
              <h2 className="text-lg sm:text-xl font-bold text-[#002d1f] m-0 tracking-tight">📊 Import Preview</h2>
              <button 
                type="button" 
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0" 
                onClick={() => setPreview(null)}
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            <div style={{ padding: '24px', overflowY: 'auto', flex: 1 }} className="custom-scrollbar overscroll-contain">
              {/* Smart Import Info */}
              {uniqueKey && (
                <div style={{ marginBottom: 16, padding: 12, background: theme.accentGreen + "22", border: `1px solid ${theme.accentGreen}44`, borderRadius: 12, fontSize: 13 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 4, color: theme.accentGreen, textTransform: 'uppercase', letterSpacing: '0.12em' }}>🔍 Smart Import Enabled</div>
                  <div style={{ color: theme.text, fontSize: 12, lineHeight: 1.7 }}>
                    Records with matching <strong>{uniqueKey}</strong> will be <strong>updated</strong> instead of duplicated.
                    {preview.ownerIdx >= 0 && <div style={{ marginTop: 4 }}>Owner names will be auto-matched with existing family members.</div>}
                  </div>
                </div>
              )}

              {/* Column Mapping */}
              <div style={{ marginBottom: 16 }}>
                <div className="page-section-title" style={{ marginBottom: 10, color: theme.textMuted }}>Column Mapping</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, maxHeight: 300, overflowY: "auto", padding: 4 }}>
                  {fields.map(f => (
                    <div key={f.key} style={{ display: "flex", alignItems: "center", gap: 8, background: theme.surfaceAlt, borderRadius: 8, padding: "7px 12px", border: `1px solid ${preview.mapping[f.key] !== undefined ? theme.accentGreen + "55" : theme.border}` }}>
                      <span style={{ fontSize: 11, color: theme.textMuted, flex: 1, letterSpacing: '0.02em' }}>{f.label}</span>
                      <select
                        value={preview.mapping[f.key] !== undefined ? preview.mapping[f.key] : ""}
                        onChange={e => setPreview(p => ({ ...p, mapping: { ...p.mapping, [f.key]: e.target.value === "" ? undefined : Number(e.target.value) } }))}
                        style={{ width: 140, fontSize: 12, padding: "4px 8px" }}
                      >
                        <option value="">— skip —</option>
                        {preview.headers.map((h, i) => <option key={i} value={i}>{h || `Col ${i + 1}`}</option>)}
                      </select>
                    </div>
                  ))}
                  
                  {/* Owner Column Indicator */}
                  {preview.ownerIdx >= 0 && (
                    <div style={{ gridColumn: "1 / -1", padding: 8, background: theme.accent + "15", borderRadius: 8, fontSize: 10, color: theme.accent, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>
                      ✓ Owner column detected: <strong>{preview.headers[preview.ownerIdx]}</strong>
                    </div>
                  )}
                </div>
              </div>

              {/* Preview */}
              <div style={{ marginBottom: 20 }}>
                <div className="page-section-title" style={{ marginBottom: 8, color: theme.textMuted }}>Preview (first 3 rows)</div>
                <div style={{ overflowX: "auto", borderRadius: 8, border: `1px solid ${theme.border}` }}>
                  <table>
                    <thead>
                      <tr>
                        {fields.filter(f => preview.mapping[f.key] !== undefined).map(f => <th key={f.key}>{f.label}</th>)}
                        {preview.ownerIdx >= 0 && <th>Owner</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.dataRows.slice(0, 3).map((row, ri) => (
                        <tr key={ri}>
                          {fields.filter(f => preview.mapping[f.key] !== undefined).map(f => (
                            <td key={f.key} style={{ fontSize: 12 }}>{row[preview.mapping[f.key]] || <span style={{ color: theme.textDim }}>—</span>}</td>
                          ))}
                          {preview.ownerIdx >= 0 && (
                            <td style={{ fontSize: 12 }}>
                              {row[preview.ownerIdx] || <span style={{ color: theme.textDim }}>—</span>}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setPreview(null)}>Cancel</button>
                <button type="button" className="btn btn-primary" onClick={confirmImport}>
                  <Icon name="upload" /> Import {preview.dataRows.length} Records
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      ) : null)}
    </>
  );
};

// ─── Owner Select ──────────────────────────────────────────────────────────────
export const OwnerSelect = ({ value, onChange, owners, className, style }) => (
  <select value={value} onChange={e => onChange(e.target.value)} className={className} style={style}>
    <option value="">Select owner…</option>
    {owners.map(o => (
      <option key={o.id} value={o.id}>{o.name} ({o.relationship})</option>
    ))}
  </select>
);

export const ownerName = (a, b) => {
  let id = a;
  let ownersList = b;
  if (Array.isArray(a)) {
    ownersList = a;
    id = b;
  }
  if (!ownersList || !Array.isArray(ownersList)) {
    ownersList = (typeof DB !== 'undefined' && DB.get) ? (DB.get('owners') || []) : [];
  }
  if (!id || id === 'all' || id === 'ALL') return "All Family Members";
  const o = ownersList.find(x => String(x.id) === String(id) || String(x.name).toLowerCase() === String(id).toLowerCase());
  return o ? o.name : String(id);
};

// ─── Simple Pie Chart ──────────────────────────────────────────────────────────
export const PieChart = ({ data, size = 200 }) => {
  if (!data || data.length === 0) return null;
  
  const total = data.reduce((s, d) => s + (d.value || 0), 0);
  if (total === 0) return null;

  let accumulated = 0;
  const slices = data.map((d, i) => {
    const pct = (d.value / total) * 100;
    const angle = (pct / 100) * 360;
    const start = accumulated;
    accumulated += angle;
    
    const startRad = (start - 90) * (Math.PI / 180);
    const endRad = (accumulated - 90) * (Math.PI / 180);
    const x1 = 50 + 50 * Math.cos(startRad);
    const y1 = 50 + 50 * Math.sin(startRad);
    const x2 = 50 + 50 * Math.cos(endRad);
    const y2 = 50 + 50 * Math.sin(endRad);
    const largeArc = angle > 180 ? 1 : 0;
    
    return {
      path: `M 50 50 L ${x1} ${y1} A 50 50 0 ${largeArc} 1 ${x2} ${y2} Z`,
      color: d.color,
      label: d.label,
      value: d.value,
      pct,
    };
  });

  return (
    <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
      <svg width={size} height={size} viewBox="0 0 100 100">
        {slices.map((s, i) => (
          <path key={i} d={s.path} fill={s.color} stroke="#FFFFFF" strokeWidth="0.5" />
        ))}
        <circle cx="50" cy="50" r="25" fill="#FFFFFF" />
      </svg>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
        {slices.map((s, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: s.color, flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{s.label}</span>
            <span className="mono" style={{ color: s.color }}>{s.pct.toFixed(1)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
};

// ─── CAS IMPORT MODAL ──────────────────────────────────────────────────────────
export const CASImportModal = ({ owners, existingData, onImport, onClose }) => {
  const [file, setFile] = useState(null);
  const [passwordMode, setPasswordMode] = useState('known'); // 'known' or 'combination'
  const [password, setPassword] = useState('');
  const [pan, setPan] = useState('');
  const [dob, setDob] = useState('');
  const [selectedOwner, setSelectedOwner] = useState('');
  const [parsing, setParsing] = useState(false);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [unlockedPassword, setUnlockedPassword] = useState('');

  const handleFileSelect = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile && selectedFile.type === 'application/pdf') {
      setFile(selectedFile);
      setError('');
    } else {
      setError('Please select a valid PDF file');
      setFile(null);
    }
  };

  const handleParse = async () => {
    if (!file) {
      setError('Please select a CAS PDF file');
      return;
    }
    
    if (!selectedOwner) {
      setError('Please select an owner');
      return;
    }

    setParsing(true);
    setError('');
    setUnlockedPassword('');

    try {
      // Import pdf.js dynamically
      const pdfjsLib = window['pdfjs-dist/build/pdf'];
      if (!pdfjsLib) {
        throw new Error('PDF.js library not loaded');
      }

      pdfjsLib.GlobalWorkerOptions.workerSrc = 
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

      // Read file
      const arrayBuffer = await file.arrayBuffer();
      
      let pdf = null;
      let usedPassword = '';

      if (passwordMode === 'known') {
        // Load PDF with direct password
        const loadingTask = pdfjsLib.getDocument({
          data: arrayBuffer,
          password: password || undefined
        });
        pdf = await loadingTask.promise;
        usedPassword = password;
      } else {
        // Unlock using combination of PAN and DOB
        if (!pan.trim()) {
          throw new Error('Please enter your PAN Card Number');
        }
        if (!dob.trim()) {
          throw new Error('Please select your Date of Birth (DOB)');
        }
        
        const candidates = generateCandidatePasswords(pan, dob);
        let success = false;
        
        for (const candidate of candidates) {
          try {
            const loadingTask = pdfjsLib.getDocument({
              data: arrayBuffer,
              password: candidate
            });
            pdf = await loadingTask.promise;
            usedPassword = candidate;
            success = true;
            break; // Decrypted successfully!
          } catch (err) {
            if (err.name === 'PasswordException') {
              continue; // Try next candidate
            } else {
              throw err; // Other PDF loading error
            }
          }
        }
        
        if (!success) {
          throw new Error('Could not decrypt PDF using any generated password combinations of PAN & DOB. Please enter the password directly.');
        }
      }
      
      // Extract text from all pages
      let fullText = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map(item => item.str).join(' ');
        fullText += pageText + '\n';
      }
      
      // Parse the text
      const rawRecords = parseCAMSTextDirect(fullText);
      
      if (rawRecords.length === 0) {
        setError('No mutual fund records found in the CAS statement');
        setParsing(false);
        return;
      }

      // Map raw records to MyCFO schema
      const mappedRecords = rawRecords.map(r => {
        const { fundType, fundSubType } = categorizeScheme(r.schemeName);
        return {
          folioNo: r.folioNo,
          isin: r.isin,
          fundHouse: r.fundHouse || (r.schemeName.split(' ')[0] + ' Mutual Fund'),
          schemeName: r.schemeName,
          costValue: Number(r.investedAmount) || 0,
          unitBalance: Number(r.units) || 0,
          nav: Number(r.nav) || 0,
          marketValue: Number(r.marketValue) || (Number(r.units) * Number(r.nav)),
          navDate: convertCasDateToISO(r.navDate),
          fundType: fundType || 'Equity',
          fundSubType: fundSubType || 'Other',
          investmentType: 'SIP',
          yahooSymbol: '',
          owner_id: selectedOwner
        };
      });

      if (passwordMode === 'combination' && usedPassword) {
        setUnlockedPassword(usedPassword);
      }

      setPreview(mappedRecords);
      setParsing(false);

    } catch (err) {
      console.error('CAS Parse Error:', err);
      if (err.name === 'PasswordException') {
        setError('Invalid password. Please check and try again.');
      } else {
        setError(err.message || `Failed to parse CAS PDF: ${err}`);
      }
      setParsing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!preview) return;

    // Merge with existing data
    const updated = [...existingData];
    let imported = 0;
    let updatedCount = 0;

    preview.forEach(newRecord => {
      // Try to find existing record by ISIN or folio number
      const existingIndex = updated.findIndex(r => 
        (r.isin && newRecord.isin && r.isin.toUpperCase() === newRecord.isin.toUpperCase()) ||
        (r.folioNo && newRecord.folioNo && r.folioNo === newRecord.folioNo)
      );

      if (existingIndex >= 0) {
        // Update existing record, merge but keep existing custom details like yahooSymbol
        updated[existingIndex] = {
          ...updated[existingIndex],
          ...newRecord,
          yahooSymbol: updated[existingIndex].yahooSymbol || newRecord.yahooSymbol,
          id: updated[existingIndex].id // Keep original ID
        };
        updatedCount++;
      } else {
        // Add new record
        updated.push({
          ...newRecord,
          id: genId()
        });
        imported++;
      }
    });

    await onImport(updated, { imported, updated: updatedCount });
    onClose();
  };

  return (
    <Modal title="Import CAS Statement" onClose={onClose} wide={true}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {!preview ? (
          <>
            <div style={{ 
              padding: 16, 
              background: theme.accent + '15', 
              borderRadius: 8, 
              fontSize: 13 
            }}>
              📄 Upload your CAMS/Karvy Consolidated Account Statement (CAS) PDF to automatically import mutual fund holdings.
            </div>

            <Field label="Select CAS PDF File">
              <input 
                type="file" 
                accept=".pdf"
                onChange={handleFileSelect}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: `1px solid ${theme.border || '#bfc9c2'}`,
                  background: theme.surfaceAlt || '#f1f4f0'
                }}
              />
            </Field>

            <Field label="Password Options">
              <div style={{ display: 'flex', gap: 10, background: theme.surfaceAlt || '#f1f4f0', padding: 4, borderRadius: 8 }}>
                <button
                  type="button"
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    fontSize: 13,
                    borderRadius: 6,
                    border: 'none',
                    background: passwordMode === 'known' ? (theme.primary || '#002d1f') : 'transparent',
                    color: passwordMode === 'known' ? '#ffffff' : (theme.text || '#181c1a'),
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                  onClick={() => setPasswordMode('known')}
                >
                  🔑 Enter Password Directly
                </button>
                <button
                  type="button"
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    fontSize: 13,
                    borderRadius: 6,
                    border: 'none',
                    background: passwordMode === 'combination' ? (theme.primary || '#002d1f') : 'transparent',
                    color: passwordMode === 'combination' ? '#ffffff' : (theme.text || '#181c1a'),
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                  onClick={() => setPasswordMode('combination')}
                >
                  🧩 Unlock using PAN & DOB
                </button>
              </div>
            </Field>

            {passwordMode === 'known' ? (
              <Field label="PDF Password (if encrypted)">
                <input 
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Leave blank if not password protected"
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: `1px solid ${theme.border || '#bfc9c2'}`,
                    outline: 'none',
                    background: 'transparent'
                  }}
                />
              </Field>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Field label="PAN Card Number *">
                  <input 
                    type="text"
                    value={pan}
                    onChange={e => setPan(e.target.value.toUpperCase().slice(0, 10))}
                    placeholder="ABCDE1234F"
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: `1px solid ${theme.border || '#bfc9c2'}`,
                      outline: 'none',
                      background: 'transparent',
                      textTransform: 'uppercase',
                      fontFamily: 'monospace',
                      letterSpacing: '0.05em'
                    }}
                  />
                </Field>
                <Field label="Date of Birth (DOB) *">
                  <input 
                    type="date"
                    value={dob}
                    onChange={e => setDob(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: `1px solid ${theme.border || '#bfc9c2'}`,
                      outline: 'none',
                      background: 'transparent'
                    }}
                  />
                </Field>
              </div>
            )}

            <Field label="Assign to Owner">
              <select
                value={selectedOwner}
                onChange={e => setSelectedOwner(e.target.value)}
                required
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: `1px solid ${theme.border || '#bfc9c2'}`,
                  outline: 'none',
                  background: 'transparent'
                }}
              >
                <option value="">-- Select Owner --</option>
                {owners.map(o => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            </Field>

            {error && (
              <div style={{ 
                padding: 12, 
                background: theme.accentRed + '22', 
                border: `1px solid ${theme.accentRed}44`,
                borderRadius: 8,
                color: theme.accentRed,
                fontSize: 13
              }}>
                {error}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
              <button className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button 
                className="btn btn-primary" 
                onClick={handleParse}
                disabled={!file || !selectedOwner || parsing}
              >
                {parsing ? '🔄 Parsing...' : '📊 Parse CAS'}
              </button>
            </div>
          </>
        ) : (
          <>
            <div style={{ 
              padding: 16, 
              background: theme.accentGreen + '15', 
              borderRadius: 8, 
              fontSize: 13,
              display: 'flex',
              flexDirection: 'column',
              gap: 8
            }}>
              <div style={{ fontWeight: 600, color: theme.accentGreen }}>
                ✅ Found {preview.length} mutual fund(s) in the CAS statement. Review and confirm import.
              </div>
              {unlockedPassword && (
                <div style={{ color: theme.text, fontSize: 12 }}>
                  🔓 PDF decrypted successfully using password: <strong>{unlockedPassword}</strong> (combination of PAN and DOB)
                </div>
              )}
            </div>

            <div className="overflow-x-auto" style={{ maxHeight: 400, overflowY: 'auto', overflowX: 'auto', border: `1px solid ${theme.border}`, borderRadius: 8, WebkitOverflowScrolling: 'touch' }}>
              <table style={{ width: '100%', minWidth: 500, borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: theme.surfaceAlt, borderBottom: `1px solid ${theme.border}` }}>
                    <th style={{ padding: '10px 12px', fontWeight: 600, color: theme.textMuted }}>Folio No</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, color: theme.textMuted }}>Scheme Name</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, color: theme.textMuted, textAlign: 'right' }}>Units</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, color: theme.textMuted, textAlign: 'right' }}>NAV</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, color: theme.textMuted, textAlign: 'right' }}>Market Value</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((record, idx) => (
                    <tr key={idx} style={{ borderBottom: `1px solid ${theme.border}` }}>
                      <td className="mono" style={{ padding: '10px 12px', color: theme.text }}>{record.folioNo}</td>
                      <td style={{ padding: '10px 12px', color: theme.text }}>{record.schemeName.substring(0, 50)}...</td>
                      <td className="mono" style={{ padding: '10px 12px', color: theme.text, textAlign: 'right' }}>{record.unitBalance.toFixed(3)}</td>
                      <td className="mono" style={{ padding: '10px 12px', color: theme.text, textAlign: 'right' }}>{formatCurrencyLocalized(record.nav, false, true)}</td>
                      <td className="mono" style={{ padding: '10px 12px', color: theme.accentGreen, fontWeight: 600, textAlign: 'right' }}>{fmtCurr(record.marketValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
              <button className="btn btn-secondary" onClick={() => setPreview(null)}>
                Back
              </button>
              <button className="btn btn-primary" onClick={handleConfirmImport}>
                ✅ Confirm Import
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
