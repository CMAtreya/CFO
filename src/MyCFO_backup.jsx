import { useState, useRef, useEffect } from 'react';
import { validateForm, isDuplicate, validatePositiveNumbers } from './utils/formatters';
import { batchUpdateStockPrices } from './utils/priceUpdater';
import { batchUpdateMutualFundNAVs } from './utils/priceUpdater';
import { CASImportModal } from './components/SharedComponents';
import { Dashboard } from './components/Dashboard';
import DashboardNew from './components/DashboardNew';

// Import modular utilities
import { 
  theme, icons, relationships, fdCategories, retiralCategories, 
  bondTypes, propertyTypes, areaUnits, loanTypes, insuranceTypes, 
  premiumFrequencies, commodityTypes, pmsTypes, fundTypes, fundSubTypes, 
  secretQuestions, CHART_COLORS 
} from './utils/constants';

import { 
  fmtCurr, fmtPct, fmtDate, genId, today, 
  calcNextPremiumDate, calcGainPct, daysUntil, fmtDaysUntil,
  hashPassword, verifyPassword 
} from './utils/formatters';

import { DB } from './utils/db';
import { useToast } from './hooks/useToast';

import { 
  Icon, Modal, ConfirmDialog, Field, DataTable, 
  SectionWrap, ExcelImportBtn, OwnerSelect, ownerName, PieChart, Toast, IndianNumberInput, NoNumbersInput, EdgeBackButton, SectionNavigationContext
} from './components/SharedComponents';

import { GlobalStyles, Header } from './components/Layout';

// ─── Storage — Electron SQLite via IPC, falls back to localStorage in browser ──
const isElectron = typeof window !== "undefined" && !!window.electronAPI;

// ─── Dashboard (imported from Dashboard.jsx) ──────────────────────────────────

// ─── Owners Section ─────────────────────────────────────────────────────────────
const OwnersSection = ({ owners, setOwners }) => {
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ name: "", relationship: "Self", is_primary: 0 });
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const rels = ["Self", "Spouse", "Child", "Parent", "HUF", "Other"];

  const save = () => {
    if (!form.name.trim()) return;
    let updated;
    if (editing) {
      updated = owners.map(o => o.id === editing.id ? { ...form, id: editing.id } : o);
    } else {
      updated = [...owners, { ...form, id: genId(), created_at: today() }];
    }
    DB.set("owners", updated);
    setOwners(updated);
    setShowModal(false);
    setEditing(null);
    setForm({ name: "", relationship: "Self", is_primary: 0 });
  };

  const del = (id) => {
    const updated = owners.filter(o => o.id !== id);
    DB.set("owners", updated);
    setOwners(updated);
    setConfirm(null);
  };

  return (
    <div>
      <div className="section-header">
        <h1 className="syne" style={{ fontSize: 24, fontWeight: 800 }}>👨‍👩‍👧‍👦 Family Members</h1>
        <button className="btn btn-primary" onClick={() => { setEditing(null); setForm({ name: "", relationship: "Self", is_primary: 0 }); setShowModal(true); }}>
          <Icon name="add" /> Add Member
        </button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 16 }}>
        {owners.map(o => (
          <div key={o.id} className="card" style={{ borderLeft: `3px solid ${o.is_primary ? theme.accent : theme.border}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 40, marginBottom: 8 }}>👤</div>
                <div style={{ fontWeight: 600, fontSize: 16 }}>{o.name}</div>
                <div className="badge badge-blue" style={{ marginTop: 6 }}>{o.relationship}</div>
                {o.is_primary ? <div className="badge badge-gold" style={{ marginLeft: 6 }}>Primary</div> : null}
              </div>
              <div style={{ display: "flex", gap: 4 }}>
                <button className="btn btn-ghost btn-icon btn-sm" onClick={() => { setEditing(o); setForm(o); setShowModal(true); }}><Icon name="edit" size={13} /></button>
                <button className="btn btn-ghost btn-icon btn-sm" style={{ color: theme.accentRed }} onClick={() => setConfirm(o.id)}><Icon name="del" size={13} /></button>
              </div>
            </div>
          </div>
        ))}
        {!owners.length && <div className="empty-state"><div className="empty-icon">👤</div><div className="empty-text">Add family members to get started</div></div>}
      </div>

      {showModal && (
        <Modal title={editing ? "Edit Member" : "Add Family Member"} onClose={() => { setShowModal(false); setEditing(null); }}>
          <div className="form-grid">
            <Field label="Full Name"><NoNumbersInput value={form.name} onChange={v => setForm({ ...form, name: v })} placeholder="e.g., Rajesh Sharma" /></Field>
            <Field label="Relationship">
              <select value={form.relationship} onChange={e => setForm({ ...form, relationship: e.target.value })}>
                {rels.map(r => <option key={r}>{r}</option>)}
              </select>
            </Field>
            <Field label="Primary Member">
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", padding: "8px 12px", background: theme.surfaceAlt, borderRadius: 8, border: `1px solid ${theme.border}` }}>
                <input type="checkbox" checked={!!form.is_primary} onChange={e => setForm({ ...form, is_primary: e.target.checked ? 1 : 0 })} style={{ width: "auto" }} />
                <span style={{ fontSize: 13 }}>Mark as primary account holder</span>
              </label>
            </Field>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <button className="btn btn-secondary" onClick={() => { setShowModal(false); setEditing(null); }}>Cancel</button>
            <button className="btn btn-primary" onClick={save}><Icon name="save" /> Save</button>
          </div>
        </Modal>
      )}
      {confirm && <ConfirmDialog msg="Delete this family member?" onConfirm={() => del(confirm)} onCancel={() => setConfirm(null)} />}
    </div>
  );
};

// ─── SAVINGS ACCOUNTS ──────────────────────────────────────────────────────────
const SavingsSection = ({ owners, showToast }) => {
  const [data, setData] = useState(() => DB.get("savings"));
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const blank = { bankName: "", branch: "", owner_id: "", nominee: "", accountNo: "", balance: "" };
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState([]);

   // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners.length === 1 && !editing && !form.owner_id) {
      setForm(f => ({ ...f, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]);

  const save = async () => {
    // Clear previous errors
    setErrors([]);

    // Validate required fields
    const validation = validateForm(form, ['bankName', 'accountNo', 'owner_id', 'nominee', 'balance']);
    if (!validation.valid) {
      setErrors(validation.errors);
      showToast("Please fill all required fields", "error");
      return;
    }

    // Check for duplicate account number
    if (isDuplicate(data, 'accountNo', form.accountNo, editing?.id)) {
      setErrors(['Account number already exists']);
      showToast("This account number already exists", "error");
      return;
    }

    // Validate balance is a positive number
    if (Number(form.balance) < 0) {
      setErrors(['Balance cannot be negative']);
      showToast("Balance cannot be negative", "error");
      return;
    }

    // All validations passed - save the record
    const updated = editing 
      ? data.map(r => r.id === editing.id ? { ...form, id: editing.id } : r) 
      : [...data, { ...form, id: genId() }];
    
    await DB.set("savings", updated);
    setData(updated);
    setShowModal(false);
    setEditing(null);
    setForm(blank);
    setErrors([]);
    showToast("Savings account saved!", "success");
  };

  const del = async (id) => { 
    const u = data.filter(r => r.id !== id); 
    await DB.set("savings", u); 
    setData(u); 
    setConfirm(null); 
    showToast("Record deleted", "success"); 
  };

  const total = data.reduce((s, r) => s + Number(r.balance || 0), 0);

  const cols = [
    { key: "bankName", label: "Bank" },
    { key: "branch", label: "Branch" },
    { key: "owner_id", label: "Owner", render: v => <span className="owner-chip"><Icon name="user" size={10} />{ownerName(v, owners)}</span> },
    { key: "accountNo", label: "Account No." },
    { key: "balance", label: "Balance", render: v => <span className="mono" style={{ color: theme.accentGreen }}>{fmtCurr(v)}</span> },
  ];

  const importFields = [
    { key: "bankName", label: "Bank Name *", example: "HDFC Bank" },
    { key: "branch", label: "Branch Name", example: "Koramangala" },
    { key: "accountNo", label: "Account Number *", example: "50100123456789" },
    { key: "nominee", label: "Nominee", example: "Spouse Name" },
    { key: "balance", label: "Current Balance", example: "250000" },
  ];
  

  const handleImport = async (finalData, stats) => {
    await DB.set("savings", finalData);
    setData(finalData);
    showToast(`✅ ${stats.imported} new, ${stats.updated} updated!`, "success");
  };

  return (
    <SectionWrap title="Savings Accounts" icon="bank" 
      onAdd={() => 
        { setEditing(null); setForm(blank); setErrors([]); setShowModal(true); }} 
        total={total} totalLabel="Total Balance"
      importCfg={{ 
        onImport: handleImport, 
        fields: importFields, 
        sectionName: "Savings Accounts",
        owners: owners,          // ← ADD
        existingData: data,      // ← ADD  
        uniqueKey: "accountNo"   // ← ADD
      }}>
      <DataTable cols={cols} rows={data} onEdit={r => { setEditing(r); setForm(r); setErrors([]); setShowModal(true); }} onDelete={id => setConfirm(id)} />
      
         {showModal && (
        <Modal title={editing ? "Edit Account" : "Add Savings Account"} onClose={() => { setShowModal(false); setEditing(null); setErrors([]); }}>
          {/* Error Display */}
          {errors.length > 0 && (
            <div style={{ 
              marginBottom: 16, 
              padding: 12, 
              background: theme.accentRed + "22", 
              border: `1px solid ${theme.accentRed}44`, 
              borderRadius: 8 
            }}>
              {errors.map((err, i) => (
                <div key={i} style={{ fontSize: 13, color: theme.accentRed, marginBottom: i < errors.length - 1 ? 4 : 0 }}>
                  • {err}
                </div>
              ))}
            </div>
          )}
          <div className="form-grid form-grid-2">
            <Field label="Bank Name *"><NoNumbersInput value={form.bankName} onChange={v => setForm({ ...form, bankName: v })} placeholder="e.g., HDFC Bank"  style={errors.some(e => e.includes('Bank name')) ? { borderColor: theme.accentRed } : {}}/></Field>
            <Field label="Branch Name"><NoNumbersInput value={form.branch} onChange={v => setForm({ ...form, branch: v })} placeholder="Branch" /></Field>
            <Field label="Owner *"><OwnerSelect value={form.owner_id} onChange={v => setForm({ ...form, owner_id: v })} owners={owners}  style={errors.some(e => e.includes('Owner')) ? { borderColor: theme.accentRed } : {}} /></Field>
            <Field label="Nominee"><NoNumbersInput value={form.nominee} onChange={v => setForm({ ...form, nominee: v })} placeholder="Nominee name" /></Field>
            <Field label="Account Number *"><input value={form.accountNo} onChange={e => setForm({ ...form, accountNo: e.target.value })} placeholder="Account number" style={errors.some(e => e.includes('Account')) ? { borderColor: theme.accentRed } : {}} /></Field>
            <Field label="Current Balance (₹) *"><IndianNumberInput value={form.balance} onChange={value => setForm({ ...form, balance: value })} placeholder="0.00" style={errors.some(e => e.includes('Balance')) ? { borderColor: theme.accentRed } : {}} /></Field>
          </div>
          <div style={{ fontSize: 11, color: theme.textMuted, marginTop: 12 }}>
            * Required fields
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <button className="btn btn-secondary" onClick={() => { setShowModal(false); setEditing(null); setErrors([]);  }}>Cancel</button>
            <button className="btn btn-primary" onClick={save}><Icon name="save" /> Save</button>
          </div>
        </Modal>
      )}
      {confirm && <ConfirmDialog msg="Delete this savings account?" onConfirm={() => del(confirm)} onCancel={() => setConfirm(null)} />}
    </SectionWrap>
  );
};

// ─── FIXED DEPOSITS ────────────────────────────────────────────────────────────
const FDSection = ({ owners, showToast }) => {
  const [data, setData] = useState(() => DB.get("fd"));
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const blank = { bankName: "", category: "Bank FD", fdNo: "", owner_id: "", nominee: "", principal: "", maturityAmt: "", rate: "", cumulative: 1, investedDate: today(), maturityDate: "" };
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState([]);
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const total = data.reduce((s, r) => s + Number(r.principal || 0), 0);
    // Auto-fill owner if only one exists
  useEffect(() => { if (owners.length === 1 && !editing && !form.owner_id) { setForm(f => ({ ...f, owner_id: owners[0].id })); } }, [owners, editing, form.owner_id]);  

  
const save = async () => {
    // Clear previous errors
    setErrors([]);

    // Validate required fields
    const validation = validateForm(form, ['bankName', 'fdNo', 'owner_id','principal',
         'maturityAmt', 'rate','investedDate', 'maturityDate']);
    if (!validation.valid) {
      setErrors(validation.errors);
      showToast("Please fill all required fields", "error");
      return;
    }
    // Check for duplicate FD number    
    if (isDuplicate(data, 'fdNo', form.fdNo, editing?.id)) {
      setErrors(['FD Number already exists']);
      showToast("FD Number already exists", "error");
      return;
    }
    // Validate principal is a positive number
    if (Number(form.principal) < 0) {
      setErrors(['Principal amount cannot be negative']);
      showToast("Principal amount cannot be negative", "error");
      return;
    }
    // Validate maturity date is in the future
    if (new Date(form.maturityDate) <= new Date(form.investedDate)) {
      setErrors(['Maturity date must be greater than invested date']);
      showToast("Maturity date must be greater than invested date", "error");
      return;
    }

    // All validations passed - save the record
    const updated = editing ? data.map(r => r.id === editing.id 
        ? { ...form, id: editing.id } : r) : [...data, { ...form, id: genId() }];
    DB.set("fd", updated); setData(updated); setShowModal(false); setEditing(null); setErrors([]); setForm(blank);
    showToast("FD record saved!", "success");
  } 

    const updated = editing ? data.map(r => r.id === editing.id ? { ...form, id: editing.id } : r) : [...data, { ...form, id: genId() }];

  const del = async (id) => 
    { const u = data.filter(r => r.id !== id); 
      DB.set("fd", u); 
      setData(u); 
      setConfirm(null); 
      showToast("Record deleted", "success"); 
    };

  const cols = [
    { key: "bankName", label: "Bank" },
    { key: "category", label: "Category", render: v => <span className="badge badge-blue">{v}</span> },
    { key: "fdNo", label: "FD No." },
    { key: "owner_id", label: "Owner", render: v => <span className="owner-chip"><Icon name="user" size={10} />{ownerName(v, owners)}</span> },
    { key: "principal", label: "Principal", render: v => <span className="mono">{fmtCurr(v)}</span> },
    { key: "maturityAmt", label: "Maturity", render: v => <span className="mono" style={{ color: theme.accentGreen }}>{fmtCurr(v)}</span> },
    { key: "rate", label: "Rate", render: v => <span className="badge badge-gold">{v}%</span> },
    { key: "maturityDate", label: "Maturity Date" },
  ];

  const fdImportFields = [
    { key: "bankName", label: "Bank Name", example: "SBI" },
    { key: "category", label: "Category", example: "Bank FD" },
    { key: "fdNo", label: "FD Receipt No", example: "FD-001234" },
    { key: "nominee", label: "Nominee", example: "Spouse" },
    { key: "principal", label: "Principal Amount", example: "100000" },
    { key: "maturityAmt", label: "Maturity Amount", example: "115000" },
    { key: "rate", label: "Interest Rate", example: "7.5" },
    { key: "cumulative", label: "Cumulative (1/0)", example: "1" },
    { key: "investedDate", label: "Invested Date", example: "2023-01-15" },
    { key: "maturityDate", label: "Maturity Date", example: "2026-01-15" },
  ];
  
  const handleFDImport = async (finalData, stats) => {
    await DB.set("fd", finalData);
    setData(finalData);
    showToast(`✅ ${stats.imported} new, ${stats.updated} updated!`, "success");
  };

  return (
    <SectionWrap title="Fixed Deposits" icon="fd" onAdd={() => { setEditing(null); setForm(blank); setShowModal(true); }} total={total} totalLabel="Total Principal"
      importCfg={{ 
        onImport: handleFDImport, 
        fields: fdImportFields, 
        sectionName: "Fixed Deposits",
        owners: owners,
        existingData: data,
        uniqueKey: "fdNo"  // ← FD Number is unique key
      }}>
      <DataTable cols={cols} rows={data} onEdit={r => { setEditing(r); setForm(r); setShowModal(true); }} onDelete={id => setConfirm(id)} />
      {showModal && (
        <Modal title={editing ? "Edit FD" : "Add Fixed Deposit"} onClose={() => { setShowModal(false); setEditing(null); setErrors([]); }} wide>
          {/* Error Display */}
          {errors.length > 0 && (
            <div style={{ 
              marginBottom: 16, 
              padding: 12, 
              background: theme.accentRed + "22", 
              border: `1px solid ${theme.accentRed}44`, 
              borderRadius: 8 
            }}>
              {errors.map((err, i) => (
                <div key={i} style={{ fontSize: 13, color: theme.accentRed, marginBottom: i < errors.length - 1 ? 4 : 0 }}>
                  • {err}
                </div>
              ))}
            </div>
          )}
          <div className="form-grid form-grid-3">
            <Field label="Bank Name"><input value={form.bankName} 
                onChange={e => f("bankName", e.target.value)} placeholder="Bank name" 
                style={errors.some(e => e.includes('Bank name')) ? { borderColor: theme.accentRed } : {}} />
            </Field>
            <Field label="Category" >
              <select value={form.category} onChange={e => f("category", e.target.value)}>
                {["Bank FD", "Corporate FD", "Post Office FD", "NBFC FD"].map(c => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="FD Receipt No." style={errors.some(e => e.includes('FD Number')) ? { borderColor: theme.accentRed } : {}}>
              <input value={form.fdNo} onChange={e => f("fdNo", e.target.value)} placeholder="Receipt/FD number" />
            </Field>
            <Field label="Owner" style={errors.some(e => e.includes('Owner')) ? { borderColor: theme.accentRed } : {}}>
              <OwnerSelect value={form.owner_id} onChange={v => f("owner_id", v)} owners={owners} />
            </Field>
            <Field label="Nominee"><input value={form.nominee} onChange={e => f("nominee", e.target.value)} placeholder="Nominee" /></Field>
            <Field label="Interest Rate (%)"><IndianNumberInput value={form.rate} onChange={value => f("rate", value)} placeholder="7.5" /></Field>
            <Field label="Principal Amount (₹)" style={errors.some(e => e.includes('Principal Amount')) ? { borderColor: theme.accentRed } : {}}>
              <IndianNumberInput value={form.principal} onChange={value => f("principal", value)} placeholder="0.00" />
            </Field>
            <Field label="Maturity Amount (₹)" style={errors.some(e => e.includes('Maturity Amount')) ? { borderColor: theme.accentRed } : {}}>
              <IndianNumberInput value={form.maturityAmt} onChange={value => f("maturityAmt", value)} placeholder="0.00" />
            </Field>
            <Field label="Cumulative">
              <select value={form.cumulative} onChange={e => f("cumulative", e.target.value)}>
                <option value={1}>Cumulative</option>
                <option value={0}>Non-Cumulative</option>
              </select>
            </Field>
            <Field label="Invested Date"><input type="date" value={form.investedDate} onChange={e => f("investedDate", e.target.value)} /></Field>
            <Field label="Maturity Date"><input type="date" value={form.maturityDate} onChange={e => f("maturityDate", e.target.value)} /></Field>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <button className="btn btn-secondary" onClick={() => { setShowModal(false); setEditing(null); }}>Cancel</button>
            <button className="btn btn-primary" onClick={save}><Icon name="save" /> Save</button>
          </div>
        </Modal>
      )}
      {confirm && <ConfirmDialog msg="Delete this FD?" onConfirm={() => del(confirm)} onCancel={() => setConfirm(null)} />}
    </SectionWrap>
  );
};

// ─── STOCKS ────────────────────────────────────────────────────────────────────
const StocksSection = ({ owners, showToast }) => {
  const [data, setData] = useState(() => DB.get("stocks"));
  const [updating, setUpdating] = useState(false);
  const [updateProgress, setUpdateProgress] = useState({ current: 0, total: 0 });
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [errors, setErrors] = useState([]);
  const dataRef = useRef(data);
  const blank = { owner_id: "", symbol: "", companyName: "", isin: "", qty: "", avgCost: "", cmp: "", realizedPL: "" };
  const [form, setForm] = useState(blank);
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

    // Auto-fill owner if only one exists - also set default avgCost and cmp to 0 for easier calculations
  useEffect(() => { 
    if (owners.length === 1 && !editing && !form.owner_id) { 
      setForm(f => ({ ...f, owner_id: owners[0].id, avgCost: "0", cmp: "0" })); 
    } 
  }, [owners, editing, form.owner_id]);

  useEffect(() => {
    let cancelled = false;

    const refreshCmp = async () => {
      const currentStocks = dataRef.current || [];
      if (currentStocks.length === 0 || cancelled || updating) {
        return;
      }

      const result = await batchUpdateStockPrices(currentStocks);
      if (cancelled || !result.updated.length) {
        return;
      }

      const updatedData = currentStocks.map((stock) => {
        const updated = result.updated.find((item) => item.id === stock.id);
        return updated || stock;
      });

      await DB.set("stocks", updatedData);
      setData(updatedData);
    };

    refreshCmp();
    const interval = setInterval(refreshCmp, 15000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [updating]);

  const calcRow = (r) => {
    const qty = Number(r.qty) || 0;
    const avg = Number(r.avgCost) || 0;
    const cmp = Number(r.cmp) || 0;
    const cost = qty * avg;
    const market = qty * cmp;
    const unreal = market - cost;
    const unrealPct = cost > 0 ? ((market - cost) / cost) * 100 : 0;
    return { ...r, valueAtCost: cost, valueAtMarket: market, unrealizedPL: unreal, unrealizedPLPct: unrealPct };
  };

  const total = data.reduce((s, r) => s + Number(r.qty || 0) * Number(r.cmp || 0), 0);


  const save = async () => {
    // Clear previous errors
    setErrors([]);

    // Validate required fields
    const validation = validateForm(form, ['symbol', 'companyName', 'isin', 'owner_id', 'qty', 'avgCost', 'cmp']);
    if (!validation.valid) {
      setErrors(validation.errors);
      showToast("Please fill all required fields", "error");
      return;
    }

    // Check for duplicate ISIN or Symbol + Owner combination
    if (isDuplicate(data, ['isin', 'owner_id'], 
      [form.isin, form.owner_id], editing?.id)) {
      setErrors(['Stock with same ISIN exists for this owner']);
      showToast("Duplicate stock entry detected", "error");
      return;
    }

    // Validate quantity, avgCost and cmp are non-negative numbers
    if (Number(form.qty) < 0 || Number(form.avgCost) < 0 || Number(form.cmp) < 0) {
      setErrors(['Quantity, Avg Cost and CMP cannot be negative']);
      showToast("Quantity, Avg Cost and CMP cannot be negative", "error");
      return;
    }

    // All validations passed - save the record
    const updated = editing ? data.map(r => r.id === editing.id ? { ...form, id: editing.id } : r) : [...data, { ...form, id: genId() }];
    DB.set("stocks", updated); setData(updated); 
      setShowModal(false); setEditing(null); setErrors([]); setForm(blank);
    showToast("Stock record saved!", "success");
  }

  const del = (id) => { const u = data.filter(r => r.id !== id); DB.set("stocks", u); setData(u); setConfirm(null); showToast("Record deleted", "success"); };

  const cols = [
    { key: "symbol", label: "Symbol", render: v => <span className="mono" style={{ color: theme.accent, fontWeight: 600 }}>{v}</span> },
    { key: "companyName", label: "Company" },
    { key: "owner_id", label: "Owner", render: v => <span className="owner-chip"><Icon name="user" size={10} />{ownerName(v, owners)}</span> },
    { key: "qty", label: "Qty", render: v => <span className="mono">{Number(v).toLocaleString()}</span> },
    { key: "avgCost", label: "Avg Cost", render: (v, r) => <span className="mono">₹{v}</span> },
    { key: "cmp", label: "CMP", render: v => <span className="mono" style={{ color: theme.accentGold }}>₹{v}</span> },
    { key: "valueAtMarket", label: "Market Value", render: (v, r) => <span className="mono">{fmtCurr(calcRow(r).valueAtMarket)}</span> },
    { key: "unrealizedPL", label: "Unreal. P&L", render: (v, r) => { const c = calcRow(r); return <span className={c.unrealizedPL >= 0 ? "badge badge-green" : "badge badge-red"}>{fmtCurr(c.unrealizedPL, true)} ({fmtPct(c.unrealizedPLPct)})</span>; } },
  ];

  const stockImportFields = [
    { key: "symbol", label: "Stock Symbol", example: "RELIANCE" },
    { key: "companyName", label: "Company Name", example: "Reliance Industries Ltd" },
    { key: "isin", label: "ISIN Code", example: "INE002A01018" },
    { key: "qty", label: "Quantity", example: "50" },
    { key: "avgCost", label: "Avg Cost Price", example: "2450.75" },
    { key: "cmp", label: "Current Market Price", example: "2900.00" },
    { key: "realizedPL", label: "Realized P&L", example: "0" },
  ];
  
  const handleStockImport = async (finalData, stats) => {
  await DB.set("stocks", finalData);
  setData(finalData);
  showToast(`✅ ${stats.imported} new, ${stats.updated} updated!`, "success");
};
  const updatePrices = async () => {
    const currentStocks = dataRef.current || [];
    if (currentStocks.length === 0) {
      showToast("No stocks to update", "info");
      return;
    }
    
    setUpdating(true);
    setUpdateProgress({ current: 0, total: currentStocks.length });
    
    const result = await batchUpdateStockPrices(currentStocks, (current, total, itemResult) => {
      setUpdateProgress({ current, total });
      console.log(`Updated ${current}/${total}: ${itemResult.symbol} - ${itemResult.status}`);
    });
    
    // Merge updated records back into data
    const updatedData = currentStocks.map(stock => {
      const updated = result.updated.find(u => u.id === stock.id);
      return updated || stock;
    });
    
    await DB.set("stocks", updatedData);
    setData(updatedData);
    setUpdating(false);
    
    showToast(
      `✅ Updated ${result.updated.length} stocks. ${result.failed.length} failed.`,
      result.failed.length > 0 ? "warning" : "success"
    );
    
    // Show failed stocks
    if (result.failed.length > 0) {
      console.log("Failed to update:", result.failed.map(f => `${f.symbol}: ${f.error}`));
    }
  };


  return (
    <SectionWrap title="Stocks" icon="stock" 
      onAdd={() => { setEditing(null); setForm(blank); setErrors([]); setShowModal(true); }} 
      total={total} totalLabel="Market Value"
      importCfg={{ 
        onImport: handleStockImport, 
        fields: stockImportFields, 
        sectionName: "Stocks",
        owners: owners,
        existingData: data,
        uniqueKey: "isin"  // ← ISIN is unique key
      }}>
       {/* Update Prices Button */}
      <div style={{ marginBottom: 16, display: "flex", gap: 12, alignItems: "center" }}>
        <button 
          className="btn btn-accent" 
          onClick={updatePrices}
          disabled={updating || data.length === 0}
        >
          {updating ? (
            <>🔄 Updating {updateProgress.current}/{updateProgress.total}...</>
          ) : (
            <>📊 Update All Prices</>
          )}
        </button>
        {updating && (
          <div style={{ 
            flex: 1, 
            height: 6, 
            background: theme.surfaceAlt, 
            borderRadius: 3, 
            overflow: "hidden" 
          }}>
            <div style={{ 
              width: `${(updateProgress.current / updateProgress.total) * 100}%`, 
              height: '100%', 
              background: theme.accent,
              transition: 'width 0.3s'
            }} />
          </div>
        )}
      </div>  
      <DataTable cols={cols} rows={data} onEdit={r => { setEditing(r); setForm(r); setShowModal(true); }} onDelete={id => setConfirm(id)} />
      {showModal && (
        <Modal title={editing ? "Edit Stock" : "Add Stock"} onClose={() => { setShowModal(false); setEditing(null); setErrors([]);}} wide>
           {/* Error Display */}
          {errors.length > 0 && (
            <div style={{ 
              marginBottom: 16, 
              padding: 12, 
              background: theme.accentRed + "22", 
              border: `1px solid ${theme.accentRed}44`, 
              borderRadius: 8 
            }}>
              {errors.map((err, i) => (
                <div key={i} style={{ fontSize: 13, color: theme.accentRed, marginBottom: i < errors.length - 1 ? 4 : 0 }}>
                  • {err}
                </div>
              ))}
            </div>
          )}

          <div className="form-grid form-grid-3">
            <Field label="Owner" style={errors.some(e => e.includes('Owner')) ? { borderColor: theme.accentRed } : {}}><OwnerSelect value={form.owner_id} onChange={v => f("owner_id", v)} owners={owners} /></Field>
            <Field label="Stock Symbol" style={errors.some(e => e.includes('Stock Symbol')) ? { borderColor: theme.accentRed } : {}}><input value={form.symbol} onChange={e => f("symbol", e.target.value.toUpperCase())} placeholder="RELIANCE" /></Field>
            <Field label="Company Name" style={errors.some(e => e.includes('Company Name')) ? { borderColor: theme.accentRed } : {}}><NoNumbersInput value={form.companyName} onChange={v => f("companyName", v)} placeholder="Company name" /></Field>
            <Field label="ISIN Code" style={errors.some(e => e.includes('ISIN Code')) ? { borderColor: theme.accentRed } : {}}><input value={form.isin} onChange={e => f("isin", e.target.value)} placeholder="INE002A01018" /></Field>
            <Field label="Quantity" style={errors.some(e => e.includes('Quantity')) ? { borderColor: theme.accentRed } : {}}><IndianNumberInput value={form.qty} onChange={value => f("qty", value)} placeholder="100" /></Field>
            <Field label="Avg Cost Price (₹)" style={errors.some(e => e.includes('Avg Cost Price')) ? { borderColor: theme.accentRed } : {}}><IndianNumberInput value={form.avgCost} onChange={value => f("avgCost", value)} placeholder="0.00" /></Field>
            <Field label="Current Market Price (₹)" style={errors.some(e => e.includes('Current Market Price')) ? { borderColor: theme.accentRed } : {}}><IndianNumberInput value={form.cmp} onChange={value => f("cmp", value)} placeholder="0.00" /></Field>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <button className="btn btn-secondary" onClick={() => { setShowModal(false); setEditing(null); setErrors([]);   }}>Cancel</button>
            <button className="btn btn-primary" onClick={save}><Icon name="save" /> Save</button>
          </div>
        </Modal>
      )}
      {confirm && <ConfirmDialog msg="Delete this stock?" onConfirm={() => del(confirm)} onCancel={() => setConfirm(null)} />}
    </SectionWrap>
  );
};

// ─── MUTUAL FUNDS ──────────────────────────────────────────────────────────────
const MFSection = ({ owners, showToast }) => {
  const [data, setData] = useState(() => DB.get("mf"));
  const [updating, setUpdating] = useState(false);
  const [updateProgress, setUpdateProgress] = useState({ current: 0, total: 0 });
  const [showCASImport, setShowCASImport] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [errors, setErrors] = useState([]);
  const blank = { owner_id: "", folioNo: "", isin: "", fundHouse: "", schemeName: "", costValue: "", unitBalance: "", navDate: today(), nav: "", marketValue: "" };
  const [form, setForm] = useState(blank);
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const calcGain = (r) => {
    const cost = Number(r.costValue) || 0;
    const mkt = Number(r.marketValue) || 0;
    return cost > 0 ? ((mkt - cost) / cost) * 100 : 0;
  };

  // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners.length === 1 && !editing && !form.owner_id) {
      setForm(f => ({ ...f, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]);

  const total = data.reduce((s, r) => s + Number(r.marketValue || 0), 0);

  const save = async () => {
    // Clear previous errors
    setErrors([]);

    // Validate required fields
    const validation = validateForm(form, ['owner_id', 'folioNo', 'isin', 'fundHouse', 'schemeName', 'costValue', 'unitBalance', 'nav', 'marketValue']);
    if (!validation.valid) {
      setErrors(validation.errors);
      showToast("Please fill all required fields", "error");
      return;
    }

    // Check for duplicate ISIN + Owner combination
    if (isDuplicate(data, ['isin', 'owner_id'], [form.isin, form.owner_id], editing?.id)) {
      setErrors(['Mutual Fund with same ISIN already exists for this owner']);
      showToast("Duplicate mutual fund entry detected", "error");
      return;
    }

    // Validate positive numbers
    const numErrors = validatePositiveNumbers(form, ['costValue', 'unitBalance', 'nav', 'marketValue']);
    if (numErrors.length > 0) {
      setErrors(numErrors);
      showToast("Numeric values should be positive and > 0", "error");
      return;
    }

    // All validations passed - save the record
    const updated = editing ? data.map(r => r.id === editing.id ? { ...form, id: editing.id } : r) : [...data, { ...form, id: genId() }];
    DB.set("mf", updated); setData(updated); 
    setShowModal(false); setEditing(null); setErrors([]); setForm(blank);
    showToast("Mutual Fund saved!", "success");
  }
  const del = (id) => { const u = data.filter(r => r.id !== id); DB.set("mf", u); setData(u); setConfirm(null); showToast("Record deleted", "success"); };

  const cols = [
    { key: "fundHouse", label: "Fund House" },
    { key: "schemeName", label: "Scheme" },
    { key: "owner_id", label: "Owner", render: v => <span className="owner-chip"><Icon name="user" size={10} />{ownerName(v, owners)}</span> },
    { key: "folioNo", label: "Folio No." },
    { key: "unitBalance", label: "Units", render: v => <span className="mono">{Number(v).toFixed(3)}</span> },
    { key: "nav", label: "NAV", render: (v, r) => <span className="mono">₹{v}</span> },
    { key: "costValue", label: "Cost", render: v => <span className="mono">{fmtCurr(v)}</span> },
    { key: "marketValue", label: "Market Value", render: v => <span className="mono" style={{ color: theme.accentGreen }}>{fmtCurr(v)}</span> },
    { key: "gain", label: "Gain", render: (v, r) => { const g = calcGain(r); return <span className={g >= 0 ? "badge badge-green" : "badge badge-red"}>{fmtPct(g)}</span>; } },
  ];

  const mfImportFields = [
    { key: "folioNo", label: "Folio No", example: "12345678" },
    { key: "isin", label: "ISIN", example: "INF200K01LN0" },
    { key: "fundHouse", label: "Fund House", example: "SBI Mutual Fund" },
    { key: "schemeName", label: "Scheme Name", example: "SBI Bluechip Fund - Growth" },
    { key: "costValue", label: "Cost Value", example: "50000" },
    { key: "unitBalance", label: "Unit Balance", example: "1234.567" },
    { key: "navDate", label: "NAV Date", example: "2025-01-15" },
    { key: "nav", label: "NAV", example: "62.34" },
    { key: "marketValue", label: "Market Value", example: "76900" },
  ];

  const handleMFImport = async (finalData, stats) => {
    await DB.set("mf", finalData);
    setData(finalData);
    showToast(`✅ ${stats.imported} new, ${stats.updated} updated!`, "success");
  };

  const updateNAVs = async () => {
    if (data.length === 0) {
      showToast("No mutual funds to update", "info");
      return;
    }
    
    // Filter only records with scheme code
    const fundsWithCode = data.filter(f => f.schemeCode);
    
    if (fundsWithCode.length === 0) {
      showToast("No scheme codes found. Add scheme codes to enable NAV updates.", "warning");
      return;
    }
    
    setUpdating(true);
    setUpdateProgress({ current: 0, total: fundsWithCode.length });
    
    const result = await batchUpdateMutualFundNAVs(fundsWithCode, (current, total, itemResult) => {
      setUpdateProgress({ current, total });
    });
    
    // Merge updated records
    const updatedData = data.map(fund => {
      const updated = result.updated.find(u => u.id === fund.id);
      return updated || fund;
    });
    
    await DB.set("mf", updatedData);
    setData(updatedData);
    setUpdating(false);
    
    showToast(
      `✅ Updated ${result.updated.length} funds. ${result.failed.length} failed.`,
      result.failed.length > 0 ? "warning" : "success"
    );
  };

  const handleCASImport = async (finalData, stats) => {
    await DB.set("mf", finalData);
    setData(finalData);
    showToast(
      `✅ CAS Import: ${stats.imported} new, ${stats.updated} updated!`, 
      "success"
    );
  };

  return (
    <SectionWrap title="Mutual Funds" icon="mf" onAdd={() => { setEditing(null); setForm(blank); setErrors([]); setShowModal(true); }} total={total} totalLabel="Market Value"
      importCfg={{ 
          onImport: handleMFImport, 
          fields: mfImportFields, 
          sectionName: "Mutual Funds",
          owners: owners,
          existingData: data,
          uniqueKey: "folioNo"  // ← Folio Number is unique key
        }}>

        <div style={{ marginBottom: 16, display: 'flex', gap: 12 }}>
        <button 
          className="btn btn-accent" 
          onClick={() => setShowCASImport(true)}
        >
          📄 Import CAS
        </button>
        
      </div>  
              
      <DataTable cols={cols} rows={data} onEdit={r => { setEditing(r); setForm(r); setErrors([]); setShowModal(true); }} onDelete={id => setConfirm(id)} />
      {/* CAS Import Modal */}
      {showCASImport && (
        <CASImportModal
          owners={owners}
          existingData={data}
          onImport={handleCASImport}
          onClose={() => setShowCASImport(false)}
        />
      )}
      {showModal && (
        <Modal title={editing ? "Edit MF" : "Add Mutual Fund"} onClose={() => { setShowModal(false); setEditing(null); setErrors([]); }} wide>
           {/* Error Display */}
          {errors.length > 0 && (
            <div style={{ 
              marginBottom: 16, 
              padding: 12, 
              background: theme.accentRed + "22", 
              border: `1px solid ${theme.accentRed}44`, 
              borderRadius: 8 
            }}>
              {errors.map((err, i) => (
                <div key={i} style={{ fontSize: 13, color: theme.accentRed, marginBottom: i < errors.length - 1 ? 4 : 0 }}>
                  • {err}
                </div>
              ))}
            </div>
          )}

          <div className="form-grid form-grid-3">
            <Field label="Owner"><OwnerSelect value={form.owner_id} onChange={v => f("owner_id", v)} owners={owners} /></Field>
            <Field label="Fund House"><NoNumbersInput value={form.fundHouse} onChange={v => f("fundHouse", v)} placeholder="e.g., SBI MF" /></Field>
            <Field label="Scheme Name"><NoNumbersInput value={form.schemeName} onChange={v => f("schemeName", v)} placeholder="Scheme name" /></Field>
            <Field label="Folio No."><input value={form.folioNo} onChange={e => f("folioNo", e.target.value)} placeholder="Folio number" /></Field>
            <Field label="ISIN"><input value={form.isin} onChange={e => f("isin", e.target.value)} placeholder="ISIN code" /></Field>
            <Field label="Unit Balance"><IndianNumberInput value={form.unitBalance} onChange={value => f("unitBalance", value)} placeholder="0.000" /></Field>
            <Field label="NAV Date"><input type="date" value={form.navDate} onChange={e => f("navDate", e.target.value)} /></Field>
            <Field label="NAV (₹)"><IndianNumberInput value={form.nav} onChange={value => f("nav", value)} placeholder="0.00" /></Field>
            <Field label="Cost Value (₹)"><IndianNumberInput value={form.costValue} onChange={value => f("costValue", value)} placeholder="0.00" /></Field>
            <Field label="Market Value (₹)" col="1 / -1"><IndianNumberInput value={form.marketValue} onChange={value => f("marketValue", value)} placeholder="0.00" /></Field>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <button className="btn btn-secondary" onClick={() => { setShowModal(false); setEditing(null); }}>Cancel</button>
            <button className="btn btn-primary" onClick={save}><Icon name="save" /> Save</button>
          </div>
        </Modal>
      )}
      {confirm && <ConfirmDialog msg="Delete this MF record?" onConfirm={() => del(confirm)} onCancel={() => setConfirm(null)} />}
    </SectionWrap>
  );
};

// ─── RETIRALS ──────────────────────────────────────────────────────────────────
const RetiralsSection = ({ owners, showToast }) => {
  const [data, setData] = useState(() => DB.get("retirals"));
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [errors, setErrors] = useState([]);
  const blank = { owner_id: "", category: "EPF", trustEpfo: "", currentAmount: "", roi: "" };
  const [form, setForm] = useState(blank);
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const total = data.reduce((s, r) => s + Number(r.currentAmount || 0), 0);

  // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners.length === 1 && !editing && !form.owner_id) {
      setForm(f => ({ ...f, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]);

  const save = async () => {
    // Clear previous errors
    setErrors([]);

    // Validate required fields
    const validation = validateForm(form, ['owner_id', 'category', 'trustEpfo', 'currentAmount', 'roi']);
    if (!validation.valid) {
      setErrors(validation.errors);
      showToast("Please fill all required fields", "error");
      return;
    }

    // Check for duplicate Trust/EPFO + Owner combination
    if (isDuplicate(data, ['trustEpfo', 'owner_id'], [form.trustEpfo, form.owner_id], editing?.id)) {
      setErrors(['Retiral with same Trust/EPFO already exists for this owner']);
      showToast("Duplicate retiral entry detected", "error");
      return;
    }

    // Validate positive numbers
    const numErrors = validatePositiveNumbers(form, ['currentAmount', 'roi']);
    if (numErrors.length > 0) {
      setErrors(numErrors);
      showToast("Numeric values should be positive ", "error");
      return;
    }

    // All validations passed - save the record
    const updated = editing ? data.map(r => r.id === editing.id ? { ...form, id: editing.id } : r) : [...data, { ...form, id: genId() }];
    DB.set("retirals", updated); setData(updated); 
    setShowModal(false); setEditing(null); setErrors([]); setForm(blank);
    showToast("Retiral saved!", "success");
  }
  const del = (id) => { const u = data.filter(r => r.id !== id); DB.set("retirals", u); setData(u); setConfirm(null); showToast("Record deleted", "success"); };

  const cols = [
    { key: "owner_id", label: "Owner", render: v => <span className="owner-chip"><Icon name="user" size={10} />{ownerName(v, owners)}</span> },
    { key: "category", label: "Category", render: v => <span className="badge badge-gold">{v}</span> },
    { key: "trustEpfo", label: "Trust / EPFO" },
    { key: "currentAmount", label: "Current Amount", render: v => <span className="mono" style={{ color: theme.accentGreen }}>{fmtCurr(v)}</span> },
    { key: "roi", label: "ROI", render: v => <span className="badge badge-blue">{v}%</span> },
  ];

  const retiralsImportFields = [
    { key: "category", label: "Category", example: "EPF" },
    { key: "trustEpfo", label: "Trust / EPFO Name", example: "EPFO Regional Office" },
    { key: "currentAmount", label: "Current Amount", example: "850000" },
    { key: "roi", label: "ROI (%)", example: "8.15" },
  ];
  const handleRetiralsImport = (rows) => {
    const updated = [...data, ...rows];
    DB.set("retirals", updated); setData(updated);
    showToast(`${rows.length} retiral records imported!`, "success");
  };

  return (
    <SectionWrap title="Retirals" icon="retire" onAdd={() => { setEditing(null); setForm(blank); setErrors([]); setShowModal(true); }} total={total} totalLabel="Total Corpus"
      importCfg={{ onImport: handleRetiralsImport, fields: retiralsImportFields, sectionName: "Retirals", owners: owners }}>
      <DataTable cols={cols} rows={data} onEdit={r => { setEditing(r); setForm(r); setErrors([]); setShowModal(true); }} onDelete={id => setConfirm(id)} />
      {showModal && (
        <Modal title={editing ? "Edit Retiral" : "Add Retiral"} onClose={() => { setShowModal(false); setEditing(null); setErrors([]); }}>
           {/* Error Display */}
          {errors.length > 0 && (
            <div style={{ 
              marginBottom: 16, 
              padding: 12, 
              background: theme.accentRed + "22", 
              border: `1px solid ${theme.accentRed}44`, 
              borderRadius: 8 
            }}>
              {errors.map((err, i) => (
                <div key={i} style={{ fontSize: 13, color: theme.accentRed, marginBottom: i < errors.length - 1 ? 4 : 0 }}>
                  • {err}
                </div>
              ))}
            </div>
          )}

          <div className="form-grid form-grid-2">
            <Field label="Owner"><OwnerSelect value={form.owner_id} onChange={v => f("owner_id", v)} owners={owners} /></Field>
            <Field label="Category">
              <select value={form.category} onChange={e => f("category", e.target.value)}>
                {["EPF", "VPF", "PPF", "NPS", "Gratuity", "Superannuation", "Other"].map(c => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Trust / EPFO Name"><NoNumbersInput value={form.trustEpfo} onChange={v => f("trustEpfo", v)} placeholder="Organization name" /></Field>
            <Field label="ROI (%)"><IndianNumberInput value={form.roi} onChange={value => f("roi", value)} placeholder="8.15" /></Field>
            <Field label="Current Amount (₹)" col="1 / -1"><IndianNumberInput value={form.currentAmount} onChange={value => f("currentAmount", value)} placeholder="0.00" /></Field>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <button className="btn btn-secondary" onClick={() => { setShowModal(false); setEditing(null); }}>Cancel</button>
            <button className="btn btn-primary" onClick={save}><Icon name="save" /> Save</button>
          </div>
        </Modal>
      )}
      {confirm && <ConfirmDialog msg="Delete this retiral?" onConfirm={() => del(confirm)} onCancel={() => setConfirm(null)} />}
    </SectionWrap>
  );
};

// ─── BONDS ─────────────────────────────────────────────────────────────────────
const BondsSection = ({ owners, showToast }) => {
  const [data, setData] = useState(() => DB.get("bonds"));
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [errors, setErrors] = useState([]);
  const blank = { owner_id: "", bondType: "NCD", securityName: "", valueAtCost: "", valueAtMarket: "" };
  const [form, setForm] = useState(blank);
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const total = data.reduce((s, r) => s + Number(r.valueAtMarket || 0), 0);

  const calcGain = (r) => {
    const cost = Number(r.valueAtCost) || 0;
    const mkt = Number(r.valueAtMarket) || 0;
    return cost > 0 ? ((mkt - cost) / cost) * 100 : 0;
  };

  // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners.length === 1 && !editing && !form.owner_id) {
      setForm(f => ({ ...f, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]); 

  const save = async () => {
    // Clear previous errors
    setErrors([]);

    // Validate required fields
    const validation = validateForm(form, ['owner_id', 'bondType', 'securityName', 'valueAtCost', 'valueAtMarket']);
    if (!validation.valid) {
      setErrors(validation.errors);
      showToast("Please fill all required fields", "error");
      return;
    }

    // Check for duplicate Security Name + Owner combination
    if (isDuplicate(data, ['securityName', 'owner_id'], [form.securityName, form.owner_id], editing?.id)) {
      setErrors(['Bond with same Security Name already exists for this owner']);
      showToast("Duplicate bond entry detected", "error");
      return;
    }

    // Validate positive numbers
    const numErrors = validatePositiveNumbers(form, ['valueAtCost', 'valueAtMarket']);
    if (numErrors.length > 0) {
      setErrors(numErrors);
      showToast("Numeric values should be positive and > 0", "error");
      return;
    }

    // All validations passed - save the record
    const updated = editing ? data.map(r => r.id === editing.id ? { ...form, id: editing.id } : r) : [...data, { ...form, id: genId() }];
    DB.set("bonds", updated); setData(updated); 
    setShowModal(false); setEditing(null); setErrors([]); setForm(blank);
    showToast("Bond saved!", "success");
  }
  const del = (id) => { const u = data.filter(r => r.id !== id); DB.set("bonds", u); setData(u); setConfirm(null); showToast("Record deleted", "success"); };

  const cols = [
    { key: "owner_id", label: "Owner", render: v => <span className="owner-chip"><Icon name="user" size={10} />{ownerName(v, owners)}</span> },
    { key: "bondType", label: "Type", render: v => <span className="badge badge-blue">{v}</span> },
    { key: "securityName", label: "Security Name" },
    { key: "valueAtCost", label: "Cost Value", render: v => <span className="mono">{fmtCurr(v)}</span> },
    { key: "valueAtMarket", label: "Market Value", render: v => <span className="mono" style={{ color: theme.accentGreen }}>{fmtCurr(v)}</span> },
    { key: "gain", label: "Gain", render: (v, r) => { const g = calcGain(r); return <span className={g >= 0 ? "badge badge-green" : "badge badge-red"}>{fmtPct(g)}</span>; } },
  ];

  const bondsImportFields = [
    { key: "bondType", label: "Bond Type", example: "NCD" },
    { key: "securityName", label: "Security Name", example: "HDFC NCD 2025" },
    { key: "valueAtCost", label: "Value at Cost", example: "100000" },
    { key: "valueAtMarket", label: "Value at Market", example: "105000" },
  ];
  const handleBondsImport = (rows) => {
    const updated = [...data, ...rows];
    DB.set("bonds", updated); setData(updated);
    showToast(`${rows.length} bonds imported!`, "success");
  };

  return (
    <SectionWrap title="Bonds" icon="bond" onAdd={() => { setEditing(null); setForm(blank); setErrors([]); setShowModal(true); }} total={total} totalLabel="Market Value"
      importCfg={{ onImport: handleBondsImport, fields: bondsImportFields, sectionName: "Bonds" , owners: owners }}>
      <DataTable cols={cols} rows={data} onEdit={r => { setEditing(r); setForm(r); setErrors([]); setShowModal(true); }} onDelete={id => setConfirm(id)} />
      {showModal && (
        <Modal title={editing ? "Edit Bond" : "Add Bond"} onClose={() => { setShowModal(false); setEditing(null); setErrors([]); }}>
           {/* Error Display */}
          {errors.length > 0 && (
            <div style={{ 
              marginBottom: 16, 
              padding: 12, 
              background: theme.accentRed + "22", 
              border: `1px solid ${theme.accentRed}44`, 
              borderRadius: 8 
            }}>
              {errors.map((err, i) => (
                <div key={i} style={{ fontSize: 13, color: theme.accentRed, marginBottom: i < errors.length - 1 ? 4 : 0 }}>
                  • {err}
                </div>
              ))}
            </div>
          )}

          <div className="form-grid form-grid-2">
            <Field label="Owner"><OwnerSelect value={form.owner_id} onChange={v => f("owner_id", v)} owners={owners} /></Field>
            <Field label="Bond Type">
              <select value={form.bondType} onChange={e => f("bondType", e.target.value)}>
                {["NCD", "Tax Free Bond", "Govt Bond", "Corporate Bond", "SGBs"].map(c => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Security Name" col="1 / -1"><NoNumbersInput value={form.securityName} onChange={v => f("securityName", v)} placeholder="Bond name" /></Field>
            <Field label="Value at Cost (₹)"><IndianNumberInput value={form.valueAtCost} onChange={value => f("valueAtCost", value)} placeholder="0.00" /></Field>
            <Field label="Value at Market (₹)"><IndianNumberInput value={form.valueAtMarket} onChange={value => f("valueAtMarket", value)} placeholder="0.00" /></Field>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <button className="btn btn-secondary" onClick={() => { setShowModal(false); setEditing(null); }}>Cancel</button>
            <button className="btn btn-primary" onClick={save}><Icon name="save" /> Save</button>
          </div>
        </Modal>
      )}
      {confirm && <ConfirmDialog msg="Delete this bond?" onConfirm={() => del(confirm)} onCancel={() => setConfirm(null)} />}
    </SectionWrap>
  );
};

// ─── PROPERTY ──────────────────────────────────────────────────────────────────
const PropertySection = ({ owners, showToast }) => {
  const [data, setData] = useState(() => DB.get("property"));
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [errors, setErrors] = useState([]);
  const blank = { owner_id: "", propertyName: "", type: "Residential", location: "", purchaseDate: today(), purchaseValue: "", marketValue: "", area: "", areaUnit: "sq ft" };
  const [form, setForm] = useState(blank);
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const total = data.reduce((s, r) => s + Number(r.marketValue || 0), 0);

  // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners.length === 1 && !editing && !form.owner_id) {
      setForm(f => ({ ...f, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]);

  const save = async () => {
    // Clear previous errors
    setErrors([]);

    // Validate required fields
    const validation = validateForm(form, ['owner_id', 'propertyName', 'type', 'location', 'purchaseDate', 'purchaseValue', 'marketValue']);
    if (!validation.valid) {
      setErrors(validation.errors);
      showToast("Please fill all required fields", "error");
      return;
    }

    // Check for duplicate Property Name
    if (isDuplicate(data, 'propertyName', form.propertyName, editing?.id)) {
      setErrors(['Property with same name already exists']);
      showToast("Duplicate property entry detected", "error");
      return;
    }

    // Validate positive numbers
    const numErrors = validatePositiveNumbers(form, ['purchaseValue', 'marketValue', 'area']);
    if (numErrors.length > 0) {
      setErrors(numErrors);
      showToast("Numeric values should be positive and > 0", "error");
      return;
    }

    // All validations passed - save the record
    const updated = editing ? data.map(r => r.id === editing.id ? { ...form, id: editing.id } : r) : [...data, { ...form, id: genId() }];
    DB.set("property", updated); setData(updated); 
    setShowModal(false); setEditing(null); setErrors([]); setForm(blank);
    showToast("Property saved!", "success");
  }
  const del = (id) => { const u = data.filter(r => r.id !== id); DB.set("property", u); setData(u); setConfirm(null); showToast("Record deleted", "success"); };

  const cols = [
    { key: "propertyName", label: "Property", render: v => <b>{v}</b> },
    { key: "type", label: "Type", render: v => <span className="badge badge-gold">{v}</span> },
    { key: "owner_id", label: "Owner", render: v => <span className="owner-chip"><Icon name="user" size={10} />{ownerName(v, owners)}</span> },
    { key: "location", label: "Location" },
    { key: "area", label: "Area", render: (v, r) => v ? `${v} ${r.areaUnit}` : "—" },
    { key: "purchaseValue", label: "Purchase Value", render: v => <span className="mono">{fmtCurr(v)}</span> },
    { key: "marketValue", label: "Market Value", render: v => <span className="mono" style={{ color: theme.accentGreen }}>{fmtCurr(v)}</span> },
  ];

  const propertyImportFields = [
    { key: "propertyName", label: "Property Name", example: "Home - Koramangala" },
    { key: "type", label: "Type", example: "Residential" },
    { key: "location", label: "Location", example: "Bangalore, Karnataka" },
    { key: "area", label: "Area", example: "1500" },
    { key: "areaUnit", label: "Area Unit", example: "sq ft" },
    { key: "purchaseDate", label: "Purchase Date", example: "2018-06-01" },
    { key: "purchaseValue", label: "Purchase Value", example: "7500000" },
    { key: "marketValue", label: "Market Value", example: "12000000" },
  ];

  const handlePropertyImport = async (finalData, stats) => {
  await DB.set("property", finalData);
  setData(finalData);
  showToast(`✅ ${stats.imported} new, ${stats.updated} updated!`, "success");
};

  return (
    <SectionWrap title="Property" icon="property" onAdd={() => { setEditing(null); setForm(blank); setShowModal(true); }} total={total} totalLabel="Total Market Value"
      importCfg={{ 
        onImport: handlePropertyImport, 
        fields: propertyImportFields, 
        sectionName: "Property",
        owners: owners,
        existingData: data,
        uniqueKey: "propertyName"  // ← Property Name is unique key
      }}>
      <DataTable cols={cols} rows={data} onEdit={r => { setEditing(r); setForm(r); setErrors([]); setShowModal(true); }} onDelete={id => setConfirm(id)} />
      {showModal && (
        <Modal title={editing ? "Edit Property" : "Add Property"} onClose={() => { setShowModal(false); setEditing(null); setErrors([]); }} wide>
           {/* Error Display */}
          {errors.length > 0 && (
            <div style={{ 
              marginBottom: 16, 
              padding: 12, 
              background: theme.accentRed + "22", 
              border: `1px solid ${theme.accentRed}44`, 
              borderRadius: 8 
            }}>
              {errors.map((err, i) => (
                <div key={i} style={{ fontSize: 13, color: theme.accentRed, marginBottom: i < errors.length - 1 ? 4 : 0 }}>
                  • {err}
                </div>
              ))}
            </div>
          )}

          <div className="form-grid form-grid-2">
            <Field label="Property Name"><NoNumbersInput value={form.propertyName} onChange={v => f("propertyName", v)} placeholder="e.g., Home, Plot 42" /></Field>
            <Field label="Type">
              <select value={form.type} onChange={e => f("type", e.target.value)}>
                {["Residential", "Commercial", "Agricultural", "Industrial", "Plot/Land"].map(c => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Owner"><OwnerSelect value={form.owner_id} onChange={v => f("owner_id", v)} owners={owners} /></Field>
            <Field label="Location"><NoNumbersInput value={form.location} onChange={v => f("location", v)} placeholder="City, State" /></Field>
            <Field label="Area">
              <div style={{ display: "flex", gap: 8 }}>
                <IndianNumberInput value={form.area} onChange={value => f("area", value)} placeholder="1200" />
                <select value={form.areaUnit} onChange={e => f("areaUnit", e.target.value)} style={{ width: 90 }}>
                  {["sq ft", "sq m", "acres", "cents"].map(u => <option key={u}>{u}</option>)}
                </select>
              </div>
            </Field>
            <Field label="Purchase Date"><input type="date" value={form.purchaseDate} onChange={e => f("purchaseDate", e.target.value)} /></Field>
            <Field label="Purchase Value (₹)"><IndianNumberInput value={form.purchaseValue} onChange={value => f("purchaseValue", value)} placeholder="0.00" /></Field>
            <Field label="Current Market Value (₹)"><IndianNumberInput value={form.marketValue} onChange={value => f("marketValue", value)} placeholder="0.00" /></Field>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <button className="btn btn-secondary" onClick={() => { setShowModal(false); setEditing(null); }}>Cancel</button>
            <button className="btn btn-primary" onClick={save}><Icon name="save" /> Save</button>
          </div>
        </Modal>
      )}
      {confirm && <ConfirmDialog msg="Delete this property?" onConfirm={() => del(confirm)} onCancel={() => setConfirm(null)} />}
    </SectionWrap>
  );
};

// ─── LOANS ─────────────────────────────────────────────────────────────────────
const LoansSection = ({ owners, showToast }) => {
  const [data, setData] = useState(() => DB.get("loans"));
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [errors, setErrors] = useState([]);
  const blank = { owner_id: "", loanType: "Home Loan", lender: "", accountNo: "", principal: "", outstanding: "", rate: "", emi: "", startDate: today(), endDate: "", tenure: "" };
  const [form, setForm] = useState(blank);
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const total = data.reduce((s, r) => s + Number(r.outstanding || 0), 0);

  // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners.length === 1 && !editing && !form.owner_id) {
      setForm(f => ({ ...f, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]);

  const save = async () => {
    // Clear previous errors
    setErrors([]);

    // Validate required fields
    const validation = validateForm(form, ['owner_id', 'loanType', 'lender', 'accountNo', 'principal', 'outstanding', 'rate', 'emi', 'startDate']);
    if (!validation.valid) {
      setErrors(validation.errors);
      showToast("Please fill all required fields", "error");
      return;
    }

    // Check for duplicate Account No
    if (isDuplicate(data, 'accountNo', form.accountNo, editing?.id)) {
      setErrors(['Loan with same Account No already exists']);
      showToast("Duplicate loan entry detected", "error");
      return;
    }

    // Validate positive numbers
    const numErrors = validatePositiveNumbers(form, ['principal', 'outstanding', 'rate', 'emi', 'tenure']);
    if (numErrors.length > 0) {
      setErrors(numErrors);
      showToast("Numeric values should be positive ", "error");
      return;
    }

    // All validations passed - save the record
    const updated = editing ? data.map(r => r.id === editing.id ? { ...form, id: editing.id } : r) : [...data, { ...form, id: genId() }];
    DB.set("loans", updated); setData(updated); 
    setShowModal(false); setEditing(null); setErrors([]); setForm(blank);
    showToast("Loan saved!", "success");
  }
  const del = (id) => { const u = data.filter(r => r.id !== id); DB.set("loans", u); setData(u); setConfirm(null); showToast("Record deleted", "success"); };

  const cols = [
    { key: "loanType", label: "Type", render: v => <span className="badge badge-red">{v}</span> },
    { key: "lender", label: "Lender" },
    { key: "owner_id", label: "Owner", render: v => <span className="owner-chip"><Icon name="user" size={10} />{ownerName(v, owners)}</span> },
    { key: "principal", label: "Principal", render: v => <span className="mono">{fmtCurr(v)}</span> },
    { key: "outstanding", label: "Outstanding", render: v => <span className="mono" style={{ color: theme.accentRed }}>{fmtCurr(v)}</span> },
    { key: "rate", label: "Rate", render: v => <span className="badge badge-gold">{v}%</span> },
    { key: "emi", label: "EMI", render: v => <span className="mono">{fmtCurr(v)}</span> },
    { key: "endDate", label: "End Date" },
  ];

  const loanImportFields = [
    { key: "loanType", label: "Loan Type", example: "Home Loan" },
    { key: "lender", label: "Lender", example: "HDFC Bank" },
    { key: "accountNo", label: "Account / Loan No", example: "HL-98765432" },
    { key: "principal", label: "Principal Amount", example: "5000000" },
    { key: "outstanding", label: "Outstanding Amount", example: "4200000" },
    { key: "rate", label: "Interest Rate (%)", example: "8.75" },
    { key: "emi", label: "EMI Amount", example: "45000" },
    { key: "tenure", label: "Tenure (months)", example: "240" },
    { key: "startDate", label: "Start Date", example: "2022-04-01" },
    { key: "endDate", label: "End Date", example: "2042-04-01" },
  ];
  const handleLoanImport = (rows) => {
    const updated = [...data, ...rows];
    DB.set("loans", updated); setData(updated);
    showToast(`${rows.length} loans imported!`, "success");
  };

  return (
    <SectionWrap title="Loans & EMI" icon="loan" onAdd={() => { setEditing(null); setForm(blank); setShowModal(true); }} total={total} totalLabel="Total Outstanding"
      importCfg={{ 
        onImport: handleLoanImport, 
        fields: loanImportFields, 
        sectionName: "Loans",
        owners: owners,
        existingData: data,
        uniqueKey: "accountNo"  // ← Account Number is unique key
      }}>
      <DataTable cols={cols} rows={data} onEdit={r => { setEditing(r); setForm(r); setErrors([]); setShowModal(true); }} onDelete={id => setConfirm(id)} />
      {showModal && (
        <Modal title={editing ? "Edit Loan" : "Add Loan"} onClose={() => { setShowModal(false); setEditing(null); setErrors([]); }} wide>
           {/* Error Display */}
          {errors.length > 0 && (
            <div style={{ 
              marginBottom: 16, 
              padding: 12, 
              background: theme.accentRed + "22", 
              border: `1px solid ${theme.accentRed}44`, 
              borderRadius: 8 
            }}>
              {errors.map((err, i) => (
                <div key={i} style={{ fontSize: 13, color: theme.accentRed, marginBottom: i < errors.length - 1 ? 4 : 0 }}>
                  • {err}
                </div>
              ))}
            </div>
          )}

          <div className="form-grid form-grid-3">
            <Field label="Loan Type">
              <select value={form.loanType} onChange={e => f("loanType", e.target.value)}>
                {["Home Loan", "Car Loan", "Personal Loan", "Education Loan", "Business Loan", "Gold Loan", "Loan Against Property"].map(c => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Lender"><NoNumbersInput value={form.lender} onChange={v => f("lender", v)} placeholder="Bank/NBFC name" /></Field>
            <Field label="Owner"><OwnerSelect value={form.owner_id} onChange={v => f("owner_id", v)} owners={owners} /></Field>
            <Field label="Account / Loan No."><input value={form.accountNo} onChange={e => f("accountNo", e.target.value)} placeholder="Loan account number" /></Field>
            <Field label="Principal Amount (₹)"><IndianNumberInput value={form.principal} onChange={value => f("principal", value)} placeholder="0.00" /></Field>
            <Field label="Outstanding (₹)"><IndianNumberInput value={form.outstanding} onChange={value => f("outstanding", value)} placeholder="0.00" /></Field>
            <Field label="Interest Rate (%)"><IndianNumberInput value={form.rate} onChange={value => f("rate", value)} placeholder="8.5" /></Field>
            <Field label="EMI (₹)"><IndianNumberInput value={form.emi} onChange={value => f("emi", value)} placeholder="0.00" /></Field>
            <Field label="Tenure (months)"><IndianNumberInput value={form.tenure} onChange={value => f("tenure", value)} placeholder="120" /></Field>
            <Field label="Start Date"><input type="date" value={form.startDate} onChange={e => f("startDate", e.target.value)} /></Field>
            <Field label="End Date"><input type="date" value={form.endDate} onChange={e => f("endDate", e.target.value)} /></Field>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <button className="btn btn-secondary" onClick={() => { setShowModal(false); setEditing(null); }}>Cancel</button>
            <button className="btn btn-primary" onClick={save}><Icon name="save" /> Save</button>
          </div>
        </Modal>
      )}
      {confirm && <ConfirmDialog msg="Delete this loan?" onConfirm={() => del(confirm)} onCancel={() => setConfirm(null)} />}
    </SectionWrap>
  );
};

// ─── INSURANCE ─────────────────────────────────────────────────────────────────
const InsuranceSection = ({ owners, showToast }) => {
  const [data, setData] = useState(() => DB.get("insurance"));
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [errors, setErrors] = useState([]);
  const blank = { owner_id: "", policyNo: "", insurer: "", type: "Term Life", planName: "", sumAssured: "", premium: "", premiumFreq: "Annual", startDate: today(), endDate: "", nominee: "" };
  const [form, setForm] = useState(blank);
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));

  // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners.length === 1 && !editing && !form.owner_id) {
      setForm(f => ({ ...f, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]);

  const save = async () => {
    // Clear previous errors
    setErrors([]);

    // Validate required fields
    const validation = validateForm(form, ['owner_id', 'policyNo', 'insurer', 'type', 'planName', 'sumAssured', 'premium', 'premiumFreq', 'startDate']);
    if (!validation.valid) {
      setErrors(validation.errors);
      showToast("Please fill all required fields", "error");
      return;
    }

    // Check for duplicate Policy No
    if (isDuplicate(data, ['policyNo', 'insurer'], [form.policyNo, form.insurer], editing?.id)) {
      setErrors(['Insurance policy with same Policy No already exists']);
      showToast("Duplicate insurance policy detected", "error");
      return;
    }
    
    // Validate positive numbers
    const numErrors = validatePositiveNumbers(form, ['sumAssured', 'premium']);
    if (numErrors.length > 0) {
      setErrors(numErrors);
      showToast("Numeric values should be positive ", "error");
      return;
    }

    // All validations passed - save the record
    const updated = editing ? data.map(r => r.id === editing.id ? { ...form, id: editing.id } : r) : [...data, { ...form, id: genId() }];
    DB.set("insurance", updated); setData(updated); 
    setShowModal(false); setEditing(null); setErrors([]); setForm(blank);
    showToast("Insurance policy saved!", "success");
  }
  const del = (id) => { const u = data.filter(r => r.id !== id); DB.set("insurance", u); setData(u); setConfirm(null); showToast("Record deleted", "success"); };

  const cols = [
    { key: "insurer", label: "Insurer" },
    { key: "type", label: "Type", render: v => <span className="badge badge-blue">{v}</span> },
    { key: "planName", label: "Plan" },
    { key: "owner_id", label: "Owner", render: v => <span className="owner-chip"><Icon name="user" size={10} />{ownerName(v, owners)}</span> },
    { key: "policyNo", label: "Policy No." },
    { key: "sumAssured", label: "Sum Assured", render: v => <span className="mono" style={{ color: theme.accentGreen }}>{fmtCurr(v)}</span> },
    { key: "premium", label: "Premium", render: (v, r) => <span className="mono">{fmtCurr(v)}/{r.premiumFreq}</span> },
    { key: "nominee", label: "Nominee" },
    { key: "endDate", label: "Maturity" },
  ];

  const insuranceImportFields = [
    { key: "insurer", label: "Insurer", example: "LIC of India" },
    { key: "type", label: "Policy Type", example: "Term Life" },
    { key: "planName", label: "Plan Name", example: "Jeevan Amar" },
    { key: "policyNo", label: "Policy No", example: "987654321" },
    { key: "nominee", label: "Nominee", example: "Spouse" },
    { key: "sumAssured", label: "Sum Assured", example: "10000000" },
    { key: "premium", label: "Premium Amount", example: "25000" },
    { key: "premiumFreq", label: "Premium Frequency", example: "Annual" },
    { key: "startDate", label: "Start Date", example: "2020-01-01" },
    { key: "endDate", label: "End / Maturity Date", example: "2050-01-01" },
  ];
  const handleInsuranceImport1 = (rows) => {
    const updated = [...data, ...rows];
    DB.set("insurance", updated); setData(updated);
    showToast(`${rows.length} policies imported!`, "success");
  };

  const handleInsuranceImport = async (finalData, stats) => {
    await DB.set("insurance", finalData);
    setData(finalData);
    showToast(`✅ ${stats.imported} new, ${stats.updated} updated!`, "success");
  };

  return (
    <SectionWrap title="Insurance" icon="insurance" onAdd={() => { setEditing(null); setForm(blank); setShowModal(true); }} total={data.reduce((s, r) => s + Number(r.sumAssured || 0), 0)} totalLabel="Total Sum Assured"
      importCfg={{ 
        onImport: handleInsuranceImport, 
        fields: insuranceImportFields, 
        sectionName: "Insurance",
        owners: owners,
        existingData: data,
        uniqueKey: "policyNo"  // ← Policy Number is unique key
      }}>
      <DataTable cols={cols} rows={data} onEdit={r => { setEditing(r); setForm(r); setErrors([]); setShowModal(true); }} onDelete={id => setConfirm(id)} />
      {showModal && (
        <Modal title={editing ? "Edit Policy" : "Add Insurance Policy"} onClose={() => { setShowModal(false); setEditing(null); setErrors([]); }} wide>
           {/* Error Display */}
          {errors.length > 0 && (
            <div style={{ 
              marginBottom: 16, 
              padding: 12, 
              background: theme.accentRed + "22", 
              border: `1px solid ${theme.accentRed}44`, 
              borderRadius: 8 
            }}>
              {errors.map((err, i) => (
                <div key={i} style={{ fontSize: 13, color: theme.accentRed, marginBottom: i < errors.length - 1 ? 4 : 0 }}>
                  • {err}
                </div>
              ))}
            </div>
          )}

          <div className="form-grid form-grid-3">
            <Field label="Insurer"><input value={form.insurer} onChange={e => f("insurer", e.target.value)} placeholder="e.g., LIC, HDFC Life" /></Field>
            <Field label="Policy Type">
              <select value={form.type} onChange={e => f("type", e.target.value)}>
                {["Term Life", "Endowment", "ULIP", "Whole Life", "Health", "Motor", "Home", "Travel"].map(c => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Plan Name"><input value={form.planName} onChange={e => f("planName", e.target.value)} placeholder="Plan name" /></Field>
            <Field label="Policy No."><input value={form.policyNo} onChange={e => f("policyNo", e.target.value)} placeholder="Policy number" /></Field>
            <Field label="Owner"><OwnerSelect value={form.owner_id} onChange={v => f("owner_id", v)} owners={owners} /></Field>
            <Field label="Nominee"><input value={form.nominee} onChange={e => f("nominee", e.target.value)} placeholder="Nominee name" /></Field>
            <Field label="Sum Assured (₹)"><IndianNumberInput value={form.sumAssured} onChange={value => f("sumAssured", value)} placeholder="0.00" /></Field>
            <Field label="Premium (₹)"><IndianNumberInput value={form.premium} onChange={value => f("premium", value)} placeholder="0.00" /></Field>
            <Field label="Frequency">
              <select value={form.premiumFreq} onChange={e => f("premiumFreq", e.target.value)}>
                {["Monthly", "Quarterly", "Semi-Annual", "Annual", "Single"].map(c => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Start Date"><input type="date" value={form.startDate} onChange={e => f("startDate", e.target.value)} /></Field>
            <Field label="End / Maturity Date"><input type="date" value={form.endDate} onChange={e => f("endDate", e.target.value)} /></Field>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <button className="btn btn-secondary" onClick={() => { setShowModal(false); setEditing(null); }}>Cancel</button>
            <button className="btn btn-primary" onClick={save}><Icon name="save" /> Save</button>
          </div>
        </Modal>
      )}
      {confirm && <ConfirmDialog msg="Delete this policy?" onConfirm={() => del(confirm)} onCancel={() => setConfirm(null)} />}
    </SectionWrap>
  );
};

// ─── REPORTS & EXPORT ───────────────────────────────────────────────────────────────────
const ReportsSection = ({ owners, setOwners, showToast }) => {  // ← ADD setOwners
  const exportAll = () => {
    const allData = {
      exportDate: new Date().toISOString(),
      version: "2.0",
      owners: DB.get("owners"),           // Export owners with IDs
      savings: DB.get("savings"),
      fd: DB.get("fd"),
      stocks: DB.get("stocks"),
      mf: DB.get("mf"),
      retirals: DB.get("retirals"),
      bonds: DB.get("bonds"),
      commodities: DB.get("commodities"),
      pms: DB.get("pms"),
      property: DB.get("property"),
      loans: DB.get("loans"),
      insurance: DB.get("insurance"),
      snapshots: DB.get("snapshots"),
    };

    const blob = new Blob([JSON.stringify(allData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MyCFO_Export_${fmtDate(today()).replace(/\//g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Data exported successfully!", "success");
  };

  const importAll = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const imported = JSON.parse(ev.target.result);
        
        // STEP 1: Import owners FIRST (preserves IDs)
        if (imported.owners && Array.isArray(imported.owners)) {
          await DB.set("owners", imported.owners);
          setOwners(imported.owners);  // ← UPDATE STATE IMMEDIATELY
          console.log("✅ Imported owners:", imported.owners);
        } else {
          console.warn("⚠️ No owners found in import file");
        }

        // STEP 2: Then import all other sections
        const sections = [
          "savings", "fd", "stocks", "mf", "retirals", "bonds",
          "commodities", "pms", "property", "loans", "insurance", "snapshots"
        ];
        
        for (const section of sections) {
          if (imported[section] && Array.isArray(imported[section])) {
            await DB.set(section, imported[section]);
            console.log(`✅ Imported ${section}:`, imported[section].length, "records");
          }
        }

        showToast("✅ Data imported successfully! Refreshing page...", "success");
        
        // Reload page to refresh all sections
        setTimeout(() => window.location.reload(), 2000);
      } catch (err) {
        console.error("Import error:", err);
        showToast("❌ Import failed: " + err.message, "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const clearAll = async () => {
    if (!confirm("⚠️ This will DELETE ALL DATA permanently. Are you sure?")) return;
    
    const sections = [
      "owners", "savings", "fd", "stocks", "mf", "retirals", "bonds",
      "commodities", "pms", "property", "loans", "insurance", "snapshots"
    ];
    
    for (const section of sections) {
      await DB.set(section, []);
    }
    
    // Clear owners state
    setOwners([]);
    
    showToast("All data cleared! Refreshing...", "success");
    setTimeout(() => window.location.reload(), 1000);
  };

  // ... rest of ReportsSection (summary calculations, UI)
  
  const totalSavings = DB.get("savings").reduce((s, r) => s + Number(r.balance || 0), 0);
  const totalFD = DB.get("fd").reduce((s, r) => s + Number(r.principal || 0), 0);
  const totalStocks = DB.get("stocks").reduce((s, r) => s + (Number(r.qty || 0) * Number(r.cmp || 0)), 0);
  const totalMF = DB.get("mf").reduce((s, r) => s + Number(r.marketValue || 0), 0);
  const totalRetirals = DB.get("retirals").reduce((s, r) => s + Number(r.currentAmount || 0), 0);
  const totalBonds = DB.get("bonds").reduce((s, r) => s + Number(r.valueAtMarket || 0), 0);
  const totalCommodities = DB.get("commodities").reduce((s, r) => s + Number(r.amount || 0), 0);
  const totalPMS = DB.get("pms").reduce((s, r) => s + Number(r.currentAmount || 0), 0);
  const totalProperty = DB.get("property").reduce((s, r) => s + Number(r.marketValue || 0), 0);
  const totalLoans = DB.get("loans").reduce((s, r) => s + Number(r.outstanding || 0), 0);

  const totalAssets = totalSavings + totalFD + totalStocks + totalMF + totalRetirals + totalBonds + totalCommodities + totalPMS + totalProperty;
  const netWorth = totalAssets - totalLoans;

  const summaryData = [
    { category: "Savings Accounts", amount: totalSavings, type: "asset" },
    { category: "Fixed Deposits", amount: totalFD, type: "asset" },
    { category: "Stocks", amount: totalStocks, type: "asset" },
    { category: "Mutual Funds", amount: totalMF, type: "asset" },
    { category: "Retirement Accounts", amount: totalRetirals, type: "asset" },
    { category: "Bonds", amount: totalBonds, type: "asset" },
    { category: "Commodities", amount: totalCommodities, type: "asset" },
    { category: "PMS/Alternative", amount: totalPMS, type: "asset" },
    { category: "Property", amount: totalProperty, type: "asset" },
    { category: "Loans", amount: totalLoans, type: "liability" },
  ];

  return (
    <SectionWrap title="Reports & Export" icon="report">
      {/* Summary Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 24 }}>
        <div className="stat-card" style={{ borderLeft: `3px solid ${theme.accent}` }}>
          <div className="stat-label">Net Worth</div>
          <div className="stat-value" style={{ color: theme.accent }}>{fmtCurr(netWorth, true)}</div>
        </div>
        <div className="stat-card" style={{ borderLeft: `3px solid ${theme.accentGreen}` }}>
          <div className="stat-label">Total Assets</div>
          <div className="stat-value" style={{ color: theme.accentGreen }}>{fmtCurr(totalAssets, true)}</div>
        </div>
        <div className="stat-card" style={{ borderLeft: `3px solid ${theme.accentRed}` }}>
          <div className="stat-label">Total Liabilities</div>
          <div className="stat-value" style={{ color: theme.accentRed }}>{fmtCurr(totalLoans, true)}</div>
        </div>
      </div>

      {/* Summary Table */}
      <div style={{ marginBottom: 24 }}>
        <h3 className="syne" style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Portfolio Summary</h3>
        <div style={{ overflowX: "auto", borderRadius: 12, border: `1px solid ${theme.border}` }}>
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th>Type</th>
                <th style={{ textAlign: "right" }}>Amount</th>
                <th style={{ textAlign: "right" }}>% of Total</th>
              </tr>
            </thead>
            <tbody>
              {summaryData.filter(d => d.amount > 0).map((row, i) => (
                <tr key={i}>
                  <td>{row.category}</td>
                  <td>
                    <span className={row.type === "asset" ? "badge badge-green" : "badge badge-red"}>
                      {row.type === "asset" ? "Asset" : "Liability"}
                    </span>
                  </td>
                  <td style={{ textAlign: "right" }} className="mono">{fmtCurr(row.amount)}</td>
                  <td style={{ textAlign: "right" }} className="mono">
                    {fmtPct((row.amount / totalAssets) * 100)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Export/Import Actions */}
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="card">
          <h3 className="syne" style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>📤 Export Data</h3>
          <p style={{ fontSize: 13, color: theme.textMuted, marginBottom: 12 }}>
            Download all your financial data including family members as a JSON file for backup.
          </p>
          <button className="btn btn-primary" onClick={exportAll}>
            <Icon name="download" /> Export All Data
          </button>
        </div>

        <div className="card">
          <h3 className="syne" style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>📥 Import Data</h3>
          <p style={{ fontSize: 13, color: theme.textMuted, marginBottom: 12 }}>
            Import previously exported data. This will REPLACE all current data.
          </p>
          <input
            type="file"
            accept=".json"
            onChange={importAll}
            style={{ display: "none" }}
            id="import-file"
          />
          <label htmlFor="import-file" className="btn btn-secondary" style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Icon name="upload" /> Import Data
          </label>
        </div>

        <div className="card" style={{ borderLeft: `3px solid ${theme.accentRed}` }}>
          <h3 className="syne" style={{ fontSize: 16, fontWeight: 700, marginBottom: 8, color: theme.accentRed }}>
            ⚠️ Clear All Data
          </h3>
          <p style={{ fontSize: 13, color: theme.textMuted, marginBottom: 12 }}>
            Permanently delete all data including family members. This cannot be undone!
          </p>
          <button className="btn btn-danger" onClick={clearAll}>
            <Icon name="del" /> Clear All Data
          </button>
        </div>
      </div>
    </SectionWrap>
  );
};



// ─── RETIREMENT PLANNER ─────────────────────────────────────────────────────────
const RetirementSection = () => {
  const cfg = DB.getObj("retirement_cfg", { currentAge: 35, retireAge: 60, lifeExp: 85, monthlyExpenses: 50000, monthlyIncome: 150000, expectedReturn: 10, inflation: 6, currentNetWorth: 0 });
  const [form, setForm] = useState(cfg);
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const [result, setResult] = useState(null);

  const calc = () => {
    const yearsToRetire = form.retireAge - form.currentAge;
    const retireYears = form.lifeExp - form.retireAge;
    const r = form.expectedReturn / 100;
    const inf = form.inflation / 100;

    const futureMonthlySavings = (form.monthlyIncome - form.monthlyExpenses);
    const annualSavings = futureMonthlySavings * 12;
    const realReturn = (1 + r) / (1 + inf) - 1;

    // FV of current net worth
    const fvCurrentNW = (Number(form.currentNetWorth) || 0) * Math.pow(1 + r, yearsToRetire);

    // FV of annual savings
    const fvSavings = annualSavings * ((Math.pow(1 + r, yearsToRetire) - 1) / r);

    // Corpus at retirement
    const corpus = fvCurrentNW + fvSavings;

    // Monthly expense at retirement (inflation adjusted)
    const monthlyExpRetire = form.monthlyExpenses * Math.pow(1 + inf, yearsToRetire);

    // Required corpus
    const annualExpRetire = monthlyExpRetire * 12;
    const reqCorpus = annualExpRetire * ((1 - Math.pow(1 + realReturn, -retireYears)) / realReturn);

    const surplus = corpus - reqCorpus;

    DB.setObj("retirement_cfg", form);
    setResult({ corpus, reqCorpus, surplus, monthlyExpRetire, fvCurrentNW, fvSavings, yearsToRetire, retireYears });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <h1 className="syne" style={{ fontSize: 24, fontWeight: 800 }}>🎯 Retirement Planner</h1>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <div className="card">
          <div className="section-title" style={{ marginBottom: 20 }}>Planning Parameters</div>
          <div className="form-grid form-grid-2">
            <Field label="Current Age"><IndianNumberInput value={form.currentAge} onChange={value => f("currentAge", Number(value || 0))} /></Field>
            <Field label="Retirement Age"><IndianNumberInput value={form.retireAge} onChange={value => f("retireAge", Number(value || 0))} /></Field>
            <Field label="Life Expectancy"><IndianNumberInput value={form.lifeExp} onChange={value => f("lifeExp", Number(value || 0))} /></Field>
            <Field label="Expected Return (%)"><IndianNumberInput value={form.expectedReturn} onChange={value => f("expectedReturn", Number(value || 0))} /></Field>
            <Field label="Inflation (%)"><IndianNumberInput value={form.inflation} onChange={value => f("inflation", Number(value || 0))} /></Field>
            <Field label="Monthly Income (₹)"><IndianNumberInput value={form.monthlyIncome} onChange={value => f("monthlyIncome", Number(value || 0))} /></Field>
            <Field label="Monthly Expenses (₹)"><IndianNumberInput value={form.monthlyExpenses} onChange={value => f("monthlyExpenses", Number(value || 0))} /></Field>
            <Field label="Current Net Worth (₹)"><IndianNumberInput value={form.currentNetWorth} onChange={value => f("currentNetWorth", Number(value || 0))} /></Field>
          </div>
          <button className="btn btn-primary" style={{ marginTop: 20, width: "100%" }} onClick={calc}>📊 Calculate Retirement Projections</button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {result ? (
            <>
              <div className="card" style={{ borderTop: `3px solid ${result.surplus >= 0 ? theme.accentGreen : theme.accentRed}` }}>
                <div className="stat-label">Retirement Status</div>
                <div style={{ fontSize: 28, fontWeight: 800, fontFamily: "Times New Roman, serif", color: result.surplus >= 0 ? theme.accentGreen : theme.accentRed, marginTop: 8 }}>
                  {result.surplus >= 0 ? "✅ On Track" : "⚠️ Shortfall"}
                </div>
                <div style={{ fontSize: 14, color: theme.textMuted, marginTop: 4 }}>
                  {result.surplus >= 0 ? "Surplus" : "Deficit"}: <span className="mono">{fmtCurr(Math.abs(result.surplus), true)}</span>
                </div>
              </div>

              {[
                { l: "Projected Corpus at Retirement", v: result.corpus, c: theme.accent },
                { l: "Required Corpus (Inflation-adj.)", v: result.reqCorpus, c: theme.accentGold },
                { l: "FV of Current Net Worth", v: result.fvCurrentNW, c: theme.accentGreen },
                { l: "FV of Future Savings", v: result.fvSavings, c: "#A78BFA" },
                { l: "Monthly Expense at Retirement", v: result.monthlyExpRetire, c: theme.textMuted },
              ].map(r => (
                <div key={r.l} className="stat-card">
                  <div className="stat-label">{r.l}</div>
                  <div className="stat-value" style={{ color: r.c, fontSize: 18, marginTop: 6 }}>{fmtCurr(r.v, true)}</div>
                </div>
              ))}

              <div className="card">
                <div style={{ fontSize: 13, color: theme.textMuted, marginBottom: 12 }}>TIMELINE</div>
                <div style={{ display: "flex", gap: 20 }}>
                  <div style={{ flex: 1, textAlign: "center" }}>
                    <div style={{ fontSize: 32, fontWeight: 800, fontFamily: "Times New Roman, serif", color: theme.accent }}>{result.yearsToRetire}</div>
                    <div style={{ fontSize: 12, color: theme.textMuted }}>years to retire</div>
                  </div>
                  <div style={{ flex: 1, textAlign: "center" }}>
                    <div style={{ fontSize: 32, fontWeight: 800, fontFamily: "Times New Roman, serif", color: theme.accentGold }}>{result.retireYears}</div>
                    <div style={{ fontSize: 12, color: theme.textMuted }}>years in retirement</div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="card" style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div className="empty-state">
                <div className="empty-icon">🎯</div>
                <div className="empty-text">Fill parameters and click Calculate</div>
                <div className="empty-sub">Get your retirement projection</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ─── COMMODITIES ───────────────────────────────────────────────────────────────
const CommoditiesSection = ({ owners, showToast }) => {
  const [data, setData] = useState(() => DB.get("commodities"));
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [errors, setErrors] = useState([]);
  const blank = { owner_id: "", commodityType: "Gold", grams: "", ratePerGram: "", amount: "" };
  const [form, setForm] = useState(blank);

  // Calculate amount and update form
  const calc = () => {
    const g = Number(form.grams) || 0;
    const r = Number(form.ratePerGram) || 0;
    setForm(f => ({ ...f, amount: g * r }));
  };
  // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners.length === 1 && !editing && !form.owner_id) {
      setForm(f => ({ ...f, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]);

  const save = async () => {
    // Clear previous errors
    setErrors([]);

    // Validate required fields
    const validation = validateForm(form, ['owner_id', 'commodityType', 'grams', 'ratePerGram']);
    if (!validation.valid) {
      setErrors(validation.errors);
      showToast("Please fill all required fields", "error");
      return;
    }

        // Validate positive numbers  
    const numErrors = validatePositiveNumbers(form, ['grams', 'ratePerGram']);
    if (numErrors.length > 0) {
      setErrors(numErrors);
      showToast("Numeric values should be positive and > 0", "error");
      return;
    }

    // Ensure amount is calculated before saving
    const g = Number(form.grams) || 0;
    const r = Number(form.ratePerGram) || 0;
    const amount = g * r;
    
    const recordToSave = { ...form, amount };
    
    const updated = editing 
      ? data.map(row => row.id === editing.id ? { ...recordToSave, id: editing.id } : row) 
      : [...data, { ...recordToSave, id: genId() }];
      
    await DB.set("commodities", updated);
    setData(updated);
    setShowModal(false);
    setEditing(null);
    setForm(blank);
    showToast("Commodity saved!", "success");
  };

  const del = async (id) => {
    const u = data.filter(r => r.id !== id);
    await DB.set("commodities", u);
    setData(u);
    setConfirm(null);
    showToast("Record deleted", "success");
  };

  // CORRECT: Use stored amount field
  const total = data.reduce((s, r) => s + Number(r.amount || 0), 0);

  const cols = [
    { key: "commodityType", label: "Type", render: v => <span className="badge badge-gold">{v}</span> },
    { key: "owner_id", label: "Owner", render: v => <span className="owner-chip"><Icon name="user" size={10} />{ownerName(v, owners)}</span> },
    { key: "grams", label: "Grams", render: v => <span className="mono">{Number(v).toFixed(2)}g</span> },
    { key: "ratePerGram", label: "Rate/Gram", render: v => <span className="mono">₹{Number(v).toLocaleString("en-IN")}</span> },
    { key: "amount", label: "Total Value", render: v => <span className="mono" style={{ color: theme.accentGreen }}>{fmtCurr(v)}</span> },
  ];

  return (
    <SectionWrap title="Commodities" icon="commodity" onAdd={() => { setEditing(null); setForm(blank); setErrors([]); setShowModal(true); }} total={total} totalLabel="Total Value">
      <DataTable cols={cols} rows={data} onEdit={r => { setEditing(r); setForm(r); setErrors([]); setShowModal(true); }} onDelete={id => setConfirm(id)} />
      {showModal && (
        <Modal title={editing ? "Edit Commodity" : "Add Commodity"} onClose={() => { setShowModal(false); setEditing(null); setErrors([]); }} wide>
          {errors.length > 0 && (
            <div style={{ marginBottom: 20, padding: 10, background: theme.accentRed + '20', border: `1px solid ${theme.accentRed}`, borderRadius: 8 }}>
              <div style={{ fontWeight: 600, color: theme.accentRed, marginBottom: 5 }}>Please fix the following errors:</div>
              <ul style={{ margin: 0, paddingLeft: 20, color: theme.accentRed }}>
                {errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            </div>
          )}
          <div className="form-grid form-grid-2">
            <Field label="Owner">
              <OwnerSelect value={form.owner_id} onChange={v => setForm({ ...form, owner_id: v })} owners={owners} />
            </Field>
            <Field label="Commodity Type">
              <select value={form.commodityType} onChange={e => setForm({ ...form, commodityType: e.target.value })} style={errors.some(e => e.includes('Commodity Type')) ? { borderColor: theme.accentRed } : {}}>
                {commodityTypes.map(c => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Grams">
              <input 
                type="number" 
                step="0.01"
                value={form.grams} 
                onChange={e => { 
                  setForm({ ...form, grams: e.target.value }); 
                  // Recalculate on every change
                  setTimeout(calc, 0);
                }} 
                placeholder="0.00"
                style={errors.some(e => e.includes('Grams')) ? { borderColor: theme.accentRed } : {}}
              />
            </Field>
            <Field label="Rate per Gram (₹)">
              <IndianNumberInput 
                value={form.ratePerGram} 
                onChange={value => { 
                  setForm({ ...form, ratePerGram: value }); 
                  // Recalculate on every change
                  setTimeout(calc, 0);
                }} 
                placeholder="0.00"
                style={errors.some(e => e.includes('Rate Per Gram')) ? { borderColor: theme.accentRed } : {}}
              />
            </Field>
              <Field label="Total Amount (₹)" col="1 / -1">
              <div style={{ padding: "8px 12px", background: theme.surfaceAlt, borderRadius: 8, fontFamily: "Times New Roman, serif", fontSize: 16, color: theme.accentGreen }}>
                {fmtCurr(form.amount || 0)}
              </div>
            </Field>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <button className="btn btn-secondary" onClick={() => { setShowModal(false); setEditing(null); }}>Cancel</button>
            <button className="btn btn-primary" onClick={save}><Icon name="save" /> Save</button>
          </div>
        </Modal>
      )}
      {confirm && <ConfirmDialog msg="Delete this commodity?" onConfirm={() => del(confirm)} onCancel={() => setConfirm(null)} />}
    </SectionWrap>
  );
};

// ─── PMS / ALTERNATIVE INVESTMENTS ─────────────────────────────────────────────
const PMSSection = ({ owners, showToast }) => {
  const [data, setData] = useState(() => DB.get("pms"));
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
   const [errors, setErrors] = useState([]);
  const blank = { 
    owner_id: "", investmentType: "PMS", company: "", pmsName: "", 
    investedDate: today(), investedAmount: "", currentAmount: "", 
    gain: "", gainPct: "" 
  };
  const [form, setForm] = useState(blank);

  // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners.length === 1 && !editing && !form.owner_id) {
      setForm(f => ({ ...f, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]);
  
   // Calculate gain and gain percentage
  const calcGain = () => {
    const inv = Number(form.investedAmount) || 0;
    const cur = Number(form.currentAmount) || 0;
    const g = cur - inv;
    const gp = inv > 0 ? (g / inv) * 100 : 0;
    setForm(f => ({ ...f, gain: g, gainPct: gp }));
  };

  const save = async () => {
    
     // Clear previous errors
    setErrors([]);
    const validation = validateForm(form, ['owner_id', 'investmentType', 'company', 'pmsName', 
      'investedDate', 'investedAmount', 'currentAmount']);
    if (!validation.valid) {
      setErrors(validation.errors);
      showToast("Please fill all required fields", "error");
      return;
    }

        // Validate positive numbers  
    const numErrors = validatePositiveNumbers(form, ['investedAmount', 'currentAmount']);
    if (numErrors.length > 0) {
      setErrors(numErrors);
      showToast("Numeric values should be positive and > 0", "error");
      return;
    }
    // Ensure gain is calculated before saving
    const inv = Number(form.investedAmount) || 0;
    const cur = Number(form.currentAmount) || 0;
    const gain = cur - inv;
    const gainPct = inv > 0 ? (gain / inv) * 100 : 0;
    
    const recordToSave = { ...form, gain, gainPct };
    
    const updated = editing 
      ? data.map(row => row.id === editing.id ? { ...recordToSave, id: editing.id } : row) 
      : [...data, { ...recordToSave, id: genId() }];
      
    await DB.set("pms", updated);
    setData(updated);
    setShowModal(false);
    setEditing(null);
    setForm(blank);
    showToast("PMS record saved!", "success");
  };

  const del = async (id) => {
    const u = data.filter(r => r.id !== id);
    await DB.set("pms", u);
    setData(u);
    setConfirm(null);
    showToast("Record deleted", "success");
  };

  const total = data.reduce((s, r) => s + Number(r.currentAmount || 0), 0);

  const cols = [
    { key: "investmentType", label: "Type", render: v => <span className="badge badge-blue">{v}</span> },
    { key: "company", label: "Company" },
    { key: "pmsName", label: "Portfolio Name" },
    { key: "owner_id", label: "Owner", render: v => <span className="owner-chip"><Icon name="user" size={10} />{ownerName(v, owners)}</span> },
    { key: "investedAmount", label: "Invested", render: v => <span className="mono">{fmtCurr(v)}</span> },
    { key: "currentAmount", label: "Current Value", render: v => <span className="mono" style={{ color: theme.accentGreen }}>{fmtCurr(v)}</span> },
    { 
      key: "gain", 
      label: "Gain", 
      render: (v, r) => {
        const g = Number(r.gain) || 0;
        const gp = Number(r.gainPct) || 0;
        return (
          <span className={g >= 0 ? "badge badge-green" : "badge badge-red"}>
            {fmtCurr(g, true)} ({fmtPct(gp)})
          </span>
        );
      }
    },
  ];

  return (
    <SectionWrap 
      title="PMS / Alternative Investments" 
      icon="pms" 
      onAdd={() => { setEditing(null); setForm(blank); setShowModal(true); }} 
      total={total} 
      totalLabel="Current Value"
    >
      <DataTable cols={cols} rows={data} onEdit={r => { setEditing(r); setForm(r); setErrors([]); setShowModal(true); }} onDelete={id => setConfirm(id)} />
      {showModal && (
        
        <Modal title={editing ? "Edit PMS" : "Add PMS Investment"} onClose={() => { setShowModal(false); setEditing(null); }} wide>
          {errors.length > 0 && (
            <div style={{ marginBottom: 20, padding: 10, background: theme.accentRed + '20', border: `1px solid ${theme.accentRed}`, borderRadius: 8 }}>
              <div style={{ fontWeight: 600, color: theme.accentRed, marginBottom: 5 }}>Please fix the following errors:</div>
              <ul style={{ margin: 0, paddingLeft: 20, color: theme.accentRed }}>
                {errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            </div>
          )}
          <div className="form-grid form-grid-3">
            <Field label="Owner">
              <OwnerSelect value={form.owner_id} onChange={v => setForm({ ...form, owner_id: v })} owners={owners} />
            </Field>
            <Field label="Investment Type">
              <select value={form.investmentType} onChange={e => setForm({ ...form, investmentType: e.target.value })}>
                {pmsTypes.map(c => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Company">
              <input value={form.company} onChange={e => setForm({ ...form, company: e.target.value })} placeholder="e.g., Motilal Oswal" />
            </Field>
            <Field label="Portfolio Name">
              <input value={form.pmsName} onChange={e => setForm({ ...form, pmsName: e.target.value })} placeholder="Fund name" />
            </Field>
            <Field label="Invested Date">
              <input type="date" value={form.investedDate} onChange={e => setForm({ ...form, investedDate: e.target.value })} />
            </Field>
            <Field label="Invested Amount (₹)">
              <IndianNumberInput 
                value={form.investedAmount} 
                onChange={value => { 
                  setForm({ ...form, investedAmount: value }); 
                  setTimeout(calcGain, 0);
                }} 
                placeholder="0.00" 
              />
            </Field>
            <Field label="Current Amount (₹)" col="1 / -1">
              <IndianNumberInput 
                value={form.currentAmount} 
                onChange={value => { 
                  setForm({ ...form, currentAmount: value }); 
                  setTimeout(calcGain, 0);
                }} 
                placeholder="0.00" 
              />
            </Field>
            
            {/* Display calculated gain */}
            <Field label="Gain (₹)" col="1 / 2">
              <div style={{ 
                padding: "8px 12px", 
                background: theme.surfaceAlt, 
                borderRadius: 8, 
                fontFamily: "Times New Roman, serif", 
                fontSize: 16, 
                color: (Number(form.gain) || 0) >= 0 ? theme.accentGreen : theme.accentRed 
              }}>
                {fmtCurr(form.gain || 0)}
              </div>
            </Field>
            <Field label="Gain (%)" col="2 / -1">
              <div style={{ 
                padding: "8px 12px", 
                background: theme.surfaceAlt, 
                borderRadius: 8, 
                fontFamily: "Times New Roman, serif", 
                fontSize: 16, 
                color: (Number(form.gainPct) || 0) >= 0 ? theme.accentGreen : theme.accentRed 
              }}>
                {fmtPct(form.gainPct || 0)}
              </div>
            </Field>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <button className="btn btn-secondary" onClick={() => { setShowModal(false); setEditing(null); }}>Cancel</button>
            <button className="btn btn-primary" onClick={save}><Icon name="save" /> Save</button>
          </div>
        </Modal>
      )}
      {confirm && <ConfirmDialog msg="Delete this PMS investment?" onConfirm={() => del(confirm)} onCancel={() => setConfirm(null)} />}
    </SectionWrap>
  );
};

// ─── SNAPSHOTS ─────────────────────────────────────────────────────────────────
const SnapshotsSection = ({ owners, showToast }) => {
  const [data, setData] = useState(() => DB.get("snapshots"));
  const [showModal, setShowModal] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [form, setForm] = useState({ snapshotDate: today(), notes: "" });

  const takeSnapshot = async () => {
    // Load all data
    const savings = DB.get("savings");
    const fds = DB.get("fd");
    const stocks = DB.get("stocks");
    const mfs = DB.get("mf");
    const retirals = DB.get("retirals");
    const bonds = DB.get("bonds");
    const commodities = DB.get("commodities");
    const pms = DB.get("pms");
    const properties = DB.get("property");
    const loans = DB.get("loans");

    // Calculate aggregate totals
    const totalSavings = savings.reduce((s, r) => s + Number(r.balance || 0), 0);
    const totalFD = fds.reduce((s, r) => s + Number(r.principal || 0), 0);
    const totalStocks = stocks.reduce((s, r) => s + (Number(r.qty || 0) * Number(r.cmp || 0)), 0);
    const totalMF = mfs.reduce((s, r) => s + Number(r.marketValue || 0), 0);
    const totalRetirals = retirals.reduce((s, r) => s + Number(r.currentAmount || 0), 0);
    const totalBonds = bonds.reduce((s, r) => s + Number(r.valueAtMarket || 0), 0);
    const totalCommodities = commodities.reduce((s, r) => s + Number(r.amount || 0), 0);
    const totalPMS = pms.reduce((s, r) => s + Number(r.currentAmount || 0), 0);
    const totalProperty = properties.reduce((s, r) => s + Number(r.marketValue || 0), 0);
    const totalLoans = loans.reduce((s, r) => s + Number(r.outstanding || 0), 0);

    const liquidAssets = totalSavings + totalFD + totalStocks + totalMF + totalRetirals + totalBonds + totalCommodities + totalPMS;
    const totalAssets = liquidAssets + totalProperty;
    const netWorth = totalAssets - totalLoans;

    // Calculate by owner
    const byOwner = {};
    owners.forEach(owner => {
      const ownerId = owner.id;
      
      const ownerSavings = savings.filter(x => x.owner_id === ownerId).reduce((s, r) => s + Number(r.balance || 0), 0);
      const ownerFD = fds.filter(x => x.owner_id === ownerId).reduce((s, r) => s + Number(r.principal || 0), 0);
      const ownerStocks = stocks.filter(x => x.owner_id === ownerId).reduce((s, r) => s + (Number(r.qty || 0) * Number(r.cmp || 0)), 0);
      const ownerMF = mfs.filter(x => x.owner_id === ownerId).reduce((s, r) => s + Number(r.marketValue || 0), 0);
      const ownerRetirals = retirals.filter(x => x.owner_id === ownerId).reduce((s, r) => s + Number(r.currentAmount || 0), 0);
      const ownerBonds = bonds.filter(x => x.owner_id === ownerId).reduce((s, r) => s + Number(r.valueAtMarket || 0), 0);
      const ownerCommodities = commodities.filter(x => x.owner_id === ownerId).reduce((s, r) => s + Number(r.amount || 0), 0);
      const ownerPMS = pms.filter(x => x.owner_id === ownerId).reduce((s, r) => s + Number(r.currentAmount || 0), 0);
      const ownerProperty = properties.filter(x => x.owner_id === ownerId).reduce((s, r) => s + Number(r.marketValue || 0), 0);
      const ownerLoans = loans.filter(x => x.owner_id === ownerId).reduce((s, r) => s + Number(r.outstanding || 0), 0);

      const ownerLiquidAssets = ownerSavings + ownerFD + ownerStocks + ownerMF + ownerRetirals + ownerBonds + ownerCommodities + ownerPMS;
      const ownerTotalAssets = ownerLiquidAssets + ownerProperty;
      const ownerNetWorth = ownerTotalAssets - ownerLoans;

      byOwner[ownerId] = {
        ownerName: owner.name,
        netWorth: ownerNetWorth,
        totalAssets: ownerTotalAssets,
        totalLiabilities: ownerLoans,
        savings: ownerSavings,
        fd: ownerFD,
        stocks: ownerStocks,
        mf: ownerMF,
        retirals: ownerRetirals,
        bonds: ownerBonds,
        commodities: ownerCommodities,
        pms: ownerPMS,
        property: ownerProperty,
        loans: ownerLoans,
      };
    });

    // Create snapshot with NEW structure
    const snapshot = {
      id: genId(),
      snapshotDate: form.snapshotDate,
      notes: form.notes,
      totals: {
        netWorth,
        totalAssets,
        totalLiabilities: totalLoans,
        savings: totalSavings,
        fd: totalFD,
        stocks: totalStocks,
        mf: totalMF,
        retirals: totalRetirals,
        bonds: totalBonds,
        commodities: totalCommodities,
        pms: totalPMS,
        property: totalProperty,
        loans: totalLoans,
      },
      byOwner,
    };

    const updated = [...data, snapshot];
    await DB.set("snapshots", updated);
    setData(updated);
    setShowModal(false);
    setForm({ snapshotDate: today(), notes: "" });
    showToast(`Snapshot created for ${fmtDate(form.snapshotDate)}!`, "success");
  };

  const del = async (id) => {
    const u = data.filter(r => r.id !== id);
    await DB.set("snapshots", u);
    setData(u);
    setConfirm(null);
    showToast("Snapshot deleted", "success");
  };

  const cols = [
    { key: "snapshotDate", label: "Date", render: v => <strong>{fmtDate(v)}</strong> },
    { key: "notes", label: "Notes" },
    { 
      key: "totals", 
      label: "Net Worth", 
      render: (v, row) => (
        <span className="mono" style={{ color: theme.accent }}>
          {fmtCurr(row.totals?.netWorth || 0, true)}
        </span>
      )
    },
    { 
      key: "byOwner", 
      label: "Owners", 
      render: (v, row) => (
        <span style={{ fontSize: 12, color: theme.textMuted }}>
          {Object.keys(row.byOwner || {}).length} owner(s)
        </span>
      )
    },
  ];

  return (
    <SectionWrap 
      title="Snapshots" 
      icon="snapshot" 
      onAdd={() => { setForm({ snapshotDate: today(), notes: "" }); setShowModal(true); }}
    >
      <DataTable cols={cols} rows={data} onEdit={() => {}} onDelete={id => setConfirm(id)} />
      
      {showModal && (
        <Modal title="Take Snapshot" onClose={() => setShowModal(false)}>
          <div className="form-grid">
            <Field label="Snapshot Date">
              <input 
                type="date" 
                value={form.snapshotDate} 
                onChange={e => setForm({ ...form, snapshotDate: e.target.value })} 
              />
            </Field>
            <Field label="Notes (optional)">
              <input 
                value={form.notes} 
                onChange={e => setForm({ ...form, notes: e.target.value })} 
                placeholder="e.g., Q1 2025 Financial Review" 
              />
            </Field>
          </div>
          <div style={{ marginTop: 16, padding: 12, background: theme.accent + "15", borderRadius: 8, fontSize: 13 }}>
            📸 This will capture all financial data as of {fmtDate(form.snapshotDate)}, including owner-level breakdown.
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={takeSnapshot}>
              <Icon name="snapshot" /> Take Snapshot
            </button>
          </div>
        </Modal>
      )}
      
      {confirm && <ConfirmDialog msg="Delete this snapshot?" onConfirm={() => del(confirm)} onCancel={() => setConfirm(null)} />}
    </SectionWrap>
  );
};


// ─── SETTINGS ──────────────────────────────────────────────────────────────────
const SettingsSection = ({ showToast }) => {
  const [dbPath, setDbPath] = useState("~/.config/MyCFO/data/mycfo.db");
  const fileRef = useRef();

  useEffect(() => {
    if (isElectron) {
      window.electronAPI.getDbPath().then(p => setDbPath(p));
    }
  }, []);

  const exportData = async () => {
    let data;
    if (isElectron) {
      data = await window.electronAPI.exportAll();
    } else {
      const keys = ["owners","savings","fd","stocks","mf","retirals","bonds","property", "commodities", "pms", "loans","insurance"];
      data = {};
      keys.forEach(k => { data[k] = DB.get(k); });
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `MyCFO_backup_${today()}.json`; a.click();
    URL.revokeObjectURL(url);
    showToast("Data exported successfully!", "success");
  };

  const importData = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (isElectron) {
          const result = await window.electronAPI.importAll(data);
          if (result.success) {
            await DB.loadAll();
            showToast("Data imported! Please navigate away and back to refresh.", "success");
          } else {
            showToast("Import failed: " + result.error, "error");
          }
        } else {
          Object.entries(data).forEach(([k, v]) => DB.set(k, v));
          showToast("Data imported! Please refresh the page.", "success");
        }
      } catch { showToast("Invalid backup file", "error"); }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const clearAll = async () => {
    if (!window.confirm("⚠️ This will delete ALL data. Are you absolutely sure?")) return;
    const keys = ["owners","savings","fd","stocks","mf","retirals","bonds","property", "commodities", "pms", "loans","insurance"];
    if (isElectron) {
      for (const t of keys) {
        const rows = await window.electronAPI.getAll(t);
        for (const row of rows) await window.electronAPI.delete(t, row.id);
        DB._cache[t] = [];
      }
    } else {
      tables.forEach(k => localStorage.removeItem(`mycfo_${k}`));
    }
    showToast("All data cleared. Refreshing...", "success");
    setTimeout(() => window.location.reload(), 1500);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24, maxWidth: 600 }}>
      <h1 className="syne" style={{ fontSize: 24, fontWeight: 800 }}>⚙️ Settings</h1>

      <div className="card">
        <div className="section-title" style={{ marginBottom: 4 }}>About MyCFO</div>
        <div style={{ fontSize: 13, color: theme.textMuted, marginBottom: 16 }}>
          Your personal financial dashboard. All data is stored locally and never leaves your device.
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {[
            { l: "Version", v: "1.0.0" },
            { l: "Storage", v: isElectron ? "SQLite" : "Browser" },
            { l: "Privacy", v: "100% Offline" },
          ].map(r => (
            <div key={r.l} className="stat-card" style={{ flex: 1, minWidth: 120 }}>
              <div className="stat-label">{r.l}</div>
              <div style={{ fontSize: 14, fontWeight: 600, marginTop: 6, color: theme.accentGreen }}>{r.v}</div>
            </div>
          ))}
        </div>
      </div>

      {isElectron && (
        <div className="card">
          <div className="section-title" style={{ marginBottom: 8 }}>Database Location</div>
          <div style={{ fontSize: 12, color: theme.textMuted, marginBottom: 8 }}>Your SQLite database file is stored at:</div>
          <div className="mono" style={{ fontSize: 12, background: theme.surfaceAlt, padding: "10px 14px", borderRadius: 8, border: `1px solid ${theme.border}`, wordBreak: "break-all", color: theme.accent }}>
            {dbPath}
          </div>
          <div style={{ fontSize: 11, color: theme.textMuted, marginTop: 8 }}>
            Back up this file to keep a copy of all your financial data.
          </div>
        </div>
      )}

      <div className="card">
        <div className="section-title" style={{ marginBottom: 4 }}>Data Management</div>
        <div style={{ fontSize: 13, color: theme.textMuted, marginBottom: 16 }}>Export or import your financial data as a JSON backup.</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn btn-secondary" onClick={exportData}><Icon name="download" /> Export Backup (JSON)</button>
          <button className="btn btn-secondary" onClick={() => fileRef.current.click()}><Icon name="upload" /> Import Backup</button>
          <input ref={fileRef} type="file" accept=".json" style={{ display: "none" }} onChange={importData} />
        </div>
      </div>

      <div className="card" style={{ border: `1px solid ${theme.accentRed}44` }}>
        <div className="section-title" style={{ marginBottom: 4, color: theme.accentRed }}>Danger Zone</div>
        <div style={{ fontSize: 13, color: theme.textMuted, marginBottom: 16 }}>This will permanently delete all your financial data. This action cannot be undone.</div>
        <button className="btn btn-danger" onClick={clearAll}>🗑️ Clear All Data</button>
      </div>

      <div className="card">
        <div className="section-title" style={{ marginBottom: 12 }}>CSV Import Format</div>
        <div style={{ fontSize: 13, color: theme.textMuted, lineHeight: 1.8 }}>
          Import CSV files from each section's "Import CSV" button. First row must be headers matching the field names. Date fields should be in YYYY-MM-DD format. Numbers should not include currency symbols or commas.
        </div>
      </div>
    </div>
  );
};

// ─── MAIN APP ──────────────────────────────────────────────────────────────────
export default function App() {
  const [active, setActive] = useState("dashboard");
  const [collapsed, setCollapsed] = useState(false);
  const [owners, setOwners] = useState(() => DB.get("owners"));
  const [toast, setToast] = useState(null);
  const [dbReady, setDbReady] = useState(!isElectron); // in browser: always ready

  // On Electron: load all SQLite data into cache before first render
  useEffect(() => {
    if (!isElectron) return;
    DB.loadAll().then(() => {
      // Re-read owners from now-populated cache
      setOwners(DB.get("owners"));
      setDbReady(true);
    });
  }, []);

  const showToast = (msg, type = "success") => setToast({ msg, type, key: Date.now() });

  const commonProps = { owners, showToast };

  const sections = {
  dashboard: <DashboardNew owners={owners} onNavigateToSection={setActive} />,
  savings: <SavingsSection {...commonProps} />,
  fd: <FDSection {...commonProps} />,
  stocks: <StocksSection {...commonProps} />,
  mf: <MFSection {...commonProps} />,
  retirals: <RetiralsSection {...commonProps} />,
  bonds: <BondsSection {...commonProps} />,
  commodities: <CommoditiesSection {...commonProps} />,  // NEW
  pms: <PMSSection {...commonProps} />,                   // NEW
  property: <PropertySection {...commonProps} />,
  loans: <LoansSection {...commonProps} />,
  insurance: <InsuranceSection {...commonProps} />,
  snapshots: <SnapshotsSection {...commonProps} />,       // NEW
  reports: <ReportsSection />,
  retirement: <RetirementSection />,
  owners: <OwnersSection owners={owners} setOwners={setOwners} />,
  settings: <SettingsSection {...commonProps} />,
};

  return (
    <SectionNavigationContext.Provider value={{ goBack: () => setActive("dashboard") }}>
    <div style={{ display: "flex", height: "100vh", overflow: "hidden", background: theme.bg }}>
      <GlobalStyles />

      {/* Loading splash while SQLite initialises */}
      {!dbReady && (
        <div style={{ position: "fixed", inset: 0, background: theme.bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", zIndex: 9999 }}>
          <div className="syne" style={{ fontSize: 32, fontWeight: 800, color: theme.accent, marginBottom: 12 }}>MyCFO</div>
          <div style={{ fontSize: 14, color: theme.textMuted }}>Loading your financial data…</div>
          <div style={{ marginTop: 24, width: 200, height: 3, background: theme.border, borderRadius: 2, overflow: "hidden" }}>
            <div style={{ height: "100%", background: theme.accent, borderRadius: 2, animation: "loadBar 1.2s ease-in-out infinite" }} />
          </div>
          <style>{`@keyframes loadBar { 0%{width:0;margin-left:0} 50%{width:60%;margin-left:20%} 100%{width:0;margin-left:100%} }`}</style>
        </div>
      )}

      {/* Header & Content Container */}
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', height: '100vh' }}>
        {/* Header */}
        <Header sidebarWidth={0} isElectron={isElectron} onLogoClick={() => setActive("dashboard")} />
        
        {/* Content */}
        <div style={{ marginTop: '64px', flex: 1, overflowY: 'auto', paddingLeft: '64px', paddingRight: '64px', paddingBottom: '64px', paddingTop: '32px' }}>
          {sections[active] || <div className="empty-state"><div className="empty-icon">🚧</div><div className="empty-text">Coming soon</div></div>}
        </div>
        <EdgeBackButton show={active !== 'dashboard'} />
      </div>
      {toast && <Toast key={toast.key} msg={toast.msg} type={toast.type} onDone={() => setToast(null)} />}
    </div>
    </SectionNavigationContext.Provider>
  );
}

export {
  SavingsSection, FDSection, StocksSection, MFSection,
  RetiralsSection, BondsSection, CommoditiesSection, PMSSection,
  PropertySection, LoansSection, InsuranceSection,
  SnapshotsSection, ReportsSection, RetirementSection,
  OwnersSection, SettingsSection
};
