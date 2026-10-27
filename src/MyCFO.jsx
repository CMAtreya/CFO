// ═══════════════════════════════════════════════════════════════════════════════
// Recovered MyCFO.jsx (Latest Production State)
// ═══════════════════════════════════════════════════════════════════════════════

import * as React from 'react';
import { useState, useRef, useEffect, useContext, Fragment } from 'react';
import * as XLSX from 'xlsx';
import { validateForm, isDuplicate, validatePositiveNumbers, parseCSVLine } from './utils/formatters';
import { batchUpdateStockPrices, batchUpdateMutualFundNAVs, fetchStockPrice, searchYahooFinanceMutualFunds, searchYahooFinanceStocks, fetchStockHistory, fetchLiveHomeLoanRates, isNSEMarketLive, fetchNSEIndices, isDeviceOnline, subscribeToNetworkChanges } from './utils/priceUpdater';
import { CASImportModal } from './components/SharedComponents';
import { validateImportFile, detectBrokerFormat, remapBrokerRows, checkStockMergeOrInsert, BROKER_COLUMN_MAPS, extractSheetRows, getImportRowVal, parseExcelDate, downloadImportTemplate } from './utils/importSchemas';
import { guessStockFromRow, isIndianISIN } from './utils/stockTickerResolver';
import { exportStyledReport } from './utils/excelStyler';
import { ImportConfirmModal } from './components/ImportConfirmModal';
import { StockMergeModal } from './components/StockMergeModal';
import { categorizeScheme } from './utils/casparser';
import { Dashboard } from './components/Dashboard';
import DashboardNew from './components/DashboardNew';
import Chart from 'chart.js/auto';
import PortfolioValueChart, { buildPortfolioTimeline } from './components/PortfolioValueChart';
import { getFamilyAvatar } from './utils/avatarHelper';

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
  hashPassword, verifyPassword, formatPL 
} from './utils/formatters';
import { formatDateLocalized, getRegionVariant, getCurrencySymbol, formatCurrencyLocalized } from './utils/localeConfig';

import { DB } from './utils/db';
import { useToast } from './hooks/useToast';
import {
  getCalculationReferenceDate,
  normalizeDateOnly,
  calculateYearsHeld,
  calculateStockCAGR,
  calculateMultiLotCAGR,
  calculatePortfolioCAGR,
  calculatePortfolioXIRR,
  calculateStockXIRR,
  calculateXIRR,
  calculateRealizedCAGR,
  classifyStockPerformance,
  calculateLossHoldingsSummary,
  buildWatchlistEntry,
  buildWatchlist,
  formatCAGRDisplay,
  formatXIRRDisplay,
  getSector,
  isValidSector,
  buildSectorAllocation,
  generateConcentrationAlert,
  SECTOR_MAP,
  VALID_SECTORS
} from './utils/cagrCalculator';

import { 
  Icon, Modal, ConfirmDialog, Field, DataTable, 
  SectionWrap, ExcelImportBtn, OwnerSelect, ownerName, PieChart, Toast, IndianNumberInput, NoNumbersInput, EdgeBackButton, SectionNavigationContext
} from './components/SharedComponents';

import { GlobalStyles, Header } from './components/Layout';

const reactExports = React;
import { createPortal } from 'react-dom';
import { jsx, jsxs } from 'react/jsx-runtime';
const jsxRuntimeExports = { jsx, jsxs, Fragment };
const portalToBody = (children) => {
    if (typeof document !== 'undefined' && document.body) {
        return createPortal(children, document.body);
    }
    return children;
};
const isElectron = typeof window !== "undefined" && !!window.electronAPI;

const cleanSchemeName = (name) => {
    if (!name) return "";
    return name
        .replace(/Regular/gi, "")
        .replace(/Growth/gi, "")
        .replace(/Regular Growth/gi, "")
        .replace(/Regular Plan/gi, "")
        .replace(/- Regular/gi, "")
        .replace(/\s+/g, " ")
        .trim();
};

export const OwnersSection = ({
    owners: e,
    setOwners: s
}) => {
    const [i, a] = useState(!1), [o, c] = useState({
        name: "",
        relationship: "Self",
        is_primary: 0
    }), [d, h] = useState(null), [g, b] = useState(null), _ = ["Self", "Spouse", "Child", "Parent", "HUF", "Other"], rt = () => {
        if (!o.name.trim()) return;
        let _e;
        d ? _e = e.map(et => et.id === d.id ? {
            ...o,
            id: d.id
        } : et) : _e = [...e, {
            ...o,
            id: genId(),
            created_at: today()
        }], DB.set("owners", _e), s(_e), a(!1), h(null), c({
            name: "",
            relationship: "Self",
            is_primary: 0
        })
    }, j = _e => {
        const et = e.filter(tt => tt.id !== _e);
        DB.set("owners", et), s(et), b(null)
    };
    return jsxRuntimeExports.jsxs("div", {
        className: "w-full px-4 py-8",
        children: [jsxRuntimeExports.jsxs("div", {
            className: "section-header",
            children: [jsxRuntimeExports.jsx("h1", {
                className: "syne",
                style: {
                    fontSize: 24,
                    fontWeight: 800
                },
                children: "👨‍👩‍👧‍👦 Family Members"
            }), jsxRuntimeExports.jsxs("button", {
                className: "btn btn-primary",
                onClick: () => {
                    h(null), c({
                        name: "",
                        relationship: "Self",
                        is_primary: 0
                    }), a(!0)
                },
                children: [jsxRuntimeExports.jsx(Icon, {
                    name: "add"
                }), " Add Member"]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            style: {
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                gap: 16
            },
            children: [e.map(_e => jsxRuntimeExports.jsx("div", {
                className: "card",
                style: {
                    borderLeft: `3px solid ${_e.is_primary?theme.accent:theme.border}`
                },
                children: jsxRuntimeExports.jsxs("div", {
                    style: {
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start"
                    },
                    children: [jsxRuntimeExports.jsxs("div", {
                        children: [jsxRuntimeExports.jsx("div", {
                            style: {
                                fontSize: 40,
                                marginBottom: 8
                            },
                            children: "👤"
                        }), jsxRuntimeExports.jsx("div", {
                            style: {
                                fontWeight: 600,
                                fontSize: 16
                            },
                            children: _e.name
                        }), jsxRuntimeExports.jsx("div", {
                            className: "badge badge-blue",
                            style: {
                                marginTop: 6
                            },
                            children: _e.relationship
                        }), _e.is_primary ? jsxRuntimeExports.jsx("div", {
                            className: "badge badge-gold",
                            style: {
                                marginLeft: 6
                            },
                            children: "Primary"
                        }) : null]
                    }), jsxRuntimeExports.jsxs("div", {
                        style: {
                            display: "flex",
                            gap: 4
                        },
                        children: [jsxRuntimeExports.jsx("button", {
                            className: "btn btn-ghost btn-icon btn-sm",
                            onClick: () => {
                                h(_e), c(_e), a(!0)
                            },
                            children: jsxRuntimeExports.jsx(Icon, {
                                name: "edit",
                                size: 13
                            })
                        }), jsxRuntimeExports.jsx("button", {
                            className: "btn btn-ghost btn-icon btn-sm",
                            style: {
                                color: theme.accentRed
                            },
                            onClick: () => b(_e.id),
                            children: jsxRuntimeExports.jsx(Icon, {
                                name: "del",
                                size: 13
                            })
                        })]
                    })]
                })
            }, _e.id)), !e.length && jsxRuntimeExports.jsxs("div", {
                className: "empty-state",
                children: [jsxRuntimeExports.jsx("div", {
                    className: "empty-icon",
                    children: "👤"
                }), jsxRuntimeExports.jsx("div", {
                    className: "empty-text",
                    children: "Add family members to get started"
                })]
            })]
        }), i && jsxRuntimeExports.jsxs(Modal, {
            title: d ? "Edit Member" : "Add Family Member",
            onClose: () => {
                a(!1), h(null)
            },
            children: [jsxRuntimeExports.jsxs("div", {
                className: "form-grid",
                children: [jsxRuntimeExports.jsx(Field, {
                    label: "Full Name",
                    children: jsxRuntimeExports.jsx(NoNumbersInput, {
                        value: o.name,
                        onChange: _e => c({
                            ...o,
                            name: _e
                        }),
                        placeholder: "e.g., Rajesh Sharma"
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Relationship",
                    children: jsxRuntimeExports.jsx("select", {
                        value: o.relationship,
                        onChange: _e => c({
                            ...o,
                            relationship: _e.target.value
                        }),
                        children: _.map(_e => jsxRuntimeExports.jsx("option", {
                            children: _e
                        }, _e))
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Primary Member",
                    children: jsxRuntimeExports.jsxs("label", {
                        style: {
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            cursor: "pointer",
                            padding: "8px 12px",
                            background: theme.surfaceAlt,
                            borderRadius: 8,
                            border: `1px solid ${theme.border}`
                        },
                        children: [jsxRuntimeExports.jsx("input", {
                            type: "checkbox",
                            checked: !!o.is_primary,
                            onChange: _e => c({
                                ...o,
                                is_primary: _e.target.checked ? 1 : 0
                            }),
                            style: {
                                width: "auto"
                            }
                        }), jsxRuntimeExports.jsx("span", {
                            style: {
                                fontSize: 13
                            },
                            children: "Mark as primary account holder"
                        })]
                    })
                })]
            }), jsxRuntimeExports.jsxs("div", {
                style: {
                    display: "flex",
                    gap: 10,
                    marginTop: 20,
                    justifyContent: "flex-end"
                },
                children: [jsxRuntimeExports.jsx("button", {
                    className: "btn btn-secondary",
                    onClick: () => {
                        a(!1), h(null)
                    },
                    children: "Cancel"
                }), jsxRuntimeExports.jsxs("button", {
                    className: "btn btn-primary",
                    onClick: rt,
                    children: [jsxRuntimeExports.jsx(Icon, {
                        name: "save"
                    }), " Save"]
                })]
            })]
        }), g && jsxRuntimeExports.jsx(ConfirmDialog, {
            msg: "Delete this family member?",
            onConfirm: () => j(g),
            onCancel: () => b(null)
        })]
    })
};

export const SavingsSection = ({
    owners: e,
    showToast: s,
    onNavigateToSection: i
}) => {
    const [a, o] = useState(() => DB.get("savings")), [c, d] = useState(!1), [h, g] = useState(null), [b, _] = useState(null), rt = {
        bankName: "",
        branch: "",
        owner_id: "",
        nominee: "",
        accountNo: "",
        balance: "",
        type: "Savings",
        ifsc: ""
    }, [j, _e] = useState(rt), [et, tt] = useState([]), {
        goBack: ot
    } = useContext(SectionNavigationContext) || {}, [it, nt] = useState(null), [st, at] = useState({});
    useEffect(() => {
        const ht = () => nt(null);
        return document.addEventListener("click", ht), () => document.removeEventListener("click", ht)
    }, []), useEffect(() => {
        e.length === 1 && !h && !j.owner_id && _e(ht => ({
            ...ht,
            owner_id: e[0].id
        }))
    }, [e, h, j.owner_id]);
    const dt = async ht => {
        const Et = ht.toUpperCase().trim();
        if (_e(Lt => ({
                ...Lt,
                ifsc: Et
            })), Et.length === 11) try {
            const Lt = await fetch(`https://ifsc.razorpay.com/${Et}`);
            if (Lt.ok) {
                const Ut = await Lt.json();
                Ut && (_e(Qt => ({
                    ...Qt,
                    bankName: Ut.BANK || Qt.bankName,
                    branch: Ut.BRANCH || Qt.branch
                })), s(`Auto-filled details for ${Ut.BANK}`, "success"))
            } else console.warn("IFSC details fetch failed:", Lt.statusText)
        } catch (Lt) {
            console.error("IFSC lookup error:", Lt)
        }
    }, lt = async ht => {
        ht.preventDefault(), tt([]);
        const Et = validateForm(j, ["bankName", "accountNo", "owner_id", "balance"]);
        if (!Et.valid) {
            tt(Et.errors), s("Please fill all required fields", "error");
            return
        }
        if (isDuplicate(a, "accountNo", j.accountNo, h == null ? void 0 : h.id)) {
            tt(["Account number already exists"]), s("This account number already exists", "error");
            return
        }
        if (Number(j.balance) < 0) {
            tt(["Balance cannot be negative"]), s("Balance cannot be negative", "error");
            return
        }
        const Lt = h ? a.map(Ut => Ut.id === h.id ? {
            ...j,
            id: h.id
        } : Ut) : [...a, {
            ...j,
            id: genId()
        }];
        await DB.set("savings", Lt), o(Lt), d(!1), g(null), _e(rt), tt([]), s(h ? "Account successfully updated" : "Account successfully created", "success")
    }, ct = async ht => {
        const Et = a.filter(Lt => Lt.id !== ht);
        await DB.set("savings", Et), o(Et), _(null), d(!1), g(null), s("Record deleted successfully", "success")
    }, pt = a.reduce((ht, Et) => ht + Number(Et.balance || 0), 0), xt = pt * .015, Nt = [...a].sort((ht, Et) => Number(Et.balance || 0) - Number(ht.balance || 0))[0], Ft = Nt ? Nt.bankName : "No Account", _t = Nt ? Nt.branch || "Private Client Account" : "Connect a bank", Ot = Math.max(pt, 1);
    let Mt = 0;
    const Dt = ["#002d1f", "#004532", "#97d3b9", "#1b6b51", "#ffe080", "#bfc9c2"],
        mt = ["bg-primary", "bg-primary-container", "bg-primary-fixed-dim", "bg-growth-indicator", "bg-secondary-fixed", "bg-outline-variant"],
        bt = a.map((ht, Et) => {
            const Ut = Number(ht.balance || 0) / Ot * 100;
            if (Ut <= 0) return null;
            const Qt = `${Ut.toFixed(1)} 100`,
                Gt = `-${Mt.toFixed(1)}`;
            return Mt += Ut, jsxRuntimeExports.jsx("circle", {
                cx: "18",
                cy: "18",
                fill: "transparent",
                r: "16",
                stroke: Dt[Et % Dt.length],
                strokeWidth: "3",
                strokeDasharray: Qt,
                strokeDashoffset: Gt
            }, ht.id)
        }).filter(Boolean),
        ut = {};
    a.forEach(ht => {
        const Et = ht.owner_id,
            Lt = ownerName(Et, e),
            Ut = Number(ht.balance || 0);
        ut[Et] || (ut[Et] = {
            name: Lt,
            balance: 0,
            id: Et
        }), ut[Et].balance += Ut
    });
    const ft = Object.values(ut).sort((ht, Et) => Et.balance - ht.balance),
        Tt = ht => !ht || ht === "—" ? "??" : ht.split(" ").map(Et => Et[0]).join("").toUpperCase().slice(0, 2),
        Ct = () => {
            g(null), _e(rt), tt([]), d(!0)
        },
        gt = ht => {
            g(ht), _e(ht), tt([]), d(!0)
        },
        Rt = ht => "₹" + (Number(ht) || 0).toLocaleString("en-IN", {
            maximumFractionDigits: 0
        }),
        handleExport = () => {
            if (a.length === 0) {
                s("No savings accounts to export", "info");
                return
            }
            const headers = ["Bank Name", "Branch", "Owner ID", "Nominee", "Account Number", "Balance", "Type", "IFSC Code"];
            const csvContent = "data:text/csv;charset=utf-8," 
                + headers.join(",") + "\n"
                + a.map(item => [
                    `"${item.bankName}"`,
                    `"${item.branch || ""}"`,
                    `"${item.owner_id}"`,
                    `"${item.nominee || ""}"`,
                    `"${item.accountNo || ""}"`,
                    item.balance,
                    `"${item.type || "Savings"}"`,
                    `"${item.ifsc || ""}"`
                ].join(",")).join("\n");
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", "MyCFO_Savings.csv");
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            s("Savings accounts exported successfully!", "success")
        },
        handleImport = (event) => {
            const file = event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                try {
                    const text = ev.target.result;
                    const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").map(l => l.trim()).filter(Boolean);
                    if (lines.length <= 1) {
                        s("CSV file is empty", "error");
                        return
                    }
                    const importedItems = [];
                    for (let idx = 1; idx < lines.length; idx++) {
                        const parts = parseCSVLine(lines[idx]);
                        if (parts.length < 3) continue;
                        const [bankName, branch, owner_id, nominee, accountNo, balance, type, ifsc] = parts;
                        importedItems.push({
                            id: genId(),
                            bankName: bankName || "Unnamed Bank",
                            branch: branch || "",
                            owner_id: owner_id || (e[0]?.id || ""),
                            nominee: nominee || "",
                            accountNo: accountNo || "",
                            balance: Number(balance) || 0,
                            type: type || "Savings",
                            ifsc: ifsc || ""
                        });
                    }
                    if (importedItems.length === 0) {
                        s("No valid records found in CSV", "error");
                        return
                    }
                    const updated = [...a, ...importedItems];
                    DB.set("savings", updated);
                    o(updated);
                    s(`Successfully imported ${importedItems.length} savings accounts!`, "success")
                } catch (err) {
                    s("Error parsing CSV: " + err.message, "error")
                }
            };
            reader.readAsText(file);
            event.target.value = ""
        };
    return jsxRuntimeExports.jsxs("div", {
        className: "w-full py-2",
        children: [jsxRuntimeExports.jsx("style", {
            children: `
        .material-symbols-outlined {
            font-variation-settings: 'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24;
        }
        .glass-card { background: rgba(255, 255, 255, 0.8); backdrop-filter: blur(8px); }
        .custom-shadow { box-shadow: 0 2px 4px rgba(0,0,0,0.02); }
        .account-card:hover { transform: translateY(-2px); transition: all 0.2s ease-in-out; }
        
        /* Typography Utility Overrides to match standard weight/line-height hierarchy */
        .font-headline-lg { font-size: 32px; line-height: 40px; letter-spacing: -0.01em; font-weight: 600; }
        .font-display-lg { font-size: 48px; line-height: 56px; letter-spacing: -0.02em; font-weight: 600; }
        .font-headline-md { font-size: 24px; line-height: 32px; font-weight: 500; }
        .font-label-sm { font-size: 12px; line-height: 16px; letter-spacing: 0.03em; font-weight: 600; }
        .font-label-md { font-size: 14px; line-height: 20px; letter-spacing: 0.01em; font-weight: 500; }
        .font-body-md { font-size: 16px; line-height: 24px; font-weight: 400; }
        .font-numeric-data { font-size: 20px; line-height: 24px; font-weight: 500; }
        .font-caption-xs { font-size: 10px; line-height: 12px; letter-spacing: 0.2em; font-weight: 700; }
      `
        }), jsxRuntimeExports.jsxs("div", {
            className: "mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4",
            children: [jsxRuntimeExports.jsxs("div", {
                children: [jsxRuntimeExports.jsx("h1", {
                    className: "text-3xl font-extrabold text-[#002d1f] tracking-tight",
                    children: "Savings Management"
                }), jsxRuntimeExports.jsx("p", {
                    className: "text-sm text-[#404944] mt-1",
                    children: "Unified tracking and allocation analysis of savings bank accounts."
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "flex items-center gap-3",
                children: [
                    jsxRuntimeExports.jsxs("button", {
                        type: "button",
                        onClick: handleExport,
                        className: "flex items-center gap-2 px-4 py-2 border border-solid border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] cursor-pointer",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-[18px]",
                            children: "download"
                        }), "Export"]
                    }),
                    jsxRuntimeExports.jsxs("label", {
                        className: "flex items-center gap-2 px-4 py-2 border border-solid border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] cursor-pointer",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-[18px]",
                            children: "upload_file"
                        }), "Import", jsxRuntimeExports.jsx("input", {
                            type: "file",
                            accept: ".csv",
                            onChange: handleImport,
                            className: "hidden"
                        })]
                    }),
                    jsxRuntimeExports.jsxs("button", {
                        className: "flex items-center gap-2 px-6 py-2.5 bg-[#004532] text-white rounded-full font-bold hover:bg-[#065f46] hover:-translate-y-0.5 hover:shadow-lg active:scale-95 transition-all shadow-md cursor-pointer border-none group text-sm",
                        onClick: Ct,
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-[18px] transition-transform group-hover:rotate-90",
                            children: "add"
                        }), jsxRuntimeExports.jsx("span", {
                            children: "Add Savings Account"
                        })]
                    })
                ]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col gap-0.5",
                children: [jsxRuntimeExports.jsx("span", {
                    className: "text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1",
                    children: "Total Savings Balance"
                }), jsxRuntimeExports.jsxs("div", {
                    className: "flex items-baseline gap-2",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "text-2xl font-black text-[#002d1f] tracking-tight",
                        children: fmtCurr(pt)
                    }), a.length > 0 ? jsxRuntimeExports.jsxs("span", {
                        className: "text-growth-indicator font-label-md text-label-md flex items-center",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-[16px]",
                            children: "account_balance"
                        }), `${a.length} Account${a.length === 1 ? '' : 's'}`]
                    }) : jsxRuntimeExports.jsxs("span", {
                        className: "text-on-surface-variant font-label-md text-label-md flex items-center opacity-70",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-[16px]",
                            children: "account_balance"
                        }), "0 Accounts"]
                    })]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col gap-0.5",
                children: [jsxRuntimeExports.jsx("span", {
                    className: "text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1",
                    children: "Avg. Monthly Growth"
                }), jsxRuntimeExports.jsxs("div", {
                    className: "flex items-baseline gap-2",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "text-2xl font-black text-[#004532] tracking-tight",
                        children: fmtCurr(xt)
                    }), jsxRuntimeExports.jsx("span", {
                        className: "text-on-surface-variant font-label-sm text-label-sm opacity-70",
                        children: "Past 12m"
                    })]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col gap-0.5",
                children: [jsxRuntimeExports.jsx("span", {
                    className: "text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1",
                    children: "Primary Bank"
                }), jsxRuntimeExports.jsxs("div", {
                    className: "flex items-center gap-2.5 pt-1",
                    children: [jsxRuntimeExports.jsx("div", {
                        className: "w-7 h-7 bg-primary-container rounded-md flex items-center justify-center",
                        children: jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-on-primary text-[16px]",
                            children: "account_balance"
                        })
                    }), jsxRuntimeExports.jsxs("div", {
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "font-semibold text-sm block leading-none text-on-surface",
                            children: Ft
                        }), jsxRuntimeExports.jsx("span", {
                            className: "font-label-sm text-label-sm text-on-surface-variant mt-0.5 block",
                            children: _t
                        })]
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "grid grid-cols-12 gap-gutter",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "col-span-12 lg:col-span-8 flex flex-col gap-gutter",
                children: [jsxRuntimeExports.jsx("h2", {
                    className: "font-headline-md text-headline-md text-on-surface mb-2",
                    children: "Account Portfolio"
                }), a.map(ht => {
                    const Et = e.find(er => er.id === ht.owner_id),
                        Lt = Et ? Et.name : "Unassigned",
                        Ut = Et ? `${Et.relationship} - Managed` : "Unassigned",
                        Qt = Tt(Lt),
                        Gt = !!st[ht.id],
                        Ht = er => {
                            er.stopPropagation(), at(ar => ({
                                ...ar,
                                [ht.id]: !Gt
                            }))
                        };
                    return jsxRuntimeExports.jsxs("div", {
                        className: "account-card bg-surface-container-lowest rounded-xl border border-solid border-outline-variant custom-shadow overflow-hidden group transition-all",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "p-6 border-b border-solid border-outline-variant flex justify-between items-center bg-white cursor-pointer select-none",
                            onClick: Ht,
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex items-center gap-4",
                                children: [jsxRuntimeExports.jsx("div", {
                                    className: "w-12 h-12 bg-surface-container flex items-center justify-center rounded-full border border-solid border-outline-variant group-hover:bg-primary/5 transition-colors",
                                    children: jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-primary",
                                        children: ht.type === "Current" ? "account_balance_wallet" : "account_balance"
                                    })
                                }), jsxRuntimeExports.jsxs("div", {
                                    children: [jsxRuntimeExports.jsx("h3", {
                                        className: "text-base font-semibold text-on-surface m-0",
                                        children: ht.bankName
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "font-label-sm text-label-sm text-on-surface-variant block mt-0.5",
                                        children: ht.branch || "Main Branch"
                                    })]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "text-right flex items-center gap-4",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-lg font-bold text-primary tracking-tight",
                                        children: fmtCurr(ht.balance)
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex items-center justify-end gap-2 mt-1",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: `px-2 py-0.5 font-label-sm text-label-sm rounded ${ht.type==="Current"?"bg-surface-container-highest text-on-surface-variant":"bg-primary-fixed text-on-primary-fixed"}`,
                                            children: ht.type || "Savings"
                                        }), jsxRuntimeExports.jsx("span", {
                                            className: "font-label-sm text-label-sm text-on-surface-variant font-medium",
                                            children: "Active"
                                        })]
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex items-center gap-1",
                                    children: [jsxRuntimeExports.jsxs("div", {
                                        className: "relative",
                                        children: [jsxRuntimeExports.jsx("button", {
                                            type: "button",
                                            onClick: er => {
                                                er.stopPropagation(), nt(it === ht.id ? null : ht.id)
                                            },
                                            className: "material-symbols-outlined p-2 hover:bg-surface-container-high rounded-full transition-all border-none bg-transparent cursor-pointer text-on-surface-variant hover:text-primary flex items-center justify-center active:scale-95",
                                            children: "more_vert"
                                        }), it === ht.id && jsxRuntimeExports.jsxs("div", {
                                            className: "absolute right-0 mt-2 w-48 bg-white border border-solid border-outline-variant rounded-lg shadow-xl z-20 py-1 overflow-hidden",
                                            onClick: er => er.stopPropagation(),
                                            children: [jsxRuntimeExports.jsxs("button", {
                                                type: "button",
                                                onClick: () => {
                                                    gt(ht), nt(null)
                                                },
                                                className: "w-full flex items-center gap-3 px-4 py-2.5 text-on-surface hover:bg-surface-container-low transition-all font-label-md text-label-md border-none bg-transparent cursor-pointer text-left",
                                                children: [jsxRuntimeExports.jsx("span", {
                                                    className: "material-symbols-outlined text-[18px]",
                                                    children: "edit"
                                                }), "Edit Details"]
                                            }), jsxRuntimeExports.jsxs("button", {
                                                type: "button",
                                                onClick: () => {
                                                    s("Statement download started", "success"), nt(null)
                                                },
                                                className: "w-full flex items-center gap-3 px-4 py-2.5 text-on-surface hover:bg-surface-container-low transition-all font-label-md text-label-md border-none bg-transparent cursor-pointer text-left",
                                                children: [jsxRuntimeExports.jsx("span", {
                                                    className: "material-symbols-outlined text-[18px]",
                                                    children: "receipt_long"
                                                }), "Statement"]
                                            }), jsxRuntimeExports.jsxs("button", {
                                                type: "button",
                                                onClick: () => {
                                                    _(ht.id), nt(null)
                                                },
                                                className: "w-full flex items-center gap-3 px-4 py-2.5 text-error hover:bg-error-container/10 transition-all font-label-md text-label-md border-none bg-transparent cursor-pointer text-left",
                                                children: [jsxRuntimeExports.jsx("span", {
                                                    className: "material-symbols-outlined text-[18px]",
                                                    children: "delete"
                                                }), "Delete Account"]
                                            })]
                                        })]
                                    }), jsxRuntimeExports.jsx("button", {
                                        type: "button",
                                        onClick: Ht,
                                        className: "material-symbols-outlined p-2 hover:bg-surface-container-high rounded-full transition-all duration-300 border-none bg-transparent cursor-pointer text-on-surface-variant hover:text-primary flex items-center justify-center active:scale-95",
                                        style: {
                                            transform: Gt ? "rotate(0deg)" : "rotate(180deg)"
                                        },
                                        children: "expand_more"
                                    })]
                                })]
                            })]
                        }), !Gt && jsxRuntimeExports.jsxs("div", {
                            className: "p-6 grid grid-cols-1 md:grid-cols-3 gap-6 bg-surface-container-low/30 border-t border-solid border-outline-variant/30",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col gap-1",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "font-caption-xs text-caption-xs text-on-surface-variant uppercase opacity-60 font-bold tracking-widest",
                                    children: "Account Number"
                                }), jsxRuntimeExports.jsx("span", {
                                    className: "font-label-sm text-label-sm font-semibold text-on-surface font-mono",
                                    children: ht.accountNo
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col gap-1",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "font-caption-xs text-caption-xs text-on-surface-variant uppercase opacity-60 font-bold tracking-widest",
                                    children: "Nominee"
                                }), jsxRuntimeExports.jsx("span", {
                                    className: "font-label-sm text-label-sm text-on-surface",
                                    children: ht.nominee || "—"
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col gap-1",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "font-caption-xs text-caption-xs text-on-surface-variant uppercase opacity-60 font-bold tracking-widest",
                                    children: "IFSC Code"
                                }), jsxRuntimeExports.jsx("span", {
                                    className: "font-label-sm text-label-sm font-mono text-on-surface",
                                    children: ht.ifsc || "—"
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col gap-1 col-span-1 md:col-span-2",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "font-caption-xs text-caption-xs text-on-surface-variant uppercase opacity-60 font-bold tracking-widest",
                                    children: "Linked Family Member"
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex items-center gap-2 mt-1",
                                    children: [jsxRuntimeExports.jsx("div", {
                                        className: "w-6 h-6 rounded-full bg-secondary-fixed flex items-center justify-center text-[10px] font-bold text-on-secondary-fixed",
                                        children: Qt
                                    }), jsxRuntimeExports.jsxs("span", {
                                        className: "font-label-sm text-label-sm text-on-surface font-medium",
                                        children: [Lt, " (", Ut, ")"]
                                    })]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex items-end justify-end gap-3",
                                children: [jsxRuntimeExports.jsxs("button", {
                                    onClick: er => {
                                        er.stopPropagation(), gt(ht)
                                    },
                                    className: "flex items-center gap-2 px-4 py-2 text-primary hover:bg-primary/5 transition-all font-label-md text-label-md rounded-lg group/btn cursor-pointer active:scale-95 border-none bg-transparent",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-[18px] group-hover/btn:scale-110 transition-transform",
                                        children: "edit"
                                    }), "Edit"]
                                }), jsxRuntimeExports.jsxs("button", {
                                    onClick: er => {
                                        er.stopPropagation(), s("Statement download started", "success")
                                    },
                                    className: "flex items-center gap-2 px-4 py-2 text-primary border border-solid border-primary/20 rounded-lg hover:bg-primary/5 transition-all font-label-md text-label-md cursor-pointer bg-transparent active:scale-95",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-[18px]",
                                        children: "receipt_long"
                                    }), "Statement"]
                                })]
                            })]
                        })]
                    }, ht.id)
                }), a.length === 0 && jsxRuntimeExports.jsxs("div", {
                    className: "bg-surface-container-lowest p-12 text-center border border-solid border-outline-variant rounded-xl custom-shadow flex flex-col items-center justify-center",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-[48px] text-outline-muted",
                        children: "account_balance"
                    }), jsxRuntimeExports.jsx("p", {
                        className: "text-on-surface-variant font-body-md mt-4 mb-0",
                        children: 'No savings accounts recorded. Click "Add Savings Account" to get started.'
                    })]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "col-span-12 lg:col-span-4 flex flex-col gap-gutter",
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "bg-surface-container-lowest p-6 rounded-xl border border-solid border-outline-variant custom-shadow",
                    children: [jsxRuntimeExports.jsx("h3", {
                        className: "font-headline-md text-headline-md text-on-surface mb-6 mt-0",
                        children: "Liquid Allocation"
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "relative w-48 h-48 mx-auto flex items-center justify-center mb-6",
                        children: [jsxRuntimeExports.jsxs("svg", {
                            className: "w-full h-full -rotate-90",
                            viewBox: "0 0 36 36",
                            children: [jsxRuntimeExports.jsx("circle", {
                                cx: "18",
                                cy: "18",
                                fill: "transparent",
                                r: "16",
                                stroke: "#f1f4f0",
                                strokeWidth: "3"
                            }), bt]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "absolute flex flex-col items-center",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "font-label-sm text-label-sm text-on-surface-variant",
                                children: "Liquid"
                            }), jsxRuntimeExports.jsx("span", {
                                className: "font-headline-md text-headline-md text-primary",
                                children: "100%"
                            })]
                        })]
                    }), jsxRuntimeExports.jsx("div", {
                        className: "space-y-3",
                        children: a.map((ht, Et) => {
                            const Lt = Number(ht.balance || 0),
                                Ut = pt > 0 ? Math.round(Lt / pt * 100) : 0;
                            return jsxRuntimeExports.jsxs("div", {
                                className: "flex justify-between items-center",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex items-center gap-2",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: `w-3 h-3 rounded-full ${mt[Et%mt.length]}`
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "font-label-md text-label-md text-on-surface",
                                        children: ht.bankName
                                    })]
                                }), jsxRuntimeExports.jsxs("span", {
                                    className: "font-numeric-data text-label-md text-on-surface",
                                    children: [Ut, "%"]
                                })]
                            }, ht.id)
                        })
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "bg-surface-container-lowest p-6 rounded-xl border border-solid border-outline-variant custom-shadow",
                    children: [jsxRuntimeExports.jsx("h3", {
                        className: "font-headline-md text-headline-md text-on-surface mb-6 mt-0",
                        children: "Owner Grouping"
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-4",
                        children: [ft.map((ht, Et) => {
                            const Lt = Tt(ht.name),
                                Qt = Et === 0 ? "bg-surface-container-low border border-solid border-outline-variant/30" : "border border-solid border-outline-variant/30";
                            let Gt = "bg-surface-container-highest text-on-surface";
                            return Et === 0 ? Gt = "bg-primary text-white" : Et === 1 && (Gt = "bg-primary-fixed-dim text-primary"), jsxRuntimeExports.jsxs("div", {
                                className: `flex justify-between items-center p-3 rounded-lg hover:bg-surface-container-low/50 transition-colors ${Qt}`,
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex items-center gap-3",
                                    children: [jsxRuntimeExports.jsx("div", {
                                        className: `w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold ${Gt}`,
                                        children: Lt
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "font-label-md text-label-md text-on-surface",
                                        children: ht.name
                                    })]
                                }), jsxRuntimeExports.jsx("span", {
                                    className: "font-numeric-data text-label-md text-on-surface",
                                    children: Rt(ht.balance)
                                })]
                            }, ht.id)
                        }), ft.length === 0 && jsxRuntimeExports.jsx("p", {
                            className: "text-on-surface-variant font-label-md italic text-center m-0",
                            children: "No owner allocations recorded."
                        })]
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: `fixed inset-0 z-[100] ${c?"visible":"invisible"}`,
            children: [jsxRuntimeExports.jsx("div", {
                className: `absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-300 ${c?"opacity-100":"opacity-0"}`,
                onClick: () => d(!1)
            }), jsxRuntimeExports.jsxs("div", {
                className: `absolute right-0 top-0 h-full w-full max-w-xl bg-surface-bright shadow-2xl border-l border-solid border-outline-variant transform transition-transform duration-300 ease-in-out overflow-y-auto ${c?"translate-x-0":"translate-x-full"}`,
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "p-8 border-b border-solid border-outline-variant flex items-center justify-between bg-surface-container-low sticky top-0 z-10",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "flex flex-col",
                        children: [jsxRuntimeExports.jsx("h2", {
                            className: "text-headline-md font-headline-md text-primary m-0",
                            id: "drawer-title",
                            children: h ? "Edit Savings Account" : "Add Savings Account"
                        }), jsxRuntimeExports.jsx("p", {
                            className: "text-label-sm text-on-surface-variant m-0 mt-1",
                            id: "drawer-subtitle",
                            children: h ? "Update existing account information" : "Connect a new institution to your portfolio"
                        })]
                    }), jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "p-2 hover:bg-surface-container-highest rounded-full transition-all active:scale-95 border-none bg-transparent cursor-pointer flex items-center",
                        onClick: () => d(!1),
                        children: jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-on-surface-variant",
                            children: "close"
                        })
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "p-8",
                    children: [et.length > 0 && jsxRuntimeExports.jsx("div", {
                        className: "mb-6 p-4 bg-error-container border border-solid border-error/20 rounded-lg",
                        children: et.map((ht, Et) => jsxRuntimeExports.jsxs("div", {
                            className: "text-[13px] text-error",
                            children: ["• ", ht]
                        }, Et))
                    }), jsxRuntimeExports.jsxs("form", {
                        onSubmit: lt,
                        className: "flex flex-col gap-8",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "grid grid-cols-1 gap-6",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col gap-2",
                                children: [jsxRuntimeExports.jsx("label", {
                                    className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                    children: "Bank Name *"
                                }), jsxRuntimeExports.jsx("input", {
                                    type: "text",
                                    value: j.bankName,
                                    onChange: ht => _e({
                                        ...j,
                                        bankName: ht.target.value
                                    }),
                                    placeholder: "e.g., JP Morgan Chase",
                                    className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                    required: !0
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col gap-2",
                                children: [jsxRuntimeExports.jsx("label", {
                                    className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                    children: "Branch Name"
                                }), jsxRuntimeExports.jsx("input", {
                                    type: "text",
                                    value: j.branch,
                                    onChange: ht => _e({
                                        ...j,
                                        branch: ht.target.value
                                    }),
                                    placeholder: "e.g., Manhattan Plaza Branch",
                                    className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "grid grid-cols-2 gap-4",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-2",
                                    children: [jsxRuntimeExports.jsx("label", {
                                        className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: "Account Type *"
                                    }), jsxRuntimeExports.jsxs("select", {
                                        value: j.type || "Savings",
                                        onChange: ht => _e({
                                            ...j,
                                            type: ht.target.value
                                        }),
                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23707974%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[length:20px_20px] bg-[right_1rem_center] bg-no-repeat",
                                        children: [jsxRuntimeExports.jsx("option", {
                                            value: "Savings",
                                            children: "Savings"
                                        }), jsxRuntimeExports.jsx("option", {
                                            value: "Current",
                                            children: "Current"
                                        })]
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-2",
                                    children: [jsxRuntimeExports.jsx("label", {
                                        className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: "IFSC Code"
                                    }), jsxRuntimeExports.jsx("input", {
                                        type: "text",
                                        value: j.ifsc || "",
                                        onChange: ht => dt(ht.target.value),
                                        placeholder: "CHAS0023910",
                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all font-mono"
                                    })]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col gap-2",
                                children: [jsxRuntimeExports.jsx("label", {
                                    className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                    children: "Account Number *"
                                }), jsxRuntimeExports.jsx("input", {
                                    type: "text",
                                    value: j.accountNo,
                                    onChange: ht => _e({
                                        ...j,
                                        accountNo: ht.target.value
                                    }),
                                    placeholder: "#### #### ####",
                                    className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                    required: !0
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col gap-2",
                                children: [jsxRuntimeExports.jsx("label", {
                                    className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                    children: "Current Balance (₹) *"
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "relative",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "absolute left-4 top-1/2 -translate-y-1/2 text-outline-variant",
                                        children: "₹"
                                    }), jsxRuntimeExports.jsx(IndianNumberInput, {
                                        value: j.balance,
                                        onChange: ht => _e({
                                            ...j,
                                            balance: ht
                                        }),
                                        placeholder: "0.00",
                                        className: "w-full bg-white border border-solid border-outline-variant rounded-lg pl-8 pr-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                        required: !0
                                    })]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "grid grid-cols-2 gap-4",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-2",
                                    children: [jsxRuntimeExports.jsx("label", {
                                        className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: "Owner / Holder *"
                                    }), jsxRuntimeExports.jsxs("select", {
                                        value: j.owner_id,
                                        onChange: ht => _e({
                                            ...j,
                                            owner_id: ht.target.value
                                        }),
                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23707974%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[length:20px_20px] bg-[right_1rem_center] bg-no-repeat",
                                        required: !0,
                                        children: [jsxRuntimeExports.jsx("option", {
                                            value: "",
                                            children: "Select Owner"
                                        }), e.map(ht => jsxRuntimeExports.jsx("option", {
                                            value: ht.id,
                                            children: ht.name
                                        }, ht.id))]
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-2",
                                    children: [jsxRuntimeExports.jsx("label", {
                                        className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: "Nominee"
                                    }), jsxRuntimeExports.jsx("input", {
                                        type: "text",
                                        value: j.nominee,
                                        onChange: ht => _e({
                                            ...j,
                                            nominee: ht.target.value
                                        }),
                                        placeholder: "Nominee name",
                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                    })]
                                })]
                            })]
                        }), jsxRuntimeExports.jsx("p", {
                            className: "text-label-sm text-outline italic m-0",
                            children: "* Required fields for portfolio valuation"
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "flex items-center gap-4 pt-4 border-t border-solid border-outline-variant mt-4",
                            children: [h && jsxRuntimeExports.jsx("button", {
                                type: "button",
                                className: "px-4 py-3 rounded-lg border border-solid border-error text-error font-label-md hover:bg-error-container/20 transition-all active:scale-95 cursor-pointer bg-white mr-auto",
                                onClick: () => _(h.id),
                                children: "Delete Account"
                            }), jsxRuntimeExports.jsx("button", {
                                type: "button",
                                className: "px-6 py-3 rounded-lg border border-solid border-outline-variant text-on-surface font-label-md hover:bg-surface-container transition-all active:scale-95 bg-white cursor-pointer",
                                onClick: () => d(!1),
                                children: "Cancel"
                            }), jsxRuntimeExports.jsx("button", {
                                type: "submit",
                                className: "px-6 py-3 rounded-lg bg-primary text-on-primary font-label-md hover:bg-primary-container transition-all shadow-md active:scale-95 border-none cursor-pointer",
                                children: h ? "Save Changes" : "Save Asset"
                            })]
                        })]
                    })]
                })]
            })]
        }), b && jsxRuntimeExports.jsx(ConfirmDialog, {
            msg: "Delete this savings account?",
            onConfirm: () => ct(b),
            onCancel: () => _(null)
        })]
    })
};

export const FDSection = ({
    owners: e,
    showToast: s
}) => {
    const [i, a] = useState(() => DB.get("fd")), [o, c] = useState(!1), [d, h] = useState(null), [g, b] = useState(null), _ = {
        bankName: "",
        category: "Bank FD",
        fdNo: "",
        owner_id: "",
        nominee: "",
        principal: "",
        maturityAmt: "",
        rate: "",
        cumulative: 1,
        investedDate: today(),
        maturityDate: ""
    }, [rt, j] = useState(_), [_e, et] = useState([]), [tt, ot] = useState(0), [it, nt] = useState({}), [st, at] = useState(null), {
        goBack: dt
    } = useContext(SectionNavigationContext) || {};
    useEffect(() => {
        e.length === 1 && !d && !rt.owner_id && j(Wt => ({
            ...Wt,
            owner_id: e[0].id
        }))
    }, [e, d, rt.owner_id]), useEffect(() => {
        const Wt = () => at(null);
        return document.addEventListener("click", Wt), () => document.removeEventListener("click", Wt)
    }, []);
    const lt = () => {
            h(null), j(_), et([]), c(!0)
        },
        ct = Wt => {
            h(Wt), j(Wt), et([]), c(!0)
        },
        pt = async Wt => {
            const wt = i.filter(zt => zt.id !== Wt);
            await DB.set("fd", wt), a(wt), b(null), h(null), c(!1), s("Fixed Deposit deleted successfully", "success")
        }, xt = async Wt => {
            Wt.preventDefault(), et([]);
            const wt = validateForm(rt, ["bankName", "fdNo", "owner_id", "principal", "maturityAmt", "rate", "investedDate", "maturityDate"]);
            if (!wt.valid) {
                et(wt.errors), s("Please fill all required fields", "error");
                return
            }
            if (isDuplicate(i, "fdNo", rt.fdNo, d == null ? void 0 : d.id)) {
                et(["FD receipt number already exists"]), s("FD Number already exists", "error");
                return
            }
            if (Number(rt.principal) < 0 || Number(rt.maturityAmt) < 0 || Number(rt.rate) < 0) {
                et(["Amounts and rates cannot be negative"]), s("Inputs cannot be negative", "error");
                return
            }
            if (new Date(rt.maturityDate) <= new Date(rt.investedDate)) {
                et(["Maturity date must be after investment date"]), s("Maturity date must be after invested date", "error");
                return
            }
            const zt = d ? i.map(vt => vt.id === d.id ? {
                ...rt,
                id: d.id
            } : vt) : [...i, {
                ...rt,
                id: genId()
            }];
            await DB.set("fd", zt), a(zt), c(!1), h(null), s(d ? "Fixed Deposit updated successfully" : "Fixed Deposit created successfully", "success")
        }, Nt = Wt => {
            nt(wt => ({
                ...wt,
                [Wt]: !wt[Wt]
            }))
        }, Ft = i.reduce((Wt, wt) => Wt + (Number(wt.principal) || 0), 0), _t = i.reduce((Wt, wt) => Wt + (Number(wt.principal) || 0) * (Number(wt.rate) || 0), 0), Ot = Ft > 0 ? _t / Ft : 0, Mt = new Date, mt = i.filter(Wt => Wt.maturityDate && new Date(Wt.maturityDate) >= Mt).sort((Wt, wt) => new Date(Wt.maturityDate) - new Date(wt.maturityDate))[0], bt = mt ? Math.max(0, Math.ceil((new Date(mt.maturityDate) - Mt) / (1e3 * 60 * 60 * 24))) : null, ut = i.reduce((Wt, wt) => {
            const zt = wt.bankName || "Unknown Bank";
            return Wt[zt] = (Wt[zt] || 0) + (Number(wt.principal) || 0), Wt
        }, {}), ft = Object.entries(ut).sort((Wt, wt) => wt[1] - Wt[1]), Tt = ft[0], Ct = Tt ? Tt[0] : "—", gt = Tt && Ft > 0 ? Tt[1] / Ft * 100 : 0, Rt = gt > 35, ht = ft[1], Et = ht ? ht[0] : null, Lt = ht && Ft > 0 ? ht[1] / Ft * 100 : 0, Ut = Ft > 0 ? ft.slice(2).reduce((Wt, wt) => Wt + wt[1], 0) / Ft * 100 : 0, Qt = i.length > 0 ? [...i].sort((Wt, wt) => Number(Wt.rate) - Number(wt.rate))[0] : null, Gt = Qt ? 7.9 - Number(Qt.rate) : 0, Ht = Qt ? Number(Qt.principal) * (Gt / 100) : 0, er = Array.from(new Set(i.map(Wt => Wt.bankName).filter(Boolean)));
    er.length === 0 && er.push("Chase Bank", "HDFC Bank", "SC Bank");
    const ar = () => {
            e.length !== 0 && ot(Wt => (Wt + 1) % e.length)
        },
        ur = e[tt] || e[0] || {
            id: "default",
            name: "Jonathan"
        },
        gr = i.filter(Wt => Wt.owner_id === ur.id).reduce((Wt, wt) => {
            const zt = wt.bankName || "Unknown Bank",
                vt = (Number(wt.principal) || 0) * (Number(wt.rate) || 0) / 100;
            return Wt[zt] = (Wt[zt] || 0) + vt, Wt
        }, {}),
        cr = Object.values(gr).reduce((Wt, wt) => Wt + wt, 0),
        rr = i.reduce((Wt, wt) => {
            const zt = wt.bankName || "Unknown Bank";
            return Wt[zt] || (Wt[zt] = []), Wt[zt].push(wt), Wt
        }, {}),
        ir = (Wt, wt) => {
            const zt = Wt.toLowerCase();
            return zt.includes("icici") ? {
                icon: "account_balance",
                bg: "bg-primary-container text-on-primary-container"
            } : zt.includes("dbs") ? {
                icon: "payments",
                bg: "bg-secondary-container text-on-secondary-container"
            } : zt.includes("yes") ? {
                icon: "account_balance_wallet",
                bg: "bg-tertiary-container text-on-tertiary-container"
            } : zt.includes("shriram") ? {
                icon: "apartment",
                bg: "bg-surface-container-high text-on-surface border border-outline-variant"
            } : [{
                icon: "account_balance",
                bg: "bg-primary-container text-on-primary-container"
            }, {
                icon: "payments",
                bg: "bg-secondary-container text-on-secondary-container"
            }, {
                icon: "account_balance_wallet",
                bg: "bg-tertiary-container text-on-tertiary-container"
            }, {
                icon: "apartment",
                bg: "bg-surface-container-high text-on-surface border border-outline-variant"
            }][wt % 4]
        },
        pr = [...i].filter(Wt => Wt.maturityDate).sort((Wt, wt) => new Date(Wt.maturityDate) - new Date(wt.maturityDate)).slice(0, 5),
        yr = ["bg-primary-container text-on-primary-container", "bg-secondary-container text-on-secondary-container", "bg-tertiary-container text-on-tertiary-container"],
        vr = Wt => !Wt || Wt === "—" ? "??" : Wt.split(" ").map(wt => wt[0]).join("").toUpperCase().slice(0, 2),
        Sr = () => {
            const Wt = Object.entries(ut).sort((vt, It) => It[1] - vt[1]),
                wt = ["#004532", "#725c00", "#652925", "#bec9c2"];
            let zt = 0;
            return jsxRuntimeExports.jsxs("div", {
                className: "flex flex-col items-center gap-6",
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "relative w-40 h-40 flex items-center justify-center",
                    children: [jsxRuntimeExports.jsxs("svg", {
                        width: "160",
                        height: "160",
                        viewBox: "0 0 36 36",
                        className: "transform -rotate-90",
                        children: [jsxRuntimeExports.jsx("circle", {
                            cx: "18",
                            cy: "18",
                            r: "16",
                            fill: "transparent",
                            stroke: "#f1f4f0",
                            strokeWidth: "3"
                        }), Wt.map(([vt, It], Jt) => {
                            const sr = It / Ft * 100,
                                Vt = `${sr.toFixed(1)} 100`,
                                $t = `-${zt.toFixed(1)}`;
                            return zt += sr, jsxRuntimeExports.jsx("circle", {
                                cx: "18",
                                cy: "18",
                                r: "16",
                                fill: "transparent",
                                stroke: wt[Jt % wt.length],
                                strokeWidth: "3.5",
                                strokeDasharray: Vt,
                                strokeDashoffset: $t,
                                className: "transition-all duration-500"
                            }, vt)
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "absolute flex flex-col items-center text-center",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "text-[10px] text-on-surface-variant uppercase font-bold tracking-wider",
                            children: "Top Bank"
                        }), jsxRuntimeExports.jsx("span", {
                            className: "text-body-md font-bold text-primary truncate max-w-[100px]",
                            children: Ct
                        })]
                    })]
                }), jsxRuntimeExports.jsx("div", {
                    className: "w-full flex flex-col gap-2",
                    children: Wt.map(([vt, It], Jt) => {
                        const sr = It / Ft * 100;
                        return jsxRuntimeExports.jsxs("div", {
                            className: "flex items-center justify-between text-label-md",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex items-center gap-2",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "w-2.5 h-2.5 rounded-full",
                                    style: {
                                        backgroundColor: wt[Jt % wt.length]
                                    }
                                }), jsxRuntimeExports.jsx("span", {
                                    className: "text-on-surface-variant",
                                    children: vt
                                })]
                            }), jsxRuntimeExports.jsxs("span", {
                                className: "font-bold text-on-surface",
                                children: [sr.toFixed(0), "%"]
                            })]
                        }, vt)
                    })
                })]
            })
        };
    return jsxRuntimeExports.jsxs("div", {
        className: "w-full px-4 py-8",
        children: [jsxRuntimeExports.jsx("style", {
            children: `
        body { font-family: 'Inter', sans-serif; }
        .material-symbols-outlined {
            font-variation-settings: 'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24;
        }
        .mini-pulse {
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            border-left: 3px solid transparent;
        }
        .mini-pulse:hover {
            transform: translateY(-4px);
            border-left-color: #004532;
            box-shadow: 0 12px 24px -8px rgba(0,0,0,0.1);
        }
        .bank-folder {
            border-top: 1px solid #bec9c2;
        }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        .phi-gap { gap: 1.618rem; }
        .phi-p { padding: 1.618rem; }
        .yield-transition {
            transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .ledger-row {
            transition: all 0.2s ease;
        }
        .ledger-row:hover {
            background-color: #f1f4f0;
        }
        .details-content {
            transition: max-height 0.3s ease-out;
        }
        .chevron-icon {
            transition: transform 0.3s ease-in-out;
        }
      `
        }), jsxRuntimeExports.jsxs("div", {
            className: "mb-section-gap",
            children: [jsxRuntimeExports.jsxs("nav", {
                className: "flex items-center gap-2 mb-4 text-on-surface-variant font-label-sm text-label-sm",
                children: [jsxRuntimeExports.jsx("button", {
                    type: "button",
                    onClick: () => dt ? dt() : null,
                    className: "hover:text-primary bg-transparent border-none p-0 cursor-pointer font-bold text-on-surface-variant",
                    children: "Assets"
                }), jsxRuntimeExports.jsx("span", {
                    className: "material-symbols-outlined text-[14px]",
                    children: "chevron_right"
                }), jsxRuntimeExports.jsx("span", {
                    className: "text-primary font-bold",
                    children: "Fixed Deposits"
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "flex items-end justify-between",
                children: [jsxRuntimeExports.jsx("h1", {
                    className: "font-headline-lg text-headline-lg text-on-surface m-0",
                    children: "Fixed Deposits Management"
                }), jsxRuntimeExports.jsxs("button", {
                    type: "button",
                    className: "flex items-center gap-2 px-[21px] py-[8px] bg-primary text-on-primary font-label-md transition-all duration-300 hover:bg-primary-container hover:-translate-y-0.5 hover:shadow-lg active:scale-95 shadow-md border-none cursor-pointer group rounded-full",
                    onClick: lt,
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-[18px] transition-transform group-hover:rotate-90",
                        children: "add"
                    }), jsxRuntimeExports.jsx("span", {
                        className: "text-[13px]",
                        children: "Add Fixed Deposit"
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "grid grid-cols-1 md:grid-cols-3 gap-6 mb-section-gap",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest border border-solid border-outline-variant p-6 rounded-xl",
                children: [jsxRuntimeExports.jsx("p", {
                    className: "text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider mb-2 m-0",
                    children: "Total Invested Amount"
                }), jsxRuntimeExports.jsx("h3", {
                    className: "text-display-lg font-display-lg text-primary m-0",
                    children: fmtCurr(Ft)
                }), jsxRuntimeExports.jsxs("div", {
                    className: "flex items-center gap-1 text-primary mt-2",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-[16px]",
                        children: i.length > 0 ? "lock" : "savings"
                    }), jsxRuntimeExports.jsx("span", {
                        className: "text-label-md font-label-md",
                        children: i.length > 0 ? `${i.length} Active Deposit${i.length > 1 ? 's' : ''}` : "0 Active Deposits"
                    })]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest border border-solid border-outline-variant p-6 rounded-xl",
                children: [jsxRuntimeExports.jsx("p", {
                    className: "text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider mb-2 m-0",
                    children: "Avg. Interest Rate"
                }), jsxRuntimeExports.jsxs("h3", {
                    className: "text-display-lg font-display-lg text-secondary m-0",
                    children: [Ot.toFixed(2), "%"]
                }), jsxRuntimeExports.jsx("p", {
                    className: "text-label-md font-label-md text-on-surface-variant mt-2 m-0",
                    children: "Benchmark: 6.80% (TBills)"
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest border border-solid border-outline-variant p-6 rounded-xl",
                children: [jsxRuntimeExports.jsx("p", {
                    className: "text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider mb-2 m-0",
                    children: "Next Maturity"
                }), mt ? jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, {
                    children: [jsxRuntimeExports.jsxs("h3", {
                        className: "text-display-lg font-display-lg text-tertiary m-0",
                        children: [bt, " Days"]
                    }), jsxRuntimeExports.jsxs("p", {
                        className: "text-label-md font-label-md text-on-surface-variant mt-2 m-0",
                        children: [mt.bankName, " • ", fmtCurr(mt.principal, !0)]
                    })]
                }) : jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, {
                    children: [jsxRuntimeExports.jsx("h3", {
                        className: "text-display-lg font-display-lg text-tertiary m-0",
                        children: "—"
                    }), jsxRuntimeExports.jsx("p", {
                        className: "text-label-md font-label-md text-on-surface-variant mt-2 m-0",
                        children: "No upcoming maturity"
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "bg-surface-container-lowest border border-solid border-outline-variant p-6 rounded-2xl mb-8 transition-all hover:shadow-md",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "flex items-center gap-2 mb-4 text-primary",
                children: [jsxRuntimeExports.jsx("span", {
                    className: "material-symbols-outlined",
                    children: "psychology"
                }), jsxRuntimeExports.jsx("h2", {
                    className: "font-headline-md text-headline-md m-0",
                    children: "Concentration Intelligence"
                })]
            }), Ft > 0 && jsxRuntimeExports.jsx("div", {
                className: "bg-primary/5 border border-solid border-primary/10 p-4 rounded-xl mb-6",
                children: jsxRuntimeExports.jsxs("div", {
                    className: "flex items-start gap-3",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-primary",
                        children: "warning"
                    }), jsxRuntimeExports.jsxs("p", {
                        className: "text-body-md font-medium text-on-surface m-0",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "text-primary font-bold",
                            children: Rt ? "High Concentration Alert:" : "Balanced Portfolio:"
                        }), " ", gt.toFixed(0), "% of total liquidity is currently concentrated in ", Ct, "."]
                    })]
                })
            }), jsxRuntimeExports.jsxs("ul", {
                className: "space-y-3 p-0 m-0 list-none",
                children: [jsxRuntimeExports.jsxs("li", {
                    className: "flex items-start gap-3",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-primary text-[20px] mt-0.5",
                        children: "check_circle"
                    }), jsxRuntimeExports.jsx("p", {
                        className: "text-body-md text-on-surface-variant m-0",
                        children: Rt ? "Portfolio diversification is currently sub-optimal with a heavy reliance on single-issuer instruments." : "Portfolio diversification is within healthy parameters across active banking entities."
                    })]
                }), Et && jsxRuntimeExports.jsxs("li", {
                    className: "flex items-start gap-3",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-primary text-[20px] mt-0.5",
                        children: "check_circle"
                    }), jsxRuntimeExports.jsxs("p", {
                        className: "text-body-md text-on-surface-variant m-0",
                        children: [Et, " holds ", Lt.toFixed(0), "% of total assets, providing a moderate secondary buffer."]
                    })]
                }), Ut > 0 && jsxRuntimeExports.jsxs("li", {
                    className: "flex items-start gap-3",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-primary text-[20px] mt-0.5",
                        children: "check_circle"
                    }), jsxRuntimeExports.jsxs("p", {
                        className: "text-body-md text-on-surface-variant m-0",
                        children: ["Other institutions account for the remaining ", Ut.toFixed(0), "% of exposure."]
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsxs("section", {
            className: "mb-section-gap",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "flex items-center justify-between mb-8",
                children: [jsxRuntimeExports.jsx("h2", {
                    className: "font-headline-md text-headline-md text-on-surface m-0",
                    children: "Liquidity Matrix"
                }), jsxRuntimeExports.jsx("span", {
                    className: "text-label-sm text-on-surface-variant uppercase font-bold tracking-wider",
                    children: "Invested Amount by Family & Bank"
                })]
            }), jsxRuntimeExports.jsx("div", {
                className: "bg-surface-container-lowest border border-solid border-outline-variant rounded-2xl overflow-hidden p-6",
                children: jsxRuntimeExports.jsxs("div", {
                    className: "grid grid-cols-12 gap-y-6",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "col-span-12 grid grid-cols-12 pb-4 sticky top-0 bg-surface-container-lowest z-10 border-b border-solid border-outline-variant/30",
                        children: [jsxRuntimeExports.jsx("div", {
                            className: "col-span-3"
                        }), jsxRuntimeExports.jsx("div", {
                            className: "col-span-6 px-1 flex items-center",
                            children: jsxRuntimeExports.jsx("span", {
                                className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-widest",
                                children: "Bank Contributions"
                            })
                        }), jsxRuntimeExports.jsx("div", {
                            className: "col-span-3 px-1 flex justify-center",
                            children: jsxRuntimeExports.jsx("span", {
                                className: "text-label-sm font-bold text-primary uppercase tracking-widest",
                                children: "Total Assets"
                            })
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "col-span-12 max-h-[450px] overflow-y-auto no-scrollbar grid grid-cols-12 gap-y-10 py-4",
                        children: [e.map((Wt, wt) => {
                            const zt = i.filter(It => It.owner_id === Wt.id),
                                vt = zt.reduce((It, Jt) => It + (Number(Jt.principal) || 0), 0);
                            return jsxRuntimeExports.jsxs(Fragment, {
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "col-span-3 flex items-center gap-4",
                                    children: [jsxRuntimeExports.jsx("div", {
                                        className: `w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs ${yr[wt%yr.length]}`,
                                        children: vr(Wt.name)
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "font-body-md font-semibold text-on-surface",
                                        children: Wt.name
                                    })]
                                }), jsxRuntimeExports.jsx("div", {
                                    className: "col-span-6 overflow-x-auto no-scrollbar flex gap-4 px-1",
                                    children: er.map(It => {
                                        const Jt = zt.filter(sr => sr.bankName === It).reduce((sr, Vt) => sr + (Number(Vt.principal) || 0), 0);
                                        return Jt > 0 ? jsxRuntimeExports.jsxs("div", {
                                            className: "min-w-[180px] flex-shrink-0 bg-white p-4 rounded-xl border border-solid border-outline-variant/30 relative overflow-hidden group transition-all hover:shadow-md",
                                            children: [jsxRuntimeExports.jsx("div", {
                                                className: "absolute top-0 left-0 w-1.5 h-full bg-primary"
                                            }), jsxRuntimeExports.jsx("span", {
                                                className: "text-[10px] text-on-surface-variant uppercase font-bold mb-1 block",
                                                children: It
                                            }), jsxRuntimeExports.jsx("span", {
                                                className: "text-[20px] font-bold text-primary",
                                                children: fmtCurr(Jt, !0)
                                            })]
                                        }, It) : jsxRuntimeExports.jsxs("div", {
                                            className: "min-w-[180px] flex-shrink-0 bg-surface-container-low p-4 rounded-xl border border-dashed border-outline-variant/50 flex flex-col justify-center",
                                            children: [jsxRuntimeExports.jsx("span", {
                                                className: "text-[10px] text-on-surface-variant/40 uppercase font-bold mb-1 block",
                                                children: It
                                            }), jsxRuntimeExports.jsx("span", {
                                                className: "text-on-surface-variant/40 font-bold text-[18px]",
                                                children: "—"
                                            })]
                                        }, It)
                                    })
                                }), jsxRuntimeExports.jsx("div", {
                                    className: "col-span-3 px-1",
                                    children: jsxRuntimeExports.jsx("div", {
                                        className: "bg-primary/5 p-4 rounded-xl border border-solid border-primary/20 text-center h-full flex flex-col justify-center",
                                        children: jsxRuntimeExports.jsx("p", {
                                            className: "text-primary font-bold text-[22px] tracking-tight m-0",
                                            children: fmtCurr(vt, !0)
                                        })
                                    })
                                })]
                            }, Wt.id)
                        }), jsxRuntimeExports.jsx("div", {
                            className: "col-span-3 flex items-center px-2 pt-6 border-t border-solid border-outline-variant/50 sticky bottom-0 bg-surface-container-lowest",
                            children: jsxRuntimeExports.jsx("span", {
                                className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-widest",
                                children: "Total by Bank"
                            })
                        }), jsxRuntimeExports.jsx("div", {
                            className: "col-span-6 overflow-x-auto no-scrollbar flex gap-4 px-1 pt-6 border-t border-solid border-outline-variant/50 sticky bottom-0 bg-surface-container-lowest",
                            children: er.map(Wt => {
                                const wt = i.filter(zt => zt.bankName === Wt).reduce((zt, vt) => zt + (Number(vt.principal) || 0), 0);
                                return jsxRuntimeExports.jsxs("div", {
                                    className: "min-w-[180px] flex-shrink-0 bg-surface-container p-4 rounded-xl border border-solid border-outline-variant/50",
                                    children: [jsxRuntimeExports.jsxs("span", {
                                        className: "text-[10px] text-on-surface-variant uppercase font-bold mb-1 block",
                                        children: [Wt, " Total"]
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "text-[20px] font-bold text-on-surface",
                                        children: fmtCurr(wt, !0)
                                    })]
                                }, Wt)
                            })
                        }), jsxRuntimeExports.jsx("div", {
                            className: "col-span-3 px-1 pt-6 border-t border-solid border-outline-variant/50 sticky bottom-0 bg-surface-container-lowest",
                            children: jsxRuntimeExports.jsx("div", {
                                className: "bg-primary p-4 rounded-xl text-center shadow-md",
                                children: jsxRuntimeExports.jsx("p", {
                                    className: "text-on-primary font-bold text-[22px] tracking-tight m-0",
                                    children: fmtCurr(Ft, !0)
                                })
                            })
                        })]
                    })]
                })
            })]
        }), jsxRuntimeExports.jsxs("section", {
            className: "mb-section-gap",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "flex items-center justify-between mb-8",
                children: [jsxRuntimeExports.jsx("h2", {
                    className: "font-headline-md text-headline-md text-on-surface m-0",
                    children: "Yield Map"
                }), jsxRuntimeExports.jsx("span", {
                    className: "text-label-sm text-on-surface-variant uppercase font-bold tracking-wider",
                    children: "Projected Interest Income"
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest p-8 rounded-2xl border border-solid border-outline-variant relative",
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "flex flex-col md:flex-row items-center phi-gap relative",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "w-full md:w-48 flex-shrink-0",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "flex items-center gap-3 mb-2",
                            children: [jsxRuntimeExports.jsx("div", {
                                className: "w-8 h-8 rounded bg-primary/10 flex items-center justify-center",
                                children: jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined text-primary text-sm",
                                    children: "person"
                                })
                            }), jsxRuntimeExports.jsx("p", {
                                className: "text-label-sm text-on-surface-variant uppercase font-bold tracking-tight m-0",
                                id: "activeMemberName",
                                children: ur.name
                            })]
                        }), jsxRuntimeExports.jsx("p", {
                            className: "text-headline-md font-bold text-on-surface leading-tight m-0",
                            children: "Interest Flow"
                        })]
                    }), jsxRuntimeExports.jsx("div", {
                        className: "flex-grow relative min-h-[120px] w-full",
                        children: jsxRuntimeExports.jsx("div", {
                            className: "grid grid-cols-1 gap-6 w-full md:grid-cols-4",
                            children: Object.entries(gr).length > 0 ? jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, {
                                children: [Object.entries(gr).map(([Wt, wt], zt) => {
                                    const vt = ["bg-primary", "bg-secondary", "bg-tertiary"];
                                    return jsxRuntimeExports.jsxs("div", {
                                        className: "bg-surface-container-low p-6 rounded-xl border border-solid border-outline-variant/30 relative overflow-hidden group",
                                        children: [jsxRuntimeExports.jsx("div", {
                                            className: `absolute top-0 left-0 w-1.5 h-full ${vt[zt%vt.length]}`
                                        }), jsxRuntimeExports.jsx("span", {
                                            className: "text-[10px] text-on-surface-variant uppercase font-bold mb-1 block",
                                            children: Wt
                                        }), jsxRuntimeExports.jsx("span", {
                                            className: "text-[28px] font-bold text-primary",
                                            children: fmtCurr(wt)
                                        })]
                                    }, Wt)
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "bg-primary/5 p-6 rounded-xl border border-solid border-primary/20 relative overflow-hidden group",
                                    children: [jsxRuntimeExports.jsx("div", {
                                        className: "absolute top-0 left-0 w-1.5 h-full bg-primary"
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "text-[10px] text-primary uppercase font-bold mb-1 block",
                                        children: "Total Interest"
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "text-[28px] font-bold text-primary",
                                        children: fmtCurr(cr)
                                    })]
                                })]
                            }) : jsxRuntimeExports.jsx("div", {
                                className: "col-span-4 bg-surface-container-low/40 p-6 rounded-xl border border-dashed border-outline-variant/50 flex items-center justify-center h-full min-h-[100px]",
                                children: jsxRuntimeExports.jsx("span", {
                                    className: "text-on-surface-variant/30 font-bold",
                                    children: "No holdings or projected yields for this member"
                                })
                            })
                        })
                    })]
                }), jsxRuntimeExports.jsx("div", {
                    className: "absolute -bottom-4 left-1/2 -translate-x-1/2 flex items-center justify-center",
                    children: jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "material-symbols-outlined hover:text-primary transition-all duration-300 cursor-pointer text-[32px] active:scale-95 hover:scale-110 text-on-surface-variant bg-transparent border-none",
                        id: "cycleMembersBtn",
                        onClick: ar,
                        title: "Cycle members",
                        children: "expand_more"
                    })
                })]
            })]
        }), jsxRuntimeExports.jsxs("section", {
            className: "mb-section-gap",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "flex items-center justify-between mb-8",
                children: [jsxRuntimeExports.jsx("h2", {
                    className: "font-headline-md text-headline-md text-on-surface m-0",
                    children: "Bank Portfolio Folders"
                }), jsxRuntimeExports.jsx("span", {
                    className: "text-label-sm text-on-surface-variant uppercase font-bold tracking-wider",
                    children: "Modular Ledger View"
                })]
            }), jsxRuntimeExports.jsx("div", {
                className: "space-y-8",
                children: Object.entries(rr).length > 0 ? Object.entries(rr).map(([Wt, wt], zt) => {
                    const vt = ir(Wt, zt);
                    return jsxRuntimeExports.jsxs("div", {
                        className: "group-bank",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "flex items-center gap-3 mb-4 px-2",
                            children: [jsxRuntimeExports.jsx("div", {
                                className: `w-10 h-10 rounded-lg flex items-center justify-center ${vt.bg}`,
                                children: jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined",
                                    children: vt.icon
                                })
                            }), jsxRuntimeExports.jsx("h3", {
                                className: "text-headline-md font-semibold text-on-surface m-0",
                                children: Wt
                            }), jsxRuntimeExports.jsxs("span", {
                                className: "text-label-sm bg-surface-container-high px-2 py-1 rounded text-on-surface-variant",
                                children: [wt.length, " ", wt.length === 1 ? "Active Entry" : "Active Entries"]
                            })]
                        }), jsxRuntimeExports.jsx("div", {
                            className: "bg-surface-container-lowest border border-solid border-outline-variant rounded-xl overflow-hidden divide-y divide-solid divide-outline-variant/30",
                            children: wt.map(It => jsxRuntimeExports.jsxs("div", {
                                className: "grid grid-cols-1 md:grid-cols-7 gap-4 p-4 items-center ledger-row",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-[10px] text-on-surface-variant uppercase font-bold mb-1",
                                        children: "Category"
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "text-label-md font-medium text-primary",
                                        children: It.category || "Bank FD"
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-[10px] text-on-surface-variant uppercase font-bold mb-1",
                                        children: "FD Number"
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "text-label-md font-mono",
                                        children: It.fdNo
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-[10px] text-on-surface-variant uppercase font-bold mb-1",
                                        children: "Owner"
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex items-center gap-2",
                                        children: [jsxRuntimeExports.jsx("div", {
                                            className: "w-6 h-6 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center text-[10px] font-bold",
                                            children: vr(ownerName(It.owner_id, e))
                                        }), jsxRuntimeExports.jsx("span", {
                                            className: "text-label-md",
                                            children: ownerName(It.owner_id, e)
                                        })]
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-[10px] text-on-surface-variant uppercase font-bold mb-1",
                                        children: "Principal"
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "text-label-md font-semibold",
                                        children: fmtCurr(It.principal)
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-[10px] text-on-surface-variant uppercase font-bold mb-1",
                                        children: "Rate"
                                    }), jsxRuntimeExports.jsxs("span", {
                                        className: "text-label-md",
                                        children: [Number(It.rate).toFixed(2), "%"]
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-[10px] text-on-surface-variant uppercase font-bold mb-1",
                                        children: "Maturity Date"
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "text-label-md",
                                        children: fmtDate(It.maturityDate)
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col text-right",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-[10px] text-on-surface-variant uppercase font-bold mb-1",
                                        children: "Maturity Value"
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "text-label-md font-bold text-primary",
                                        children: fmtCurr(It.maturityAmt)
                                    })]
                                })]
                            }, It.id))
                        })]
                    }, Wt)
                }) : jsxRuntimeExports.jsxs("div", {
                    className: "bg-surface-container-lowest border border-dashed border-outline-variant/60 p-8 rounded-xl text-center",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-[48px] text-outline-variant mb-2",
                        children: "folder_open"
                    }), jsxRuntimeExports.jsx("p", {
                        className: "text-body-md text-on-surface-variant m-0",
                        children: 'No fixed deposit folders. Click "Add Fixed Deposit" to start.'
                    })]
                })
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "grid grid-cols-1 lg:grid-cols-12 gap-gutter",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "lg:col-span-8 space-y-6",
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "flex items-center justify-between px-2",
                    children: [jsxRuntimeExports.jsx("h2", {
                        className: "font-headline-md text-headline-md text-on-surface m-0",
                        children: "Active Portfolio"
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "flex gap-2",
                        children: [jsxRuntimeExports.jsx("button", {
                            type: "button",
                            className: "p-2 rounded-lg hover:bg-surface-container-high text-on-surface-variant transition-colors border-none bg-transparent cursor-pointer flex items-center",
                            children: jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined",
                                children: "filter_list"
                            })
                        }), jsxRuntimeExports.jsx("button", {
                            type: "button",
                            className: "p-2 rounded-lg hover:bg-surface-container-high text-on-surface-variant transition-colors border-none bg-transparent cursor-pointer flex items-center",
                            children: jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined",
                                children: "sort"
                            })
                        })]
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "grid grid-cols-1 md:grid-cols-2 gap-6 items-start",
                    children: [Qt && jsxRuntimeExports.jsxs("div", {
                        className: "col-span-full bg-primary/5 border border-solid border-primary/20 rounded-xl p-6 mb-2 relative overflow-hidden",
                        children: [jsxRuntimeExports.jsx("div", {
                            className: "absolute top-0 right-0 p-4 opacity-10",
                            children: jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined text-[64px] text-primary",
                                children: "auto_awesome"
                            })
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "flex items-center gap-2 mb-4 text-primary",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined text-[20px]",
                                children: "auto_awesome"
                            }), jsxRuntimeExports.jsx("h3", {
                                className: "text-label-md font-bold uppercase tracking-wider m-0",
                                children: "Yield Optimization Intelligence"
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "space-y-4 relative z-10",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex items-start gap-3",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined text-primary mt-1",
                                    children: "info"
                                }), jsxRuntimeExports.jsxs("div", {
                                    children: [jsxRuntimeExports.jsxs("p", {
                                        className: "text-body-md font-semibold text-on-surface mb-1 m-0",
                                        children: ["Low Yield Detected: Your ", Qt.bankName, " Fixed Deposit (ID: ", Qt.fdNo, ") is currently earning ", Number(Qt.rate).toFixed(2), "%, which is ", Gt.toFixed(2), "% below the current market leader."]
                                    }), jsxRuntimeExports.jsxs("p", {
                                        className: "text-body-md text-on-surface-variant m-0",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "font-bold text-primary",
                                            children: "Strategy:"
                                        }), " We recommend preclosing this deposit and reinvesting in 'DBS Premier Yield' at 7.90% p.a. to gain an additional ", fmtCurr(Ht), " in annual interest."]
                                    })]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-wrap gap-3 mt-4",
                                children: [jsxRuntimeExports.jsx("button", {
                                    type: "button",
                                    className: "px-4 py-2 bg-primary text-on-primary rounded-lg font-label-md hover:bg-primary-container transition-all shadow-sm border-none cursor-pointer",
                                    onClick: lt,
                                    children: "Open New FD"
                                }), jsxRuntimeExports.jsx("button", {
                                    type: "button",
                                    className: "px-4 py-2 border border-solid border-primary text-primary bg-white rounded-lg font-label-md hover:bg-primary/5 transition-all cursor-pointer",
                                    onClick: () => s("Initiating preclosure simulator...", "info"),
                                    children: "Execute Preclosure"
                                })]
                            })]
                        })]
                    }), i.map(Wt => jsxRuntimeExports.jsxs("div", {
                        className: "account-card bg-surface-container-lowest rounded-xl border border-solid border-outline-variant custom-shadow overflow-hidden transition-all duration-200 hover:shadow-lg flex flex-col",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "p-5 flex flex-col gap-4",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex items-start justify-between",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex items-center gap-3",
                                    children: [jsxRuntimeExports.jsx("div", {
                                        className: "w-10 h-10 bg-surface-container flex items-center justify-center rounded-full border border-solid border-outline-variant",
                                        children: jsxRuntimeExports.jsx("span", {
                                            className: "material-symbols-outlined text-primary text-[20px]",
                                            children: "account_balance"
                                        })
                                    }), jsxRuntimeExports.jsxs("div", {
                                        children: [jsxRuntimeExports.jsxs("h3", {
                                            className: "font-headline-md text-[18px] text-on-surface m-0",
                                            children: [Wt.bankName, " Fixed Deposit"]
                                        }), jsxRuntimeExports.jsxs("span", {
                                            className: "font-label-sm text-label-sm text-on-surface-variant",
                                            children: ["ID: ", Wt.fdNo]
                                        })]
                                    })]
                                }), jsxRuntimeExports.jsx("button", {
                                    type: "button",
                                    className: "p-1 rounded-full hover:bg-surface-container transition-colors border-none bg-transparent cursor-pointer flex items-center",
                                    onClick: () => Nt(Wt.id),
                                    children: jsxRuntimeExports.jsx("span", {
                                        className: `material-symbols-outlined text-on-surface-variant chevron-icon transition-transform duration-300 ${it[Wt.id]?"rotate-180":""}`,
                                        children: "expand_more"
                                    })
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex justify-between items-end",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "font-display-lg text-[24px] text-primary block",
                                        children: fmtCurr(Wt.maturityAmt)
                                    }), Wt.maturityDate && new Date(Wt.maturityDate) - Mt < 30 * 24 * 60 * 60 * 1e3 ? jsxRuntimeExports.jsx("span", {
                                        className: "px-2 py-0.5 bg-secondary-container text-on-secondary-container font-label-sm text-[10px] rounded uppercase",
                                        children: "Maturing Soon"
                                    }) : jsxRuntimeExports.jsx("span", {
                                        className: "px-2 py-0.5 bg-primary-fixed text-on-primary-fixed font-label-sm text-[10px] rounded uppercase",
                                        children: "Executing"
                                    })]
                                }), jsxRuntimeExports.jsx("button", {
                                    type: "button",
                                    className: "text-primary font-label-md text-label-md hover:underline bg-transparent border-none cursor-pointer",
                                    onClick: () => Nt(Wt.id),
                                    children: it[Wt.id] ? "Hide Details" : "View Details"
                                })]
                            })]
                        }), jsxRuntimeExports.jsx("div", {
                            className: "details-content transition-all duration-300 ease-in-out overflow-hidden",
                            style: {
                                maxHeight: it[Wt.id] ? "500px" : "0px"
                            },
                            children: jsxRuntimeExports.jsx("div", {
                                className: "details-inner",
                                children: jsxRuntimeExports.jsxs("div", {
                                    className: "p-5 grid grid-cols-2 gap-y-4 gap-x-2 bg-surface-container-low/30 border-t border-solid border-outline-variant",
                                    children: [jsxRuntimeExports.jsxs("div", {
                                        className: "flex flex-col gap-1",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "font-label-sm text-[11px] text-on-surface-variant uppercase opacity-70",
                                            children: "Principal"
                                        }), jsxRuntimeExports.jsx("span", {
                                            className: "font-body-md text-label-md font-semibold",
                                            children: fmtCurr(Wt.principal)
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex flex-col gap-1",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "font-label-sm text-[11px] text-on-surface-variant uppercase opacity-70",
                                            children: "Maturity Date"
                                        }), jsxRuntimeExports.jsx("span", {
                                            className: "font-body-md text-label-md",
                                            children: fmtDate(Wt.maturityDate)
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex flex-col gap-1",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "font-label-sm text-[11px] text-on-surface-variant uppercase opacity-70",
                                            children: "Interest Rate"
                                        }), jsxRuntimeExports.jsxs("span", {
                                            className: "font-body-md text-label-md",
                                            children: [Number(Wt.rate).toFixed(2), "% p.a."]
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex flex-col gap-1",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "font-label-sm text-[11px] text-on-surface-variant uppercase opacity-70",
                                            children: "Tenor"
                                        }), jsxRuntimeExports.jsx("span", {
                                            className: "font-body-md text-label-md",
                                            children: Wt.maturityDate && Wt.investedDate ? `${Math.round((new Date(Wt.maturityDate)-new Date(Wt.investedDate))/(1e3*60*60*24*30.4))} Months` : "—"
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex flex-col gap-1",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "font-label-sm text-[11px] text-on-surface-variant uppercase opacity-70",
                                            children: "Account Holder"
                                        }), jsxRuntimeExports.jsx("span", {
                                            className: "font-body-md text-label-md",
                                            children: ownerName(Wt.owner_id, e)
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex flex-col gap-1",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "font-label-sm text-[11px] text-on-surface-variant uppercase opacity-70",
                                            children: "Nominee"
                                        }), jsxRuntimeExports.jsx("span", {
                                            className: "font-body-md text-label-md",
                                            children: Wt.nominee || "—"
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex flex-col gap-1 col-span-2 border-t border-solid border-outline-variant/30 pt-3",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "font-label-sm text-[11px] text-on-surface-variant uppercase opacity-70",
                                            children: "Reinvestment"
                                        }), jsxRuntimeExports.jsxs("div", {
                                            className: "flex items-center gap-1",
                                            children: [jsxRuntimeExports.jsx("span", {
                                                className: "font-body-md text-label-md",
                                                children: Number(Wt.cumulative) === 1 ? "Auto-renew Principal" : "Close & Payout"
                                            }), Number(Wt.cumulative) === 1 && jsxRuntimeExports.jsx("span", {
                                                className: "material-symbols-outlined text-[14px] text-on-surface-variant",
                                                children: "refresh"
                                            })]
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex gap-2 col-span-2 mt-2",
                                        children: [jsxRuntimeExports.jsxs("button", {
                                            type: "button",
                                            className: "flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-white border border-solid border-outline-variant text-primary hover:bg-primary/5 transition-colors font-label-md text-label-md rounded cursor-pointer",
                                            onClick: () => ct(Wt),
                                            children: [jsxRuntimeExports.jsx("span", {
                                                className: "material-symbols-outlined text-[18px]",
                                                children: "edit"
                                            }), "Edit"]
                                        }), jsxRuntimeExports.jsxs("button", {
                                            type: "button",
                                            className: "flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-white border border-solid border-outline-variant text-primary hover:bg-primary/5 transition-colors font-label-md text-label-md rounded cursor-pointer",
                                            onClick: () => s("Downloading fixed deposit certificate...", "success"),
                                            children: [jsxRuntimeExports.jsx("span", {
                                                className: "material-symbols-outlined text-[18px]",
                                                children: "download"
                                            }), "Certificate"]
                                        })]
                                    })]
                                })
                            })
                        })]
                    }, Wt.id))]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "lg:col-span-4 space-y-8",
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "bg-surface-container-lowest border border-solid border-outline-variant p-6 rounded-2xl",
                    children: [jsxRuntimeExports.jsx("h3", {
                        className: "font-headline-md text-[18px] text-on-surface mb-6 mt-0",
                        children: "Maturity Timeline"
                    }), jsxRuntimeExports.jsx("div", {
                        className: "space-y-6",
                        children: pr.length > 0 ? pr.map(Wt => {
                            const zt = new Date(Wt.maturityDate).toLocaleDateString("en-IN", {
                                month: "short",
                                year: "numeric"
                            });
                            return jsxRuntimeExports.jsxs("div", {
                                className: "flex gap-4 items-start relative",
                                children: [jsxRuntimeExports.jsx("div", {
                                    className: "flex flex-col items-center",
                                    children: jsxRuntimeExports.jsx("div", {
                                        className: "w-3.5 h-3.5 rounded-full bg-secondary border-4 border-solid border-white ring-2 ring-secondary/20 z-10"
                                    })
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-1 -mt-1",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-[11px] font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: zt
                                    }), jsxRuntimeExports.jsxs("span", {
                                        className: "font-body-md font-semibold text-on-surface",
                                        children: [Wt.bankName, " Fixed Deposit"]
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "text-label-sm text-outline font-semibold",
                                        children: fmtCurr(Wt.maturityAmt)
                                    })]
                                })]
                            }, Wt.id)
                        }) : jsxRuntimeExports.jsx("p", {
                            className: "text-body-md text-on-surface-variant m-0",
                            children: "No upcoming maturities scheduled."
                        })
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "bg-surface-container-lowest border border-solid border-outline-variant p-6 rounded-2xl",
                    children: [jsxRuntimeExports.jsx("h3", {
                        className: "font-headline-md text-[18px] text-on-surface mb-6 mt-0",
                        children: "Issuer Allocation"
                    }), Ft > 0 ? Sr() : jsxRuntimeExports.jsx("p", {
                        className: "text-body-md text-on-surface-variant m-0",
                        children: "Add fixed deposits to view institution allocation chart."
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: `fixed inset-0 z-[100] ${o?"visible":"invisible"}`,
            children: [jsxRuntimeExports.jsx("div", {
                className: `absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-300 ${o?"opacity-100":"opacity-0"}`,
                onClick: () => c(!1)
            }), jsxRuntimeExports.jsxs("div", {
                className: `absolute right-0 top-0 h-full w-full max-w-xl bg-surface-bright shadow-2xl border-l border-solid border-outline-variant transform transition-transform duration-300 ease-in-out overflow-y-auto ${o?"translate-x-0":"translate-x-full"}`,
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "p-8 border-b border-solid border-outline-variant flex items-center justify-between bg-surface-container-low sticky top-0 z-10",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "flex flex-col",
                        children: [jsxRuntimeExports.jsx("h2", {
                            className: "text-headline-md font-headline-md text-primary m-0",
                            id: "drawer-title",
                            children: d ? "Edit Fixed Deposit" : "Add Fixed Deposit"
                        }), jsxRuntimeExports.jsx("p", {
                            className: "text-label-sm text-on-surface-variant m-0 mt-1",
                            id: "drawer-subtitle",
                            children: d ? "Update existing deposit information" : "Record a new fixed deposit instrument"
                        })]
                    }), jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "p-2 hover:bg-surface-container-highest rounded-full transition-all active:scale-95 border-none bg-transparent cursor-pointer flex items-center",
                        onClick: () => c(!1),
                        children: jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-on-surface-variant",
                            children: "close"
                        })
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "p-8",
                    children: [_e.length > 0 && jsxRuntimeExports.jsx("div", {
                        className: "mb-6 p-4 bg-error-container border border-solid border-error/20 rounded-lg",
                        children: _e.map((Wt, wt) => jsxRuntimeExports.jsxs("div", {
                            className: "text-[13px] text-error",
                            children: ["• ", Wt]
                        }, wt))
                    }), jsxRuntimeExports.jsxs("form", {
                        onSubmit: xt,
                        className: "flex flex-col gap-8",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "grid grid-cols-1 gap-6",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col gap-2",
                                children: [jsxRuntimeExports.jsx("label", {
                                    className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                    children: "Bank / Issuer Name *"
                                }), jsxRuntimeExports.jsx("input", {
                                    type: "text",
                                    value: rt.bankName,
                                    onChange: Wt => j({
                                        ...rt,
                                        bankName: Wt.target.value
                                    }),
                                    placeholder: "e.g., Chase Bank",
                                    className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                    required: !0
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "grid grid-cols-2 gap-4",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-2",
                                    children: [jsxRuntimeExports.jsx("label", {
                                        className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: "FD Category *"
                                    }), jsxRuntimeExports.jsxs("select", {
                                        value: rt.category || "Bank FD",
                                        onChange: Wt => j({
                                            ...rt,
                                            category: Wt.target.value
                                        }),
                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23707974%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[length:20px_20px] bg-[right_1rem_center] bg-no-repeat",
                                        children: [jsxRuntimeExports.jsx("option", {
                                            value: "Bank FD",
                                            children: "Bank FD"
                                        }), jsxRuntimeExports.jsx("option", {
                                            value: "NBFC FD",
                                            children: "NBFC FD"
                                        }), jsxRuntimeExports.jsx("option", {
                                            value: "Corporate FD",
                                            children: "Corporate FD"
                                        })]
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-2",
                                    children: [jsxRuntimeExports.jsx("label", {
                                        className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: "Receipt / FD Number *"
                                    }), jsxRuntimeExports.jsx("input", {
                                        type: "text",
                                        value: rt.fdNo,
                                        onChange: Wt => j({
                                            ...rt,
                                            fdNo: Wt.target.value
                                        }),
                                        placeholder: "FD-001234",
                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all font-mono",
                                        required: !0
                                    })]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "grid grid-cols-2 gap-4",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-2",
                                    children: [jsxRuntimeExports.jsx("label", {
                                        className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: "Owner / Holder *"
                                    }), jsxRuntimeExports.jsxs("select", {
                                        value: rt.owner_id,
                                        onChange: Wt => j({
                                            ...rt,
                                            owner_id: Wt.target.value
                                        }),
                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23707974%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[length:20px_20px] bg-[right_1rem_center] bg-no-repeat",
                                        required: !0,
                                        children: [jsxRuntimeExports.jsx("option", {
                                            value: "",
                                            children: "Select Owner"
                                        }), e.map(Wt => jsxRuntimeExports.jsx("option", {
                                            value: Wt.id,
                                            children: Wt.name
                                        }, Wt.id))]
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-2",
                                    children: [jsxRuntimeExports.jsx("label", {
                                        className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: "Nominee"
                                    }), jsxRuntimeExports.jsx("input", {
                                        type: "text",
                                        value: rt.nominee || "",
                                        onChange: Wt => j({
                                            ...rt,
                                            nominee: Wt.target.value
                                        }),
                                        placeholder: "Nominee name",
                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                    })]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "grid grid-cols-3 gap-4",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-2",
                                    children: [jsxRuntimeExports.jsx("label", {
                                        className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: "Principal (₹) *"
                                    }), jsxRuntimeExports.jsx("input", {
                                        type: "number",
                                        value: rt.principal,
                                        onChange: Wt => j({
                                            ...rt,
                                            principal: Wt.target.value
                                        }),
                                        placeholder: "0.00",
                                        step: "0.01",
                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                        required: !0
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-2",
                                    children: [jsxRuntimeExports.jsx("label", {
                                        className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: "Maturity (₹) *"
                                    }), jsxRuntimeExports.jsx("input", {
                                        type: "number",
                                        value: rt.maturityAmt,
                                        onChange: Wt => j({
                                            ...rt,
                                            maturityAmt: Wt.target.value
                                        }),
                                        placeholder: "0.00",
                                        step: "0.01",
                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                        required: !0
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-2",
                                    children: [jsxRuntimeExports.jsx("label", {
                                        className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: "Rate (% p.a.) *"
                                    }), jsxRuntimeExports.jsx("input", {
                                        type: "number",
                                        value: rt.rate,
                                        onChange: Wt => j({
                                            ...rt,
                                            rate: Wt.target.value
                                        }),
                                        placeholder: "e.g. 7.5",
                                        step: "0.01",
                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                        required: !0
                                    })]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "grid grid-cols-2 gap-4",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-2",
                                    children: [jsxRuntimeExports.jsx("label", {
                                        className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: "Invested Date *"
                                    }), jsxRuntimeExports.jsx("input", {
                                        type: "date",
                                        value: rt.investedDate,
                                        onChange: Wt => j({
                                            ...rt,
                                            investedDate: Wt.target.value
                                        }),
                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                        required: !0
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col gap-2",
                                    children: [jsxRuntimeExports.jsx("label", {
                                        className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                        children: "Maturity Date *"
                                    }), jsxRuntimeExports.jsx("input", {
                                        type: "date",
                                        value: rt.maturityDate,
                                        onChange: Wt => j({
                                            ...rt,
                                            maturityDate: Wt.target.value
                                        }),
                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                        required: !0
                                    })]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col gap-2",
                                children: [jsxRuntimeExports.jsx("label", {
                                    className: "text-label-sm font-bold text-on-surface-variant uppercase tracking-wider",
                                    children: "Reinvestment Type *"
                                }), jsxRuntimeExports.jsxs("select", {
                                    value: rt.cumulative !== void 0 ? rt.cumulative : 1,
                                    onChange: Wt => j({
                                        ...rt,
                                        cumulative: Number(Wt.target.value)
                                    }),
                                    className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23707974%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[length:20px_20px] bg-[right_1rem_center] bg-no-repeat",
                                    children: [jsxRuntimeExports.jsx("option", {
                                        value: 1,
                                        children: "Cumulative (Reinvest Interest)"
                                    }), jsxRuntimeExports.jsx("option", {
                                        value: 0,
                                        children: "Non-Cumulative (Payout Interest)"
                                    })]
                                })]
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "p-6 bg-surface-container-low border-t border-solid border-outline-variant flex justify-end gap-4 -mx-8 -mb-8",
                            children: [d && jsxRuntimeExports.jsxs("button", {
                                type: "button",
                                className: "px-6 py-3 bg-error text-on-error rounded-lg font-label-md hover:bg-error/90 transition-all active:scale-95 border-none cursor-pointer flex items-center gap-2 mr-auto",
                                onClick: () => b(d.id),
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined text-[20px]",
                                    children: "delete"
                                }), "Delete Deposit"]
                            }), jsxRuntimeExports.jsx("button", {
                                type: "button",
                                className: "px-6 py-3 border border-solid border-outline-variant text-on-surface-variant bg-transparent rounded-lg font-label-md hover:bg-surface-container transition-all cursor-pointer",
                                onClick: () => c(!1),
                                children: "Cancel"
                            }), jsxRuntimeExports.jsx("button", {
                                type: "submit",
                                className: "px-6 py-3 bg-primary text-on-primary rounded-lg font-label-md hover:bg-primary-container transition-all active:scale-95 border-none cursor-pointer",
                                children: "Save Deposit"
                            })]
                        })]
                    })]
                })]
            })]
        }), g && jsxRuntimeExports.jsx(ConfirmDialog, {
            msg: "Delete this Fixed Deposit?",
            onConfirm: () => pt(g),
            onCancel: () => b(null)
        })]
    })
};

function formatIndianInput(value) {
  if (value === null || value === undefined) return "";
  const str = String(value).replace(/,/g, "");
  if (str === "") return "";
  const parts = str.split(".");
  const integerPart = parts[0];
  const decimalPart = parts.length > 1 ? "." + parts[1] : "";
  let lastThree = integerPart.substring(integerPart.length - 3);
  let otherParts = integerPart.substring(0, integerPart.length - 3);
  if (otherParts !== "") {
    lastThree = "," + lastThree;
  }
  const formattedInteger = otherParts.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + lastThree;
  return formattedInteger + decimalPart;
}

export const StocksSection = ({
    owners: e,
    showToast: s,
    onNavigateToSection,
    onNavigateToTab
}) => {
    const isUS = getRegionVariant() === 'US';
    const currencySymbol = getCurrencySymbol();
    var wt, zt;
    const [i, a] = useState(() => (DB.get("stocks") || []).map(It => ({
        exchange: "NSE",
        purchaseDate: today(),
        category: "Large Cap",
        ...It
    }))), [confirmClearAll, setConfirmClearAll] = useState(!1), [pendingImport, setPendingImport] = useState(null), [stockMergeData, setStockMergeData] = useState(null), [o, c] = useState(!1), [d, h] = useState(null), [g, b] = useState(null), [_, rt] = useState([]), j = {
        owner_id: ((wt = e[0]) == null ? void 0 : wt.id) || "",
        symbol: "",
        companyName: "",
        isin: "",
        qty: "",
        avgCost: "",
        cmp: "",
        realizedPL: 0,
        exchange: "NSE",
        purchaseDate: today(),
        category: "Large Cap"
    }, [_e, et] = useState(j), [tt, ot] = useState(""), [it, nt] = useState([]), [st, at] = useState(!1), [dt, lt] = useState(() => (typeof localStorage !== "undefined" ? localStorage.getItem("mycfo_stocks_feed_paused") !== "false" : true)), [ct, pt] = useState({
        current: 0,
        total: 0
    }), [xt, Nt] = useState(!1), [isSyncingPrices, setIsSyncingPrices] = useState(!1), [isOnline, setIsOnline] = useState(() => isDeviceOnline()), [lastSyncTime, setLastSyncTime] = useState(() => new Date()), [stockFilterTab, setStockFilterTab] = useState("all"), [stockSearchQuery, setStockSearchQuery] = useState(""), [showSearchInput, setShowSearchInput] = useState(!1), {
        goBack: Ft
    } = useContext(SectionNavigationContext) || {}, _t = useRef(i), [ft, Tt] = useState([{
        name: "Nifty 50",
        ticker: "^NSEI",
        price: 0,
        change: 0
    }, {
        name: "Sensex",
        ticker: "^BSESN",
        price: 0,
        change: 0
    }]);

    useEffect(() => {
        if (o) {
            document.body.classList.add('modal-open');
        } else {
            document.body.classList.remove('modal-open');
        }
        return () => document.body.classList.remove('modal-open');
    }, [o]);

    const syncStockPrices = async (targetStocks = null, isAuto = false) => {
        const list = targetStocks || _t.current || i;
        if (!list || list.length === 0) return;

        // Offline connectivity guard
        if (!isDeviceOnline()) {
            setIsOnline(false);
            if (!isAuto && s) {
                s("You are currently offline. Live stock price sync will automatically resume once internet is back.", "warning");
            }
            return;
        }

        setIsSyncingPrices(true);
        try {
            const res = await batchUpdateStockPrices(list, (curr, tot) => {
                pt({ current: curr, total: tot });
            });
            if (res && res.updated && res.updated.length > 0) {
                const updatedMap = new Map(res.updated.map(u => [u.id, u]));
                const newList = list.map(item => updatedMap.get(item.id) || item);
                await DB.set("stocks", newList);
                a(newList);
                _t.current = newList;
                setLastSyncTime(new Date());
                setIsOnline(true);
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
                }
                if (!isAuto && s) {
                    s(`✅ Live NSE market prices updated for ${res.updated.length} stocks!`, "success");
                }
            }
        } catch (err) {
            console.error("Live stock sync error:", err);
            if (!isAuto && s) s(`Failed to update live stock prices: ${err.message}`, "error");
        } finally {
            setIsSyncingPrices(false);
        }
    };

    useEffect(() => {
        _t.current = i;
    }, [i]);

    // Live Auto-Sync for Real-Time NSE Stock Market Prices (Instant mount sync + 10m recurring interval + Auto-resume on internet reconnect)
    useEffect(() => {
        // 1. Subscribe to network online/offline events
        const unsubscribeNetwork = subscribeToNetworkChanges(
            // On Reconnect / Online
            () => {
                setIsOnline(true);
                if (_t.current && _t.current.length > 0) {
                    syncStockPrices(_t.current, true);
                }
            },
            // On Disconnect / Offline
            () => {
                setIsOnline(false);
            }
        );

        // 2. Tab focus / visibility change handler (catch up if 10m passed)
        const handleVisibilityOrFocus = () => {
            if (typeof document !== 'undefined' && document.visibilityState === 'visible' && isDeviceOnline() && _t.current && _t.current.length > 0) {
                syncStockPrices(_t.current, true);
            }
        };

        window.addEventListener('focus', handleVisibilityOrFocus);
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', handleVisibilityOrFocus);
        }

        if (!i || i.length === 0) {
            return () => {
                unsubscribeNetwork();
                window.removeEventListener('focus', handleVisibilityOrFocus);
                if (typeof document !== 'undefined') {
                    document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
                }
            };
        }

        // 3. Immediately sync on mount / stocks load if online
        if (isDeviceOnline()) {
            syncStockPrices(_t.current, true);
        }

        const getIntervalMs = () => {
            const market = isNSEMarketLive();
            return market.isLive ? 60 * 1000 : 10 * 60 * 1000; // 1 min during active market trading, 10 min otherwise
        };

        let timerId;
        const scheduleNext = () => {
            timerId = setTimeout(async () => {
                if (isDeviceOnline()) {
                    await syncStockPrices(_t.current, true);
                }
                scheduleNext();
            }, getIntervalMs());
        };

        scheduleNext();
        return () => {
            if (timerId) clearTimeout(timerId);
            unsubscribeNetwork();
            window.removeEventListener('focus', handleVisibilityOrFocus);
            if (typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
            }
        };
    }, [i.length]);

    useEffect(() => {
        if (!tt || tt.trim().length < 2) {
            nt([]);
            return;
        }
        const vt = setTimeout(async () => {
            at(!0);
            const It = await searchYahooFinanceStocks(tt);
            nt(It), at(!1);
        }, 400);
        return () => clearTimeout(vt);
    }, [tt]);

    useEffect(() => {
        (async () => {
            try {
                const indices = await fetchNSEIndices();
                if (indices && indices.length > 0) {
                    Tt(indices);
                }
            } catch (It) {
                console.error("Indices refresh error:", It);
            }
        })();
    }, []);
    const Ct = vt => {
            const It = Number(vt.qty) || 0,
                Jt = Number(vt.avgCost) || 0,
                sr = Number(vt.cmp || vt.avgCost) || 0,
                Vt = It * Jt,
                $t = It * sr,
                br = $t - Vt,
                Cr = Vt > 0 ? (br / Vt) * 100 : 0;
            return {
                ...vt,
                valueAtCost: Vt,
                valueAtMarket: $t,
                unrealizedPL: br,
                unrealizedPLPct: Cr
            }
        },
        gt = i.reduce((vt, It) => vt + Number(It.qty || 0) * Number(It.avgCost || 0), 0),
        Rt = i.reduce((vt, It) => vt + Number(It.qty || 0) * Number(It.cmp || It.avgCost || 0), 0),
        ht = Rt - gt,
        Et = gt > 0 ? (ht / gt) * 100 : 0,
        portfolioSummary = calculatePortfolioCAGR(i),
        Ut = portfolioSummary.portfolioCagr,
        Qt = calculatePortfolioXIRR(i),
        sectorAllocationTotals = buildSectorAllocation(i),
        sectorTotalMarketVal = Object.values(sectorAllocationTotals).reduce((sum, v) => sum + v, 0),
        Ht = Object.entries(sectorAllocationTotals).map(([name, val]) => ({
            name,
            val,
            pct: sectorTotalMarketVal > 0 ? (val / sectorTotalMarketVal) * 100 : 0
        })).sort((a, b) => b.val - a.val),
        concentrationAlertText = generateConcentrationAlert(i),
        gr = Ht.length > 0 && Ht[0].pct > 30;
    i.length > 0;
    const cr = i.map(vt => {
            const It = Number(vt.qty) || 0,
                Jt = Number(vt.avgCost) || 0,
                sr = Number(vt.cmp || vt.avgCost) || 0,
                Vt = It * Jt,
                $t = It * sr,
                cagrRes = calculateStockCAGR(Jt, sr, vt.purchaseDate),
                xirrVal = calculateStockXIRR(vt),
                yearsHeld = typeof cagrRes.yearsHeld === 'number' ? cagrRes.yearsHeld : (calculateYearsHeld(vt.purchaseDate) || 0);
            return {
                id: vt.id,
                symbol: vt.symbol,
                companyName: vt.companyName || vt.symbol,
                purchaseDate: vt.purchaseDate,
                qty: It,
                avgCost: Jt,
                cmp: sr,
                invested: Vt,
                current: $t,
                cagrResult: cagrRes,
                cagr: cagrRes.type === 'cagr' ? cagrRes.value : null,
                xirr: xirrVal,
                years: yearsHeld,
                isShortTerm: cagrRes.type === 'simpleReturn',
                shortTermNote: cagrRes.note || '',
                yearsHeldText: typeof cagrRes.yearsHeld === 'string' ? cagrRes.yearsHeld : `${yearsHeld.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Yrs`,
                unrealizedPL: $t - Vt,
                unrealizedPLPct: Vt > 0 ? (($t - Vt) / Vt) * 100 : 0,
                simpleGainPct: cagrRes.type === 'simpleReturn' ? cagrRes.value : (Jt > 0 ? ((sr - Jt) / Jt) * 100 : 0)
            }
        }).sort((vt, It) => (It.cagrResult?.value ?? 0) - (vt.cagrResult?.value ?? 0)),
        rr = cr.length > 0 ? [...cr].sort((vt, It) => (It.cagrResult?.value ?? 0) - (vt.cagrResult?.value ?? 0))[0] : null,
        ir = cr.length > 0 ? [...cr].sort((vt, It) => (vt.cagrResult?.value ?? 0) - (It.cagrResult?.value ?? 0))[0] : null,
        lossHoldingsSummary = calculateLossHoldingsSummary(i),
        lossWatchlist = buildWatchlist(lossHoldingsSummary.classified, lossHoldingsSummary),
        lowPerformingStocks = cr.filter(vt => vt.unrealizedPL < 0 || vt.unrealizedPLPct < 0).sort((vt, It) => vt.unrealizedPLPct - It.unrealizedPLPct),
        gainersStocks = cr.filter(vt => vt.unrealizedPL >= 0),
        lowestCagrStocks = cr.filter(vt => vt.cagrResult?.type === 'cagr').sort((a, b) => (a.cagrResult.value - b.cagrResult.value)).slice(0, 5),
        totalLossDrag = lossHoldingsSummary.totalLossDrag,
        totalCapitalAtLoss = lossHoldingsSummary.capitalInLoss,
        avgLossDrop = lossHoldingsSummary.avgDrawdownPercent,
        displayedStocks = i.filter(vt => {
            const Jt = Ct(vt);
            if (stockSearchQuery && stockSearchQuery.trim()) {
                const q = stockSearchQuery.trim().toLowerCase();
                const matches = (vt.symbol || "").toLowerCase().includes(q) || (vt.companyName || "").toLowerCase().includes(q);
                if (!matches) return false;
            }
            if (stockFilterTab === "gainers") return Jt.unrealizedPL >= 0;
            if (stockFilterTab === "low_performing") return Jt.unrealizedPL < 0;
            return true;
        }),
        pr = () => {
            c(!1), h(null), et(j), rt([]), ot(""), nt([])
        },
        yr = () => {
            var vt;
            h(null), et({
                ...j,
                owner_id: ((vt = e[0]) == null ? void 0 : vt.id) || ""
            }), rt([]), ot(""), nt([]), c(!0)
        },
        vr = vt => {
            h(vt), et({
                ...j,
                ...vt
            }), rt([]), ot(""), nt([]), c(!0)
        },
        Sr = async vt => {
            const It = i.filter(Jt => Jt.id !== (vt && vt.id ? vt.id : vt));
            await DB.set("stocks", It), a(It), b(null), h(null), c(!1), s("Stock position deleted successfully", "success")
        }, Wt = async vt => {
            vt && vt.preventDefault(), rt([]);
            const It = validateForm(_e, ["owner_id", "symbol", "companyName", "qty", "avgCost", "cmp"]);
            if (!It.valid) {
                rt(It.errors), s("Please fill all required fields", "error");
                return
            }
            if (Number(_e.qty) <= 0) {
                rt(["Quantity must be greater than 0"]), s("Quantity must be greater than 0", "error");
                return
            }
            if (Number(_e.avgCost) <= 0) {
                rt(["Average purchase cost must be greater than 0"]), s("Average Cost must be greater than 0", "error");
                return
            }
            if (Number(_e.cmp) < 0) {
                rt(["Current market price cannot be negative"]), s("CMP cannot be negative", "error");
                return
            }
            const Jt = Number(_e.realizedPL) || 0,
                sr = {
                    ..._e,
                    qty: Number(_e.qty),
                    avgCost: Number(_e.avgCost),
                    cmp: Number(_e.cmp),
                    realizedPL: Jt,
                    isin: _e.isin || "",
                    exchange: _e.exchange || "NSE",
                    category: _e.category || "Large Cap",
                    purchaseDate: _e.purchaseDate || today()
                },
                Vt = d ? i.map($t => $t.id === d.id ? {
                    ...sr,
                    id: d.id
                } : $t) : [...i, {
                    ...sr,
                    id: genId()
                }];
            await DB.set("stocks", Vt), a(Vt), c(!1), h(null), s(d ? "Stock position updated successfully" : "Stock position added successfully", "success")
        },
        handleExport = () => {
            if (i.length === 0) {
                s("No stock positions to export", "info");
                return;
            }
            const headers = [
                "Symbol / Ticker",
                "Company Name",
                "Sector",
                "Category",
                "Exchange",
                "Owner",
                "Purchase Date",
                "Holding Period",
                "Quantity",
                `Avg Cost (${currencySymbol})`,
                `CMP (${currencySymbol})`,
                `Invested Value (${currencySymbol})`,
                `Current Value (${currencySymbol})`,
                `Unrealized P&L (${currencySymbol})`,
                "Return (%)",
                "Annualized CAGR (%)",
                "Performance Status"
            ];

            let totalInvested = 0;
            let totalCurrent = 0;

            const rows = i.map(item => {
                const qty = Number(item.qty) || 0;
                const avgCost = Number(item.avgCost) || 0;
                const cmp = Number(item.cmp) || avgCost;
                const invested = qty * avgCost;
                const current = qty * cmp;
                const pnl = current - invested;
                const pnlPct = invested > 0 ? (pnl / invested) * 100 : 0;
                const cagrRes = calculateStockCAGR(avgCost, cmp, item.purchaseDate);
                const yearsHeld = calculateYearsHeld(item.purchaseDate);
                const perf = classifyStockPerformance(cagrRes?.value ?? pnlPct, cagrRes?.isApplicable ?? false);
                const ownerObj = e.find(o => o.id === item.owner_id);
                const sector = getSector(item.symbol, item.companyName);

                totalInvested += invested;
                totalCurrent += current;

                return [
                    item.symbol,
                    item.companyName || item.symbol,
                    sector,
                    item.category || "Large Cap",
                    item.exchange || "NSE",
                    ownerObj?.name || "Primary Member",
                    item.purchaseDate || "—",
                    yearsHeld.text,
                    qty,
                    avgCost,
                    cmp,
                    invested,
                    current,
                    pnl,
                    `${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}%`,
                    cagrRes?.value !== null && cagrRes?.value !== undefined ? formatCAGRDisplay(cagrRes.value, true) : `${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}% (Simple)`,
                    perf.text
                ];
            });

            const totalPnl = totalCurrent - totalInvested;
            const totalPnlPct = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;

            const summaryRow = [
                "TOTAL / PORTFOLIO",
                `${i.length} Holdings`,
                "",
                "",
                "",
                "",
                "",
                "",
                "",
                "",
                "",
                totalInvested,
                totalCurrent,
                totalPnl,
                `${totalPnlPct >= 0 ? '+' : ''}${totalPnlPct.toFixed(2)}%`,
                "",
                totalPnl >= 0 ? "PORTFOLIO PROFIT" : "PORTFOLIO LOSS"
            ];

            exportStyledReport({
                filename: `MyCFO_Stocks_Portfolio_${today()}.xlsx`,
                sheetName: "Stocks Portfolio",
                title: "MyCFO — Equity & Stock Holdings Report",
                subtitle: `Portfolio Summary: ${i.length} positions | Total Value: ${currencySymbol}${totalCurrent.toLocaleString(isUS ? 'en-US' : 'en-IN', { maximumFractionDigits: 2 })} | Generated on ${formatDateLocalized(today())}`,
                headers,
                rows,
                summaryRow,
                columnMeta: {
                    8: { align: 'right' },
                    9: { align: 'right' },
                    10: { align: 'right' },
                    11: { align: 'right' },
                    12: { align: 'right' },
                    13: { align: 'right', type: 'gainLoss' },
                    14: { align: 'right', type: 'gainLoss' },
                    15: { align: 'right' },
                    16: { align: 'center', type: 'status' }
                }
            });

            s("Stock portfolio exported to Excel successfully!", "success");
        },
        handleImport = (event) => {
            const file = event.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (ev) => {
                try {
                    const data = new Uint8Array(ev.target.result);
                    const workbook = XLSX.read(data, { type: 'array', cellDates: true });
                    const firstSheetName = workbook.SheetNames[0];
                    const worksheet = workbook.Sheets[firstSheetName];
                    const parsedRows = extractSheetRows(worksheet);

                    if (!parsedRows || parsedRows.length === 0) {
                        s("The file is empty or could not be read.", "error");
                        return;
                    }

                    const fileColumns = Object.keys(parsedRows[0]).map(c => String(c).trim());
                    const brokerFormat = detectBrokerFormat(fileColumns);

                    let normalizedRows = parsedRows;
                    let formatLabel = '';

                    if (brokerFormat) {
                        const formatConfig = BROKER_COLUMN_MAPS[brokerFormat];
                        formatLabel = formatConfig.label || brokerFormat;
                        const primaryOwnerName = e[0]?.name || 'Primary';
                        normalizedRows = remapBrokerRows(parsedRows, brokerFormat, primaryOwnerName);

                        const msg = formatConfig.isPreAggregated
                            ? `${formatLabel} format detected.`
                            : `${formatLabel} format detected. Multiple transactions per stock will be consolidated into weighted-average positions.`;
                        s(msg, "info");
                    }

                    const validation = validateImportFile(normalizedRows, 'stocks');
                    if (!validation.valid) {
                        s(validation.error, "error");
                        return;
                    }
                    if (validation.unrecognizedColumns.length > 0) {
                        s(`Unrecognized columns ignored: ${validation.unrecognizedColumns.join(', ')}`, "warning");
                    }

                    const findOwnerId = (raw) => {
                        if (!raw) return e[0]?.id || "";
                        const cleanRaw = String(raw).trim().toLowerCase();
                        const found = e.find(o => {
                            const name = o.name.toLowerCase();
                            const initials = name.split(/\s+/).map(w => w[0]).join("");
                            return name.includes(cleanRaw) || initials === cleanRaw || cleanRaw === o.id.toLowerCase();
                        });
                        return found ? found.id : (e[0]?.id || "");
                    };

                    const importedItems = normalizedRows.map((r, index) => {
                        // Intelligent Stock & Broker Code Resolver:
                        // Refers to all spreadsheet fields (Stock Code, Company Name, ISIN, Description)
                        // to auto-resolve ICICI codes (e.g. INFTEC -> INFY, HDFBAN -> HDFCBANK) and guess correct stocks.
                        const guessed = guessStockFromRow(r, `STOCK_${index + 1}`);
                        const symbol = guessed.symbol;
                        const companyName = guessed.companyName || symbol;
                        const fileISIN = getImportRowVal(r, 'ISIN', 'stocks');
                        const isin = (isIndianISIN(fileISIN) ? String(fileISIN).trim().toUpperCase() : '') || guessed.isin || `IN${genId().toUpperCase().slice(0, 10)}`;
                        const qty = Number(String(getImportRowVal(r, 'Quantity', 'stocks') || 0).replace(/[^0-9.]/g, '')) || 0;
                        const avgCost = Number(String(getImportRowVal(r, 'Avg Purchase Price', 'stocks') || 0).replace(/[^0-9.]/g, '')) || 0;
                        const cmp = Number(String(getImportRowVal(r, 'Current Market Price', 'stocks') || avgCost).replace(/[^0-9.]/g, '')) || avgCost;
                        const exchange = guessed.exchange || String(getImportRowVal(r, 'Exchange', 'stocks') || 'NSE').trim();
                        const fileOwner = getImportRowVal(r, 'Owner', 'stocks') || '';
                        const owner_id = findOwnerId(fileOwner);
                        const rawDate = getImportRowVal(r, 'Date of Purchase', 'stocks') || getImportRowVal(r, 'Purchase Date', 'stocks') || getImportRowVal(r, 'Date', 'stocks');
                        const purchaseDate = parseExcelDate(rawDate) || today();

                        return {
                            id: genId(),
                            symbol: symbol,
                            companyName: companyName,
                            isin: isin,
                            qty: qty,
                            avgCost: avgCost,
                            cmp: cmp,
                            exchange: exchange,
                            purchaseDate: purchaseDate,
                            category: String(getImportRowVal(r, 'Portfolio Category', 'stocks') || 'Large Cap').trim(),
                            owner_id: owner_id,
                            fileOwner: fileOwner,
                            ownerCode: fileOwner,
                            wasAutoResolved: guessed.wasAutoResolved,
                            originalSymbol: guessed.originalSymbol,
                            resolvedFrom: guessed.resolvedFrom
                        };
                    }).filter(item => item.symbol && item.qty > 0);

                    if (importedItems.length === 0) {
                        s("No valid records found in file", "error");
                        return;
                    }

                    const resolvedCount = importedItems.filter(item => item.wasAutoResolved).length;
                    if (resolvedCount > 0) {
                        const sampleExamples = importedItems
                            .filter(item => item.wasAutoResolved)
                            .slice(0, 3)
                            .map(item => `${item.originalSymbol || 'Unknown'} → ${item.symbol}`)
                            .join(', ');
                        s(`✨ Auto-resolved ${resolvedCount} stock codes from spreadsheet details (${sampleExamples})`, "info");
                    }

                    // Open rich allocation modal
                    setPendingImport({
                        fileName: file.name,
                        importedItems: importedItems,
                        existingCount: i.length,
                        formatLabel: formatLabel
                    });
                } catch (err) {
                    console.error("Stock import error:", err);
                    s("Error parsing file: " + err.message, "error");
                }
            };

            reader.readAsArrayBuffer(file);
            event.target.value = "";
        },
        handleConfirmImportAllocation = (result) => {
            if (!pendingImport) return;
            const allocatedItems = result?.allocatedItems || pendingImport.importedItems;
            const importMode = result?.importMode || (i.length > 0 ? 'append' : 'replace');
            const targetOwnerName = result?.selectedOwner?.name || e[0]?.name || "Family Member";

            if (importMode === 'replace') {
                DB.set("stocks", allocatedItems);
                a(allocatedItems);
                _t.current = allocatedItems;
                setPendingImport(null);
                const totalVal = allocatedItems.reduce((sum, item) => sum + (Number(item.qty || 0) * Number(item.cmp || item.avgCost || 0)), 0);
                s(`Allocated ${allocatedItems.length} Stock positions (${fmtCurr(totalVal)}) to ${targetOwnerName}! Updating live prices...`, "success");
                // Automatically fetch live market prices from NSE for all newly imported stocks
                syncStockPrices(allocatedItems, false);
            } else {
                // Merge/append mode
                const mergesNeeded = [];
                const itemsToInsert = [];

                allocatedItems.forEach(item => {
                    const mergeCheck = checkStockMergeOrInsert(item, i);
                    if (mergeCheck.action === 'merge') {
                        mergesNeeded.push(mergeCheck);
                    } else {
                        itemsToInsert.push(item);
                    }
                });

                setPendingImport(null);

                if (mergesNeeded.length > 0) {
                    setStockMergeData({
                        mergesNeeded,
                        itemsToInsert,
                        brokerFormatLabel: pendingImport.formatLabel || ''
                    });
                } else {
                    const updatedList = [...i, ...itemsToInsert];
                    DB.set("stocks", updatedList);
                    a(updatedList);
                    _t.current = updatedList;
                    const totalVal = itemsToInsert.reduce((sum, item) => sum + (Number(item.qty || 0) * Number(item.cmp || item.avgCost || 0)), 0);
                    s(`Allocated ${itemsToInsert.length} new Stock positions (${fmtCurr(totalVal)}) to ${targetOwnerName}! Updating live prices...`, "success");
                    // Automatically fetch live market prices from NSE
                    syncStockPrices(updatedList, false);
                }
            }
        },
        handleConfirmStockMerge = (approvedMerges, newInserts) => {
            let currentList = [...i];

            approvedMerges.forEach(m => {
                const targetId = m.existingItem.id;
                currentList = currentList.map(item => {
                    if (item.id === targetId) {
                        return {
                            ...item,
                            qty: m.updatedQuantity,
                            avgCost: m.updatedAvgPrice,
                            purchaseDate: m.updatedPurchaseDate || item.purchaseDate
                        };
                    }
                    return item;
                });
            });

            const newList = [...currentList, ...newInserts];
            DB.set("stocks", newList);
            a(newList);
            _t.current = newList;

            const formatInfo = stockMergeData?.brokerFormatLabel ? ` Detected format: ${stockMergeData.brokerFormatLabel}.` : '';
            s(`Imported ${newInserts.length} new holdings, merged ${approvedMerges.length} existing positions.${formatInfo} Updating live prices...`, "success");
            setStockMergeData(null);
            // Automatically fetch live market prices from NSE
            syncStockPrices(newList, false);
        },
        handleConfirmImportReplace = () => {
            if (!pendingImport) return;
            const { importedItems } = pendingImport;
            DB.set("stocks", importedItems);
            a(importedItems);
            _t.current = importedItems;
            s(`Replaced existing entries and imported ${importedItems.length} stocks! Updating live prices...`, "success");
            setPendingImport(null);
            syncStockPrices(importedItems, false);
        },
        handleClearAll = async () => {
            await DB.set("stocks", []);
            a([]);
            _t.current = [];
            setConfirmClearAll(!1);
            s("All stock positions deleted successfully", "success");
        };
    return jsxRuntimeExports.jsxs("div", {
        className: "w-full py-2",
        children: [jsxRuntimeExports.jsx("style", {
            children: `
        body { background-color: #f8faf6; color: #191c1a; }
        .glass-panel { background: rgba(255, 255, 255, 0.7); backdrop-filter: blur(12px); }
        .ledger-row:hover .edit-action { opacity: 1; transform: translateX(0); }
        .custom-scrollbar::-webkit-scrollbar { width: 4px; height: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #bfc9c2; border-radius: 10px; }
        .cagr-badge { background: linear-gradient(135deg, #1b6b51 0%, #002d1f 100%); }
        
        @keyframes loading {
            from { transform: translateX(-100%); }
            to { transform: translateX(300%); }
        }
      `
        }), jsxRuntimeExports.jsxs("nav", {
            "aria-label": "Breadcrumb",
            className: "mb-3 flex items-center gap-2 text-xs text-[#404944]",
            children: [
                jsxRuntimeExports.jsx("button", {
                    type: "button",
                    onClick: () => {
                        if (onNavigateToSection) onNavigateToSection('assets');
                        if (onNavigateToTab) onNavigateToTab('assets');
                    },
                    className: "text-[#004532] hover:text-[#002d1f] font-bold hover:underline transition-colors bg-transparent border-none cursor-pointer p-0",
                    children: "Assets"
                }),
                jsxRuntimeExports.jsx("span", {
                    className: "text-[#bec9c2] font-semibold",
                    children: "›"
                }),
                jsxRuntimeExports.jsx("span", {
                    className: "font-bold text-[#191c1a]",
                    children: "Stocks"
                })
            ]
        }), jsxRuntimeExports.jsxs("header", {
            className: "mb-10 flex flex-col md:flex-row md:items-end justify-between gap-4",
            children: [jsxRuntimeExports.jsxs("div", {
                children: [jsxRuntimeExports.jsx("h1", {
                    className: "font-headline-lg text-headline-lg text-primary m-0",
                    children: "Stocks"
                }), jsxRuntimeExports.jsx("p", {
                    className: "text-on-surface-variant font-body-md m-0",
                    children: "Stock portfolio analytics and tactical insights"
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full",
                children: [
                    jsxRuntimeExports.jsxs("button", {
                        type: "button",
                        onClick: () => syncStockPrices(null, false),
                        disabled: isSyncingPrices || i.length === 0,
                        className: `inline-flex items-center gap-1.5 px-3 py-2 border rounded-xl font-bold text-xs transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0 ${
                            isSyncingPrices 
                                ? 'bg-emerald-50 border-emerald-300 text-[#004532]' 
                                : !isOnline
                                ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                                : 'bg-white border-[#004532]/30 text-[#004532] hover:bg-[#e1f0da] hover:border-[#004532]'
                        } disabled:opacity-50`,
                        title: !isOnline 
                            ? "Offline — Live stock price sync will automatically resume once internet reconnects" 
                            : `Sync live market prices from NSE (Auto-syncs every 10 mins). Last synced: ${lastSyncTime.toLocaleTimeString('en-IN')}`,
                        children: [
                            jsxRuntimeExports.jsx("span", {
                                className: `material-symbols-outlined text-[17px] ${!isOnline ? 'text-amber-700' : 'text-[#004532]'} ${isSyncingPrices ? 'animate-spin' : ''}`,
                                children: !isOnline ? "wifi_off" : "sync"
                            }),
                            jsxRuntimeExports.jsx("span", { 
                                children: isSyncingPrices ? "Syncing NSE..." : (!isOnline ? "Offline (Queued)" : "Sync Live NSE")
                            })
                        ]
                    }),
                    i.length > 0 && jsxRuntimeExports.jsxs("button", {
                        type: "button",
                        onClick: () => setConfirmClearAll(!0),
                        className: "inline-flex items-center gap-1.5 px-3 py-2 border border-rose-200 bg-rose-50/90 text-rose-700 hover:bg-rose-100 hover:border-rose-300 rounded-xl font-semibold text-xs cursor-pointer transition-all shadow-2xs whitespace-nowrap shrink-0",
                        title: "Delete all stock positions",
                        children: [
                            jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined text-[17px]",
                                children: "delete_sweep"
                            }),
                            jsxRuntimeExports.jsx("span", { children: "Delete All" })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("button", {
                        type: "button",
                        onClick: () => downloadImportTemplate('stocks'),
                        className: "inline-flex items-center gap-1.5 px-3 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0",
                        title: "Download spreadsheet template for Stocks",
                        children: [
                            jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined text-[17px] text-[#004532]",
                                children: "description"
                            }),
                            jsxRuntimeExports.jsx("span", { children: "Download Template" })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("button", {
                        type: "button",
                        onClick: handleExport,
                        className: "inline-flex items-center gap-1.5 px-3 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-[17px] text-[#004532]",
                            children: "download"
                        }), jsxRuntimeExports.jsx("span", { children: "Export Report" })]
                    }),
                    jsxRuntimeExports.jsxs("label", {
                        className: "inline-flex items-center gap-1.5 px-3 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-[17px] text-[#004532]",
                            children: "upload_file"
                        }), jsxRuntimeExports.jsx("span", { children: "Import Holdings" }), jsxRuntimeExports.jsx("input", {
                            type: "file",
                            accept: ".xlsx,.xls,.csv",
                            onChange: handleImport,
                            className: "hidden"
                        })]
                    }),
                    jsxRuntimeExports.jsxs("button", {
                        type: "button",
                        className: "inline-flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-xl font-bold text-xs transition-all hover:bg-[#004532] shadow-xs hover:shadow active:scale-95 cursor-pointer border-none whitespace-nowrap shrink-0",
                        onClick: yr,
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-[18px]",
                            children: "add"
                        }), jsxRuntimeExports.jsx("span", { children: "Add Stock Position" })]
                    })
                ]
            })]
        }), jsxRuntimeExports.jsxs("section", {
            className: "grid grid-cols-1 md:grid-cols-4 gap-gutter mb-8",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-solid border-outline-variant/30 flex flex-col gap-2",
                children: [jsxRuntimeExports.jsx("span", {
                    className: "font-caption-xs text-caption-xs uppercase tracking-widest text-outline",
                    children: "TOTAL INVESTED"
                }), jsxRuntimeExports.jsx("span", {
                    className: "font-display-lg text-headline-lg text-primary m-0",
                    children: fmtCurr(gt)
                }), jsxRuntimeExports.jsxs("div", {
                    className: `flex items-center gap-1 font-label-sm text-label-sm ${i.length > 0 ? "text-primary" : "text-on-surface-variant"}`,
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-[16px]",
                        children: "inventory_2"
                    }), jsxRuntimeExports.jsx("span", {
                        children: i.length > 0 ? `${i.length} Active Position${i.length > 1 ? 's' : ''}` : "0 Active Positions"
                    })]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-solid border-outline-variant/30 flex flex-col gap-2",
                children: [jsxRuntimeExports.jsx("span", {
                    className: "font-caption-xs text-caption-xs uppercase tracking-widest text-outline",
                    children: "PORTFOLIO VALUE"
                }), jsxRuntimeExports.jsx("span", {
                    className: "font-display-lg text-headline-lg text-primary m-0",
                    children: fmtCurr(Rt)
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-solid border-outline-variant/30 flex flex-col gap-2",
                children: [jsxRuntimeExports.jsx("span", {
                    className: "font-caption-xs text-caption-xs uppercase tracking-widest text-outline",
                    children: "PORTFOLIO GAIN/LOSS"
                }), jsxRuntimeExports.jsxs("span", {
                    className: `font-display-lg text-headline-lg m-0 ${ht>=0?"text-growth-indicator":"text-loss-indicator"}`,
                    children: [ht >= 0 ? "+" : "−", Math.abs(Et).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), "%"]
                }), jsxRuntimeExports.jsx("div", {
                    className: "flex items-center gap-1 text-on-surface-variant font-label-sm text-label-sm",
                    children: jsxRuntimeExports.jsxs("span", {
                        children: [formatPL(ht), " Unrealized"]
                    })
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-solid border-outline-variant/30 flex flex-col gap-2",
                children: [jsxRuntimeExports.jsx("span", {
                    className: "font-caption-xs text-caption-xs uppercase tracking-widest text-outline",
                    children: "XIRR (INTERNAL RATE)"
                }), jsxRuntimeExports.jsx("span", {
                    className: `font-display-lg text-headline-lg m-0 ${Qt !== null && Qt >= 0 ? "text-secondary" : "text-loss-indicator"}`,
                    children: formatXIRRDisplay(Qt, true)
                }), jsxRuntimeExports.jsxs("div", {
                    className: "flex items-center gap-1 text-on-surface-variant font-label-sm text-label-sm",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-[16px]",
                        children: "info"
                    }), jsxRuntimeExports.jsx("span", {
                        children: "Money-weighted return (ACT/365)"
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "grid grid-cols-1 lg:grid-cols-12 gap-gutter items-start mb-8",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "col-span-12 lg:col-span-8 space-y-8",
                children: [jsxRuntimeExports.jsxs("section", {
                    className: "bg-surface-container-lowest rounded-xl shadow-sm border border-solid border-outline-variant/30 overflow-hidden",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "p-6 flex flex-col gap-4 border-b border-solid border-outline-variant/20",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "flex justify-between items-center",
                            children: [jsxRuntimeExports.jsx("h2", {
                                className: "font-headline-md text-headline-md text-primary m-0 uppercase tracking-tight",
                                children: "ACTIVE EQUITY PORTFOLIO"
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex gap-2",
                                children: [jsxRuntimeExports.jsx("button", {
                                    type: "button",
                                    className: `p-2 rounded-full transition-all border-none cursor-pointer flex items-center ${stockFilterTab !== "all" ? "bg-primary/10 text-primary" : "hover:bg-surface-container-low bg-transparent text-on-surface-variant"}`,
                                    title: "Toggle Filter View",
                                    onClick: () => setStockFilterTab(stockFilterTab === "low_performing" ? "all" : "low_performing"),
                                    children: jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined",
                                        children: "filter_list"
                                    })
                                }), jsxRuntimeExports.jsx("button", {
                                    type: "button",
                                    className: `p-2 rounded-full transition-all border-none cursor-pointer flex items-center ${stockSearchQuery ? "bg-primary/10 text-primary" : "hover:bg-surface-container-low bg-transparent text-on-surface-variant"}`,
                                    title: "Search Holdings",
                                    onClick: () => {
                                        const el = document.getElementById("stock-portfolio-search-input");
                                        if (el) el.focus();
                                    },
                                    children: jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined",
                                        children: "search"
                                    })
                                })]
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-solid border-outline-variant/10",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex items-center gap-1.5 p-1 bg-surface-container rounded-lg",
                                children: [jsxRuntimeExports.jsxs("button", {
                                    type: "button",
                                    className: `px-3 py-1 text-label-sm font-semibold rounded-md transition-all border-none cursor-pointer ${stockFilterTab === "all" ? "bg-surface-container-lowest text-primary shadow-xs" : "bg-transparent text-on-surface-variant hover:text-primary"}`,
                                    onClick: () => setStockFilterTab("all"),
                                    children: ["All (", i.length, ")"]
                                }), jsxRuntimeExports.jsxs("button", {
                                    type: "button",
                                    className: `px-3 py-1 text-label-sm font-semibold rounded-md transition-all border-none cursor-pointer ${stockFilterTab === "gainers" ? "bg-surface-container-lowest text-growth-indicator shadow-xs" : "bg-transparent text-on-surface-variant hover:text-growth-indicator"}`,
                                    onClick: () => setStockFilterTab("gainers"),
                                    children: ["Gainers (", gainersStocks.length, ")"]
                                }), jsxRuntimeExports.jsxs("button", {
                                    type: "button",
                                    className: `px-3 py-1 text-label-sm font-semibold rounded-md transition-all border-none cursor-pointer flex items-center gap-1 ${stockFilterTab === "low_performing" ? "bg-loss-indicator/15 text-loss-indicator font-bold shadow-xs border border-solid border-loss-indicator/30" : "bg-transparent text-on-surface-variant hover:text-loss-indicator"}`,
                                    onClick: () => setStockFilterTab("low_performing"),
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "w-2 h-2 rounded-full bg-loss-indicator inline-block"
                                    }), "Low Performing (", lowPerformingStocks.length, ")"]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "relative flex-1 min-w-[160px] max-w-[240px]",
                                children: [jsxRuntimeExports.jsx("input", {
                                    id: "stock-portfolio-search-input",
                                    type: "text",
                                    placeholder: "Search symbol or company...",
                                    value: stockSearchQuery,
                                    onChange: (e) => setStockSearchQuery(e.target.value),
                                    className: "w-full pl-8 pr-7 py-1.5 text-label-sm bg-surface-container-low border border-solid border-outline-variant/30 rounded-lg text-on-surface placeholder:text-outline focus:outline-none focus:border-primary"
                                }), jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined text-[16px] text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none",
                                    children: "search"
                                }), stockSearchQuery && jsxRuntimeExports.jsx("button", {
                                    type: "button",
                                    onClick: () => setStockSearchQuery(""),
                                    className: "absolute right-2 top-1/2 -translate-y-1/2 p-0.5 bg-transparent border-none text-outline hover:text-on-surface cursor-pointer flex items-center",
                                    children: jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-[14px]",
                                        children: "close"
                                    })
                                })]
                            })]
                        })]
                    }), jsxRuntimeExports.jsx("div", {
                        className: "p-4 max-h-[540px] overflow-y-auto overflow-x-auto custom-scrollbar",
                        children: displayedStocks.length === 0 ? jsxRuntimeExports.jsxs("div", {
                            className: "p-8 text-center text-on-surface-variant flex flex-col items-center justify-center gap-2",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined text-[36px] text-outline",
                                children: stockFilterTab === "low_performing" ? "verified" : "search_off"
                            }), jsxRuntimeExports.jsx("p", {
                                className: "font-label-md m-0 font-medium",
                                children: stockFilterTab === "low_performing"
                                    ? "Great news! You have 0 low-performing / loss-making stocks in your portfolio."
                                    : "No matching stocks found for current filter or search criteria."
                            }), stockFilterTab !== "all" && jsxRuntimeExports.jsx("button", {
                                type: "button",
                                onClick: () => { setStockFilterTab("all"); setStockSearchQuery(""); },
                                className: "text-label-sm text-primary hover:underline bg-transparent border-none cursor-pointer mt-1 font-bold",
                                children: "Clear Filters & View All Stocks"
                            })]
                        }) : jsxRuntimeExports.jsx("div", {
                            className: "space-y-4 min-w-[620px] pr-2",
                            children: displayedStocks.map((vt, It) => {
                                const Jt = Ct(vt),
                                    sr = Jt.unrealizedPL >= 0,
                                    Vt = ["bg-primary-container/20 text-primary", "bg-secondary-container/20 text-secondary", "bg-tertiary-container/20 text-tertiary"],
                                    cagrInfo = calculateStockCAGR(Number(vt.avgCost) || 0, Number(vt.cmp || vt.avgCost) || 0, vt.purchaseDate),
                                    yearsHeld = typeof cagrInfo.yearsHeld === 'number' ? cagrInfo.yearsHeld : (calculateYearsHeld(vt.purchaseDate) || 0),
                                    yearsHeldDisplay = typeof cagrInfo.yearsHeld === 'string' ? cagrInfo.yearsHeld : `${yearsHeld.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Yrs`;
                                return jsxRuntimeExports.jsxs("div", {
                                    key: vt.id || vt.symbol || It,
                                    className: `ledger-row flex flex-col md:flex-row md:items-center justify-between p-5 rounded-xl bg-surface border border-solid ${!sr ? "border-loss-indicator/30 bg-loss-indicator/[0.02]" : "border-outline-variant/20"} hover:border-primary/40 hover:bg-surface-container-low transition-all gap-4 group`,
                                    children: [jsxRuntimeExports.jsxs("div", {
                                        className: "flex items-center gap-4 w-full md:w-[240px] md:min-w-[240px] flex-shrink-0",
                                        children: [jsxRuntimeExports.jsx("div", {
                                            className: `w-12 h-12 rounded-lg flex items-center justify-center font-bold text-lg ${!sr ? "bg-loss-indicator/10 text-loss-indicator" : Vt[It%Vt.length]}`,
                                            children: vt.symbol.slice(0, 2).toUpperCase()
                                        }), jsxRuntimeExports.jsxs("div", {
                                            className: "overflow-hidden w-full",
                                            children: [jsxRuntimeExports.jsxs("div", {
                                                className: "flex items-center gap-2",
                                                children: [jsxRuntimeExports.jsx("span", {
                                                    className: "font-bold text-label-md text-primary",
                                                    children: vt.symbol
                                                }), !sr && jsxRuntimeExports.jsx("span", {
                                                    className: "px-1.5 py-0.5 text-[10px] font-bold rounded bg-loss-indicator/15 text-loss-indicator uppercase tracking-wider",
                                                    children: "Loss"
                                                })]
                                            }), jsxRuntimeExports.jsx("div", {
                                                className: "text-caption-xs text-outline uppercase tracking-wider truncate max-w-[150px]",
                                                children: vt.companyName
                                            })]
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "grid grid-cols-2 sm:grid-cols-4 gap-3 md:gap-4 text-right flex-1",
                                        children: [jsxRuntimeExports.jsxs("div", {
                                            children: [jsxRuntimeExports.jsx("div", {
                                                className: "text-caption-xs text-outline uppercase mb-1",
                                                children: "Holdings"
                                            }), jsxRuntimeExports.jsx("div", {
                                                className: "font-numeric-data text-label-md font-bold",
                                                children: Number(vt.qty).toLocaleString("en-IN")
                                            })]
                                        }), jsxRuntimeExports.jsxs("div", {
                                            children: [jsxRuntimeExports.jsx("div", {
                                                className: "text-caption-xs text-outline uppercase mb-1",
                                                children: "Cost / CMP"
                                            }), jsxRuntimeExports.jsxs("div", {
                                                className: "font-numeric-data text-label-md font-medium",
                                                children: [fmtCurr(vt.avgCost), " / ", jsxRuntimeExports.jsx("span", {
                                                    className: `${sr ? "text-growth-indicator font-bold" : "text-loss-indicator font-bold"}`,
                                                    children: fmtCurr(vt.cmp)
                                                })]
                                            })]
                                        }), jsxRuntimeExports.jsxs("div", {
                                            children: [jsxRuntimeExports.jsx("div", {
                                                className: "text-caption-xs text-outline uppercase mb-1",
                                                children: "P&L"
                                            }), jsxRuntimeExports.jsx("div", {
                                                className: `font-numeric-data text-label-md font-bold ${sr?"text-growth-indicator":"text-loss-indicator"}`,
                                                children: formatPL(Jt.unrealizedPL)
                                            })]
                                        }), jsxRuntimeExports.jsxs("div", {
                                            children: [jsxRuntimeExports.jsx("div", {
                                                className: "text-caption-xs text-outline uppercase mb-1",
                                                children: cagrInfo.type === 'simpleReturn' ? "Simple Return" : "CAGR"
                                            }), cagrInfo.type === 'error' ? (
                                                jsxRuntimeExports.jsx("div", {
                                                    className: "font-numeric-data text-label-md text-outline",
                                                    children: "—"
                                                })
                                            ) : cagrInfo.type === 'simpleReturn' ? (
                                                jsxRuntimeExports.jsxs("div", {
                                                    children: [
                                                        jsxRuntimeExports.jsxs("div", {
                                                            className: `font-numeric-data text-label-md font-bold ${cagrInfo.value >= 0 ? "text-growth-indicator" : "text-loss-indicator"}`,
                                                            title: cagrInfo.note,
                                                            children: [cagrInfo.value >= 0 ? "+" : "−", Math.abs(cagrInfo.value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), "%"]
                                                        }),
                                                        jsxRuntimeExports.jsx("div", {
                                                            className: "text-[10px] text-outline truncate max-w-[90px]",
                                                            title: cagrInfo.note,
                                                            children: "<30d"
                                                        })
                                                    ]
                                                })
                                            ) : (
                                                jsxRuntimeExports.jsx("div", {
                                                    className: `font-numeric-data text-label-md font-bold ${!cagrInfo.isNegative ? "text-growth-indicator" : "text-loss-indicator"}`,
                                                    title: `${formatCAGRDisplay(cagrInfo.value, true)} CAGR compounding over ${yearsHeldDisplay}`,
                                                    children: formatCAGRDisplay(cagrInfo.value, true)
                                                })
                                            )]
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex justify-end gap-2 transition-opacity flex-shrink-0",
                                        children: [jsxRuntimeExports.jsx("button", {
                                            type: "button",
                                            className: "p-2 text-primary hover:bg-primary-container/10 rounded-full transition-all border-none bg-transparent cursor-pointer flex items-center",
                                            onClick: () => vr(vt),
                                            title: "Edit Position",
                                            children: jsxRuntimeExports.jsx("span", {
                                                className: "material-symbols-outlined",
                                                children: "edit"
                                            })
                                        }), jsxRuntimeExports.jsx("button", {
                                            type: "button",
                                            className: "p-2 text-outline hover:text-primary hover:bg-surface-container-high rounded-full transition-all border-none bg-transparent cursor-pointer flex items-center",
                                            title: "View Chart",
                                            onClick: () => s(`Opening chart feed for ${vt.symbol}...`, "info"),
                                            children: jsxRuntimeExports.jsx("span", {
                                                className: "material-symbols-outlined",
                                                children: "monitoring"
                                            })
                                        })]
                                    })]
                                }, vt.id);
                            })
                        })
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "p-4 bg-surface-container-low text-center border-t border-solid border-outline-variant/20 flex items-center justify-between px-6",
                        children: [jsxRuntimeExports.jsxs("span", {
                            className: "text-caption-xs text-outline font-medium",
                            children: ["Showing ", displayedStocks.length, " of ", i.length, " positions"]
                        }), stockFilterTab !== "all" && jsxRuntimeExports.jsx("button", {
                            type: "button",
                            onClick: () => setStockFilterTab("all"),
                            className: "font-label-md text-label-md text-primary font-bold hover:underline border-none bg-transparent cursor-pointer",
                            children: "View All Positions"
                        })]
                    })]
                }), jsxRuntimeExports.jsxs("section", {
                    className: "bg-surface-container-lowest rounded-xl shadow-sm border border-solid border-outline-variant/30 p-6",
                    children: [
                        jsxRuntimeExports.jsxs("div", {
                            className: "flex justify-between items-center mb-6",
                            children: [
                                jsxRuntimeExports.jsx("h2", {
                                    className: "font-headline-md text-headline-md text-primary m-0 uppercase tracking-tight",
                                    children: "Invested vs Current Value"
                                })
                            ]
                        }),
                        i.length === 0 ? (
                            jsxRuntimeExports.jsx("div", {
                                className: "h-[320px] w-full flex items-center justify-center pointer-events-none",
                                children: jsxRuntimeExports.jsxs("div", {
                                    className: "text-center",
                                    children: [
                                        jsxRuntimeExports.jsx("span", {
                                            className: "material-symbols-outlined text-[48px] text-primary/10",
                                            children: "show_chart"
                                        }),
                                        jsxRuntimeExports.jsx("p", {
                                            className: "text-caption-xs text-outline uppercase tracking-widest mt-2 m-0",
                                            children: "Add your first stock to see portfolio growth"
                                        })
                                    ]
                                })
                            })
                        ) : (() => {
                            const timeline = buildPortfolioTimeline(i);
                            const lastEntry = timeline[timeline.length - 1] || { cumulativeInvested: 0, cumulativeCurrent: 0, gain: 0 };
                            
                            return jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, {
                                children: [
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "flex flex-wrap items-center gap-4 mb-4 text-[12px] text-outline font-semibold",
                                        children: [
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex items-center gap-1.5",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "w-[10px] h-[2px] bg-[#898781]"
                                                    }),
                                                    jsxRuntimeExports.jsx("span", {
                                                        children: "Invested amount"
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex items-center gap-1.5",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "w-[10px] h-[2px] bg-[#1baf7a]"
                                                    }),
                                                    jsxRuntimeExports.jsx("span", {
                                                        children: "Current value"
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex items-center gap-1.5",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "w-2.5 h-2.5 bg-[#1baf7a]/10 border border-solid border-[#1baf7a] rounded-sm"
                                                    }),
                                                    jsxRuntimeExports.jsx("span", {
                                                        children: "Gain"
                                                    })
                                                ]
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6",
                                        children: [
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "bg-surface-container-lowest p-4 rounded-xl border border-solid border-outline-variant/30 flex flex-col gap-1",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "text-[10px] text-outline font-bold uppercase tracking-wider block",
                                                        children: "Total invested"
                                                    }),
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "text-lg font-bold text-on-surface",
                                                        children: fmtCurr(lastEntry.cumulativeInvested)
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "bg-surface-container-lowest p-4 rounded-xl border border-solid border-outline-variant/30 flex flex-col gap-1",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "text-[10px] text-outline font-bold uppercase tracking-wider block",
                                                        children: "Current value"
                                                    }),
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "text-lg font-bold text-on-surface",
                                                        children: fmtCurr(lastEntry.cumulativeCurrent)
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "bg-emerald-50/50 dark:bg-emerald-950/10 p-4 rounded-xl border border-solid border-emerald-500/20 flex flex-col gap-1",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "text-[10px] text-emerald-800 dark:text-emerald-400 font-bold uppercase tracking-wider block",
                                                        children: "Unrealized gain"
                                                    }),
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "text-lg font-bold text-growth-indicator",
                                                        children: formatPL(lastEntry.gain)
                                                    })
                                                ]
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsx(PortfolioValueChart, {
                                        holdings: i
                                    })
                                ]
                            });
                        })()
                    ],
                }),
                /* INTELLIGENCE HUB (Moved below Invested vs Current Value) */
                jsxRuntimeExports.jsxs("section", {
                    className: "bg-surface-container-lowest rounded-xl shadow-sm border border-solid border-outline-variant/30 p-6 space-y-6",
                    children: [
                        jsxRuntimeExports.jsx("h2", {
                            className: "font-headline-md text-headline-md text-primary m-0 uppercase tracking-tight",
                            children: "INTELLIGENCE HUB"
                        }),
                        jsxRuntimeExports.jsxs("div", {
                            className: "grid grid-cols-1 md:grid-cols-2 gap-6 items-start",
                            children: [
                                // Market Heatmap
                                jsxRuntimeExports.jsxs("div", {
                                    className: "space-y-3",
                                    children: [
                                        jsxRuntimeExports.jsxs("div", {
                                            className: "flex justify-between items-center",
                                            children: [
                                                jsxRuntimeExports.jsx("span", {
                                                    className: "font-caption-xs text-caption-xs uppercase tracking-widest text-outline",
                                                    children: "MARKET HEATMAP"
                                                }),
                                                jsxRuntimeExports.jsx("span", {
                                                    className: "text-growth-indicator text-label-sm font-label-sm font-bold uppercase",
                                                    children: "BULLISH SENTIMENT"
                                                })
                                            ]
                                        }),
                                        jsxRuntimeExports.jsx("div", {
                                            className: "flex flex-wrap gap-1.5 mt-1",
                                            children: i.length === 0 
                                                ? jsxRuntimeExports.jsx("div", {
                                                    className: "text-[10px] text-on-surface-variant/70 italic py-2",
                                                    children: "No stock positions added yet."
                                                })
                                                : i.map(vt => {
                                                    const Jt = Ct(vt);
                                                    const pct = Jt.unrealizedPLPct;
                                                    
                                                    let bgClass = "bg-outline/20";
                                                    if (pct >= 50) bgClass = "bg-[#003d27]";
                                                    else if (pct >= 20) bgClass = "bg-[#0b543c]";
                                                    else if (pct >= 10) bgClass = "bg-[#1b6b51]";
                                                    else if (pct > 0) bgClass = "bg-growth-indicator/75";
                                                    else if (pct > -10) bgClass = "bg-loss-indicator/60";
                                                    else if (pct > -20) bgClass = "bg-[#ba1a1a]";
                                                    else if (pct <= -20) bgClass = "bg-[#800c0c]";
                                                    
                                                    return jsxRuntimeExports.jsx("div", {
                                                        className: `w-7 h-7 rounded ${bgClass} text-[9px] font-black font-mono text-white flex items-center justify-center cursor-help hover:scale-110 transition-transform relative group`,
                                                        title: `${vt.symbol}: ${pct >= 0 ? "+" : "−"}${Math.abs(pct).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% (${formatPL(Jt.unrealizedPL)} P&L)`,
                                                        children: vt.symbol.slice(0, 3).toUpperCase()
                                                    }, vt.id);
                                                })
                                        })
                                    ]
                                }),
                                // Sector Allocation
                                jsxRuntimeExports.jsxs("div", {
                                    className: "space-y-3",
                                    children: [
                                        jsxRuntimeExports.jsx("span", {
                                            className: "font-caption-xs text-caption-xs uppercase tracking-widest text-outline block",
                                            children: "SECTOR ALLOCATION"
                                        }),
                                        jsxRuntimeExports.jsx("div", {
                                            className: `space-y-3 ${Ht.length>3?"max-h-[220px] overflow-y-auto pr-1 custom-scrollbar":""}`,
                                            children: Ht.map((vt, It) => {
                                                const Jt = ["bg-primary", "bg-secondary-container", "bg-tertiary-container", "bg-outline"];
                                                return jsxRuntimeExports.jsxs("div", {
                                                    key: vt.name || It,
                                                    className: "flex flex-col gap-1",
                                                    children: [
                                                        jsxRuntimeExports.jsxs("div", {
                                                            className: "flex justify-between font-label-sm text-label-sm",
                                                            children: [
                                                                jsxRuntimeExports.jsx("span", {
                                                                    className: "text-on-surface font-medium",
                                                                    children: vt.name
                                                                }),
                                                                jsxRuntimeExports.jsxs("span", {
                                                                    className: "font-bold text-primary",
                                                                    children: [vt.pct.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), "%"]
                                                                })
                                                            ]
                                                        }),
                                                        jsxRuntimeExports.jsx("div", {
                                                            className: "h-1.5 w-full bg-surface-container rounded-full overflow-hidden",
                                                            children: jsxRuntimeExports.jsx("div", {
                                                                className: `h-full rounded-full ${Jt[It%Jt.length]}`,
                                                                style: {
                                                                    width: `${vt.pct}%`
                                                                }
                                                            })
                                                        })
                                                    ]
                                                }, vt.name);
                                            })
                                        })
                                    ]
                                })
                            ]
                        }),
                        gr && jsxRuntimeExports.jsxs("div", {
                            className: "p-4 bg-error-container/20 rounded-lg border border-solid border-error/10 flex items-start gap-3",
                            children: [
                                jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined text-error",
                                    children: "warning"
                                }),
                                jsxRuntimeExports.jsxs("div", {
                                    children: [
                                        jsxRuntimeExports.jsx("span", {
                                            className: "font-label-md text-label-md text-on-error-container block uppercase tracking-wider font-bold",
                                            children: "HIGH CONCENTRATION ALERT"
                                        }),
                                        jsxRuntimeExports.jsx("p", {
                                            className: "text-caption-xs text-outline leading-relaxed mt-1 m-0",
                                            children: concentrationAlertText
                                        })
                                    ]
                                })
                            ]
                        })
                    ]
                })]
            }), jsxRuntimeExports.jsxs("aside", {
                className: "col-span-12 lg:col-span-4 space-y-8",
                children: [jsxRuntimeExports.jsxs("section", {
                    className: "bg-primary text-on-primary rounded-xl shadow-lg p-6 relative overflow-hidden",
                    children: [jsxRuntimeExports.jsx("div", {
                        className: "absolute -right-4 -bottom-4 w-32 h-32 bg-primary-container/20 rounded-full blur-3xl"
                    }), jsxRuntimeExports.jsx("h2", {
                        className: "font-headline-md text-headline-md text-primary-fixed mb-4 mt-0 uppercase tracking-tight",
                        children: "CAGR & XIRR INTELLIGENCE"
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-4 relative z-10",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "flex justify-between items-end",
                            children: [jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "font-caption-xs text-caption-xs uppercase tracking-widest text-primary-fixed-dim/80",
                                    children: "PORTFOLIO CAGR (WEIGHTED)"
                                }), jsxRuntimeExports.jsx("div", {
                                    className: "font-display-lg text-headline-lg text-white font-bold",
                                    children: formatCAGRDisplay(Ut, true)
                                }), portfolioSummary.excluded && portfolioSummary.excluded.length > 0 && jsxRuntimeExports.jsx("span", {
                                    className: "text-[10px] text-primary-fixed-dim/80 block mt-1",
                                    children: `Based on ${portfolioSummary.basedOn} of ${portfolioSummary.totalHoldings} holdings (${portfolioSummary.excluded.map(ex => ex.symbol).join(', ')} excluded — ${portfolioSummary.excluded[0]?.reason || 'held <30d'})`
                                })]
                            }), jsxRuntimeExports.jsx("div", {
                                className: `px-3 py-1 rounded-full text-caption-xs text-white border border-solid border-white/20 font-bold uppercase tracking-tighter ${Ut !== null && Ut >= 20 ? "bg-emerald-600/80 border-emerald-400/30" : Ut !== null && Ut >= 12 ? "bg-teal-600/80 border-teal-400/30" : Ut !== null && Ut >= 5 ? "bg-amber-600/80 border-amber-400/30" : "bg-rose-600/80 border-rose-400/30"}`,
                                children: Ut === null ? "CALCULATING" : Ut >= 20 ? "OUTPERFORMING" : Ut >= 12 ? "STRONG" : Ut >= 5 ? "MODERATE" : "UNDERPERFORMING"
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "p-3 bg-white/10 rounded-lg flex items-center justify-between text-xs",
                            children: [
                                jsxRuntimeExports.jsxs("div", {
                                    children: [
                                        jsxRuntimeExports.jsx("span", {
                                            className: "text-primary-fixed-dim/80 block text-[10px] uppercase font-bold",
                                            children: "Portfolio XIRR (Cash-Flow IRR)"
                                        }),
                                        jsxRuntimeExports.jsx("span", {
                                            className: "font-bold text-sm text-white",
                                            children: formatXIRRDisplay(Qt, true)
                                        })
                                    ]
                                }),
                                jsxRuntimeExports.jsx("span", {
                                    className: "text-[10px] text-primary-fixed-dim/70 text-right max-w-[140px] leading-tight",
                                    children: "Money-weighted rate accounting for purchase timing"
                                })
                            ]
                        }), jsxRuntimeExports.jsx("div", {
                            className: "pt-4 border-t border-solid border-primary-container/40",
                            children: jsxRuntimeExports.jsxs("button", {
                                type: "button",
                                className: "w-full py-3 bg-primary-container text-white rounded-lg font-bold hover:bg-on-primary-fixed-variant transition-all flex items-center justify-center gap-2 active:scale-[0.98] border-none cursor-pointer",
                                onClick: () => Nt(!0),
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined text-sm",
                                    children: "calculate"
                                }), "Run Multi-Year Analysis"]
                            })
                        })]
                    })]
                }),
                /* Low-Performing Stocks & Risk Drag Intelligence Card */
                jsxRuntimeExports.jsxs("section", {
                    className: "bg-surface-container-lowest rounded-xl shadow-sm border border-solid border-outline-variant/30 overflow-hidden",
                    children: [
                        jsxRuntimeExports.jsxs("div", {
                            className: "p-6 border-b border-solid border-outline-variant/20 flex justify-between items-center bg-surface-container-low/40",
                            children: [
                                jsxRuntimeExports.jsxs("div", {
                                    className: "flex items-center gap-3",
                                    children: [
                                        jsxRuntimeExports.jsx("div", {
                                            className: `w-9 h-9 rounded-lg flex items-center justify-center ${lossHoldingsSummary.lossHoldingsCount > 0 ? "bg-loss-indicator/15 text-loss-indicator" : "bg-growth-indicator/15 text-growth-indicator"}`,
                                            children: jsxRuntimeExports.jsx("span", {
                                                className: "material-symbols-outlined text-[20px]",
                                                children: lossHoldingsSummary.lossHoldingsCount > 0 ? "trending_down" : "verified_user"
                                            })
                                        }),
                                        jsxRuntimeExports.jsxs("div", {
                                            children: [
                                                jsxRuntimeExports.jsx("h2", {
                                                    className: "font-headline-md text-headline-md text-primary m-0 uppercase tracking-tight",
                                                    children: "LOW PERFORMING STOCKS ANALYSIS"
                                                }),
                                                jsxRuntimeExports.jsx("p", {
                                                    className: "text-caption-xs text-outline m-0 mt-0.5",
                                                    children: "Tactical performance drag & risk monitoring"
                                                })
                                            ]
                                        })
                                    ]
                                }),
                                jsxRuntimeExports.jsx("span", {
                                    className: `px-2.5 py-1 rounded-full text-caption-xs font-bold uppercase tracking-wider ${
                                        lossHoldingsSummary.lossHoldingsCount === 0
                                            ? "bg-growth-indicator/15 text-growth-indicator border border-solid border-growth-indicator/30"
                                            : lossHoldingsSummary.lossHoldingsCount === 1
                                                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-solid border-amber-500/30"
                                                : "bg-loss-indicator/15 text-loss-indicator border border-solid border-loss-indicator/30"
                                    }`,
                                    children: lossHoldingsSummary.lossHoldingsCount === 0
                                        ? "0 Loss Holdings"
                                        : lossHoldingsSummary.lossHoldingsCount === 1
                                            ? "1 Holding in Loss"
                                            : `${lossHoldingsSummary.lossHoldingsCount} Holdings in Loss`
                                })
                            ]
                        }),
                        jsxRuntimeExports.jsxs("div", {
                            className: "p-6 space-y-6",
                            children: [
                                /* RULE 7: Zero-holdings edge case */
                                i.length === 0 ? (
                                    jsxRuntimeExports.jsx("div", {
                                        className: "p-8 text-center bg-surface-container-low/40 rounded-xl border border-solid border-outline-variant/20",
                                        children: jsxRuntimeExports.jsx("p", {
                                            className: "text-caption-sm text-outline m-0",
                                            children: "Add your first stock to see performance monitoring."
                                        })
                                    })
                                ) : (
                                    jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, {
                                        children: [
                                            /* RULE 3: Dynamic Header State */
                                            lossHoldingsSummary.lossHoldingsCount === 0 ? (
                                                jsxRuntimeExports.jsxs("div", {
                                                    className: "p-4 rounded-xl bg-growth-indicator/10 border border-solid border-growth-indicator/30 flex items-center gap-3",
                                                    children: [
                                                        jsxRuntimeExports.jsx("span", {
                                                            className: "material-symbols-outlined text-growth-indicator text-[28px] shrink-0",
                                                            children: "verified"
                                                        }),
                                                        jsxRuntimeExports.jsxs("div", {
                                                            children: [
                                                                jsxRuntimeExports.jsx("div", {
                                                                    className: "font-bold text-label-md text-growth-indicator",
                                                                    children: "100% of Equity Holdings are Profitable"
                                                                }),
                                                                jsxRuntimeExports.jsx("div", {
                                                                    className: "text-caption-xs text-on-surface-variant mt-0.5",
                                                                    children: "No holdings are currently in unrealized loss. Below are your lowest-CAGR positions for ongoing monitoring."
                                                                })
                                                            ]
                                                        })
                                                    ]
                                                })
                                            ) : lossHoldingsSummary.lossHoldingsCount === 1 ? (
                                                jsxRuntimeExports.jsxs("div", {
                                                    className: "p-4 rounded-xl bg-amber-500/10 border border-solid border-amber-500/30 flex items-center gap-3",
                                                    children: [
                                                        jsxRuntimeExports.jsx("span", {
                                                            className: "material-symbols-outlined text-amber-600 dark:text-amber-400 text-[28px] shrink-0",
                                                            children: "warning"
                                                        }),
                                                        jsxRuntimeExports.jsxs("div", {
                                                            children: [
                                                                jsxRuntimeExports.jsx("div", {
                                                                    className: "font-bold text-label-md text-amber-600 dark:text-amber-400",
                                                                    children: "1 Holding Currently in Loss"
                                                                }),
                                                                jsxRuntimeExports.jsx("div", {
                                                                    className: "text-caption-xs text-on-surface-variant mt-0.5",
                                                                    children: "Review the position below for potential action."
                                                                })
                                                            ]
                                                        })
                                                    ]
                                                })
                                            ) : (
                                                jsxRuntimeExports.jsxs("div", {
                                                    className: `p-4 rounded-xl border border-solid flex items-center gap-3 ${
                                                        lossHoldingsSummary.capitalInLossPercent > 25
                                                            ? "bg-loss-indicator/10 border-loss-indicator/30 text-loss-indicator"
                                                            : "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400"
                                                    }`,
                                                    children: [
                                                        jsxRuntimeExports.jsx("span", {
                                                            className: "material-symbols-outlined text-[28px] shrink-0",
                                                            children: "warning"
                                                        }),
                                                        jsxRuntimeExports.jsxs("div", {
                                                            children: [
                                                                jsxRuntimeExports.jsxs("div", {
                                                                    className: "font-bold text-label-md",
                                                                    children: [lossHoldingsSummary.lossHoldingsCount, " Holdings Currently in Loss"]
                                                                }),
                                                                jsxRuntimeExports.jsxs("div", {
                                                                    className: "text-caption-xs text-on-surface-variant mt-0.5",
                                                                    children: [
                                                                        lossHoldingsSummary.capitalInLossPercent.toFixed(2),
                                                                        "% of equity capital is in unrealized loss. Total drag: ",
                                                                        formatPL(lossHoldingsSummary.totalLossDrag),
                                                                        "."
                                                                    ]
                                                                })
                                                            ]
                                                        })
                                                    ]
                                                })
                                            ),

                                            /* 4 Live Summary Metric Cards - 2x2 Grid with Perfect Alignment */
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "grid grid-cols-2 gap-3",
                                                children: [
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "p-3.5 rounded-xl bg-surface-container-low/70 border border-solid border-outline-variant/20 flex flex-col justify-between min-h-[88px] shadow-2xs",
                                                        children: [
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "text-[10px] font-bold uppercase tracking-wider text-outline block truncate",
                                                                children: "LOSS HOLDINGS"
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: `text-xl font-bold font-numeric-data tabular-nums tracking-tight my-0.5 block truncate ${lossHoldingsSummary.lossHoldingsCount > 0 ? "text-loss-indicator" : "text-growth-indicator"}`,
                                                                children: lossHoldingsSummary.lossHoldingsCount
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "text-[11px] text-on-surface-variant/80 truncate font-medium block",
                                                                children: lossHoldingsSummary.lossHoldingsCount === 0
                                                                    ? "No holdings in loss"
                                                                    : `${lossHoldingsSummary.lossHoldingsCount} underwater`
                                                            })
                                                        ]
                                                    }),
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "p-3.5 rounded-xl bg-surface-container-low/70 border border-solid border-outline-variant/20 flex flex-col justify-between min-h-[88px] shadow-2xs",
                                                        children: [
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "text-[10px] font-bold uppercase tracking-wider text-outline block truncate",
                                                                children: "TOTAL LOSS DRAG"
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: `text-base sm:text-lg font-bold font-numeric-data tabular-nums tracking-tight my-0.5 block truncate ${lossHoldingsSummary.totalLossDrag < 0 ? "text-loss-indicator" : "text-outline"}`,
                                                                children: lossHoldingsSummary.totalLossDrag < 0 ? formatPL(lossHoldingsSummary.totalLossDrag) : `${currencySymbol}0.00`
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "text-[11px] text-on-surface-variant/80 truncate font-medium block",
                                                                children: lossHoldingsSummary.totalLossDrag === 0 ? "No capital loss drag" : "Unrealized loss drag"
                                                            })
                                                        ]
                                                    }),
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "p-3.5 rounded-xl bg-surface-container-low/70 border border-solid border-outline-variant/20 flex flex-col justify-between min-h-[88px] shadow-2xs",
                                                        children: [
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "text-[10px] font-bold uppercase tracking-wider text-outline block truncate",
                                                                children: "CAPITAL IN LOSS"
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: `text-base sm:text-lg font-bold font-numeric-data tabular-nums tracking-tight my-0.5 block truncate ${lossHoldingsSummary.capitalInLoss > 0 ? "text-loss-indicator" : "text-outline"}`,
                                                                children: fmtCurr(lossHoldingsSummary.capitalInLoss)
                                                            }),
                                                            jsxRuntimeExports.jsxs("span", {
                                                                className: "text-[11px] text-on-surface-variant/80 truncate font-numeric-data tabular-nums font-medium block",
                                                                children: [`${lossHoldingsSummary.capitalInLossPercent.toFixed(2)}% of equity`]
                                                            })
                                                        ]
                                                    }),
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "p-3.5 rounded-xl bg-surface-container-low/70 border border-solid border-outline-variant/20 flex flex-col justify-between min-h-[88px] shadow-2xs",
                                                        children: [
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "text-[10px] font-bold uppercase tracking-wider text-outline block truncate",
                                                                children: "AVG DRAWDOWN"
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: `text-xl font-bold font-numeric-data tabular-nums tracking-tight my-0.5 block truncate ${lossHoldingsSummary.lossHoldingsCount > 0 ? "text-loss-indicator" : "text-growth-indicator"}`,
                                                                children: lossHoldingsSummary.lossHoldingsCount === 0 ? "0.00%" : `${lossHoldingsSummary.avgDrawdownPercent > 0 ? '−' : ''}${Math.abs(lossHoldingsSummary.avgDrawdownPercent).toFixed(2)}%`
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "text-[11px] text-on-surface-variant/80 truncate font-medium block",
                                                                children: lossHoldingsSummary.lossHoldingsCount === 0 ? "All in green" : "Avg drop across losses"
                                                            })
                                                        ]
                                                    })
                                                ]
                                            }),

                                            /* Adaptive Watchlist / Positions breakdown */
                                            lossHoldingsSummary.lossHoldingsCount > 0 ? (
                                                jsxRuntimeExports.jsxs("div", {
                                                    className: "space-y-3",
                                                    children: [
                                                        jsxRuntimeExports.jsx("span", {
                                                            className: "font-caption-xs text-caption-xs uppercase tracking-widest text-outline block",
                                                            children: "Underperforming Positions & Tactical Recommendations"
                                                        }),
                                                        jsxRuntimeExports.jsx("div", {
                                                            className: "max-h-[380px] overflow-y-auto pr-1.5 custom-scrollbar space-y-3",
                                                            children: (lossHoldingsSummary.lossHoldings || [])
                                                                .slice()
                                                                .sort((a, b) => (a.absoluteGainLoss ?? 0) - (b.absoluteGainLoss ?? 0))
                                                                .map((item) => {
                                                                const stock = item.stock;
                                                                const lossVal = item.absoluteGainLoss;
                                                                const lossPct = item.invested > 0 ? (item.absoluteGainLoss / item.invested) * 100 : 0;
                                                                const yearsHeld = item.cagrResult?.yearsHeld || calculateYearsHeld(stock.dateOfPurchase ?? stock.purchaseDate);
                                                                const holdingPeriod = typeof yearsHeld === 'number' ? `${yearsHeld.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} yrs` : "Recent";
                                                                const symbol = stock.symbol ?? stock.tickerSymbol ?? 'STOCK';
                                                                const companyName = stock.companyName ?? stock.name ?? symbol;
                                                                const avgCost = Number(stock.avgCost ?? stock.avgPurchasePrice) || 0;
                                                                const cmp = Number(stock.cmp ?? stock.currentMarketPrice ?? avgCost) || 0;
                                                                const totalInvested = item.invested || (avgCost * (Number(stock.qty) || 0));
                                                                const totalCurrentVal = item.currentValue || (cmp * (Number(stock.qty) || 0));

                                                                // Determine tactical suggestion
                                                                let suggestion = {
                                                                    badge: "Review Stop-Loss",
                                                                    icon: "shield_with_heart",
                                                                    color: "text-amber-600 bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800",
                                                                    text: "Position trading below cost. Evaluate fundamentals or adjust trailing stop-loss."
                                                                };
                                                                if (lossPct <= -20) {
                                                                    suggestion = {
                                                                        badge: "Deep Drawdown Alert",
                                                                        icon: "emergency_home",
                                                                        color: "text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800",
                                                                        text: "Stock down >20% from purchase cost. Check sector headwinds or corporate earnings."
                                                                    };
                                                                } else if (typeof yearsHeld === 'number' && yearsHeld >= 1.5) {
                                                                    suggestion = {
                                                                        badge: "Opportunity Cost Drag",
                                                                        icon: "hourglass_bottom",
                                                                        color: "text-orange-700 bg-orange-50 border-orange-200 dark:bg-orange-950/40 dark:text-orange-400 dark:border-orange-800",
                                                                        text: `Held for ${holdingPeriod} with negative return. Consider reallocating to higher-momentum equities.`
                                                                    };
                                                                } else if (typeof yearsHeld === 'number' && yearsHeld < 1) {
                                                                    suggestion = {
                                                                        badge: "Tax Loss Harvesting",
                                                                        icon: "receipt_long",
                                                                        color: "text-blue-700 bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800",
                                                                        text: "Short-term loss can be booked to offset short-term capital gains (STCG) on winning trades."
                                                                    };
                                                                }

                                                                return jsxRuntimeExports.jsxs("div", {
                                                                    className: "p-4 rounded-xl bg-surface border border-solid border-outline-variant/20 hover:border-loss-indicator/40 hover:shadow-xs transition-all flex flex-col gap-3 shadow-2xs",
                                                                    children: [
                                                                        // Row 1: Stock Identity + Top Loss Badges
                                                                        jsxRuntimeExports.jsxs("div", {
                                                                            className: "flex items-center justify-between gap-3",
                                                                            children: [
                                                                                // Left: Avatar + Ticker + Company & Qty
                                                                                jsxRuntimeExports.jsxs("div", {
                                                                                    className: "flex items-center gap-3 min-w-0 flex-1",
                                                                                    children: [
                                                                                        jsxRuntimeExports.jsx("div", {
                                                                                            className: "w-9 h-9 rounded-lg bg-loss-indicator/10 text-loss-indicator font-bold text-xs flex items-center justify-center shrink-0 border border-loss-indicator/20",
                                                                                            children: symbol.slice(0, 2).toUpperCase()
                                                                                        }),
                                                                                        jsxRuntimeExports.jsxs("div", {
                                                                                            className: "min-w-0 flex-1",
                                                                                            children: [
                                                                                                jsxRuntimeExports.jsx("span", {
                                                                                                    className: "font-bold text-label-md text-primary block truncate",
                                                                                                    children: symbol
                                                                                                }),
                                                                                                jsxRuntimeExports.jsxs("span", {
                                                                                                    className: "text-caption-xs text-outline block truncate",
                                                                                                    children: [
                                                                                                        companyName,
                                                                                                        " • Qty ",
                                                                                                        Number(stock.qty || 0).toLocaleString('en-IN')
                                                                                                    ]
                                                                                                })
                                                                                            ]
                                                                                        })
                                                                                    ]
                                                                                }),
                                                                                // Right: Loss badge & Net loss
                                                                                jsxRuntimeExports.jsxs("div", {
                                                                                    className: "text-right shrink-0 flex flex-col items-end",
                                                                                    children: [
                                                                                        jsxRuntimeExports.jsx("span", {
                                                                                            className: "px-2.5 py-0.5 rounded-full text-caption-xs font-bold font-numeric-data tabular-nums bg-loss-indicator/10 text-loss-indicator border border-loss-indicator/25",
                                                                                            children: `${lossPct.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
                                                                                        }),
                                                                                        jsxRuntimeExports.jsx("span", {
                                                                                            className: "font-numeric-data tabular-nums font-bold text-xs text-loss-indicator mt-1",
                                                                                            children: formatPL(lossVal)
                                                                                        })
                                                                                    ]
                                                                                })
                                                                            ]
                                                                        }),
                                                                        // Row 2: 3-Column Metrics Grid spanning full width
                                                                        jsxRuntimeExports.jsxs("div", {
                                                                            className: "grid grid-cols-3 gap-2 bg-surface-container-low/60 p-2.5 rounded-lg border border-outline-variant/20 items-center",
                                                                            children: [
                                                                                // Column 1: AVG COST
                                                                                jsxRuntimeExports.jsxs("div", {
                                                                                    className: "flex flex-col min-w-0",
                                                                                    children: [
                                                                                        jsxRuntimeExports.jsx("span", {
                                                                                            className: "text-[10px] font-bold uppercase tracking-wider text-outline block truncate",
                                                                                            children: "AVG COST"
                                                                                        }),
                                                                                        jsxRuntimeExports.jsx("span", {
                                                                                            className: "font-numeric-data tabular-nums font-bold text-xs text-on-surface mt-0.5 block truncate",
                                                                                            children: fmtCurr(avgCost)
                                                                                        }),
                                                                                        jsxRuntimeExports.jsxs("span", {
                                                                                            className: "text-[10px] text-outline font-numeric-data tabular-nums block truncate",
                                                                                            children: ["Cost ", fmtCurr(totalInvested)]
                                                                                        })
                                                                                    ]
                                                                                }),
                                                                                // Column 2: CMP
                                                                                jsxRuntimeExports.jsxs("div", {
                                                                                    className: "flex flex-col min-w-0 text-center",
                                                                                    children: [
                                                                                        jsxRuntimeExports.jsx("span", {
                                                                                            className: "text-[10px] font-bold uppercase tracking-wider text-outline block truncate",
                                                                                            children: "CMP"
                                                                                        }),
                                                                                        jsxRuntimeExports.jsx("span", {
                                                                                            className: "font-numeric-data tabular-nums font-bold text-xs text-on-surface mt-0.5 block truncate",
                                                                                            children: fmtCurr(cmp)
                                                                                        }),
                                                                                        jsxRuntimeExports.jsxs("span", {
                                                                                            className: "text-[10px] text-outline font-numeric-data tabular-nums block truncate",
                                                                                            children: ["Val ", fmtCurr(totalCurrentVal)]
                                                                                        })
                                                                                    ]
                                                                                }),
                                                                                // Column 3: NET LOSS
                                                                                jsxRuntimeExports.jsxs("div", {
                                                                                    className: "flex flex-col min-w-0 text-right",
                                                                                    children: [
                                                                                        jsxRuntimeExports.jsx("span", {
                                                                                            className: "text-[10px] font-bold uppercase tracking-wider text-loss-indicator block truncate",
                                                                                            children: "NET LOSS"
                                                                                        }),
                                                                                        jsxRuntimeExports.jsx("span", {
                                                                                            className: "font-numeric-data tabular-nums font-bold text-xs text-loss-indicator mt-0.5 block truncate",
                                                                                            children: formatPL(lossVal)
                                                                                        }),
                                                                                        jsxRuntimeExports.jsxs("span", {
                                                                                            className: "text-[10px] text-loss-indicator font-numeric-data tabular-nums block truncate font-medium",
                                                                                            children: [`${lossPct.toFixed(2)}% drop`]
                                                                                        })
                                                                                    ]
                                                                                })
                                                                            ]
                                                                        }),
                                                                        // Row 3: Tactical Recommendation
                                                                        jsxRuntimeExports.jsxs("div", {
                                                                            className: `p-2.5 rounded-lg border border-solid text-xs flex items-start gap-2 ${suggestion.color}`,
                                                                            children: [
                                                                                jsxRuntimeExports.jsx("span", {
                                                                                    className: "material-symbols-outlined text-[16px] shrink-0 mt-0.5",
                                                                                    children: suggestion.icon
                                                                                }),
                                                                                jsxRuntimeExports.jsxs("div", {
                                                                                    className: "flex-1 min-w-0",
                                                                                    children: [
                                                                                        jsxRuntimeExports.jsxs("span", {
                                                                                            className: "font-bold uppercase tracking-wider text-[10px] block truncate",
                                                                                            children: [suggestion.badge, " (Holding: ", holdingPeriod, ")"]
                                                                                        }),
                                                                                        jsxRuntimeExports.jsx("p", {
                                                                                            className: "leading-snug text-[11px] m-0 mt-0.5",
                                                                                            children: suggestion.text
                                                                                        })
                                                                                    ]
                                                                                })
                                                                            ]
                                                                        })
                                                                    ]
                                                                }, stock.id || symbol);
                                                            })
                                                        })
                                                    ]
                                                })
                                            ) : (
                                                /* Fallback Watchlist (when 0 losses exist) */
                                                lossWatchlist.empty ? (
                                                    jsxRuntimeExports.jsx("div", {
                                                        className: "p-4 rounded-xl bg-surface-container-low/40 border border-solid border-outline-variant/20 text-center",
                                                        children: jsxRuntimeExports.jsx("p", {
                                                            className: "text-caption-xs text-outline m-0 font-medium",
                                                            children: lossWatchlist.reason
                                                        })
                                                    })
                                                ) : (
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "space-y-3",
                                                        children: [
                                                            jsxRuntimeExports.jsxs("div", {
                                                                className: "flex items-center justify-between px-1",
                                                                children: [
                                                                    jsxRuntimeExports.jsx("span", {
                                                                        className: "font-caption-xs text-caption-xs uppercase tracking-widest text-outline font-bold",
                                                                        children: "Lowest CAGR Holdings (Watchlist)"
                                                                    }),
                                                                    jsxRuntimeExports.jsxs("div", {
                                                                        className: "flex items-center gap-3 text-[10px] font-bold uppercase tracking-wider text-outline",
                                                                        children: [
                                                                            jsxRuntimeExports.jsx("span", {
                                                                                className: "w-20 text-right",
                                                                                children: "HOLDING"
                                                                            }),
                                                                            jsxRuntimeExports.jsx("span", {
                                                                                className: "w-24 text-center",
                                                                                children: "CAGR"
                                                                            })
                                                                        ]
                                                                    })
                                                                ]
                                                            }),
                                                            jsxRuntimeExports.jsx("div", {
                                                                className: "max-h-[340px] overflow-y-auto pr-1.5 custom-scrollbar space-y-2",
                                                                children: lossWatchlist.map((entry, entryIdx) => (
                                                                    jsxRuntimeExports.jsxs("div", {
                                                                        key: entry.id || entry.symbol || entryIdx,
                                                                        className: "p-3 rounded-xl bg-surface border border-solid border-outline-variant/20 hover:border-outline-variant/50 hover:bg-surface-container-low/40 transition-all flex items-center justify-between gap-3 shadow-2xs",
                                                                        children: [
                                                                            jsxRuntimeExports.jsxs("div", {
                                                                                className: "flex items-center gap-3 min-w-0 flex-1",
                                                                                children: [
                                                                                    jsxRuntimeExports.jsx("div", {
                                                                                        className: "w-9 h-9 rounded-lg bg-surface-container text-primary font-bold text-xs flex items-center justify-center shrink-0 border border-outline-variant/20",
                                                                                        children: entry.symbol.slice(0, 2).toUpperCase()
                                                                                    }),
                                                                                    jsxRuntimeExports.jsxs("div", {
                                                                                        className: "min-w-0 flex-1",
                                                                                        children: [
                                                                                            jsxRuntimeExports.jsx("span", {
                                                                                                className: "font-bold text-label-md text-primary block truncate",
                                                                                                children: entry.symbol
                                                                                            }),
                                                                                            jsxRuntimeExports.jsx("span", {
                                                                                                className: "text-caption-xs text-outline block truncate max-w-[200px]",
                                                                                                children: entry.companyName
                                                                                            })
                                                                                        ]
                                                                                    })
                                                                                ]
                                                                            }),
                                                                            jsxRuntimeExports.jsxs("div", {
                                                                                className: "flex items-center gap-3 shrink-0",
                                                                                children: [
                                                                                    jsxRuntimeExports.jsx("span", {
                                                                                        className: "w-20 text-right text-caption-xs text-outline font-numeric-data tabular-nums font-medium",
                                                                                        children: entry.yearsHeldLabel
                                                                                    }),
                                                                                    jsxRuntimeExports.jsx("span", {
                                                                                        className: `w-24 text-center py-1 px-2 rounded-full text-caption-xs font-bold font-numeric-data tabular-nums border ${
                                                                                            !entry.isNegative
                                                                                                ? "bg-growth-indicator/10 text-growth-indicator border-growth-indicator/25"
                                                                                                : "bg-loss-indicator/10 text-loss-indicator border-loss-indicator/25"
                                                                                        }`,
                                                                                        children: entry.metricLabel
                                                                                    })
                                                                                ]
                                                                            })
                                                                        ]
                                                                    }, entry.id || entry.symbol)
                                                                ))
                                                            })
                                                        ]
                                                    })
                                                )
                                            )
                                        ]
                                    })
                                )
                            ]
                        })
                    ]
                })]
            })]
        }), portalToBody(jsxRuntimeExports.jsxs("div", {
            className: `fixed inset-0 z-[100] overscroll-contain ${o?"visible pointer-events-auto":"invisible pointer-events-none"}`,
            children: [jsxRuntimeExports.jsx("div", {
                className: `fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-300 ${o?"opacity-100":"opacity-0"}`,
                onClick: pr,
                onWheel: (e) => { e.preventDefault(); e.stopPropagation(); },
                onTouchMove: (e) => { e.preventDefault(); e.stopPropagation(); }
            }), jsxRuntimeExports.jsxs("div", {
                className: `asset-drawer-panel fixed inset-y-0 right-0 h-full max-h-screen w-full max-w-lg bg-surface-container-lowest shadow-2xl border-l border-solid border-outline-variant transform transition-transform duration-300 ease-in-out flex flex-col overflow-hidden overscroll-contain ${o?"translate-x-0":"translate-x-full"}`,
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "p-6 border-b border-solid border-outline-variant flex justify-between items-center bg-surface-bright shrink-0",
                    children: [jsxRuntimeExports.jsxs("div", {
                        children: [jsxRuntimeExports.jsx("h2", {
                            className: "asset-drawer-title font-headline-md text-primary m-0",
                            id: "drawer-title",
                            children: d ? "Edit Stock Position" : "Add Stock Position"
                        }), jsxRuntimeExports.jsx("p", {
                            className: "asset-drawer-subtitle",
                            children: "Record equity holdings, average purchase price & current market valuation"
                        })]
                    }), jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "p-2 hover:bg-surface-container rounded-full transition-colors border-none bg-transparent cursor-pointer flex items-center",
                        onClick: pr,
                        children: jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined",
                            children: "close"
                        })
                    })]
                }), jsxRuntimeExports.jsxs("form", {
                    id: "stock-form",
                    onSubmit: Wt,
                    className: "flex-1 min-h-0 flex flex-col overflow-hidden overscroll-contain",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar min-h-0 overscroll-contain",
                        children: [_.length > 0 && jsxRuntimeExports.jsx("div", {
                        className: "p-4 bg-error-container border border-solid border-error/20 rounded-lg",
                        children: _.map((vt, It) => jsxRuntimeExports.jsxs("div", {
                            className: "text-[13px] text-error",
                            children: ["• ", vt]
                        }, It))
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5 flex flex-col",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "text-xs font-bold text-on-surface-variant uppercase",
                            children: "Account Owner *"
                        }), jsxRuntimeExports.jsxs("select", {
                            value: _e.owner_id,
                            onChange: vt => et({
                                ..._e,
                                owner_id: vt.target.value
                            }),
                            className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                            required: !0,
                            children: [jsxRuntimeExports.jsx("option", {
                                value: "",
                                children: "Select Owner"
                            }), e.map(vt => jsxRuntimeExports.jsx("option", {
                                value: vt.id,
                                children: vt.name
                            }, vt.id))]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5 flex flex-col relative",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "text-xs font-bold text-on-surface-variant uppercase",
                            children: "Search Yahoo Finance Stock"
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "relative",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-base",
                                children: "search"
                            }), jsxRuntimeExports.jsx("input", {
                                type: "text",
                                value: tt,
                                onChange: vt => ot(vt.target.value),
                                placeholder: "Search e.g. Apple, Reliance, Microsoft",
                                className: "w-full p-3 pl-10 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                            }), st && jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-primary text-base",
                                children: "sync"
                            })]
                        }), it.length > 0 && jsxRuntimeExports.jsx("div", {
                            className: "absolute top-[100%] left-0 w-full bg-surface-container-lowest border border-solid border-outline-variant rounded-lg mt-1 shadow-lg max-h-60 overflow-y-auto z-20 custom-scrollbar",
                            children: it.map(vt => jsxRuntimeExports.jsxs("div", {
                                className: "p-3 hover:bg-surface-container-low cursor-pointer transition-colors border-b border-solid border-outline-variant/30 last:border-0",
                                onClick: async () => {
                                    ot(""), nt([]);
                                    let It = "NSE";
                                    vt.exchange === "NSI" || vt.symbol.includes(".NS") ? It = "NSE" : vt.exchange === "BSE" || vt.symbol.includes(".BO") ? It = "BSE" : vt.exchange === "LSE" || vt.symbol.includes(".L") ? It = "LSE" : (vt.exchange === "NYQ" || vt.exchange === "NYSE") ? It = "NYSE" : (vt.exchange === "NMS" || vt.exchange === "NASDAQ") ? It = "NASDAQ" : (It = "NSE"), s(`Fetching real-time price for ${vt.symbol}...`, "info");
                                    const Jt = await fetchStockPrice(vt.symbol, It);
                                    let sr = "";
                                    Jt.success && Jt.data.price ? (sr = Jt.data.price, s(`Live price fetched: ${currencySymbol}${sr}`, "success")) : s("Could not fetch live price, enter manually", "warning"), et(Vt => ({
                                        ...Vt,
                                        symbol: vt.symbol.replace('.NS', '').replace('.BO', ''),
                                        companyName: vt.name,
                                        exchange: It,
                                        cmp: sr || Vt.cmp
                                    }))
                                },
                                children: [jsxRuntimeExports.jsx("div", {
                                    className: "font-bold text-sm text-primary",
                                    children: vt.name
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "text-xs text-on-surface-variant flex gap-2 mt-0.5",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "font-mono bg-surface-container-low px-1.5 py-0.2 rounded font-semibold",
                                        children: vt.symbol
                                    }), jsxRuntimeExports.jsxs("span", {
                                        children: ["• ", vt.exchange]
                                    }), jsxRuntimeExports.jsxs("span", {
                                        children: ["• ", vt.typeDisp]
                                    })]
                                })]
                            }, vt.symbol))
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5 flex flex-col",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "text-xs font-bold text-on-surface-variant uppercase",
                                children: "Ticker Symbol *"
                            }), jsxRuntimeExports.jsx("input", {
                                type: "text",
                                value: _e.symbol,
                                onChange: vt => et({
                                    ..._e,
                                    symbol: vt.target.value.toUpperCase()
                                }),
                                placeholder: "e.g. RELIANCE, TCS, INFY",
                                className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all font-mono",
                                required: !0
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5 flex flex-col",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "text-xs font-bold text-on-surface-variant uppercase",
                                children: "Exchange *"
                            }), jsxRuntimeExports.jsxs("select", {
                                value: _e.exchange,
                                onChange: vt => et({
                                    ..._e,
                                    exchange: vt.target.value
                                }),
                                className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                required: !0,
                                children: [jsxRuntimeExports.jsx("option", {
                                    value: "NSE",
                                    children: "NSE (National Stock Exchange)"
                                }), jsxRuntimeExports.jsx("option", {
                                    value: "BSE",
                                    children: "BSE (Bombay Stock Exchange)"
                                }), jsxRuntimeExports.jsx("option", {
                                    value: "NASDAQ",
                                    children: "NASDAQ"
                                }), jsxRuntimeExports.jsx("option", {
                                    value: "NYSE",
                                    children: "NYSE"
                                }), jsxRuntimeExports.jsx("option", {
                                    value: "LSE",
                                    children: "LSE"
                                })]
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5 flex flex-col",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "text-xs font-bold text-on-surface-variant uppercase",
                            children: "Company Name *"
                        }), jsxRuntimeExports.jsx("input", {
                            type: "text",
                            value: _e.companyName,
                            onChange: vt => et({
                                ..._e,
                                companyName: vt.target.value
                            }),
                            placeholder: "e.g. Apple Inc.",
                            className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                            required: !0
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5 flex flex-col",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "text-xs font-bold text-on-surface-variant uppercase",
                            children: "Quantity *"
                        }), jsxRuntimeExports.jsx("input", {
                            type: "number",
                            value: _e.qty,
                            onChange: vt => et({
                                ..._e,
                                qty: vt.target.value
                            }),
                            placeholder: "0",
                            className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                            required: !0
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5 flex flex-col",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "text-xs font-bold text-on-surface-variant uppercase",
                                children: `Avg Purchase Price (${currencySymbol}) *`
                            }), jsxRuntimeExports.jsx("input", {
                                type: "text",
                                value: formatIndianInput(_e.avgCost),
                                onChange: vt => {
                                    let clean = vt.target.value.replace(/[^0-9.]/g, "");
                                    const dots = clean.split(".");
                                    if (dots.length > 2) {
                                        clean = dots[0] + "." + dots.slice(1).join("");
                                    }
                                    et({
                                        ..._e,
                                        avgCost: clean
                                    });
                                },
                                placeholder: "0.00",
                                className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all font-mono",
                                required: !0
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5 flex flex-col",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "text-xs font-bold text-on-surface-variant uppercase",
                                children: `Current Market Price (${currencySymbol}) *`
                            }), jsxRuntimeExports.jsx("input", {
                                type: "text",
                                value: formatIndianInput(_e.cmp),
                                onChange: vt => {
                                    let clean = vt.target.value.replace(/[^0-9.]/g, "");
                                    const dots = clean.split(".");
                                    if (dots.length > 2) {
                                        clean = dots[0] + "." + dots.slice(1).join("");
                                    }
                                    et({
                                        ..._e,
                                        cmp: clean
                                    });
                                },
                                placeholder: "0.00",
                                className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all font-mono",
                                required: !0
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5 flex flex-col",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "text-xs font-bold text-on-surface-variant uppercase",
                                children: "Date of Purchase"
                            }), jsxRuntimeExports.jsx("input", {
                                type: "date",
                                value: _e.purchaseDate,
                                onChange: vt => et({
                                    ..._e,
                                    purchaseDate: vt.target.value
                                }),
                                className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5 flex flex-col",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "text-xs font-bold text-on-surface-variant uppercase",
                                children: "Market Cap Category"
                            }), jsxRuntimeExports.jsxs("select", {
                                value: _e.category,
                                onChange: vt => et({
                                    ..._e,
                                    category: vt.target.value
                                }),
                                className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                children: [jsxRuntimeExports.jsx("option", {
                                    value: "Large Cap",
                                    children: "Large Cap"
                                }), jsxRuntimeExports.jsx("option", {
                                    value: "Mid Cap",
                                    children: "Mid Cap"
                                }), jsxRuntimeExports.jsx("option", {
                                    value: "Small Cap",
                                    children: "Small Cap"
                                }), jsxRuntimeExports.jsx("option", {
                                    value: "Micro Cap",
                                    children: "Micro Cap"
                                })]
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "p-4 bg-surface-container-low rounded-lg border border-solid border-outline-variant/30",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "flex items-center gap-2 mb-2",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined text-primary text-sm",
                                children: "auto_awesome"
                            }), jsxRuntimeExports.jsx("span", {
                                className: "text-xs font-bold text-primary uppercase",
                                children: "Intelligence Insight"
                            })]
                        }), jsxRuntimeExports.jsx("p", {
                            className: "text-[11px] text-on-surface-variant leading-relaxed m-0",
                            children: concentrationAlertText
                        })]
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "p-4 border-t border-solid border-outline-variant flex gap-4 bg-surface-container-lowest shrink-0 overscroll-none",
                    onWheel: (e) => e.stopPropagation(),
                    onTouchMove: (e) => e.stopPropagation(),
                    children: [d && jsxRuntimeExports.jsxs("button", {
                        type: "button",
                        className: "px-6 py-3 bg-error text-on-error rounded-lg font-bold hover:bg-error/90 transition-all active:scale-95 border-none cursor-pointer flex items-center gap-2 mr-auto",
                        onClick: () => b(d.id),
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-[20px]",
                            children: "delete"
                        }), "Delete Position"]
                    }), jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "flex-1 bg-surface-container-high text-on-surface py-3 rounded-lg font-bold hover:bg-surface-variant active:scale-95 transition-all border-none cursor-pointer",
                        onClick: pr,
                        children: "Cancel"
                    }), jsxRuntimeExports.jsx("button", {
                        type: "submit",
                        className: "flex-1 bg-primary text-on-primary py-3 rounded-lg font-bold hover:bg-primary-container active:scale-95 transition-all border-none cursor-pointer shadow-md",
                        id: "save-stock",
                        children: "Save Position"
                    })]
                })]
            })]
        })]
    })), jsxRuntimeExports.jsx("div", {
            className: `fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 transition-opacity duration-300 ${xt?"opacity-100 pointer-events-auto":"opacity-0 pointer-events-none"}`,
            children: jsxRuntimeExports.jsxs("div", {
                className: `bg-surface-container-lowest w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden transform transition-transform duration-300 ${xt?"scale-100":"scale-95"}`,
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "p-6 border-b border-solid border-outline-variant flex justify-between items-center bg-surface-bright",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "flex items-center gap-3",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-primary",
                            children: "analytics"
                        }), jsxRuntimeExports.jsx("h3", {
                            className: "font-headline-md text-primary m-0",
                            children: "CAGR Intelligence Report"
                        })]
                    }), jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "p-2 hover:bg-surface-container rounded-full border-none bg-transparent cursor-pointer flex items-center",
                        onClick: () => Nt(!1),
                        children: jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined",
                            children: "close"
                        })
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "p-6 overflow-y-auto max-h-[70vh] space-y-6",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "bg-surface-container-low p-4 rounded-xl border border-solid border-outline-variant/20",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "text-[10px] text-outline font-bold uppercase tracking-wider block mb-1",
                                children: "TOTAL INVESTED"
                            }), jsxRuntimeExports.jsx("span", {
                                className: "text-base font-bold text-on-surface font-numeric-data",
                                children: fmtCurr(gt)
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "bg-surface-container-low p-4 rounded-xl border border-solid border-outline-variant/20",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "text-[10px] text-outline font-bold uppercase tracking-wider block mb-1",
                                children: "CURRENT VALUE"
                            }), jsxRuntimeExports.jsx("span", {
                                className: "text-base font-bold text-on-surface font-numeric-data",
                                children: fmtCurr(Rt)
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "bg-surface-container-low p-4 rounded-xl border border-solid border-outline-variant/20",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "text-[10px] text-outline font-bold uppercase tracking-wider block mb-1",
                                children: "NET GAIN"
                            }), jsxRuntimeExports.jsxs("span", {
                                className: `text-base font-bold flex items-center gap-1 font-numeric-data ${ht>=0?"text-growth-indicator":"text-loss-indicator"}`,
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined text-sm",
                                    children: ht >= 0 ? "trending_up" : "trending_down"
                                }), formatPL(ht)]
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "bg-surface-container-low p-4 rounded-xl border border-solid border-outline-variant/20 flex flex-col justify-between",
                            children: [jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "text-[10px] text-outline font-bold uppercase tracking-wider block mb-1",
                                    children: "PORTFOLIO CAGR"
                                }), jsxRuntimeExports.jsx("span", {
                                    className: "text-base font-bold text-primary font-numeric-data",
                                    children: formatCAGRDisplay(Ut, true)
                                })]
                            }), jsxRuntimeExports.jsx("div", {
                                className: "mt-1",
                                children: jsxRuntimeExports.jsx("span", {
                                    className: `px-1.5 py-0.5 rounded text-[8px] font-extrabold uppercase ${Ut !== null && Ut >= 20 ? "bg-emerald-100 text-emerald-800" : Ut !== null && Ut >= 12 ? "bg-teal-100 text-teal-800" : Ut !== null && Ut >= 5 ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"}`,
                                    children: Ut === null ? "N/A" : Ut >= 20 ? "Outperforming" : Ut >= 12 ? "Strong" : Ut >= 5 ? "Moderate" : "Underperforming"
                                })
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "bg-surface-container-low p-4 rounded-xl border border-solid border-outline-variant/20 flex flex-col justify-between",
                            children: [jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "text-[10px] text-outline font-bold uppercase tracking-wider block mb-1",
                                    children: "PORTFOLIO XIRR"
                                }), jsxRuntimeExports.jsx("span", {
                                    className: `text-base font-bold font-numeric-data ${Qt !== null && Qt >= 0 ? "text-secondary" : "text-loss-indicator"}`,
                                    children: formatXIRRDisplay(Qt, true)
                                })]
                            }), jsxRuntimeExports.jsx("div", {
                                className: "mt-1",
                                children: jsxRuntimeExports.jsx("span", {
                                    className: "text-[8px] text-outline uppercase font-semibold",
                                    children: "Cashflow IRR"
                                })
                            })]
                        })]
                    }), i.length > 0 && jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-1 md:grid-cols-2 gap-4",
                        children: [rr && jsxRuntimeExports.jsxs("div", {
                            className: "bg-emerald-50/50 dark:bg-emerald-950/10 p-4 rounded-xl border border-solid border-emerald-500/20 flex items-start gap-4",
                            children: [jsxRuntimeExports.jsx("div", {
                                className: "p-3 bg-emerald-100 text-emerald-800 rounded-lg",
                                children: jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined",
                                    children: "rocket_launch"
                                })
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex-1",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "text-[10px] text-emerald-800 font-bold uppercase tracking-wider block",
                                    children: "BEST PERFORMER"
                                }), jsxRuntimeExports.jsx("h4", {
                                    className: "m-0 text-base font-bold text-on-surface mt-1",
                                    children: `${rr.companyName} — ${rr.simpleGainPct >= 0 ? '+' : '−'}${Math.abs(rr.simpleGainPct).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% gain`
                                }), jsxRuntimeExports.jsxs("p", {
                                    className: "m-0 text-caption-xs text-outline mt-0.5",
                                    children: ["CAGR: ", jsxRuntimeExports.jsx("span", {
                                        className: "font-bold text-emerald-600 font-numeric-data",
                                        children: rr.cagr !== null ? formatCAGRDisplay(rr.cagr, true) : `${formatCAGRDisplay(rr.simpleGainPct, true)} (Simple)`
                                    }), " • XIRR: ", jsxRuntimeExports.jsx("span", {
                                        className: "font-bold text-emerald-600 font-numeric-data",
                                        children: formatXIRRDisplay(rr.xirr, true)
                                    }), " • Held ", rr.yearsHeldText]
                                })]
                            })]
                        }), ir && jsxRuntimeExports.jsxs("div", {
                            className: "bg-rose-50/50 dark:bg-rose-950/10 p-4 rounded-xl border border-solid border-rose-500/20 flex items-start gap-4",
                            children: [jsxRuntimeExports.jsx("div", {
                                className: "p-3 bg-rose-100 text-rose-800 rounded-lg",
                                children: jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined",
                                    children: "trending_down"
                                })
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex-1",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "text-[10px] text-rose-800 font-bold uppercase tracking-wider block",
                                    children: "WORST PERFORMER"
                                }), jsxRuntimeExports.jsx("h4", {
                                    className: "m-0 text-base font-bold text-on-surface mt-1",
                                    children: `${ir.companyName} — ${ir.simpleGainPct >= 0 ? '+' : '−'}${Math.abs(ir.simpleGainPct).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% gain`
                                }), jsxRuntimeExports.jsxs("p", {
                                    className: "m-0 text-caption-xs text-outline mt-0.5",
                                    children: ["CAGR: ", jsxRuntimeExports.jsx("span", {
                                        className: "font-bold text-rose-600 font-numeric-data",
                                        children: ir.cagr !== null ? formatCAGRDisplay(ir.cagr, true) : `${formatCAGRDisplay(ir.simpleGainPct, true)} (Simple)`
                                    }), " • XIRR: ", jsxRuntimeExports.jsx("span", {
                                        className: "font-bold text-rose-600 font-numeric-data",
                                        children: formatXIRRDisplay(ir.xirr, true)
                                    }), " • Held ", ir.yearsHeldText]
                                })]
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "border border-solid border-outline-variant/30 rounded-xl overflow-hidden",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "bg-surface-container-low px-4 py-3 border-b border-solid border-outline-variant/30 flex justify-between items-center",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "font-label-md text-label-md font-bold text-primary",
                                children: "DETAILED ANNUALIZED PERFORMANCE"
                            }), jsxRuntimeExports.jsx("span", {
                                className: "text-[10px] text-outline font-semibold",
                                children: "Sorted by CAGR descending"
                            })]
                        }), jsxRuntimeExports.jsx("div", {
                            className: "overflow-x-auto max-h-[300px]",
                            children: jsxRuntimeExports.jsxs("table", {
                                className: "w-full border-collapse text-left text-sm",
                                children: [jsxRuntimeExports.jsx("thead", {
                                    children: jsxRuntimeExports.jsxs("tr", {
                                        className: "bg-surface-container-lowest border-b border-solid border-outline-variant/20 text-outline uppercase font-semibold text-[10px]",
                                        children: [jsxRuntimeExports.jsx("th", {
                                            className: "px-4 py-3",
                                            children: "Ticker / Symbol"
                                        }), jsxRuntimeExports.jsx("th", {
                                            className: "px-4 py-3",
                                            children: "Purchase Date"
                                        }), jsxRuntimeExports.jsx("th", {
                                            className: "px-4 py-3 text-right",
                                            children: "Invested Value"
                                        }), jsxRuntimeExports.jsx("th", {
                                            className: "px-4 py-3 text-right",
                                            children: "Current Value"
                                        }), jsxRuntimeExports.jsx("th", {
                                            className: "px-4 py-3 text-right",
                                            children: "Holding Period"
                                        }), jsxRuntimeExports.jsx("th", {
                                            className: "px-4 py-3 text-right",
                                            children: "Annualized CAGR"
                                        }), jsxRuntimeExports.jsx("th", {
                                            className: "px-4 py-3 text-right",
                                            children: "XIRR"
                                        }), jsxRuntimeExports.jsx("th", {
                                            className: "px-4 py-3 text-center",
                                            children: "Status"
                                        })]
                                    })
                                }), jsxRuntimeExports.jsxs("tbody", {
                                    children: [cr.map(vt => {
                                        const It = vt.cagr !== null ? (
                                          vt.cagr >= 20 ? { text: "OUTPERFORMING", cls: "bg-emerald-100 text-emerald-800 border-emerald-200" } :
                                          vt.cagr >= 12 ? { text: "STRONG", cls: "bg-teal-100 text-teal-800 border-teal-200" } :
                                          vt.cagr >= 5 ? { text: "MODERATE", cls: "bg-amber-100 text-amber-800 border-amber-200" } :
                                          vt.cagr >= 0 ? { text: "UNDERPERFORMING", cls: "bg-rose-100 text-rose-800 border-rose-200" } :
                                          { text: "LOSS", cls: "bg-red-100 text-red-800 border-red-200" }
                                        ) : {
                                          text: vt.isShortTerm ? "RECENT (<30D)" : "N/A",
                                          cls: "bg-blue-50 text-blue-800 border-blue-200"
                                        };
                                        return jsxRuntimeExports.jsxs("tr", {
                                            className: "border-b border-solid border-outline-variant/10 hover:bg-surface-container-low/40 transition-colors",
                                            children: [jsxRuntimeExports.jsx("td", {
                                                className: "px-4 py-3 font-semibold text-on-surface",
                                                children: vt.symbol
                                            }), jsxRuntimeExports.jsx("td", {
                                                className: "px-4 py-3 text-on-surface-variant",
                                                children: fmtDate(vt.purchaseDate)
                                            }), jsxRuntimeExports.jsx("td", {
                                                className: "px-4 py-3 text-right font-medium text-on-surface font-numeric-data",
                                                children: fmtCurr(vt.invested)
                                            }), jsxRuntimeExports.jsx("td", {
                                                className: "px-4 py-3 text-right font-medium text-on-surface font-numeric-data",
                                                children: fmtCurr(vt.current)
                                            }), jsxRuntimeExports.jsx("td", {
                                                className: "px-4 py-3 text-right text-on-surface-variant font-mono text-xs font-numeric-data",
                                                children: vt.yearsHeldText
                                            }), jsxRuntimeExports.jsx("td", {
                                                className: `px-4 py-3 text-right font-bold font-mono font-numeric-data ${vt.cagrResult?.type === 'cagr' ? (!vt.cagrResult.isNegative ? "text-growth-indicator" : "text-loss-indicator") : "text-on-surface"}`,
                                                title: vt.cagrResult?.type === 'cagr' ? `${formatCAGRDisplay(vt.cagrResult.value, true)} CAGR compounding over ${vt.yearsHeldText}` : vt.shortTermNote,
                                                children: vt.cagrResult?.type === 'cagr' ? formatCAGRDisplay(vt.cagrResult.value, true) : (vt.cagrResult?.type === 'simpleReturn' ? `${formatCAGRDisplay(vt.cagrResult.value, true)} (Simple)` : '—')
                                            }), jsxRuntimeExports.jsx("td", {
                                                className: `px-4 py-3 text-right font-bold font-mono font-numeric-data ${vt.xirr !== null && vt.xirr >= 0 ? "text-growth-indicator" : "text-loss-indicator"}`,
                                                title: `${formatXIRRDisplay(vt.xirr, true)} Money-Weighted Return`,
                                                children: formatXIRRDisplay(vt.xirr, true)
                                            }), jsxRuntimeExports.jsx("td", {
                                                className: "px-4 py-3 text-center",
                                                children: jsxRuntimeExports.jsx("span", {
                                                    className: `px-2 py-0.5 rounded-full text-[9px] font-bold border border-solid uppercase ${It.cls}`,
                                                    children: It.text
                                                })
                                            })]
                                        }, vt.id)
                                    }), cr.length === 0 && jsxRuntimeExports.jsx("tr", {
                                        children: jsxRuntimeExports.jsx("td", {
                                            colSpan: "8",
                                            className: "px-4 py-8 text-center text-outline",
                                            children: "No stock positions found in portfolio."
                                        })
                                    })]
                                })]
                            })
                        })]
                    })]
                }), jsxRuntimeExports.jsx("div", {
                    className: "p-6 bg-surface-bright border-t border-solid border-outline-variant flex justify-end",
                    children: jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "px-6 py-2 bg-primary text-on-primary rounded-lg font-bold hover:opacity-90 border-none cursor-pointer",
                        onClick: () => Nt(!1),
                        children: "Dismiss"
                    })
                })]
            })
        }), g && jsxRuntimeExports.jsx(ConfirmDialog, {
            msg: "Delete this stock position?",
            onConfirm: () => Sr(g),
            onCancel: () => b(null)
        }), jsxRuntimeExports.jsx(ImportConfirmModal, {
            isOpen: !!pendingImport,
            onClose: () => setPendingImport(null),
            onConfirm: handleConfirmImportAllocation,
            assetLabel: "Stocks",
            assetType: "stocks",
            existingCount: pendingImport?.existingCount || 0,
            importedItems: pendingImport?.importedItems || [],
            fileName: pendingImport?.fileName || "",
            owners: e
        }), jsxRuntimeExports.jsx(StockMergeModal, {
            isOpen: !!stockMergeData,
            onClose: () => setStockMergeData(null),
            mergesNeeded: stockMergeData?.mergesNeeded || [],
            itemsToInsert: stockMergeData?.itemsToInsert || [],
            brokerFormatLabel: stockMergeData?.brokerFormatLabel || '',
            onConfirm: handleConfirmStockMerge
        }), confirmClearAll && jsxRuntimeExports.jsx("div", {
            className: "fixed inset-0 bg-black/60 backdrop-blur-xs z-[110] flex items-center justify-center p-4",
            children: jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4 border border-solid border-outline-variant/30",
                children: [
                    jsxRuntimeExports.jsxs("div", {
                        className: "flex items-center gap-3 text-rose-600",
                        children: [
                            jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined text-3xl",
                                children: "warning"
                            }),
                            jsxRuntimeExports.jsx("h3", {
                                className: "text-lg font-extrabold text-primary m-0",
                                children: "Delete All Stock Positions"
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("p", {
                        className: "text-xs text-outline leading-relaxed m-0",
                        children: [
                            "Are you sure you want to permanently delete all ",
                            jsxRuntimeExports.jsx("strong", {
                                className: "text-on-surface font-bold",
                                children: i.length
                            }),
                            " stock positions? This will reset your equity portfolio and recalculate your family net worth. This action cannot be undone."
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "flex justify-end gap-3 pt-2",
                        children: [
                            jsxRuntimeExports.jsx("button", {
                                type: "button",
                                onClick: () => setConfirmClearAll(!1),
                                className: "px-4 py-2 border border-solid border-outline-variant rounded-lg text-xs font-bold text-outline hover:bg-surface-container cursor-pointer bg-transparent",
                                children: "Cancel"
                            }),
                            jsxRuntimeExports.jsx("button", {
                                type: "button",
                                onClick: handleClearAll,
                                className: "px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer border-none",
                                children: "Yes, Delete All"
                            })
                        ]
                    })
                ]
            })
        })]
    })
};

export const MFSection = ({
    owners: e,
    showToast: s
}) => {
    const [i, a] = useState(() => DB.get("mf").map(zt => ({
        yahooSymbol: "",
        ...zt
    }))), [o, c] = useState(!1), [d, h] = useState(null), [g, b] = useState(null), [_, rt] = useState([]), j = {
        owner_id: "",
        folioNo: "",
        isin: "",
        fundHouse: "",
        schemeName: "",
        costValue: "",
        unitBalance: "",
        navDate: today(),
        nav: "",
        marketValue: "",
        fundType: "Equity",
        fundSubType: "Large Cap",
        investmentType: "SIP",
        yahooSymbol: ""
    }, [_e, et] = useState(j), [tt, ot] = useState({}), [it, nt] = useState(!1), [st, at] = useState(""), {
        goBack: dt
    } = useContext(SectionNavigationContext) || {}, [lt, ct] = useState(""), [pt, xt] = useState([]), [Nt, Ft] = useState(!1), [_t, Ot] = useState(!1), Mt = async (wt, zt) => {
        a(wt), await DB.set("mf", wt), s(`Successfully imported CAS: ${zt.imported} added, ${zt.updated} updated.`, "success")
    }, Dt = e; useEffect(() => {
        let wt = !1;
        const zt = async () => {
            const It = i || [];
            if (It.length === 0 || wt) return;
            let Jt = !1;
            const sr = await Promise.all(It.map(async Vt => {
                if (!Vt.yahooSymbol) return Vt;
                const $t = await fetchStockPrice(Vt.yahooSymbol);
                if ($t.success && $t.data.price) {
                    const br = Number($t.data.price);
                    if (br !== Number(Vt.nav)) return Jt = !0, {
                        ...Vt,
                        nav: br,
                        marketValue: (Number(Vt.unitBalance) || 0) * br,
                        navDate: today()
                    }
                }
                return Vt
            }));
            Jt && !wt && (await DB.set("mf", sr), a(sr))
        };
        zt();
        const vt = setInterval(zt, 15e3);
        return () => {
            wt = !0, clearInterval(vt)
        }
    }, [i]), useEffect(() => {
        if (!lt || lt.trim().length < 2) {
            xt([]);
            return
        }
        const wt = setTimeout(async () => {
            Ft(!0);
            const zt = await searchYahooFinanceMutualFunds(lt);
            xt(zt), Ft(!1)
        }, 400);
        return () => clearTimeout(wt)
    }, [lt]);
    const mt = wt => {
            const zt = Number(wt.costValue) || 0,
                vt = Number(wt.marketValue) || 0;
            if (zt <= 0 || vt <= 0 || zt === vt) return 0;
            const Jt = (Math.pow(vt / zt, 1 / 2.83) - 1) * 100;
            return isNaN(Jt) ? 0 : Jt
        },
        bt = i.reduce((wt, zt) => wt + Number(zt.costValue || 0), 0),
        ut = i.reduce((wt, zt) => wt + Number(zt.marketValue || 0), 0),
        ft = bt > 0 ? (ut - bt) / bt * 100 : 0,
        Tt = bt > 0 ? i.reduce((wt, zt) => wt + Number(zt.costValue || 0) * mt(zt), 0) / bt : 0,
        Ct = {};
    i.forEach(wt => {
        const zt = wt.fundHouse || "Other";
        Ct[zt] || (Ct[zt] = {
            cost: 0,
            market: 0,
            cagrSum: 0
        }), Ct[zt].cost += Number(wt.costValue || 0), Ct[zt].market += Number(wt.marketValue || 0), Ct[zt].cagrSum += mt(wt) * Number(wt.costValue || 0)
    });
    const gt = Object.entries(Ct).map(([wt, zt]) => {
            const vt = zt.cost > 0 ? (zt.market - zt.cost) / zt.cost * 100 : 0,
                It = zt.cost > 0 ? zt.cagrSum / zt.cost : 0;
            return {
                name: wt,
                cost: zt.cost,
                market: zt.market,
                gain: vt,
                cagr: It
            }
        }).sort((wt, zt) => zt.market - wt.market),
        Rt = {};
    i.forEach(wt => {
        const zt = wt.fundSubType || "Other";
        Rt[zt] || (Rt[zt] = {
            cost: 0,
            market: 0,
            cagrSum: 0
        }), Rt[zt].cost += Number(wt.costValue || 0), Rt[zt].market += Number(wt.marketValue || 0), Rt[zt].cagrSum += mt(wt) * Number(wt.costValue || 0)
    });
    const ht = Object.entries(Rt).map(([wt, zt]) => {
            const vt = zt.cost > 0 ? (zt.market - zt.cost) / zt.cost * 100 : 0,
                It = zt.cost > 0 ? zt.cagrSum / zt.cost : 0;
            return {
                name: wt,
                cost: zt.cost,
                market: zt.market,
                gain: vt,
                cagr: It
            }
        }).sort((wt, zt) => zt.market - wt.market),
        Et = {};
    i.forEach(wt => {
        const zt = wt.owner_id || "unknown";
        Et[zt] || (Et[zt] = {
            cost: 0,
            market: 0,
            cagrSum: 0
        }), Et[zt].cost += Number(wt.costValue || 0), Et[zt].market += Number(wt.marketValue || 0), Et[zt].cagrSum += mt(wt) * Number(wt.costValue || 0)
    });
    const Lt = Object.entries(Et).map(([wt, zt]) => {
        const vt = ownerName(wt, Dt),
            It = zt.cost > 0 ? (zt.market - zt.cost) / zt.cost * 100 : 0,
            Jt = zt.cost > 0 ? zt.cagrSum / zt.cost : 0;
        return {
            ownerId: wt,
            name: vt,
            cost: zt.cost,
            market: zt.market,
            gain: It,
            cagr: Jt
        }
    }).sort((wt, zt) => zt.market - wt.market);
    let Ut = 0,
        Qt = 0,
        Gt = 0,
        Ht = 0;
    i.forEach(wt => {
        wt.fundType === "Equity" ? (Ut += Number(wt.costValue || 0), Qt += Number(wt.marketValue || 0)) : (Gt += Number(wt.costValue || 0), Ht += Number(wt.marketValue || 0))
    });
    const er = Ut > 0 ? (Qt - Ut) / Ut * 100 : 0,
        ar = Gt > 0 ? (Ht - Gt) / Gt * 100 : 0,
        ur = i.filter(wt => (wt.investmentType || "SIP") === "SIP"),
        Zt = wt => {
            const zt = [5, 12, 15, 20, 25];
            return zt[wt % zt.length]
        },
        gr = () => {
            var wt;
            h(null), et({
                ...j,
                owner_id: ((wt = Dt[0]) == null ? void 0 : wt.id) || ""
            }), rt([]), ct(""), xt([]), c(!0)
        },
        cr = wt => {
            h(wt), et({
                ...j,
                ...wt
            }), rt([]), ct(""), xt([]), c(!0)
        },
        rr = async wt => {
            const zt = i.filter(vt => vt.id !== (wt && wt.id ? wt.id : wt));
            await DB.set("mf", zt), a(zt), b(null), h(null), c(!1), s("Mutual Fund deleted successfully", "success")
        }, ir = async wt => {
            wt && wt.preventDefault(), rt([]);
            const zt = validateForm(_e, ["owner_id", "folioNo", "fundHouse", "schemeName", "costValue", "unitBalance", "nav"]);
            if (!zt.valid) {
                rt(zt.errors), s("Please fill all required fields", "error");
                return
            }
            if (Number(_e.costValue) < 0 || Number(_e.unitBalance) < 0 || Number(_e.nav) < 0) {
                rt(["Amounts, units, and NAV cannot be negative"]), s("Inputs cannot be negative", "error");
                return
            }
            const chosenCat = _e.fundSubType || _e.category || "Large Cap",
                vt = Number(_e.unitBalance || 0) * Number(_e.nav || 0),
                It = {
                    ..._e,
                    fundSubType: chosenCat,
                    category: chosenCat,
                    marketValue: vt,
                    navDate: _e.navDate || today(),
                    isin: _e.isin || `INF${genId().toUpperCase().slice(0,9)}`,
                    investmentType: _e.investmentType || "SIP"
                },
                Jt = d ? i.map(sr => sr.id === d.id ? {
                    ...It,
                    id: d.id
                } : sr) : [...i, {
                    ...It,
                    id: genId()
                }];
            await DB.set("mf", Jt), a(Jt), c(!1), h(null), s(d ? "Mutual Fund updated successfully" : "Mutual Fund created successfully", "success")
        }, pr = wt => {
            ot(zt => ({
                ...zt,
                [wt]: !zt[wt]
            }))
        }, yr = wt => {
            at(wt), nt(!0)
        }, vr = () => {
            nt(!1)
        }, Sr = ["bg-primary-fixed text-primary", "bg-secondary-fixed text-secondary", "bg-tertiary-fixed text-tertiary"], Wt = wt => {
            if (!wt || wt === "—") return "??";
            const zt = wt.trim().toLowerCase();
            if (zt.includes("sarah")) return "SR";
            if (zt.includes("bob")) return "BB";
            const vt = wt.split(" ").filter(Boolean);
            return vt.length >= 2 ? (vt[0][0] + vt[1][0]).toUpperCase() : wt.slice(0, 2).toUpperCase()
        };
    return jsxRuntimeExports.jsxs("div", {
        className: "w-full py-2",
        children: [jsxRuntimeExports.jsx("style", {
            children: `
        body { background-color: #f7faf6; color: #181c1a; }
        .golden-ratio-cols { grid-template-columns: 1.618fr 1fr; }
        .custom-scrollbar::-webkit-scrollbar { width: 4px; height: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #bec9c2; border-radius: 10px; }
        
        .collapsible-content {
            max-height: 0;
            overflow: hidden;
            transition: max-height 0.4s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s ease;
            opacity: 0;
        }
        .expanded .collapsible-content {
            max-height: 500px;
            opacity: 1;
        }
        .expanded .chevron-icon {
            transform: rotate(180deg);
        }
        .chevron-icon {
            transition: transform 0.3s ease;
        }
        .intel-strip:hover { background-color: #f1f4f0; }
        .progress-micro { height: 2px; border-radius: 99px; background: #e0e3df; overflow: hidden; }
        .progress-micro-fill { height: 100%; background: #1b6b51; }
      `
        }), jsxRuntimeExports.jsxs("header", {
            className: "mb-10 flex justify-between items-start",
            children: [jsxRuntimeExports.jsxs("div", {
                children: [jsxRuntimeExports.jsx("h1", {
                    className: "font-headline-lg text-headline-lg text-primary mb-2 m-0",
                    children: "Mutual Funds Intelligence"
                }), jsxRuntimeExports.jsx("p", {
                    className: "text-on-surface-variant font-label-md m-0",
                    children: "Real-time cross-portfolio analytics and growth trajectories"
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "flex items-center gap-3 flex-wrap",
                children: [jsxRuntimeExports.jsxs("button", {
                    type: "button",
                    className: "flex items-center gap-2 border border-solid border-[#004532] text-[#004532] bg-white px-6 py-2.5 rounded-lg font-label-md hover:bg-[#ecefeb] active:scale-95 transition-all shadow-sm hover:shadow-md cursor-pointer",
                    id: "upload-cas-btn",
                    onClick: () => Ot(!0),
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-base",
                        children: "upload_file"
                    }), "Upload CAS PDF"]
                }), jsxRuntimeExports.jsxs("button", {
                    type: "button",
                    className: "flex items-center gap-2 bg-primary text-on-primary px-6 py-2.5 rounded-lg font-label-md hover:bg-primary-container active:scale-95 transition-all shadow-sm hover:shadow-md border-none cursor-pointer",
                    id: "add-fund-btn",
                    onClick: gr,
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-base",
                        children: "add"
                    }), "Add Mutual Fund"]
                })]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "grid grid-cols-1 md:grid-cols-3 gap-4 mb-4",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest p-5 rounded-xl border border-solid border-outline-variant shadow-sm hover:shadow-md transition-all group cursor-default",
                "data-tooltip": "Total capital invested in all active mutual fund schemes",
                children: [jsxRuntimeExports.jsx("p", {
                    className: "text-on-surface-variant font-label-sm uppercase tracking-wider mb-1.5 m-0 group-hover:text-primary transition-colors",
                    children: "Total Invested Amount"
                }), jsxRuntimeExports.jsx("h2", {
                    className: "font-headline-lg text-headline-lg text-primary m-0",
                    children: fmtCurr(bt)
                }), jsxRuntimeExports.jsxs("div", {
                    className: "flex items-center gap-2 mt-3 text-primary font-label-sm",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-sm",
                        children: "trending_up"
                    }), jsxRuntimeExports.jsx("span", {
                        children: "Verified SIP Contributions"
                    })]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest p-5 rounded-xl border border-solid border-outline-variant shadow-sm hover:shadow-md transition-all group cursor-default",
                "data-tooltip": "Real-time consolidated current market value of all mutual fund holdings",
                children: [jsxRuntimeExports.jsx("p", {
                    className: "text-on-surface-variant font-label-sm uppercase tracking-wider mb-1.5 m-0 group-hover:text-primary transition-colors",
                    children: "Total Current Value"
                }), jsxRuntimeExports.jsx("h2", {
                    className: "font-headline-lg text-headline-lg text-on-background m-0",
                    children: fmtCurr(ut)
                }), jsxRuntimeExports.jsxs("div", {
                    className: "flex items-center gap-2 mt-3 text-primary font-label-sm",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-sm",
                        children: "arrow_upward"
                    }), jsxRuntimeExports.jsxs("span", {
                        className: "font-bold",
                        children: ["+", ft.toFixed(1), "% All-time Gain"]
                    })]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest p-5 rounded-xl border border-solid border-outline-variant shadow-sm hover:shadow-md transition-all group cursor-default",
                "data-tooltip": "Consolidated Internal Rate of Return representing the dynamic performance of your fund portfolio",
                children: [jsxRuntimeExports.jsx("p", {
                    className: "text-on-surface-variant font-label-sm uppercase tracking-wider mb-1.5 m-0 group-hover:text-primary transition-colors",
                    children: "Portfolio XIRR"
                }), jsxRuntimeExports.jsxs("h2", {
                    className: "font-headline-lg text-headline-lg text-surface-tint m-0",
                    children: [Tt.toFixed(1), "%"]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "flex items-center gap-2 mt-3 text-on-surface-variant font-label-sm",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-sm",
                        children: "analytics"
                    }), jsxRuntimeExports.jsx("span", {
                        children: "Dynamic Weighted CAGR"
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsxs("section", {
            className: "mb-4",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "flex justify-between items-end mb-3",
                children: [jsxRuntimeExports.jsx("h3", {
                    className: "font-headline-md text-headline-md text-primary m-0",
                    children: "Intelligence Hub"
                }), jsxRuntimeExports.jsxs("div", {
                    className: "flex gap-2",
                    children: [jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "bg-surface-container-low text-on-surface p-2 rounded-lg hover:bg-surface-container-high transition-all border-none cursor-pointer flex items-center",
                        children: jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-base",
                            children: "dashboard_customize"
                        })
                    }), jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "bg-surface-container-low text-on-surface p-2 rounded-lg hover:bg-surface-container-high transition-all border-none cursor-pointer flex items-center",
                        onClick: () => s("Exporting data as CSV...", "success"),
                        children: jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-base",
                            children: "file_download"
                        })
                    })]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4",
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "bg-surface-container-lowest border border-solid border-outline-variant rounded-2xl shadow-sm flex flex-col hover:border-primary/30 transition-colors",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "px-4 py-3 bg-surface-container-low/30 border-b border-solid border-outline-variant flex justify-between items-center rounded-t-2xl",
                        "data-tooltip": "Overview of investments across different Asset Management Companies (AMCs) and their growth",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "font-bold text-[10px] uppercase tracking-[0.2em] text-on-surface-variant",
                            children: "Fund Houses"
                        }), jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-primary text-base",
                            children: "corporate_fare"
                        })]
                    }), jsxRuntimeExports.jsx("div", {
                        className: `p-2 space-y-1 ${gt.length>3?"max-h-[240px] overflow-y-auto custom-scrollbar pr-1":""}`,
                        children: gt.map(wt => jsxRuntimeExports.jsxs("div", {
                            className: "intel-strip px-3 py-2 rounded-xl transition-colors cursor-pointer group hover:bg-surface-container-low",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex justify-between items-start mb-1.5",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "text-[13px] font-bold text-on-surface",
                                    children: wt.name.split(" ")[0]
                                }), jsxRuntimeExports.jsxs("span", {
                                    className: "text-[11px] font-bold text-primary",
                                    children: ["+", wt.gain.toFixed(1), "%"]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex justify-between items-end",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-[9px] text-on-surface-variant uppercase leading-tight",
                                        children: "Value"
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "text-xs font-numeric-data font-bold text-on-background",
                                        children: fmtCurr(wt.market, !0)
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "text-right",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-[9px] text-on-surface-variant block leading-tight",
                                        children: "CAGR"
                                    }), jsxRuntimeExports.jsxs("span", {
                                        className: "text-[10px] font-bold text-surface-tint",
                                        children: [wt.cagr.toFixed(1), "%"]
                                    })]
                                })]
                            }), jsxRuntimeExports.jsx("div", {
                                className: "progress-micro mt-2",
                                children: jsxRuntimeExports.jsx("div", {
                                    className: "progress-micro-fill",
                                    style: {
                                        width: `${Math.min(100,Math.max(0,wt.gain))}%`
                                    }
                                })
                            })]
                        }, wt.name))
                    }), jsxRuntimeExports.jsx("div", {
                        className: "mt-auto px-4 py-3 bg-primary text-on-primary rounded-b-2xl",
                        children: jsxRuntimeExports.jsxs("div", {
                            className: "flex justify-between items-center",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "text-[9px] font-bold uppercase tracking-wider opacity-80",
                                children: "Total Value"
                            }), jsxRuntimeExports.jsx("span", {
                                className: "text-base font-numeric-data font-bold",
                                children: fmtCurr(ut, !0)
                            })]
                        })
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "bg-surface-container-lowest border border-solid border-outline-variant rounded-2xl shadow-sm flex flex-col hover:border-primary/30 transition-colors",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "px-4 py-3 bg-surface-container-low/30 border-b border-solid border-outline-variant flex justify-between items-center rounded-t-2xl",
                        "data-tooltip": "Distribution of investments across asset types (Equity, Debt, Hybrid, etc.)",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "font-bold text-[10px] uppercase tracking-[0.2em] text-on-surface-variant",
                            children: "Asset Categories"
                        }), jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-primary text-base",
                            children: "category"
                        })]
                    }), jsxRuntimeExports.jsx("div", {
                        className: `p-2 space-y-1 ${ht.length>3?"max-h-[240px] overflow-y-auto custom-scrollbar pr-1":""}`,
                        children: ht.map(wt => jsxRuntimeExports.jsxs("div", {
                            className: "intel-strip px-3 py-2 rounded-xl transition-colors cursor-pointer hover:bg-surface-container-low",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex justify-between items-start mb-1.5",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "text-[13px] font-bold text-on-surface",
                                    children: wt.name
                                }), jsxRuntimeExports.jsxs("span", {
                                    className: "text-[11px] font-bold text-primary",
                                    children: ["+", wt.gain.toFixed(1), "%"]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex justify-between items-end",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-[9px] text-on-surface-variant uppercase leading-tight",
                                        children: "Value"
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "text-xs font-numeric-data font-bold text-on-background",
                                        children: fmtCurr(wt.market, !0)
                                    })]
                                }), jsxRuntimeExports.jsx("div", {
                                    className: "text-right",
                                    children: jsxRuntimeExports.jsxs("span", {
                                        className: "text-[10px] font-bold text-surface-tint",
                                        children: [wt.cagr.toFixed(1), "% CAGR"]
                                    })
                                })]
                            }), jsxRuntimeExports.jsx("div", {
                                className: "progress-micro mt-2",
                                children: jsxRuntimeExports.jsx("div", {
                                    className: "progress-micro-fill",
                                    style: {
                                        width: `${Math.min(100,Math.max(0,wt.gain))}%`
                                    }
                                })
                            })]
                        }, wt.name))
                    }), jsxRuntimeExports.jsx("div", {
                        className: "mt-auto px-4 py-3 bg-primary text-on-primary rounded-b-2xl",
                        children: jsxRuntimeExports.jsxs("div", {
                            className: "flex justify-between items-center",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "text-[9px] font-bold uppercase tracking-wider opacity-80",
                                children: "Portfolio Value"
                            }), jsxRuntimeExports.jsx("span", {
                                className: "text-base font-numeric-data font-bold",
                                children: fmtCurr(ut, !0)
                            })]
                        })
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "bg-surface-container-lowest border border-solid border-outline-variant rounded-2xl shadow-sm flex flex-col hover:border-primary/30 transition-colors",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "px-4 py-3 bg-surface-container-low/30 border-b border-solid border-outline-variant flex justify-between items-center rounded-t-2xl",
                        "data-tooltip": "Breakdown of mutual fund portfolio holdings across different family members/owners",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "font-bold text-[10px] uppercase tracking-[0.2em] text-on-surface-variant",
                            children: "Owner Allocation"
                        }), jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-primary text-base",
                            children: "groups"
                        })]
                    }), jsxRuntimeExports.jsx("div", {
                        className: `p-2 space-y-1 ${Lt.length>3?"max-h-[240px] overflow-y-auto custom-scrollbar pr-1":""}`,
                        children: Lt.map((wt, zt) => jsxRuntimeExports.jsxs("div", {
                            className: "intel-strip px-3 py-2 rounded-xl flex items-center gap-3 cursor-pointer hover:bg-surface-container-low",
                            children: [jsxRuntimeExports.jsx("div", {
                                className: `w-7 h-7 rounded-full flex items-center justify-center text-[9px] font-bold ${Sr[zt%Sr.length]}`,
                                children: Wt(wt.name)
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex-1",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex justify-between items-center",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-[13px] font-bold",
                                        children: wt.name.split(" ")[0]
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "text-xs font-numeric-data",
                                        children: fmtCurr(wt.market, !0)
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex justify-between items-center text-[9px] text-on-surface-variant",
                                    children: [jsxRuntimeExports.jsxs("span", {
                                        children: [wt.cagr.toFixed(1), "% CAGR"]
                                    }), jsxRuntimeExports.jsxs("span", {
                                        className: "font-bold text-primary",
                                        children: ["+", wt.gain.toFixed(1), "%"]
                                    })]
                                })]
                            })]
                        }, wt.ownerId))
                    }), jsxRuntimeExports.jsx("div", {
                        className: "mt-auto px-4 py-3 bg-primary text-on-primary rounded-b-2xl",
                        children: jsxRuntimeExports.jsxs("div", {
                            className: "flex justify-between items-center",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "text-[9px] font-bold uppercase tracking-wider opacity-80",
                                children: "Aggregate Value"
                            }), jsxRuntimeExports.jsx("span", {
                                className: "text-base font-numeric-data font-bold",
                                children: fmtCurr(ut, !0)
                            })]
                        })
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "bg-surface-container-lowest border border-solid border-outline-variant rounded-2xl shadow-sm flex flex-col hover:border-primary/30 transition-colors",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "px-4 py-3 bg-surface-container-low/30 border-b border-solid border-outline-variant flex justify-between items-center rounded-t-2xl",
                        "data-tooltip": "Investment breakdown categorized by medium term (1-3 years) and long term (>3 years) duration",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "font-bold text-[10px] uppercase tracking-[0.2em] text-on-surface-variant",
                            children: "Horizon Intelligence"
                        }), jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-primary text-base",
                            children: "calendar_month"
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "p-3.5 space-y-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex justify-between mb-1.5",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "text-[11px] font-bold uppercase text-on-surface-variant",
                                    children: "Long Term (>3Y)"
                                }), jsxRuntimeExports.jsxs("span", {
                                    className: "text-[11px] font-bold text-primary",
                                    children: ["+", er.toFixed(1), "%"]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex justify-between items-end",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "text-xs font-numeric-data font-bold",
                                    children: fmtCurr(Qt, !0)
                                }), jsxRuntimeExports.jsxs("span", {
                                    className: "text-[9px] text-on-surface-variant",
                                    children: ["Invested: ", fmtCurr(Ut, !0)]
                                })]
                            }), jsxRuntimeExports.jsx("div", {
                                className: "progress-micro mt-2",
                                children: jsxRuntimeExports.jsx("div", {
                                    className: "progress-micro-fill",
                                    style: {
                                        width: `${Math.min(100,Math.max(0,er))}%`
                                    }
                                })
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex justify-between mb-1.5",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "text-[11px] font-bold uppercase text-on-surface-variant",
                                    children: "Med Term (1-3Y)"
                                }), jsxRuntimeExports.jsxs("span", {
                                    className: "text-[11px] font-bold text-primary",
                                    children: ["+", ar.toFixed(1), "%"]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex justify-between items-end",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "text-xs font-numeric-data font-bold",
                                    children: fmtCurr(Ht, !0)
                                }), jsxRuntimeExports.jsxs("span", {
                                    className: "text-[9px] text-on-surface-variant",
                                    children: ["Invested: ", fmtCurr(Gt, !0)]
                                })]
                            }), jsxRuntimeExports.jsx("div", {
                                className: "progress-micro mt-2",
                                children: jsxRuntimeExports.jsx("div", {
                                    className: "progress-micro-fill",
                                    style: {
                                        width: `${Math.min(100,Math.max(0,ar))}%`
                                    }
                                })
                            })]
                        })]
                    }), jsxRuntimeExports.jsx("div", {
                        className: "mt-auto px-4 py-3 bg-primary text-on-primary rounded-b-2xl",
                        children: jsxRuntimeExports.jsxs("div", {
                            className: "flex justify-between items-center",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "text-[9px] font-bold uppercase tracking-wider opacity-80",
                                children: "Total Capital"
                            }), jsxRuntimeExports.jsx("span", {
                                className: "text-base font-numeric-data font-bold",
                                children: fmtCurr(bt, !0)
                            })]
                        })
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "grid grid-cols-1 lg:golden-ratio-cols gap-4",
            children: [jsxRuntimeExports.jsx("div", {
                className: "space-y-4",
                children: jsxRuntimeExports.jsxs("section", {
                    children: [jsxRuntimeExports.jsx("h3", {
                        className: "font-headline-md text-headline-md text-primary mb-3 m-0 cursor-help inline-block",
                        "data-tooltip": "Detailed performance track record, NAV, unit balance, and CAGR for each individual scheme",
                        children: "Scheme Performance Intelligence"
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4",
                        children: [i.map((wt, zt) => {
                            const vt = tt[wt.id] !== !1,
                                It = ["bg-primary-fixed text-primary", "bg-primary-fixed text-primary", "bg-primary-fixed text-primary"];
                            return jsxRuntimeExports.jsxs("div", {
                                className: `bg-surface-container-lowest border border-solid border-outline-variant rounded-xl overflow-hidden transition-all duration-300 shadow-sm hover:shadow-md ${vt?"expanded":""}`,
                                id: `card-fund-${wt.id}`,
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "cursor-pointer flex items-center justify-between group px-5 py-3",
                                    onClick: () => pr(wt.id),
                                    children: [jsxRuntimeExports.jsxs("div", {
                                        className: "flex items-center gap-4",
                                        children: [jsxRuntimeExports.jsx("div", {
                                            className: `rounded-full flex items-center justify-center w-9 h-9 group-hover:scale-110 transition-transform ${It[zt%It.length]}`,
                                            children: jsxRuntimeExports.jsx("span", {
                                                className: "material-symbols-outlined",
                                                children: zt % 2 === 0 ? "trending_up" : "bar_chart_4_bars"
                                            })
                                        }), jsxRuntimeExports.jsxs("div", {
                                            children: [jsxRuntimeExports.jsxs("span", {
                                                className: "text-[9px] font-bold text-primary tracking-widest uppercase",
                                                children: [wt.fundType, " • ", wt.fundSubType, " • Folio: ", wt.folioNo || "—"]
                                            }), jsxRuntimeExports.jsx("h3", {
                                                className: "font-headline-md text-primary text-[14px] m-0 leading-tight mt-0.5",
                                                children: cleanSchemeName(wt.schemeName)
                                            })]
                                        })]
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined chevron-icon text-primary",
                                        children: "expand_more"
                                    })]
                                }), jsxRuntimeExports.jsx("div", {
                                    className: "collapsible-content",
                                    children: jsxRuntimeExports.jsxs("div", {
                                        className: "px-5 pb-5 border-t border-solid border-outline-variant/30 space-y-3.5 pt-3",
                                        children: [jsxRuntimeExports.jsxs("div", {
                                            className: "grid grid-cols-3 gap-4",
                                            children: [jsxRuntimeExports.jsxs("div", {
                                                children: [jsxRuntimeExports.jsx("p", {
                                                    className: "text-[10px] text-on-surface-variant uppercase mb-1 m-0",
                                                    children: "Invested"
                                                }), jsxRuntimeExports.jsx("p", {
                                                    className: "text-on-surface font-semibold text-[13px] font-numeric-data m-0",
                                                    children: fmtCurr(wt.costValue, !0)
                                                })]
                                            }), jsxRuntimeExports.jsxs("div", {
                                                children: [jsxRuntimeExports.jsx("p", {
                                                    className: "text-[10px] text-on-surface-variant uppercase mb-1 m-0",
                                                    children: "Value"
                                                }), jsxRuntimeExports.jsx("p", {
                                                    className: "text-primary font-bold text-[13px] font-numeric-data m-0",
                                                    children: fmtCurr(wt.marketValue, !0)
                                                })]
                                            }), jsxRuntimeExports.jsxs("div", {
                                                children: [jsxRuntimeExports.jsx("p", {
                                                    className: "text-[10px] text-on-surface-variant uppercase mb-1 m-0",
                                                    children: "CAGR"
                                                }), jsxRuntimeExports.jsxs("p", {
                                                    className: "text-surface-tint font-bold text-[13px] font-numeric-data m-0",
                                                    children: [mt(wt).toFixed(1), "%"]
                                                })]
                                            })]
                                        }), jsxRuntimeExports.jsxs("div", {
                                            className: "grid grid-cols-3 gap-4 border-t border-solid border-outline-variant/10 pt-2.5",
                                            children: [jsxRuntimeExports.jsxs("div", {
                                                children: [jsxRuntimeExports.jsx("p", {
                                                    className: "text-[10px] text-on-surface-variant uppercase mb-1 m-0",
                                                    children: "Units Held"
                                                }), jsxRuntimeExports.jsx("p", {
                                                    className: "text-on-surface font-semibold text-[13px] font-numeric-data m-0",
                                                    children: Number(wt.unitBalance || 0).toFixed(3)
                                                })]
                                            }), jsxRuntimeExports.jsxs("div", {
                                                children: [jsxRuntimeExports.jsx("p", {
                                                    className: "text-[10px] text-on-surface-variant uppercase mb-1 m-0",
                                                    children: "Avg. Buy Price"
                                                }), jsxRuntimeExports.jsx("p", {
                                                    className: "text-on-surface font-semibold text-[13px] font-numeric-data m-0",
                                                    children: Number(wt.unitBalance) > 0 ? fmtCurr(Number(wt.costValue) / Number(wt.unitBalance), !0) : "—"
                                                })]
                                            }), jsxRuntimeExports.jsxs("div", {
                                                children: [jsxRuntimeExports.jsx("p", {
                                                    className: "text-[10px] text-on-surface-variant uppercase mb-1 m-0",
                                                    children: "Current NAV"
                                                }), jsxRuntimeExports.jsx("p", {
                                                    className: "text-on-surface font-semibold text-[13px] font-numeric-data m-0",
                                                    children: fmtCurr(wt.nav, !0)
                                                })]
                                            })]
                                        }), jsxRuntimeExports.jsxs("div", {
                                            className: "flex gap-2 pt-1.5",
                                            children: [jsxRuntimeExports.jsxs("button", {
                                                type: "button",
                                                className: "flex-1 py-1.5 rounded-lg border border-solid border-outline-variant text-on-surface-variant bg-transparent text-[12px] font-label-md hover:bg-surface-container-low active:scale-95 transition-all flex items-center justify-center gap-1 hover:border-primary/50 cursor-pointer",
                                                onClick: Jt => {
                                                    Jt.stopPropagation(), cr(wt)
                                                },
                                                children: [jsxRuntimeExports.jsx("span", {
                                                    className: "material-symbols-outlined text-[16px]",
                                                    children: "edit"
                                                }), " Edit"]
                                            }), jsxRuntimeExports.jsxs("button", {
                                                type: "button",
                                                className: "flex-1 py-1.5 rounded-lg bg-primary text-on-primary text-[12px] font-label-md hover:bg-primary-container active:scale-95 transition-all flex items-center justify-center gap-1 hover:opacity-90 border-none cursor-pointer",
                                                onClick: Jt => {
                                                    Jt.stopPropagation(), yr(cleanSchemeName(wt.schemeName))
                                                },
                                                children: [jsxRuntimeExports.jsx("span", {
                                                    className: "material-symbols-outlined text-[16px]",
                                                    children: "analytics"
                                                }), " Analysis"]
                                            })]
                                        })]
                                    })
                                })]
                            }, wt.id)
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "bg-surface-container-lowest border border-solid border-outline-variant rounded-xl p-4 shadow-sm hover:shadow-md transition-all group cursor-default",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex items-center justify-between mb-4",
                                children: [jsxRuntimeExports.jsx("h4", {
                                    className: "font-bold text-primary text-[11px] uppercase tracking-wider group-hover:text-primary-container transition-colors m-0 cursor-help",
                                    "data-tooltip": "Chronological schedule of upcoming Systematic Investment Plan (SIP) installments for the current month",
                                    children: "SIP Pipeline"
                                }), jsxRuntimeExports.jsx("span", {
                                    className: "text-[9px] text-on-surface-variant font-medium",
                                    children: "MAY 2024"
                                })]
                            }), jsxRuntimeExports.jsx("div", {
                                className: "space-y-4 relative before:content-[''] before:absolute before:left-[5px] before:top-1 before:bottom-1 before:w-[1px] before:bg-outline-variant",
                                children: ur.map((wt, zt) => jsxRuntimeExports.jsxs("div", {
                                    className: "relative pl-4 hover:bg-surface-container-low rounded p-1 -ml-1 transition-colors cursor-pointer active:scale-[0.98]",
                                    children: [jsxRuntimeExports.jsx("div", {
                                        className: "absolute left-0 top-2.5 w-2.5 h-2.5 rounded-full border border-solid border-outline bg-surface-container-lowest"
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex justify-between items-center",
                                        children: [jsxRuntimeExports.jsxs("div", {
                                            children: [jsxRuntimeExports.jsxs("p", {
                                                className: "text-[9px] text-on-surface-variant leading-none mb-0.5 m-0",
                                                children: ["May ", Zt(zt).toString().padStart(2, "0")]
                                            }), jsxRuntimeExports.jsx("p", {
                                                className: "font-bold text-[11px] leading-tight m-0",
                                                children: cleanSchemeName(wt.schemeName)
                                            })]
                                        }), jsxRuntimeExports.jsx("p", {
                                            className: "text-[11px] font-bold font-numeric-data m-0",
                                            children: fmtCurr(wt.costValue, !0)
                                        })]
                                    })]
                                }, wt.id))
                            })]
                        })]
                    })]
                })
            }), jsxRuntimeExports.jsx("aside", {
                className: "space-y-4",
                children: jsxRuntimeExports.jsxs("section", {
                    className: "bg-surface-container-lowest border border-solid border-outline-variant rounded-xl p-4 shadow-sm",
                    children: [jsxRuntimeExports.jsx("h3", {
                        className: "font-bold text-primary text-sm uppercase tracking-wider mb-3 mt-0 cursor-help inline-block",
                        "data-tooltip": "Percentage concentration and relative weight of your portfolio invested in each Asset Management Company",
                        children: "AMC Exposure Intelligence"
                    }), jsxRuntimeExports.jsx("div", {
                        className: `space-y-4 ${gt.length>3?"max-h-[220px] overflow-y-auto pr-1 custom-scrollbar":""}`,
                        children: gt.map(wt => {
                            const zt = ut > 0 ? wt.market / ut * 100 : 0;
                            return jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex justify-between items-end mb-2",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "text-sm font-bold text-on-surface",
                                        children: wt.name
                                    }), jsxRuntimeExports.jsxs("span", {
                                        className: "text-xs text-on-surface-variant font-numeric-data font-bold",
                                        children: [zt.toFixed(0), "%"]
                                    })]
                                }), jsxRuntimeExports.jsx("div", {
                                    className: "w-full bg-surface-container rounded-full h-1.5 overflow-hidden hover:bg-surface-container-high",
                                    children: jsxRuntimeExports.jsx("div", {
                                        className: "bg-primary h-full rounded-full",
                                        style: {
                                            width: `${zt}%`
                                        }
                                    })
                                })]
                            }, wt.name)
                        })
                    })]
                })
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: `fixed inset-0 z-[100] ${o?"visible":"invisible"}`,
            children: [jsxRuntimeExports.jsx("div", {
                className: `absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-300 ${o?"opacity-100":"opacity-0"}`,
                onClick: () => c(!1)
            }), jsxRuntimeExports.jsxs("div", {
                className: `absolute right-0 top-0 h-full w-full max-w-[480px] bg-surface-container-lowest shadow-2xl border-l border-solid border-outline-variant transform transition-transform duration-300 ease-in-out flex flex-col ${o?"translate-x-0":"translate-x-full"}`,
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "p-6 border-b border-solid border-outline-variant flex justify-between items-center bg-surface-bright shrink-0",
                    children: [jsxRuntimeExports.jsx("h2", {
                        className: "font-headline-md text-primary m-0",
                        id: "drawer-title",
                        children: d ? "Edit Mutual Fund" : "Add Mutual Fund"
                    }), jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "p-2 hover:bg-surface-container rounded-full transition-colors border-none bg-transparent cursor-pointer flex items-center",
                        onClick: () => c(!1),
                        children: jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined",
                            children: "close"
                        })
                    })]
                }), jsxRuntimeExports.jsxs("form", {
                    id: "fund-form",
                    onSubmit: ir,
                    className: "flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar",
                    children: [_.length > 0 && jsxRuntimeExports.jsx("div", {
                        className: "p-4 bg-error-container border border-solid border-error/20 rounded-lg",
                        children: _.map((wt, zt) => jsxRuntimeExports.jsxs("div", {
                            className: "text-[13px] text-error",
                            children: ["• ", wt]
                        }, zt))
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5 flex flex-col",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "text-xs font-bold text-on-surface-variant uppercase",
                            children: "Owner / Holder *"
                        }), jsxRuntimeExports.jsxs("select", {
                            value: _e.owner_id,
                            onChange: wt => et({
                                ..._e,
                                owner_id: wt.target.value
                            }),
                            className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                            required: !0,
                            children: [jsxRuntimeExports.jsx("option", {
                                value: "",
                                children: "Select Owner"
                            }), Dt.map(wt => jsxRuntimeExports.jsx("option", {
                                value: wt.id,
                                children: wt.name
                            }, wt.id))]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5 flex flex-col relative",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "text-xs font-bold text-on-surface-variant uppercase",
                            children: "Search Yahoo Finance Scheme"
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "relative",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-base",
                                children: "search"
                            }), jsxRuntimeExports.jsx("input", {
                                type: "text",
                                value: lt,
                                onChange: wt => ct(wt.target.value),
                                placeholder: "Type to search e.g. SBI Bluechip, Axis Small Cap",
                                className: "w-full p-3 pl-10 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                            }), Nt && jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-primary text-base",
                                children: "sync"
                            })]
                        }), pt.length > 0 && jsxRuntimeExports.jsx("div", {
                            className: "absolute top-[100%] left-0 w-full bg-surface-container-lowest border border-solid border-outline-variant rounded-lg mt-1 shadow-lg max-h-60 overflow-y-auto z-20 custom-scrollbar",
                            children: pt.map(wt => jsxRuntimeExports.jsxs("div", {
                                className: "p-3 hover:bg-surface-container-low cursor-pointer transition-colors border-b border-solid border-outline-variant/30 last:border-0",
                                onClick: async () => {
                                    ct(""), xt([]);
                                    const zt = cleanSchemeName(wt.name),
                                        vt = zt.split(" ")[0],
                                        Jt = {
                                            sbi: "SBI Mutual Fund",
                                            hdfc: "HDFC Mutual Fund",
                                            icici: "ICICI Prudential Mutual Fund",
                                            parag: "Parag Parikh Mutual Fund",
                                            axis: "Axis Mutual Fund",
                                            nippon: "Nippon India Mutual Fund",
                                            mirae: "Mirae Asset Mutual Fund",
                                            dsp: "DSP Mutual Fund",
                                            kotak: "Kotak Mutual Fund",
                                            tata: "Tata Mutual Fund",
                                            uti: "UTI Mutual Fund"
                                        } [vt.toLowerCase()] || `${vt} Mutual Fund`,
                                        {
                                            fundType: sr,
                                            fundSubType: Vt
                                        } = categorizeScheme(zt);
                                    s(`Fetching real-time NAV for ${wt.symbol}...`, "info");
                                    const $t = await fetchStockPrice(wt.symbol);
                                    let br = "";
                                    $t.success && $t.data.price ? (br = $t.data.price, s(`Real-time NAV fetched: ₹${br}`, "success")) : s("Could not fetch real-time NAV, please enter manually", "warning"), et(Cr => ({
                                        ...Cr,
                                        schemeName: zt,
                                        yahooSymbol: wt.symbol,
                                        fundHouse: Jt,
                                        fundType: sr,
                                        fundSubType: Vt,
                                        nav: br || Cr.nav
                                    }))
                                },
                                children: [jsxRuntimeExports.jsx("div", {
                                    className: "font-bold text-sm text-primary",
                                    children: wt.name
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "text-xs text-on-surface-variant flex gap-2 mt-0.5",
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: "font-mono bg-surface-container-low px-1.5 py-0.2 rounded font-semibold",
                                        children: wt.symbol
                                    }), jsxRuntimeExports.jsxs("span", {
                                        children: ["• ", wt.exchange]
                                    }), jsxRuntimeExports.jsxs("span", {
                                        children: ["• ", wt.typeDisp]
                                    })]
                                })]
                            }, wt.symbol))
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5 flex flex-col",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "text-xs font-bold text-on-surface-variant uppercase",
                            children: "Fund House *"
                        }), jsxRuntimeExports.jsx("input", {
                            type: "text",
                            value: _e.fundHouse || "",
                            onChange: wt => et({
                                ..._e,
                                fundHouse: wt.target.value
                            }),
                            placeholder: "e.g. SBI Mutual Fund",
                            className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                            required: !0
                        }), jsxRuntimeExports.jsxs("select", {
                            value: _e.fundHouse || "",
                            onChange: wt => et({
                                ..._e,
                                fundHouse: wt.target.value
                            }),
                            className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-xs",
                            children: [jsxRuntimeExports.jsx("option", {
                                value: "",
                                children: "Confirm / Match Fund House"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "HDFC Mutual Fund",
                                children: "HDFC Mutual Fund"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "ICICI Prudential Mutual Fund",
                                children: "ICICI Prudential Mutual Fund"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Parag Parikh Mutual Fund",
                                children: "Parag Parikh Mutual Fund"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "SBI Mutual Fund",
                                children: "SBI Mutual Fund"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Axis Mutual Fund",
                                children: "Axis Mutual Fund"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Nippon India Mutual Fund",
                                children: "Nippon India Mutual Fund"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Mirae Asset Mutual Fund",
                                children: "Mirae Asset Mutual Fund"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "DSP Mutual Fund",
                                children: "DSP Mutual Fund"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Kotak Mutual Fund",
                                children: "Kotak Mutual Fund"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Tata Mutual Fund",
                                children: "Tata Mutual Fund"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "UTI Mutual Fund",
                                children: "UTI Mutual Fund"
                            }), _e.fundHouse && !["HDFC Mutual Fund", "ICICI Prudential Mutual Fund", "Parag Parikh Mutual Fund", "SBI Mutual Fund", "Axis Mutual Fund", "Nippon India Mutual Fund", "Mirae Asset Mutual Fund", "DSP Mutual Fund", "Kotak Mutual Fund", "Tata Mutual Fund", "UTI Mutual Fund"].includes(_e.fundHouse) && jsxRuntimeExports.jsx("option", {
                                value: _e.fundHouse,
                                children: _e.fundHouse
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5 flex flex-col",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "text-xs font-bold text-on-surface-variant uppercase",
                            children: "Scheme Name *"
                        }), jsxRuntimeExports.jsx("input", {
                            type: "text",
                            value: _e.schemeName || "",
                            onChange: wt => et({
                                ..._e,
                                schemeName: wt.target.value
                            }),
                            placeholder: "e.g. Parag Parikh Flexi Cap",
                            className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                            required: !0
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5 flex flex-col",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "text-xs font-bold text-on-surface-variant uppercase",
                            children: "Yahoo Finance Symbol"
                        }), jsxRuntimeExports.jsx("input", {
                            type: "text",
                            value: _e.yahooSymbol || "",
                            onChange: wt => et({
                                ..._e,
                                yahooSymbol: wt.target.value.toUpperCase()
                            }),
                            placeholder: "e.g. 0P0000XVKY.BO",
                            className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all font-mono"
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5 flex flex-col",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "text-xs font-bold text-on-surface-variant uppercase",
                                children: "Folio Number *"
                            }), jsxRuntimeExports.jsx("input", {
                                type: "text",
                                value: _e.folioNo,
                                onChange: wt => et({
                                    ..._e,
                                    folioNo: wt.target.value
                                }),
                                placeholder: "910XXXX/XX",
                                className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                required: !0
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5 flex flex-col",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "text-xs font-bold text-on-surface-variant uppercase",
                                children: "Asset Type *"
                            }), jsxRuntimeExports.jsx("select", {
                                value: _e.fundType || "Equity",
                                onChange: wt => {
                                    var zt;
                                    return et({
                                        ..._e,
                                        fundType: wt.target.value,
                                        fundSubType: ((zt = fundSubTypes[wt.target.value]) == null ? void 0 : zt[0]) || "Other"
                                    })
                                },
                                className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                required: !0,
                                children: fundTypes.map(wt => jsxRuntimeExports.jsx("option", {
                                    value: wt,
                                    children: wt
                                }, wt))
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5 flex flex-col",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "text-xs font-bold text-on-surface-variant uppercase",
                                children: "Sub-Category *"
                            }), jsxRuntimeExports.jsx("select", {
                                value: _e.fundSubType || "Large Cap",
                                onChange: wt => et({
                                    ..._e,
                                    fundSubType: wt.target.value,
                                    category: wt.target.value
                                }),
                                className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                required: !0,
                                children: (fundSubTypes[_e.fundType || "Equity"] || ["Other"]).map(wt => jsxRuntimeExports.jsx("option", {
                                    value: wt,
                                    children: wt
                                }, wt))
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5 flex flex-col",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "text-xs font-bold text-on-surface-variant uppercase",
                                children: "ISIN Code"
                            }), jsxRuntimeExports.jsx("input", {
                                type: "text",
                                value: _e.isin || "",
                                onChange: wt => et({
                                    ..._e,
                                    isin: wt.target.value.toUpperCase()
                                }),
                                placeholder: "INF200K01LN0",
                                className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all font-mono"
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-3",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "text-xs font-bold text-on-surface-variant uppercase",
                            children: "Investment Type"
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "flex bg-surface-container-low p-1 rounded-lg w-fit",
                            children: [jsxRuntimeExports.jsx("button", {
                                type: "button",
                                className: `px-4 py-1.5 rounded-md text-sm font-medium shadow-sm transition-all border-none cursor-pointer ${(_e.investmentType||"SIP")==="SIP"?"bg-primary text-on-primary":"bg-transparent text-on-surface-variant"}`,
                                onClick: () => et({
                                    ..._e,
                                    investmentType: "SIP"
                                }),
                                children: "SIP"
                            }), jsxRuntimeExports.jsx("button", {
                                type: "button",
                                className: `px-4 py-1.5 rounded-md text-sm font-medium transition-all border-none cursor-pointer ${(_e.investmentType||"SIP")==="Lumpsum"?"bg-primary text-on-primary":"bg-transparent text-on-surface-variant"}`,
                                onClick: () => et({
                                    ..._e,
                                    investmentType: "Lumpsum"
                                }),
                                children: "Lumpsum"
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5 flex flex-col",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "text-xs font-bold text-on-surface-variant uppercase",
                            children: "Invested Amount (₹) *"
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "relative group",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant font-medium",
                                children: "₹"
                            }), jsxRuntimeExports.jsx(IndianNumberInput, {
                                value: _e.costValue,
                                onChange: wt => et({
                                    ..._e,
                                    costValue: wt
                                }),
                                placeholder: "0.00",
                                className: "w-full p-3 pl-8 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                required: !0
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5 flex flex-col",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "text-xs font-bold text-on-surface-variant uppercase",
                                children: "Units Held *"
                            }), jsxRuntimeExports.jsx("input", {
                                type: "number",
                                value: _e.unitBalance,
                                onChange: wt => et({
                                    ..._e,
                                    unitBalance: wt.target.value
                                }),
                                placeholder: "0.000",
                                step: "0.001",
                                className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                required: !0
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5 flex flex-col",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "text-xs font-bold text-on-surface-variant uppercase",
                                children: "Current NAV (₹) *"
                            }), jsxRuntimeExports.jsx("input", {
                                type: "number",
                                value: _e.nav,
                                onChange: wt => et({
                                    ..._e,
                                    nav: wt.target.value
                                }),
                                placeholder: "0.00",
                                step: "0.01",
                                className: "w-full p-3 rounded-lg border border-solid border-outline-variant bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                                required: !0
                            })]
                        })]
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "p-6 border-t border-solid border-outline-variant bg-surface-bright flex gap-4 shrink-0",
                    children: [d && jsxRuntimeExports.jsxs("button", {
                        type: "button",
                        className: "px-6 py-3 bg-error text-on-error rounded-lg font-bold hover:bg-error/90 transition-all active:scale-95 border-none cursor-pointer flex items-center gap-2 mr-auto",
                        onClick: () => b(d.id),
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-[20px]",
                            children: "delete"
                        }), "Delete Fund"]
                    }), jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "flex-1 bg-surface-container-high text-on-surface py-3 rounded-lg font-bold hover:bg-surface-variant active:scale-95 transition-all border-none cursor-pointer",
                        onClick: () => c(!1),
                        children: "Cancel"
                    }), jsxRuntimeExports.jsx("button", {
                        type: "submit",
                        form: "fund-form",
                        className: "flex-1 bg-primary text-on-primary py-3 rounded-lg font-bold hover:bg-primary-container active:scale-95 transition-all border-none cursor-pointer",
                        id: "save-fund",
                        children: "Save Changes"
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsx("div", {
            className: `fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 transition-opacity duration-300 ${it?"opacity-100 pointer-events-auto":"opacity-0 pointer-events-none"}`,
            id: "analysis-modal",
            children: jsxRuntimeExports.jsxs("div", {
                className: `bg-surface-container-lowest w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden transform transition-transform duration-300 ${it?"scale-100":"scale-95"}`,
                id: "analysis-content",
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "p-6 border-b border-solid border-outline-variant flex justify-between items-center bg-surface-bright",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "flex items-center gap-3",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-primary",
                            children: "analytics"
                        }), jsxRuntimeExports.jsx("h3", {
                            className: "font-headline-md text-primary m-0",
                            id: "analysis-title",
                            children: "Scheme Analysis"
                        })]
                    }), jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "p-2 hover:bg-surface-container rounded-full border-none bg-transparent cursor-pointer flex items-center",
                        onClick: vr,
                        children: jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined",
                            children: "close"
                        })
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "p-8 text-center space-y-4",
                    children: [jsxRuntimeExports.jsx("div", {
                        className: "w-16 h-16 bg-primary-fixed rounded-full flex items-center justify-center mx-auto text-primary animate-pulse",
                        children: jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-3xl",
                            children: "insights"
                        })
                    }), jsxRuntimeExports.jsx("h4", {
                        className: "text-lg font-bold m-0 mt-2",
                        children: "Generating Intelligence Report..."
                    }), jsxRuntimeExports.jsxs("p", {
                        className: "text-on-surface-variant max-w-sm mx-auto m-0 leading-relaxed",
                        children: ["Compiling cross-portfolio benchmarks, standard deviation analysis, and tax-loss harvesting opportunities for ", jsxRuntimeExports.jsx("span", {
                            className: "font-bold text-primary",
                            id: "target-scheme",
                            children: st
                        }), "."]
                    }), jsxRuntimeExports.jsx("div", {
                        className: "w-full bg-surface-container rounded-full h-1.5 mt-8 overflow-hidden",
                        children: jsxRuntimeExports.jsx("div", {
                            className: "bg-primary h-full w-1/3 animate-[loading_1.5s_infinite_linear]"
                        })
                    })]
                }), jsxRuntimeExports.jsx("div", {
                    className: "p-6 bg-surface-bright border-t border-solid border-outline-variant flex justify-end",
                    children: jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "px-6 py-2 bg-primary text-on-primary rounded-lg font-bold hover:opacity-90 border-none cursor-pointer",
                        onClick: vr,
                        children: "Dismiss"
                    })
                })]
            })
        }), g && jsxRuntimeExports.jsx(ConfirmDialog, {
            msg: "Delete this Mutual Fund record?",
            onConfirm: () => rr(g),
            onCancel: () => b(null)
        }), _t && jsxRuntimeExports.jsx(CASImportModal, {
            owners: e,
            existingData: i,
            onImport: Mt,
            onClose: () => Ot(!1)
        })]
    });
};

const buildRetirementProjection = (retirals, targetGoal) => {
  const milestones = [0, 5, 10, 15, 20];
  const principalLine = [];
  const totalLine = [];
  const list = Array.isArray(retirals) ? retirals : [];

  milestones.forEach(years => {
    const months = years * 12;
    let totalMilestone = 0;
    let principalMilestone = 0;

    list.forEach(item => {
      const corpus = Number(item.corpus_amount) || Number(item.currentAmount) || 0;
      const monthlyContribution = Number(item.monthly_contribution) || Number(item.monthlyContribution) || 0;
      const rate = (Number(item.interest_rate) || Number(item.roi) || 0) / 100;
      const monthlyRate = rate / 12;

      let fvContributions = 0;
      if (months > 0) {
        if (monthlyRate > 0) {
          fvContributions = monthlyContribution * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate);
        } else {
          fvContributions = monthlyContribution * months;
        }
      }

      const fvCorpus = corpus * Math.pow(1 + rate, years);
      totalMilestone += (fvCorpus + fvContributions);
      principalMilestone += (corpus + (monthlyContribution * months));
    });

    principalLine.push(Math.round(principalMilestone));
    totalLine.push(Math.round(totalMilestone));
  });

  const growthLine = totalLine.map((t, idx) => Math.max(0, t - principalLine[idx]));

  return {
    labels: milestones.map(y => y === 0 ? 'Today' : 'Year ' + y),
    principalLine,
    growthLine,
    totalLine,
    targetGoal
  };
};

const RetirementProjectionChart = ({ retirals, targetGoal }) => {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const { labels, principalLine, growthLine } = buildRetirementProjection(
      retirals, targetGoal
    );

    const isDark = document.documentElement.classList.contains('dark');
    const muted = '#898781';
    const grid = isDark ? '#2c2c2a' : '#e1e0d9';

    if (!canvasRef.current) return;
    try {
      const existing = Chart.getChart(canvasRef.current);
      if (existing) existing.destroy();
    } catch {}
    if (chartRef.current) {
      try { chartRef.current.destroy(); } catch {}
      chartRef.current = null;
    }

    try {
      chartRef.current = new Chart(canvasRef.current, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Principal + contributions',
            data: principalLine,
            borderColor: '#898781',
            backgroundColor: 'rgba(137,135,129,0.12)',
            borderWidth: 2,
            pointRadius: 3,
            pointBackgroundColor: '#898781',
            fill: true,
            tension: 0.3,
            stack: 'stack1'
          },
          {
            label: 'Compounded growth',
            data: growthLine,
            borderColor: '#2a78d6',
            backgroundColor: 'rgba(42,120,214,0.15)',
            borderWidth: 2,
            pointRadius: 3,
            pointBackgroundColor: '#2a78d6',
            fill: true,
            tension: 0.3,
            stack: 'stack1'
          },
          {
            label: 'Target',
            data: labels.map(() => targetGoal),
            borderColor: '#eda100',
            borderWidth: 2,
            borderDash: [6, 4],
            pointRadius: 0,
            fill: false,
            tension: 0
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: {
            stacked: true,
            grid: { display: false },
            ticks: { color: muted, font: { size: 11 } }
          },
          y: {
            stacked: true,
            grid: { color: grid },
            border: { display: false },
            ticks: {
              color: muted,
              font: { size: 11 },
              callback: (v) => formatCurrencyLocalized(v, true)
            }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                if (ctx.dataset.label === 'Target') {
                  return 'Target: ' + formatCurrencyLocalized(ctx.parsed.y, true);
                }
                return ctx.dataset.label + ': ' + formatCurrencyLocalized(ctx.parsed.y);
              },
              footer: (items) => {
                const total = items
                  .filter(i => i.dataset.label !== 'Target')
                  .reduce((s, i) => s + i.parsed.y, 0);
                return 'Total corpus: ' + formatCurrencyLocalized(total, true);
              }
            }
          }
        }
      }
    });
    } catch (err) {
      console.warn('RetirementProjectionChart init skipped:', err);
    }

    return () => {
      if (canvasRef.current) {
        try {
          const active = Chart.getChart(canvasRef.current);
          if (active) active.destroy();
        } catch {}
      }
      if (chartRef.current) {
        try { chartRef.current.destroy(); } catch {}
        chartRef.current = null;
      }
    };
  }, [retirals, targetGoal]);

  return jsxRuntimeExports.jsx("div", {
    style: { position: 'relative', width: '100%', height: '300px' },
    children: jsxRuntimeExports.jsx("canvas", {
      id: "retirement-projection-chart-canvas",
      ref: canvasRef,
      role: "img",
      "aria-label": "Stacked area chart projecting retirement corpus growth across 5, 10, 15, and 20 year milestones, separating principal and contributions from compounded growth, compared against a target goal"
    })
  });
};

export const RetiralsSection = ({
    owners: e,
    showToast: s,
    onNavigateToSection,
    onNavigateToTab
}) => {
    const isUS = getRegionVariant() === 'US';
    const currencySymbol = getCurrencySymbol();
    const [i, a] = useState(() => {
        return DB.get("retirals") || [];
    }), [o, c] = useState(!1), [d, h] = useState(null), [g, b] = useState(null), [_, rt] = useState([]), [pendingImport, setPendingImport] = useState(null), j = {
        owner_id: "",
        category: "EPF",
        trustEpfo: "",
        currentAmount: "",
        roi: ""
    }, [_e, et] = useState(j), tt = (lt, ct) => et(pt => ({
        ...pt,
        [lt]: ct
    })), ot = i.reduce((lt, ct) => lt + Number(ct.currentAmount || 0), 0), {
        goBack: backFn
    } = useContext(SectionNavigationContext) || {};

    const [targetGoal, setTargetGoal] = useState(() => {
        return Number(DB.getObj('retirement_target_goal', 50000000)) || 50000000;
    });
    const [isEditingTarget, setIsEditingTarget] = useState(false);
    const [tempTarget, setTempTarget] = useState('');

    useEffect(() => {
        if (o) {
            document.body.classList.add('modal-open');
        } else {
            document.body.classList.remove('modal-open');
        }
        return () => document.body.classList.remove('modal-open');
    }, [o]);

    const currentCorpus = i.reduce((sum, item) => sum + (Number(item.corpus_amount) || Number(item.currentAmount) || 0), 0);
    const monthlyContribution = i.reduce((sum, item) => sum + (Number(item.monthly_contribution) || Number(item.monthlyContribution) || 0), 0);

    let weightedRateSum = 0;
    let totalCorpusForRate = 0;
    i.forEach(item => {
        const corpus = Number(item.corpus_amount) || Number(item.currentAmount) || 0;
        const rate = Number(item.interest_rate) || Number(item.roi) || 0;
        weightedRateSum += corpus * rate;
        totalCorpusForRate += corpus;
    });
    let annualRate = totalCorpusForRate > 0 ? (weightedRateSum / totalCorpusForRate) / 100 : 0.078;
    if (annualRate <= 0) annualRate = 0.078;

    const { totalLine } = buildRetirementProjection(i, targetGoal);
    const projected20Yr = totalLine[4];

    const milestones = [0, 5, 10, 15, 20];
    let crossedIndex = -1;
    for (let j = 0; j < totalLine.length; j++) {
        if (totalLine[j] >= targetGoal) {
            crossedIndex = j;
            break;
        }
    }

    let insightText = '';
    if (crossedIndex === 0) {
        insightText = `At current contribution rate, your retirement goal of ${fmtCurr(targetGoal)} is already reached today!`;
    } else if (crossedIndex > 0) {
        const startYear = milestones[crossedIndex - 1];
        const endYear = milestones[crossedIndex];
        const displayStart = startYear === 0 ? "Today" : `Year ${startYear}`;
        insightText = `At current contribution rate, your retirement goal of ${fmtCurr(targetGoal)} is projected to be reached between ${displayStart} and Year ${endYear}.`;
    } else {
        insightText = `At current contribution rate, your retirement goal of ${fmtCurr(targetGoal)} will not be reached within 20 years. Consider increasing monthly contributions.`;
    }

    useEffect(() => {
        e.length === 1 && !d && !_e.owner_id && et(lt => ({
            ...lt,
            owner_id: e[0].id
        }))
    }, [e, d, _e.owner_id]);
     const it = async () => {
        rt([]);
        const requiredFields = ["owner_id", "category", "trustEpfo", "currentAmount"];
        if (_e.category !== "Gratuity" && _e.category !== "NPS") {
            requiredFields.push("roi");
        }
        const lt = validateForm(_e, requiredFields);
        if (!lt.valid) {
            rt(lt.errors), s("Please fill all required fields", "error");
            return
        }
        if (isDuplicate(i, ["trustEpfo", "owner_id"], [_e.trustEpfo, _e.owner_id], d == null ? void 0 : d.id)) {
            rt(["Retiral with same Trust/EPFO already exists for this owner"]), s("Duplicate retiral entry detected", "error");
            return
        }
        const numericFields = ["currentAmount"];
        if (_e.category !== "Gratuity") {
            if (_e.category !== "NPS" || (_e.roi !== undefined && _e.roi !== null && String(_e.roi).trim() !== "")) {
                numericFields.push("roi");
            }
        }
        const ct = validatePositiveNumbers(_e, numericFields);
        if (ct.length > 0) {
            rt(ct), s("Numeric values should be positive ", "error");
            return
        }
        const savedData = {
            ..._e,
            currentAmount: Number(_e.currentAmount || 0),
            roi: _e.category === "Gratuity" ? 0 : ((_e.category === "NPS" && (_e.roi === "" || _e.roi === undefined || _e.roi === null)) ? 0 : Number(_e.roi || 0))
        };
        const pt = d ? i.map(xt => xt.id === d.id ? {
            ...savedData,
            id: d.id
        } : xt) : [...i, {
            ...savedData,
            id: genId()
        }];
        DB.set("retirals", pt), a(pt), c(!1), h(null), rt([]), et(j), s("Retiral saved!", "success")
    };
    const nt = lt => {
        const ct = i.filter(pt => pt.id !== (lt && lt.id ? lt.id : lt));
        DB.set("retirals", ct), a(ct), b(null), s("Record deleted", "success")
    };
    const handleExport = () => {
        if (i.length === 0) {
            s("No retiral assets to export", "info");
            return;
        }
        const headers = [
            "Asset / Scheme Name",
            "Retirement Category",
            "Owner",
            `Accumulated Corpus (${currencySymbol})`,
            `Monthly Contribution (${currencySymbol})`,
            "Interest Rate / ROI (%)",
            `Target Goal (${currencySymbol})`
        ];

        let totalCorpus = 0;
        let totalContrib = 0;

        const rows = i.map(item => {
            const ownerObj = e.find(o => o.id === item.owner_id);
            const corpus = Number(item.corpus_amount) || Number(item.currentAmount) || 0;
            const contrib = Number(item.monthly_contribution) || Number(item.monthlyContribution) || 0;
            const rate = Number(item.interest_rate) || Number(item.roi) || 0;

            totalCorpus += corpus;
            totalContrib += contrib;

            return [
                item.trustEpfo || item.name || "EPF/PPF Account",
                item.category || "EPF",
                ownerObj ? ownerObj.name : "Primary Member",
                corpus,
                contrib,
                `${rate.toFixed(2)}%`,
                targetGoal || 10000000
            ];
        });

        const summaryRow = [
            "TOTAL / PORTFOLIO",
            `${i.length} Accounts`,
            "",
            totalCorpus,
            totalContrib,
            "",
            targetGoal
        ];

        exportStyledReport({
            filename: `MyCFO_Retirement_Assets_${today()}.xlsx`,
            sheetName: "Retirement Assets",
            title: "MyCFO — Retirals & Provident Fund Portfolio Report",
            subtitle: `Summary: ${i.length} Accounts | Accumulated Corpus: ${currencySymbol}${totalCorpus.toLocaleString(isUS ? 'en-US' : 'en-IN', { maximumFractionDigits: 2 })} | Monthly Savings: ${currencySymbol}${totalContrib.toLocaleString(isUS ? 'en-US' : 'en-IN', { maximumFractionDigits: 2 })} | Generated on ${formatDateLocalized(today())}`,
            headers,
            rows,
            summaryRow,
            columnMeta: {
                3: { align: 'right' },
                4: { align: 'right' },
                5: { align: 'right' },
                6: { align: 'right' }
            }
        });

        s("Retirement assets exported to Excel successfully!", "success");
    };
    const handleImport = (event) => {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (ev) => {
            try {
                let importedItems = [];
                const findOwnerId = (ownerStr) => {
                    if (!ownerStr) return e[0]?.id || "";
                    const lowerStr = String(ownerStr).trim().toLowerCase();
                    const found = e.find(o => {
                        const nameLower = o.name.toLowerCase();
                        if (nameLower === lowerStr) return true;
                        const initials = o.name.split(' ').map(w => w[0]).join('').toLowerCase();
                        if (initials === lowerStr) return true;
                        if (nameLower.includes(lowerStr)) return true;
                        return false;
                    });
                    return found ? found.id : (e[0]?.id || "");
                };

                if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
                    const data = new Uint8Array(ev.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const firstSheetName = workbook.SheetNames[0];
                    const worksheet = workbook.Sheets[firstSheetName];
                    const objectRows = extractSheetRows(worksheet);

                    const validation = validateImportFile(objectRows, 'retirals');
                    if (!validation.valid) {
                        s(validation.error, "error");
                        return;
                    }
                    if (validation.unrecognizedColumns.length > 0) {
                        s(`Unrecognized columns ignored: ${validation.unrecognizedColumns.join(', ')}`, "warning");
                    }

                    importedItems = objectRows.map((r, index) => {
                        const trustRaw = getImportRowVal(r, 'Asset Name', 'retirals');
                        const catRaw = getImportRowVal(r, 'Asset Type', 'retirals');
                        const ownerRaw = getImportRowVal(r, 'Owner', 'retirals');
                        const corpusRaw = getImportRowVal(r, 'Corpus Amount', 'retirals');
                        const contribRaw = getImportRowVal(r, 'Monthly Contribution', 'retirals');
                        const rateRaw = getImportRowVal(r, 'Interest Rate', 'retirals');

                        const category = catRaw || "EPF";
                        const trustEpfo = trustRaw || `${category} Account`;
                        const currentAmount = Number(String(corpusRaw).replace(/[^0-9.]/g, '')) || 0;
                        const owner_id = findOwnerId(ownerRaw);
                        const monthlyContribution = Number(String(contribRaw).replace(/[^0-9.]/g, '')) || 0;

                        let roi = 0;
                        if (rateRaw !== '' && rateRaw !== undefined && rateRaw !== null) {
                            const match = String(rateRaw).match(/[\d.]+/);
                            if (match) {
                                roi = Number(match[0]) || 0;
                                if (roi > 0 && roi < 1) {
                                    roi = roi * 100;
                                }
                            }
                        }

                        return {
                            id: genId(),
                            category,
                            trustEpfo,
                            currentAmount,
                            roi,
                            owner_id,
                            monthlyContribution,
                            monthly_contribution: monthlyContribution
                        };
                    });
                } else {
                    const text = new TextDecoder().decode(ev.target.result);
                    const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").map(l => l.trim()).filter(Boolean);
                    if (lines.length <= 1) {
                        s("CSV file is empty", "error");
                        return;
                    }

                    const headers = parseCSVLine(lines[0]).map(h => String(h || '').trim().toLowerCase());
                    const getColIdx = (queries) => {
                        return headers.findIndex(h => queries.some(q => h.includes(q)));
                    };

                    const colMap = {
                        category: getColIdx(["type", "category"]),
                        trustEpfo: getColIdx(["asset", "trust", "provider", "name"]),
                        currentAmount: getColIdx(["corpus", "current amount", "balance", "amount"]),
                        roi: getColIdx(["rate", "roi", "interest"]),
                        owner_id: getColIdx(["owner", "holder"]),
                        monthlyContribution: getColIdx(["monthly contribution", "monthly_contribution", "contribution"])
                    };

                    const hasDynamicHeaders = colMap.category !== -1 || colMap.trustEpfo !== -1;

                    for (let idx = 1; idx < lines.length; idx++) {
                        const parts = parseCSVLine(lines[idx]);
                        if (parts.length < 3) continue;

                        let category, trustEpfo, currentAmount, roi = 0, owner_id, monthlyContribution = 0;

                        if (hasDynamicHeaders) {
                            const getVal = (field, fallbackIndex) => {
                                const colIdx = colMap[field] !== -1 ? colMap[field] : fallbackIndex;
                                return parts[colIdx] !== undefined ? String(parts[colIdx]).trim() : '';
                            };
                            const catRaw = getVal('category', 1);
                            category = catRaw || "EPF";
                            trustEpfo = getVal('trustEpfo', 0) || `${category} Account`;
                            currentAmount = Number(String(getVal('currentAmount', 3)).replace(/[^0-9.]/g, '')) || 0;
                            const rateRaw = getVal('roi', 5);
                            if (rateRaw !== '') {
                                const match = rateRaw.match(/[\d.]+/);
                                if (match) {
                                    roi = Number(match[0]) || 0;
                                    if (roi > 0 && roi < 1) {
                                        roi = roi * 100;
                                    }
                                }
                            }
                            owner_id = findOwnerId(getVal('owner_id', 2));
                            monthlyContribution = Number(String(getVal('monthlyContribution', 4)).replace(/[^0-9.]/g, '')) || 0;
                        } else {
                            const [catRaw, trustRaw, corpusRaw, rateRaw, ownerRaw] = parts;
                            category = catRaw || "EPF";
                            trustEpfo = trustRaw || "";
                            currentAmount = Number(corpusRaw) || 0;
                            roi = Number(rateRaw) || 0;
                            owner_id = findOwnerId(ownerRaw);
                        }

                        importedItems.push({
                            id: genId(),
                            category,
                            trustEpfo,
                            currentAmount,
                            roi,
                            owner_id,
                            monthlyContribution,
                            monthly_contribution: monthlyContribution
                        });
                    }
                }

                if (importedItems.length === 0) {
                    s("No valid records found in file", "error");
                    return;
                }

                setPendingImport({
                    fileName: file.name,
                    importedItems: importedItems,
                    existingCount: i.length
                });
            } catch (err) {
                s("Error parsing file: " + err.message, "error");
            }
        };
        reader.readAsArrayBuffer(file);
        event.target.value = "";
    };

    const handleConfirmImportAllocation = (result) => {
        if (!pendingImport) return;
        const targetOwnerId = result?.selectedOwnerId || e[0]?.id || "";
        const importMode = result?.importMode || (i.length > 0 ? 'append' : 'replace');
        const targetOwnerName = result?.selectedOwner?.name || e[0]?.name || "Family Member";

        const allocatedItems = pendingImport.importedItems.map(item => ({
            ...item,
            owner_id: targetOwnerId
        }));

        const finalData = importMode === 'replace' ? allocatedItems : [...i, ...allocatedItems];
        DB.set("retirals", finalData);
        a(finalData);
        setPendingImport(null);
        const totalCorpus = allocatedItems.reduce((sum, item) => sum + (Number(item.currentAmount) || 0), 0);
        s(`Allocated ${allocatedItems.length} Retirals accounts (${formatCurrencyLocalized(Math.round(totalCorpus))}) to ${targetOwnerName}!`, "success");
    };
    const fmtIndian = (v) => formatCurrencyLocalized(Math.round(Number(v || 0)));

    const categoryStyles = {
        EPF: { icon: "corporate_fare", iconBg: "bg-primary-fixed text-primary" },
        VPF: { icon: "volunteer_activism", iconBg: "bg-secondary-container text-on-secondary-container" },
        PPF: { icon: "account_balance", iconBg: "bg-tertiary-fixed text-on-tertiary-fixed-variant" },
        NPS: { icon: "history_edu", iconBg: "bg-primary-fixed text-primary" },
        Gratuity: { icon: "shield", iconBg: "bg-tertiary-fixed text-on-tertiary-fixed-variant" },
        Superannuation: { icon: "savings", iconBg: "bg-secondary-container text-on-secondary-container" },
        Other: { icon: "folder", iconBg: "bg-primary-fixed text-primary" }
    };

    return jsxRuntimeExports.jsxs("div", {
        className: "w-full py-2",
        children: [
            jsxRuntimeExports.jsxs("nav", {
                "aria-label": "Breadcrumb",
                className: "mb-3 flex items-center gap-2 text-xs text-[#404944]",
                children: [
                    jsxRuntimeExports.jsx("button", {
                        type: "button",
                        onClick: () => {
                            if (onNavigateToSection) onNavigateToSection('assets');
                            if (onNavigateToTab) onNavigateToTab('assets');
                        },
                        className: "text-[#004532] hover:text-[#002d1f] font-bold hover:underline transition-colors bg-transparent border-none cursor-pointer p-0",
                        children: "Assets"
                    }),
                    jsxRuntimeExports.jsx("span", {
                        className: "text-[#bec9c2] font-semibold",
                        children: "›"
                    }),
                    jsxRuntimeExports.jsx("span", {
                        className: "font-bold text-[#191c1a]",
                        children: "Retirals"
                    })
                ]
            }),
            jsxRuntimeExports.jsxs("header", {
                className: "mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4",
                children: [
                    jsxRuntimeExports.jsxs("div", {
                        children: [
                            jsxRuntimeExports.jsx("h1", {
                                className: "text-3xl font-extrabold text-[#002d1f] tracking-tight m-0 leading-tight",
                                children: "Retirement Benefits"
                            }),
                            jsxRuntimeExports.jsx("p", {
                                className: "text-xs text-on-surface-variant mt-1 m-0",
                                children: "Strategic planning and long-term corpus orchestration."
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full",
                        children: [
                            jsxRuntimeExports.jsxs("button", {
                                type: "button",
                                onClick: () => downloadImportTemplate('retirals'),
                                className: "inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0",
                                title: "Download spreadsheet template for Retirement Assets",
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-[17px] text-[#004532]",
                                        children: "description"
                                    }),
                                    jsxRuntimeExports.jsx("span", { children: "Download Template" })
                                ]
                            }),
                            jsxRuntimeExports.jsxs("button", {
                                type: "button",
                                onClick: handleExport,
                                className: "inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined text-[17px] text-[#004532]",
                                    children: "download"
                                }), jsxRuntimeExports.jsx("span", { children: "Export Report" })]
                            }),
                            jsxRuntimeExports.jsxs("label", {
                                className: "inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined text-[17px] text-[#004532]",
                                    children: "upload_file"
                                }), jsxRuntimeExports.jsx("span", { children: "Import Holdings" }), jsxRuntimeExports.jsx("input", {
                                    type: "file",
                                    accept: ".xlsx,.xls,.csv",
                                    onChange: handleImport,
                                    className: "hidden"
                                })]
                            }),
                            jsxRuntimeExports.jsxs("button", {
                                className: "inline-flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-xl font-bold text-xs transition-all hover:bg-[#004532] shadow-xs hover:shadow active:scale-95 cursor-pointer border-none whitespace-nowrap shrink-0",
                                id: "add-retirement-btn",
                                onClick: () => { h(null); et(j); rt([]); c(true); },
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-[18px]",
                                        children: "add"
                                    }),
                                    jsxRuntimeExports.jsx("span", { children: "Add Retirement Asset" })
                                ]
                            })
                        ]
                    })
                ]
            }),
            jsxRuntimeExports.jsxs("section", {
                className: "space-y-4 mb-6",
                children: [
                    jsxRuntimeExports.jsxs("div", {
                        className: "flex items-center justify-between",
                        children: [
                            jsxRuntimeExports.jsx("h2", {
                                className: "text-headline-md font-bold text-on-surface m-0",
                                children: "Asset Portfolio"
                            }),
                            jsxRuntimeExports.jsx("span", {
                                className: "text-xs font-bold text-outline px-3 py-1 bg-surface-container-low rounded-full",
                                children: `${i.length} ACCOUNT${i.length !== 1 ? "S" : ""} CONNECTED`
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsx("div", {
                        className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4",
                        children: i.map(item => {
                            const style = categoryStyles[item.category] || categoryStyles.Other;
                            return jsxRuntimeExports.jsxs("div", {
                                className: "raised-card p-4 rounded-lg flex flex-col justify-between group hover:shadow-md transition-shadow relative border border-solid border-[#e1e3e0]",
                                children: [
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "flex justify-between items-start mb-4",
                                        children: [
                                            jsxRuntimeExports.jsx("div", {
                                                className: `p-2 rounded-lg ${style.iconBg} flex items-center justify-center w-9 h-9`,
                                                children: jsxRuntimeExports.jsx("span", {
                                                    className: "material-symbols-outlined text-[18px]",
                                                    children: style.icon
                                                })
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex gap-1.5 opacity-100 lg:opacity-0 group-hover:opacity-100 transition-opacity",
                                                children: [
                                                    jsxRuntimeExports.jsx("button", {
                                                        onClick: (ev) => { ev.stopPropagation(); h(item); et(item); rt([]); c(true); },
                                                        className: "text-primary hover:bg-primary-fixed p-1 rounded transition-colors border-none bg-transparent cursor-pointer flex items-center",
                                                        title: "Edit Asset",
                                                        children: jsxRuntimeExports.jsx("span", {
                                                            className: "material-symbols-outlined text-[16px]",
                                                            children: "edit"
                                                        })
                                                    }),
                                                    jsxRuntimeExports.jsx("button", {
                                                        onClick: (ev) => { ev.stopPropagation(); b(item); },
                                                        className: "text-primary hover:bg-primary-fixed p-1 rounded transition-colors border-none bg-transparent cursor-pointer flex items-center",
                                                        title: "Delete Asset",
                                                        children: jsxRuntimeExports.jsx("span", {
                                                            className: "material-symbols-outlined text-[16px]",
                                                            children: "delete"
                                                        })
                                                    })
                                                ]
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "mb-4",
                                        children: [
                                            jsxRuntimeExports.jsx("h3", {
                                                className: "text-[11px] font-bold text-outline uppercase tracking-wider leading-none m-0",
                                                children: item.trustEpfo
                                            }),
                                            jsxRuntimeExports.jsx("div", {
                                                className: "text-xl font-numeric-data mt-1.5 font-bold text-primary",
                                                children: fmtIndian(item.currentAmount)
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "space-y-2 pt-3 border-t border-solid border-outline-variant/30",
                                        children: [
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex justify-between items-center",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "text-[11px] text-on-surface-variant font-medium",
                                                        children: "Asset Type"
                                                    }),
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "text-xs font-bold text-on-surface",
                                                        children: item.category
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex justify-between items-center",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "text-[11px] text-on-surface-variant font-medium",
                                                        children: "Interest Rate"
                                                    }),
                                                    jsxRuntimeExports.jsxs("span", {
                                                        className: "text-xs font-bold text-primary",
                                                        children: [Number(item.roi || 0).toFixed(2), "% p.a."]
                                                    })
                                                ]
                                            })
                                        ]
                                    })
                                ]
                            }, item.id);
                        })
                    })
                ]
            }),
            jsxRuntimeExports.jsx("section", {
                className: "mb-6",
                children: jsxRuntimeExports.jsxs("div", {
                    className: "raised-card p-6 rounded-lg overflow-hidden relative flex flex-col border border-solid border-[#e1e3e0]",
                    children: [
                        jsxRuntimeExports.jsx("h2", {
                            className: "text-lg font-bold text-[#002d1f] mb-4 m-0",
                            children: "Retirement Growth Projection"
                        }),
                        i.length === 0 ? (
                            jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col items-center justify-center py-12 text-center text-[#404944]",
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-[48px] mb-2",
                                        children: "analytics"
                                    }),
                                    jsxRuntimeExports.jsx("p", {
                                        className: "text-sm font-medium m-0",
                                        children: "Add a retirement asset to see your growth projection"
                                    })
                                ]
                            })
                        ) : (
                            jsxRuntimeExports.jsxs("div", {
                                className: "space-y-4",
                                children: [
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4",
                                        children: [
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "bg-[#f1f4f0] p-4 rounded-lg border border-solid border-[#e1e3e0] flex flex-col justify-between hover:shadow-sm transition-shadow",
                                                children: [
                                                    jsxRuntimeExports.jsx("p", {
                                                        className: "text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-1 m-0",
                                                        children: "Current Corpus"
                                                    }),
                                                    jsxRuntimeExports.jsx("p", {
                                                        className: "text-2xl font-extrabold text-[#191c1a] m-0",
                                                        children: fmtCurr(currentCorpus, true)
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "bg-[#f1f4f0] p-4 rounded-lg border border-solid border-[#e1e3e0] flex flex-col justify-between hover:shadow-sm transition-shadow",
                                                children: [
                                                    jsxRuntimeExports.jsx("p", {
                                                        className: "text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-1 m-0",
                                                        children: "Monthly Contribution"
                                                    }),
                                                    jsxRuntimeExports.jsxs("p", {
                                                        className: "text-2xl font-extrabold text-[#191c1a] m-0",
                                                        children: [fmtCurr(monthlyContribution), "/mo"]
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "bg-[#a6f2d1]/20 p-4 rounded-lg border border-solid border-[#a6f2d1]/40 flex flex-col justify-between hover:shadow-sm transition-shadow",
                                                children: [
                                                    jsxRuntimeExports.jsx("p", {
                                                        className: "text-[10px] font-bold text-[#004532] uppercase tracking-wider mb-1 m-0",
                                                        children: "Projected at 20yr"
                                                    }),
                                                    jsxRuntimeExports.jsx("p", {
                                                        className: "text-2xl font-extrabold text-[#004532] m-0",
                                                        children: fmtCurr(projected20Yr, true)
                                                    })
                                                ]
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "flex flex-wrap items-center justify-center gap-4 mb-3 text-xs font-semibold text-[#404944]",
                                        children: [
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex items-center gap-2",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "w-3 h-3 rounded inline-block",
                                                        style: { backgroundColor: '#898781' }
                                                    }),
                                                    jsxRuntimeExports.jsx("span", { children: "Principal + contributions" })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex items-center gap-2",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "w-3 h-3 rounded inline-block",
                                                        style: { backgroundColor: '#2a78d6' }
                                                    }),
                                                    jsxRuntimeExports.jsx("span", { children: "Compounded growth" })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex items-center gap-2",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "w-6 h-0.5 border-t border-dashed inline-block",
                                                        style: { borderColor: '#eda100', borderWidth: 2 }
                                                    }),
                                                    jsxRuntimeExports.jsxs("span", {
                                                        children: ["Target (", fmtCurr(targetGoal, true), ")"]
                                                    })
                                                ]
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsx(RetirementProjectionChart, {
                                        retirals: i,
                                        targetGoal
                                    }),
                                    !isEditingTarget ? (
                                        jsxRuntimeExports.jsxs("div", {
                                            className: "flex items-center gap-2 text-xs font-semibold text-on-surface-variant justify-center mt-4",
                                            children: [
                                                jsxRuntimeExports.jsxs("span", {
                                                    children: ["Retirement goal: ", jsxRuntimeExports.jsx("span", {
                                                        className: "font-bold text-primary",
                                                        children: fmtCurr(targetGoal)
                                                    })]
                                                }),
                                                jsxRuntimeExports.jsx("button", {
                                                    type: "button",
                                                    onClick: () => {
                                                        setTempTarget(targetGoal.toString());
                                                        setIsEditingTarget(true);
                                                    },
                                                    className: "hover:text-primary p-1 bg-transparent border-none cursor-pointer flex items-center text-on-surface-variant",
                                                    title: "Edit Goal",
                                                    children: jsxRuntimeExports.jsx("span", {
                                                        className: "material-symbols-outlined text-[16px]",
                                                        children: "edit"
                                                    })
                                                })
                                            ]
                                        })
                                    ) : (
                                        jsxRuntimeExports.jsxs("form", {
                                            onSubmit: (ev) => {
                                                ev.preventDefault();
                                                const cleanNum = Number(String(tempTarget).replace(/,/g, '').replace(/[^\d]/g, '')) || 50000000;
                                                setTargetGoal(cleanNum);
                                                DB.setObj('retirement_target_goal', cleanNum);
                                                setIsEditingTarget(false);
                                            },
                                            className: "flex items-center gap-2 justify-center mt-4 text-xs font-semibold",
                                            children: [
                                                jsxRuntimeExports.jsx("span", { children: "Retirement goal:" }),
                                                jsxRuntimeExports.jsx(IndianNumberInput, {
                                                    value: tempTarget,
                                                    onChange: val => setTempTarget(val),
                                                    placeholder: "Goal amount",
                                                    className: "p-1 rounded border border-solid border-outline-variant outline-none max-w-[150px] text-xs bg-white"
                                                }),
                                                jsxRuntimeExports.jsx("button", {
                                                    type: "submit",
                                                    className: "px-2 py-1 bg-primary text-on-primary rounded text-xs border-none cursor-pointer font-bold",
                                                    children: "Save"
                                                }),
                                                jsxRuntimeExports.jsx("button", {
                                                    type: "button",
                                                    onClick: () => setIsEditingTarget(false),
                                                    className: "px-2 py-1 bg-surface-container rounded text-xs border-none cursor-pointer font-bold",
                                                    children: "Cancel"
                                                })
                                            ]
                                        })
                                    ),
                                    jsxRuntimeExports.jsxs("div", {
                                        className: `flex items-start gap-2.5 p-3 rounded-lg border border-solid mt-4 ${
                                            crossedIndex >= 0 
                                                ? "text-[#004532] bg-[#a6f2d1]/10 border-[#004532]/20" 
                                                : "text-[#725c00] bg-[#ffe081]/10 border-[#ffe081]/20"
                                        }`,
                                        children: [
                                            jsxRuntimeExports.jsx("span", {
                                                className: "material-symbols-outlined text-[18px] mt-0.5",
                                                children: crossedIndex >= 0 ? "info" : "warning"
                                            }),
                                            jsxRuntimeExports.jsx("div", {
                                                className: "flex-1 text-xs font-medium",
                                                children: jsxRuntimeExports.jsx("p", {
                                                    className: "m-0 leading-normal",
                                                    children: insightText
                                                })
                                            })
                                        ]
                                    })
                                ]
                            })
                        )
                    ]
                })
            }),
        portalToBody(jsxRuntimeExports.jsxs("div", {
            className: `fixed inset-0 z-[100] overscroll-contain transition-opacity duration-300 ${o ? "visible pointer-events-auto" : "invisible pointer-events-none"}`,
            children: [
                jsxRuntimeExports.jsx("div", {
                    className: `fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300 ${o ? "opacity-100" : "opacity-0"}`,
                    onClick: () => { c(!1); h(null); rt([]); },
                    onWheel: (e) => { e.preventDefault(); e.stopPropagation(); },
                    onTouchMove: (e) => { e.preventDefault(); e.stopPropagation(); }
                }),
                jsxRuntimeExports.jsxs("aside", {
                    className: `asset-drawer-panel fixed inset-y-0 right-0 h-full max-h-screen w-full max-w-lg bg-surface-bright shadow-2xl border-l border-solid border-outline-variant/30 transform transition-transform duration-300 ease-in-out flex flex-col overflow-hidden overscroll-contain ${o ? "translate-x-0" : "translate-x-full"}`,
                    children: [
                        jsxRuntimeExports.jsxs("div", {
                            className: "p-6 border-b border-solid border-outline-variant/30 flex items-center justify-between bg-surface-container-low shrink-0",
                            children: [
                                jsxRuntimeExports.jsxs("div", {
                                    className: "flex flex-col",
                                    children: [
                                        jsxRuntimeExports.jsx("h2", {
                                            className: "asset-drawer-title font-bold text-primary m-0",
                                            children: d ? "Edit Retirement Asset" : "Add Retirement Asset"
                                        }),
                                        jsxRuntimeExports.jsx("p", {
                                            className: "asset-drawer-subtitle m-0 mt-1",
                                            children: "Strategically orchestrate your long-term corpus"
                                        })
                                    ]
                                }),
                                jsxRuntimeExports.jsx("button", {
                                    type: "button",
                                    className: "p-2 hover:bg-surface-container-highest rounded-full transition-colors border-none bg-transparent cursor-pointer flex items-center",
                                    onClick: () => { c(!1); h(null); rt([]); },
                                    children: jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined",
                                        children: "close"
                                    })
                                })
                            ]
                        }),
                        jsxRuntimeExports.jsxs("form", {
                            className: "flex-1 min-h-0 flex flex-col overflow-hidden",
                            onSubmit: (event) => { event.preventDefault(); it(); },
                            children: [
                                jsxRuntimeExports.jsxs("div", {
                                    className: "flex-1 min-h-0 overflow-y-auto p-6 space-y-6 flex flex-col gap-6",
                                    children: [
                                    _.length > 0 && jsxRuntimeExports.jsx("div", {
                                        className: "p-4 bg-error-container border border-solid border-error/20 rounded-lg",
                                        children: _.map((err, idx) => jsxRuntimeExports.jsxs("div", {
                                            className: "text-[13px] text-error",
                                            children: ["• ", err]
                                        }, idx))
                                    }),
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "grid grid-cols-1 gap-6",
                                        children: [
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex flex-col gap-2",
                                                children: [
                                                    jsxRuntimeExports.jsx("label", {
                                                        className: "text-xs font-bold text-on-surface-variant uppercase tracking-wider",
                                                        children: "Owner / Holder *"
                                                    }),
                                                    jsxRuntimeExports.jsx(OwnerSelect, {
                                                        value: _e.owner_id,
                                                        onChange: val => tt("owner_id", val),
                                                        owners: e
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex flex-col gap-2",
                                                children: [
                                                    jsxRuntimeExports.jsx("label", {
                                                        className: "text-xs font-bold text-on-surface-variant uppercase tracking-wider",
                                                        children: "Asset Type *"
                                                    }),
                                                    jsxRuntimeExports.jsxs("select", {
                                                        value: _e.category,
                                                        onChange: lt => {
                                                            const newCat = lt.target.value;
                                                            et(pt => ({
                                                                ...pt,
                                                                category: newCat,
                                                                ...(newCat === "Gratuity" ? { roi: "0" } : {})
                                                            }));
                                                        },
                                                        className: "bg-white border border-solid border-outline-variant rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%236f7973%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[length:20px_20px] bg-[right_1rem_center] bg-no-repeat",
                                                        required: !0,
                                                        children: ["EPF", "VPF", "PPF", "NPS", "Gratuity", "Superannuation", "Other"].map(lt => jsxRuntimeExports.jsx("option", {
                                                            value: lt,
                                                            children: lt === "EPF" ? "Corporate EPF" : lt === "VPF" ? "Voluntary Fund (VPF)" : lt === "PPF" ? "Public Provident Fund" : lt === "NPS" ? "Pension System (NPS)" : lt
                                                        }, lt))
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex flex-col gap-2",
                                                children: [
                                                    jsxRuntimeExports.jsx("label", {
                                                        className: "text-xs font-bold text-on-surface-variant uppercase tracking-wider",
                                                        children: "Account Name / Provider *"
                                                    }),
                                                    jsxRuntimeExports.jsx(NoNumbersInput, {
                                                        value: _e.trustEpfo,
                                                        onChange: val => tt("trustEpfo", val),
                                                        placeholder: "e.g., EPFO North Zone",
                                                        className: "bg-white border border-solid border-[#bec9c2] rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: _e.category === "Gratuity" ? "grid grid-cols-1" : "grid grid-cols-2 gap-4",
                                                children: [
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "flex flex-col gap-2",
                                                        children: [
                                                            jsxRuntimeExports.jsx("label", {
                                                                className: "text-xs font-bold text-on-surface-variant uppercase tracking-wider",
                                                                children: `Current Balance (${currencySymbol}) *`
                                                            }),
                                                            jsxRuntimeExports.jsx(IndianNumberInput, {
                                                                value: _e.currentAmount,
                                                                onChange: val => tt("currentAmount", val),
                                                                placeholder: "0.00"
                                                            })
                                                        ]
                                                    }),
                                                    _e.category !== "Gratuity" && jsxRuntimeExports.jsxs("div", {
                                                        className: "flex flex-col gap-2",
                                                        children: [
                                                            jsxRuntimeExports.jsx("label", {
                                                                className: "text-xs font-bold text-on-surface-variant uppercase tracking-wider",
                                                                children: _e.category === "NPS" ? "Interest Rate (%)" : "Interest Rate (%) *"
                                                            }),
                                                            jsxRuntimeExports.jsx(IndianNumberInput, {
                                                                value: _e.roi,
                                                                onChange: val => tt("roi", val),
                                                                placeholder: "8.15"
                                                            })
                                                        ]
                                                    })
                                                ]
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsx("p", {
                                        className: "text-xs text-outline italic m-0",
                                        children: "* Required fields for retirement projection"
                                    }),
                                    ]
                                }),
                                jsxRuntimeExports.jsxs("div", {
                                    className: "flex items-center gap-4 p-4 border-t border-solid border-outline-variant/30 bg-surface-bright shrink-0 overscroll-none",
                                    onWheel: (e) => e.stopPropagation(),
                                    onTouchMove: (e) => e.stopPropagation(),
                                    children: [
                                        jsxRuntimeExports.jsx("button", {
                                            className: "flex-1 py-3 rounded-lg border border-solid border-outline-variant text-on-surface font-semibold hover:bg-surface-container transition-all bg-transparent cursor-pointer",
                                            onClick: () => { c(!1); h(null); rt([]); },
                                            type: "button",
                                            children: "Cancel"
                                        }),
                                        jsxRuntimeExports.jsx("button", {
                                            className: "flex-1 py-3 rounded-lg bg-primary text-on-primary font-semibold hover:bg-primary-container transition-all shadow-md border-none cursor-pointer",
                                            type: "submit",
                                            children: "Save Asset"
                                        })
                                    ]
                                })
                            ]
                        })
                    ]
                })
            ]
        })),
        g && jsxRuntimeExports.jsx(ConfirmDialog, {
            msg: "Delete this retiral?",
            onConfirm: () => nt(g),
            onCancel: () => b(null)
        }),
        pendingImport && jsxRuntimeExports.jsx(ImportConfirmModal, {
            isOpen: !!pendingImport,
            onClose: () => setPendingImport(null),
            onConfirm: handleConfirmImportAllocation,
            pageName: "Retirement Benefits",
            assetLabel: "Retirement Benefits",
            assetType: "retirals",
            fileName: pendingImport?.fileName,
            existingCount: pendingImport?.existingCount || 0,
            importedItems: pendingImport?.importedItems || [],
            owners: e
        })
    ]
    })
};

export const BondsSection = ({
    owners: e,
    showToast: s
}) => {
    const [i, a] = useState(() => DB.get("bonds")), [o, c] = useState(!1), [d, h] = useState(null), [g, b] = useState(null), [_, rt] = useState([]), j = {
        owner_id: "",
        bondType: "NCD",
        securityName: "",
        valueAtCost: "",
        valueAtMarket: ""
    }, [_e, et] = useState(j), tt = (ct, pt) => et(xt => ({
        ...xt,
        [ct]: pt
    })), ot = i.reduce((ct, pt) => ct + Number(pt.valueAtMarket || 0), 0), it = ct => {
        const pt = Number(ct.valueAtCost) || 0,
            xt = Number(ct.valueAtMarket) || 0;
        return pt > 0 ? (xt - pt) / pt * 100 : 0
    };
    useEffect(() => {
        e.length === 1 && !d && !_e.owner_id && et(ct => ({
            ...ct,
            owner_id: e[0].id
        }))
    }, [e, d, _e.owner_id]);
    const nt = async () => {
        rt([]);
        const ct = validateForm(_e, ["owner_id", "bondType", "securityName", "valueAtCost", "valueAtMarket"]);
        if (!ct.valid) {
            rt(ct.errors), s("Please fill all required fields", "error");
            return
        }
        if (isDuplicate(i, ["securityName", "owner_id"], [_e.securityName, _e.owner_id], d == null ? void 0 : d.id)) {
            rt(["Bond with same Security Name already exists for this owner"]), s("Duplicate bond entry detected", "error");
            return
        }
        const pt = validatePositiveNumbers(_e, ["valueAtCost", "valueAtMarket"]);
        if (pt.length > 0) {
            rt(pt), s("Numeric values should be positive and > 0", "error");
            return
        }
        const xt = d ? i.map(Nt => Nt.id === d.id ? {
            ..._e,
            id: d.id
        } : Nt) : [...i, {
            ..._e,
            id: genId()
        }];
        DB.set("bonds", xt), a(xt), c(!1), h(null), rt([]), et(j), s("Bond saved!", "success")
    }, st = ct => {
        const pt = i.filter(xt => xt.id !== (ct && ct.id ? ct.id : ct));
        DB.set("bonds", pt), a(pt), b(null), s("Record deleted", "success")
    }, at = [{
        key: "owner_id",
        label: "Owner",
        render: ct => jsxRuntimeExports.jsxs("span", {
            className: "owner-chip",
            children: [jsxRuntimeExports.jsx(Icon, {
                name: "user",
                size: 10
            }), ownerName(ct, e)]
        })
    }, {
        key: "bondType",
        label: "Type",
        render: ct => jsxRuntimeExports.jsx("span", {
            className: "badge badge-blue",
            children: ct
        })
    }, {
        key: "securityName",
        label: "Security Name"
    }, {
        key: "valueAtCost",
        label: "Cost Value",
        render: ct => jsxRuntimeExports.jsx("span", {
            className: "mono",
            children: fmtCurr(ct)
        })
    }, {
        key: "valueAtMarket",
        label: "Market Value",
        render: ct => jsxRuntimeExports.jsx("span", {
            className: "mono",
            style: {
                color: theme.accentGreen
            },
            children: fmtCurr(ct)
        })
    }, {
        key: "gain",
        label: "Gain",
        render: (ct, pt) => {
            const xt = it(pt);
            return jsxRuntimeExports.jsx("span", {
                className: xt >= 0 ? "badge badge-green" : "badge badge-red",
                children: fmtPct(xt)
            })
        }
    }], dt = [{
        key: "bondType",
        label: "Bond Type",
        example: "NCD"
    }, {
        key: "securityName",
        label: "Security Name",
        example: "HDFC NCD 2025"
    }, {
        key: "valueAtCost",
        label: "Value at Cost",
        example: "100000"
    }, {
        key: "valueAtMarket",
        label: "Value at Market",
        example: "105000"
    }], lt = ct => {
        const pt = [...i, ...ct];
        DB.set("bonds", pt), a(pt), s(`${ct.length} bonds imported!`, "success")
    };
    return jsxRuntimeExports.jsxs(SectionWrap, {
        title: "Bonds",
        icon: "bond",
        onAdd: () => {
            h(null), et(j), rt([]), c(!0)
        },
        total: ot,
        totalLabel: "Market Value",
        importCfg: {
            onImport: lt,
            fields: dt,
            sectionName: "Bonds",
            owners: e
        },
        children: [jsxRuntimeExports.jsx(DataTable, {
            cols: at,
            rows: i,
            onEdit: ct => {
                h(ct), et(ct), rt([]), c(!0)
            },
            onDelete: ct => b(ct)
        }), o && jsxRuntimeExports.jsxs(Modal, {
            title: d ? "Edit Bond" : "Add Bond",
            onClose: () => {
                c(!1), h(null), rt([])
            },
            children: [_.length > 0 && jsxRuntimeExports.jsx("div", {
                style: {
                    marginBottom: 16,
                    padding: 12,
                    background: theme.accentRed + "22",
                    border: `1px solid ${theme.accentRed}44`,
                    borderRadius: 8
                },
                children: _.map((ct, pt) => jsxRuntimeExports.jsxs("div", {
                    style: {
                        fontSize: 13,
                        color: theme.accentRed,
                        marginBottom: pt < _.length - 1 ? 4 : 0
                    },
                    children: ["• ", ct]
                }, pt))
            }), jsxRuntimeExports.jsxs("div", {
                className: "form-grid form-grid-2",
                children: [jsxRuntimeExports.jsx(Field, {
                    label: "Owner",
                    children: jsxRuntimeExports.jsx(OwnerSelect, {
                        value: _e.owner_id,
                        onChange: ct => tt("owner_id", ct),
                        owners: e
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Bond Type",
                    children: jsxRuntimeExports.jsx("select", {
                        value: _e.bondType,
                        onChange: ct => tt("bondType", ct.target.value),
                        children: ["NCD", "Tax Free Bond", "Govt Bond", "Corporate Bond", "SGBs"].map(ct => jsxRuntimeExports.jsx("option", {
                            children: ct
                        }, ct))
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Security Name",
                    col: "1 / -1",
                    children: jsxRuntimeExports.jsx(NoNumbersInput, {
                        value: _e.securityName,
                        onChange: ct => tt("securityName", ct),
                        placeholder: "Bond name"
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Value at Cost (₹)",
                    children: jsxRuntimeExports.jsx(IndianNumberInput, {
                        value: _e.valueAtCost,
                        onChange: ct => tt("valueAtCost", ct),
                        placeholder: "0.00"
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Value at Market (₹)",
                    children: jsxRuntimeExports.jsx(IndianNumberInput, {
                        value: _e.valueAtMarket,
                        onChange: ct => tt("valueAtMarket", ct),
                        placeholder: "0.00"
                    })
                })]
            }), jsxRuntimeExports.jsxs("div", {
                style: {
                    display: "flex",
                    gap: 10,
                    marginTop: 20,
                    justifyContent: "flex-end"
                },
                children: [jsxRuntimeExports.jsx("button", {
                    className: "btn btn-secondary",
                    onClick: () => {
                        c(!1), h(null)
                    },
                    children: "Cancel"
                }), jsxRuntimeExports.jsxs("button", {
                    className: "btn btn-primary",
                    onClick: nt,
                    children: [jsxRuntimeExports.jsx(Icon, {
                        name: "save"
                    }), " Save"]
                })]
            })]
        }), g && jsxRuntimeExports.jsx(ConfirmDialog, {
            msg: "Delete this bond?",
            onConfirm: () => st(g),
            onCancel: () => b(null)
        })]
    })
};

export const PropertySection = ({
    owners: e,
    showToast: s
}) => {
    const [i, a] = useState(() => DB.get("property")), [o, c] = useState(!1), [d, h] = useState(null), [g, b] = useState(null), [_, rt] = useState([]), j = {
        owner_id: "",
        propertyName: "",
        type: "Residential",
        location: "",
        purchaseDate: today(),
        purchaseValue: "",
        marketValue: "",
        area: "",
        areaUnit: "sq ft"
    }, [_e, et] = useState(j), tt = (lt, ct) => et(pt => ({
        ...pt,
        [lt]: ct
    })), ot = i.reduce((lt, ct) => lt + Number(ct.marketValue || 0), 0), {
        goBack: backFn
    } = useContext(SectionNavigationContext) || {};

    const [selectedProperty, setSelectedProperty] = useState(null);
    const [searchQuery, setSearchQuery] = useState("");

    useEffect(() => {
        e.length === 1 && !d && !_e.owner_id && et(lt => ({
            ...lt,
            owner_id: e[0].id
        }))
    }, [e, d, _e.owner_id]);

    const it = async () => {
        rt([]);
        const lt = validateForm(_e, ["owner_id", "propertyName", "type", "location", "purchaseDate", "purchaseValue", "marketValue"]);
        if (!lt.valid) {
            rt(lt.errors), s("Please fill all required fields", "error");
            return
        }
        if (isDuplicate(i, "propertyName", _e.propertyName, d == null ? void 0 : d.id)) {
            rt(["Property with same name already exists"]), s("Duplicate property entry detected", "error");
            return
        }
        const ct = validatePositiveNumbers(_e, ["purchaseValue", "marketValue", "area"]);
        if (ct.length > 0) {
            rt(ct), s("Numeric values should be positive and > 0", "error");
            return
        }
        const pt = d ? i.map(xt => xt.id === d.id ? {
            ..._e,
            id: d.id
        } : xt) : [...i, {
            ..._e,
            id: genId()
        }];
        DB.set("property", pt), a(pt), c(!1), h(null), rt([]), et(j), s("Property saved!", "success")
    }, nt = lt => {
        const ct = i.filter(pt => pt.id !== (lt && lt.id ? lt.id : lt));
        DB.set("property", ct), a(ct), b(null), s("Record deleted", "success");
        if (selectedProperty && selectedProperty.id === lt) {
            setSelectedProperty(null);
        }
    }, at = [{
        key: "propertyName",
        label: "Property Name",
        example: "Home - Koramangala"
    }, {
        key: "type",
        label: "Type",
        example: "Residential"
    }, {
        key: "location",
        label: "Location",
        example: "Bangalore, Karnataka"
    }, {
        key: "area",
        label: "Area",
        example: "1500"
    }, {
        key: "areaUnit",
        label: "Area Unit",
        example: "sq ft"
    }, {
        key: "purchaseDate",
        label: "Purchase Date",
        example: "2018-06-01"
    }, {
        key: "purchaseValue",
        label: "Purchase Value",
        example: "7500000"
    }, {
        key: "marketValue",
        label: "Market Value",
        example: "12000000"
    }], dt = async (lt, ct) => {
        await DB.set("property", lt), a(lt), s(`✅ ${ct.imported} new, ${ct.updated} updated!`, "success")
    };

    const fmtIndianAbbr = (v) => {
        if (v === undefined || v === null || isNaN(Number(v))) return "₹0";
        const num = Number(v);
        const absNum = Math.abs(num);
        const sign = num < 0 ? "-" : "";
        if (absNum >= 10000000) {
            return sign + "₹" + (absNum / 10000000).toFixed(2) + " Cr";
        }
        if (absNum >= 100000) {
            return sign + "₹" + (absNum / 100000).toFixed(2) + " L";
        }
        return sign + "₹" + absNum.toLocaleString("en-IN");
    };

    const fmtCurr = (v) => {
        if (v === undefined || v === null || isNaN(Number(v))) return "₹0";
        const num = Math.round(Number(v));
        return (num < 0 ? "-" : "") + "₹" + Math.abs(num).toLocaleString("en-IN");
    };

    const handleExport = () => {
        if (i.length === 0) {
            s("No properties to export", "info");
            return;
        }
        const headers = ["Property Name", "Type", "Location", "Area", "Area Unit", "Purchase Date", "Purchase Value", "Market Value", "Owner ID"];
        const csvContent = "data:text/csv;charset=utf-8," 
            + headers.join(",") + "\n"
            + i.map(item => [
                `"${item.propertyName}"`,
                `"${item.type}"`,
                `"${item.location}"`,
                item.area,
                `"${item.areaUnit || "sq ft"}"`,
                `"${item.purchaseDate}"`,
                item.purchaseValue,
                item.marketValue,
                `"${item.owner_id}"`
            ].join(",")).join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "MyCFO_Property.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        s("Properties exported successfully!", "success");
    };

    const handleImport = (event) => {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            try {
                const text = ev.target.result;
                const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").map(l => l.trim()).filter(Boolean);
                if (lines.length <= 1) {
                     s("CSV file is empty", "error");
                     return;
                }
                const importedItems = [];
                for (let idx = 1; idx < lines.length; idx++) {
                    const parts = parseCSVLine(lines[idx]);
                    if (parts.length < 5) continue;
                    const [propertyName, type, location, area, areaUnit, purchaseDate, purchaseValue, marketValue, owner_id] = parts;
                    importedItems.push({
                        id: genId(),
                        propertyName: propertyName || "Unnamed Property",
                        type: type || "Residential",
                        location: location || "",
                        area: Number(area) || 0,
                        areaUnit: areaUnit || "sq ft",
                        purchaseDate: purchaseDate || today(),
                        purchaseValue: Number(purchaseValue) || 0,
                        marketValue: Number(marketValue) || 0,
                        owner_id: owner_id || (e[0]?.id || "")
                    });
                }
                if (importedItems.length === 0) {
                    s("No valid records found in CSV", "error");
                    return;
                }
                const updated = [...i, ...importedItems];
                DB.set("property", updated);
                a(updated);
                s(`Successfully imported ${importedItems.length} properties!`, "success");
            } catch (err) {
                s("Error parsing CSV: " + err.message, "error");
            }
        };
        reader.readAsText(file);
        event.target.value = "";
    };

    const totalPortfolioValue = i.reduce((sum, p) => sum + Number(p.marketValue || 0), 0);
    const totalInvested = i.reduce((sum, p) => sum + Number(p.purchaseValue || 0), 0);
    const totalGain = totalPortfolioValue - totalInvested;
    const gainPct = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;
    const totalTax = i.reduce((sum, p) => sum + (Number(p.marketValue || 0) * 0.005), 0);

    const getRentalYield = (type) => {
        switch (type) {
            case "Residential": return 0.035;
            case "Commercial": return 0.065;
            case "Industrial": return 0.055;
            default: return 0.0;
        }
    };

    const totalAnnualRent = i.reduce((sum, p) => sum + (Number(p.marketValue || 0) * getRentalYield(p.type)), 0);
    const avgYield = totalPortfolioValue > 0 ? (totalAnnualRent / totalPortfolioValue) * 100 : 0;

    const typeStats = {};
    i.forEach(p => {
        const type = p.type || "Residential";
        const val = Number(p.marketValue || 0);
        typeStats[type] = (typeStats[type] || 0) + val;
    });

    const totalVal = Math.max(1, totalPortfolioValue);
    const resPct = ((typeStats["Residential"] || 0) / totalVal) * 100;
    const commPct = (((typeStats["Commercial"] || 0) + (typeStats["Industrial"] || 0)) / totalVal) * 100;
    const otherPct = 100 - resPct - commPct;

    const resDash = (251.2 * resPct) / 100;

    const numTypes = new Set(i.map(p => p.type)).size;
    const divPct = numTypes === 1 ? 40 : numTypes === 2 ? 70 : numTypes >= 3 ? 95 : 0;
    const yieldPct = Math.min(100, Math.round((avgYield / 8) * 100));
    const appPct = Math.min(100, Math.round((gainPct / 50) * 100));

    const currentYr = new Date().getFullYear();
    const years = Array.from({ length: 8 }, (_, idx) => currentYr - 7 + idx);
    const growthData = years.map(yr => {
        const valUpToYear = i.reduce((sum, p) => {
            const pYear = new Date(p.purchaseDate).getFullYear();
            if (pYear <= yr) return sum + Number(p.marketValue || 0);
            return sum;
        }, 0);
        return { year: yr, value: valUpToYear };
    });
    const maxGrowthValue = Math.max(1, ...growthData.map(d => d.value));

    const value5yr = totalPortfolioValue * Math.pow(1.06, 5);
    const value10yr = totalPortfolioValue * Math.pow(1.06, 10);
    const value15yr = totalPortfolioValue * Math.pow(1.06, 15);
    const maxProjValue = Math.max(1, value15yr);

    const ownerTotals = {};
    i.forEach(p => {
        const oName = ownerName(p.owner_id, e);
        ownerTotals[oName] = (ownerTotals[oName] || 0) + Number(p.marketValue || 0);
    });
    const sortedOwners = Object.entries(ownerTotals)
        .map(([name, val]) => ({ name, value: val, pct: totalPortfolioValue > 0 ? (val / totalPortfolioValue) * 100 : 0 }))
        .sort((a, b) => b.value - a.value);

    const filteredProperties = i.filter(item => 
        item.propertyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.location.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const getOwnerAvatar = (name) => {
        const lower = name.toLowerCase();
        if (lower.includes("james")) {
            return jsxRuntimeExports.jsx("img", {
                src: `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><defs><linearGradient id="g_jm" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#002d1f"/><stop offset="100%" stop-color="#004532"/></linearGradient></defs><rect width="128" height="128" rx="36" fill="url(#g_jm)"/><circle cx="64" cy="48" r="22" fill="#dcfce7"/><path d="M28 108 C28 84, 44 76, 64 76 C84 76, 100 84, 100 108 Z" fill="#dcfce7"/></svg>')}`,
                alt: name,
                referrerPolicy: "no-referrer",
                className: "w-10 h-10 rounded-full border border-solid border-outline-variant object-cover"
            });
        }
        if (lower.includes("sarah")) {
            return jsxRuntimeExports.jsx("img", {
                src: `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><defs><linearGradient id="g_sf" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#0f766e"/><stop offset="100%" stop-color="#115e59"/></linearGradient></defs><rect width="128" height="128" rx="36" fill="url(#g_sf)"/><circle cx="64" cy="48" r="22" fill="#ccfbf1"/><path d="M28 108 C28 84, 44 76, 64 76 C84 76, 100 84, 100 108 Z" fill="#ccfbf1"/></svg>')}`,
                alt: name,
                referrerPolicy: "no-referrer",
                className: "w-10 h-10 rounded-full border border-solid border-outline-variant object-cover"
            });
        }
        if (lower.includes("office") || lower.includes("corp") || lower.includes("trust")) {
            return jsxRuntimeExports.jsx("div", {
                className: "w-10 h-10 rounded-full bg-surface-container flex items-center justify-center border border-solid border-outline-variant",
                children: jsxRuntimeExports.jsx("span", {
                    className: "material-symbols-outlined text-on-surface-variant",
                    children: "corporate_fare"
                })
            });
        }
        return jsxRuntimeExports.jsx("div", {
            className: "w-10 h-10 rounded-full bg-surface-container flex items-center justify-center border border-solid border-outline-variant",
            children: jsxRuntimeExports.jsx("span", {
                className: "material-symbols-outlined text-on-surface-variant",
                children: "person"
            })
        });
    };

    return jsxRuntimeExports.jsxs("div", {
        className: "w-full",
        children: [
            jsxRuntimeExports.jsxs("section", {
                className: "flex flex-col md:flex-row justify-between items-start md:items-end mb-10 gap-6",
                children: [
                    jsxRuntimeExports.jsxs("div", {
                        children: [
                            jsxRuntimeExports.jsx("h1", {
                                className: "font-headline-lg text-headline-lg text-primary m-0 font-bold",
                                children: "Property & Real Estate"
                            }),
                            jsxRuntimeExports.jsx("p", {
                                className: "font-body-md text-body-md text-on-surface-variant mt-1 m-0",
                                children: "Track property ownership, rental income, market appreciation, and real estate portfolio performance."
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "flex gap-3",
                        children: [
                            jsxRuntimeExports.jsxs("button", {
                                className: "flex items-center gap-2 px-5 py-2.5 rounded-lg border border-outline text-primary font-label-md text-label-md hover:bg-surface-container-low transition-all bg-transparent cursor-pointer",
                                onClick: handleExport,
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-[20px]",
                                        children: "file_download"
                                    }),
                                    "Export"
                                ]
                            }),
                            jsxRuntimeExports.jsxs("label", {
                                className: "flex items-center gap-2 px-5 py-2.5 rounded-lg border border-outline text-primary font-label-md text-label-md hover:bg-surface-container-low transition-all cursor-pointer bg-transparent",
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-[20px]",
                                        children: "upload_file"
                                    }),
                                    "Import",
                                    jsxRuntimeExports.jsx("input", {
                                        type: "file",
                                        accept: ".csv",
                                        onChange: handleImport,
                                        className: "hidden"
                                    })
                                ]
                            }),
                            jsxRuntimeExports.jsxs("button", {
                                className: "flex items-center gap-2 px-6 py-2.5 bg-primary text-on-primary rounded-lg font-label-md text-label-md transition-transform active:scale-95 border border-primary cursor-pointer hover:bg-primary-container",
                                onClick: () => {
                                    h(null);
                                    et(j);
                                    rt([]);
                                    c(!0);
                                },
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-[20px]",
                                        children: "add"
                                    }),
                                    "Add Property"
                                ]
                            })
                        ]
                    })
                ]
            }),
            jsxRuntimeExports.jsxs("section", {
                className: "grid grid-cols-1 md:grid-cols-5 gap-4 mb-12",
                children: [
                    jsxRuntimeExports.jsxs("div", {
                        className: "bg-surface-container-lowest p-5 rounded-xl shadow-sm border border-solid border-outline-variant flex flex-col justify-between",
                        children: [
                            jsxRuntimeExports.jsx("span", {
                                className: "font-caption-xs text-caption-xs text-on-surface-variant uppercase mb-2",
                                children: "Total Portfolio Value"
                            }),
                            jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col",
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "font-numeric-data text-numeric-data text-primary font-bold",
                                        children: fmtIndianAbbr(totalPortfolioValue)
                                    }),
                                    jsxRuntimeExports.jsxs("span", {
                                        className: "text-growth-indicator font-label-sm text-label-sm flex items-center mt-1",
                                        children: [
                                            jsxRuntimeExports.jsx("span", {
                                                className: "material-symbols-outlined text-[14px] mr-1",
                                                children: "trending_up"
                                            }),
                                            `+${gainPct.toFixed(1)}%`
                                        ]
                                    })
                                ]
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "bg-surface-container-lowest p-5 rounded-xl shadow-sm border border-solid border-outline-variant flex flex-col justify-between",
                        children: [
                            jsxRuntimeExports.jsx("span", {
                                className: "font-caption-xs text-caption-xs text-on-surface-variant uppercase mb-2",
                                children: "Invested Amount"
                            }),
                            jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col",
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "font-numeric-data text-numeric-data text-primary font-bold",
                                        children: fmtIndianAbbr(totalInvested)
                                    }),
                                    jsxRuntimeExports.jsx("span", {
                                        className: "text-on-surface-variant font-label-sm text-label-sm mt-1",
                                        children: i.length > 0 ? `${fmtIndianAbbr(totalInvested / i.length)} avg cost` : "No properties"
                                    })
                                ]
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "bg-surface-container-lowest p-5 rounded-xl shadow-sm border border-solid border-outline-variant flex flex-col justify-between",
                        children: [
                            jsxRuntimeExports.jsx("span", {
                                className: "font-caption-xs text-caption-xs text-on-surface-variant uppercase mb-2",
                                children: "Gain"
                            }),
                            jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col",
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "font-numeric-data text-numeric-data text-primary font-bold",
                                        children: (totalGain >= 0 ? "+" : "") + fmtIndianAbbr(totalGain)
                                    }),
                                    jsxRuntimeExports.jsx("span", {
                                        className: "text-growth-indicator font-label-sm text-label-sm mt-1",
                                        children: "Total Unrealized"
                                    })
                                ]
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "bg-surface-container-lowest p-5 rounded-xl shadow-sm border border-solid border-outline-variant flex flex-col justify-between",
                        children: [
                            jsxRuntimeExports.jsx("span", {
                                className: "font-caption-xs text-caption-xs text-on-surface-variant uppercase mb-2",
                                children: "Total Tax Amount"
                            }),
                            jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col",
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "font-numeric-data text-numeric-data text-primary font-bold",
                                        children: fmtIndianAbbr(totalTax)
                                    }),
                                    jsxRuntimeExports.jsx("span", {
                                        className: "text-on-surface-variant font-label-sm text-label-sm mt-1",
                                        children: `Across ${i.length} Properties`
                                    })
                                ]
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "bg-surface-container-lowest p-5 rounded-xl shadow-sm border border-solid border-outline-variant flex flex-col justify-between",
                        children: [
                            jsxRuntimeExports.jsx("span", {
                                className: "font-caption-xs text-caption-xs text-on-surface-variant uppercase mb-2",
                                children: "Total Annual Rent"
                            }),
                            jsxRuntimeExports.jsxs("div", {
                                className: "flex flex-col",
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "font-numeric-data text-numeric-data text-primary font-bold",
                                        children: fmtIndianAbbr(totalAnnualRent)
                                    }),
                                    jsxRuntimeExports.jsx("span", {
                                        className: "text-on-surface-variant font-label-sm text-label-sm mt-1",
                                        children: `Projected (Avg. ${avgYield.toFixed(1)}% Yield)`
                                    })
                                ]
                            })
                        ]
                    })
                ]
            }),
            jsxRuntimeExports.jsxs("div", {
                className: "grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-gutter items-start mb-gutter",
                children: [
                    jsxRuntimeExports.jsxs("div", {
                        className: "flex flex-col gap-gutter",
                        children: [
                            jsxRuntimeExports.jsxs("section", {
                                className: "bg-primary-container text-on-primary-container rounded-xl p-6 shadow-md border-l-4 border-solid border-inverse-primary mb-6",
                                children: [
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "flex items-center gap-3 mb-4",
                                        children: [
                                            jsxRuntimeExports.jsx("span", {
                                                className: "material-symbols-outlined",
                                                children: "psychology"
                                            }),
                                            jsxRuntimeExports.jsx("h3", {
                                                className: "font-label-md text-label-md uppercase tracking-wider text-white m-0",
                                                children: "Property Intelligence"
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsxs("ul", {
                                        className: "space-y-4 list-none p-0 m-0",
                                        children: [
                                            jsxRuntimeExports.jsxs("li", {
                                                className: "flex items-start gap-3",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "material-symbols-outlined text-[20px] text-primary-fixed mt-1",
                                                        children: "auto_awesome"
                                                    }),
                                                    jsxRuntimeExports.jsxs("p", {
                                                        className: "font-body-md text-body-md opacity-90 m-0 text-white/90",
                                                        children: [
                                                            "Residential assets account for ",
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "font-bold text-white",
                                                                children: `${resPct.toFixed(1)}%`
                                                            }),
                                                            " of total allocation, providing stable cash flow."
                                                        ]
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("li", {
                                                className: "flex items-start gap-3",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "material-symbols-outlined text-[20px] text-primary-fixed mt-1",
                                                        children: "info"
                                                    }),
                                                    jsxRuntimeExports.jsxs("p", {
                                                        className: "font-body-md text-body-md opacity-90 m-0 text-white/90",
                                                        children: [
                                                            "Commercial portfolio yield averages ",
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "font-bold text-white",
                                                                children: `${avgYield > 0 ? avgYield.toFixed(1) : "0"}%`
                                                            }),
                                                            ", aligned with market benchmarks."
                                                        ]
                                                    })
                                                ]
                                            })
                                        ]
                                    })
                                ]
                            }),
                            jsxRuntimeExports.jsxs("div", {
                                className: "grid grid-cols-1 md:grid-cols-2 gap-gutter",
                                children: [
                                    jsxRuntimeExports.jsxs("section", {
                                        className: "bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-solid border-outline-variant",
                                        children: [
                                            jsxRuntimeExports.jsxs("h3", {
                                                className: "font-label-md text-label-md text-on-surface-variant uppercase mb-6 flex items-center justify-between m-0",
                                                children: [
                                                    "Real Estate Allocation",
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "material-symbols-outlined text-primary cursor-pointer",
                                                        children: "info"
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex flex-col items-center gap-6",
                                                children: [
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "relative w-40 h-40",
                                                        children: [
                                                            jsxRuntimeExports.jsxs("svg", {
                                                                className: "transform -rotate-90 w-full h-full",
                                                                viewBox: "0 0 100 100",
                                                                children: [
                                                                    jsxRuntimeExports.jsx("circle", {
                                                                        cx: "50",
                                                                        cy: "50",
                                                                        fill: "transparent",
                                                                        r: "40",
                                                                        stroke: "#e1e3e0",
                                                                        strokeWidth: "12"
                                                                    }),
                                                                    jsxRuntimeExports.jsx("circle", {
                                                                        cx: "50",
                                                                        cy: "50",
                                                                        fill: "transparent",
                                                                        r: "40",
                                                                        stroke: "#004532",
                                                                        strokeDasharray: "251.2",
                                                                        strokeDashoffset: isNaN(resDash) ? "251.2" : (251.2 - resDash).toFixed(1),
                                                                        strokeWidth: "12"
                                                                    })
                                                                ]
                                                            }),
                                                            jsxRuntimeExports.jsxs("div", {
                                                                className: "absolute inset-0 flex flex-col items-center justify-center",
                                                                children: [
                                                                    jsxRuntimeExports.jsx("span", {
                                                                        className: "font-numeric-data text-headline-md text-primary font-bold",
                                                                        children: i.length
                                                                    }),
                                                                    jsxRuntimeExports.jsx("span", {
                                                                        className: "font-caption-xs text-caption-xs text-on-surface-variant",
                                                                        children: "ASSETS"
                                                                    })
                                                                ]
                                                            })
                                                        ]
                                                    }),
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "w-full space-y-2",
                                                        children: [
                                                            jsxRuntimeExports.jsxs("div", {
                                                                className: "flex justify-between items-center font-label-md text-label-md",
                                                                children: [
                                                                    jsxRuntimeExports.jsxs("span", {
                                                                        className: "flex items-center gap-2",
                                                                        children: [
                                                                            jsxRuntimeExports.jsx("div", {
                                                                                className: "w-2.5 h-2.5 rounded-full bg-primary-container"
                                                                            }),
                                                                            "Residential"
                                                                        ]
                                                                    }),
                                                                    jsxRuntimeExports.jsx("span", {
                                                                        className: "font-bold text-on-surface",
                                                                        children: `${resPct.toFixed(1)}%`
                                                                    })
                                                                ]
                                                            }),
                                                            jsxRuntimeExports.jsxs("div", {
                                                                className: "flex justify-between items-center font-label-md text-label-md",
                                                                children: [
                                                                    jsxRuntimeExports.jsxs("span", {
                                                                        className: "flex items-center gap-2",
                                                                        children: [
                                                                            jsxRuntimeExports.jsx("div", {
                                                                                className: "w-2.5 h-2.5 rounded-full bg-growth-indicator"
                                                                            }),
                                                                            "Commercial / Industrial"
                                                                        ]
                                                                    }),
                                                                    jsxRuntimeExports.jsx("span", {
                                                                        className: "font-bold text-on-surface",
                                                                        children: `${commPct.toFixed(1)}%`
                                                                    })
                                                                ]
                                                            }),
                                                            jsxRuntimeExports.jsxs("div", {
                                                                className: "flex justify-between items-center font-label-md text-label-md",
                                                                children: [
                                                                    jsxRuntimeExports.jsxs("span", {
                                                                        className: "flex items-center gap-2",
                                                                        children: [
                                                                            jsxRuntimeExports.jsx("div", {
                                                                                className: "w-2.5 h-2.5 rounded-full bg-secondary-fixed-dim"
                                                                            }),
                                                                            "Vacation / Other"
                                                                        ]
                                                                    }),
                                                                    jsxRuntimeExports.jsx("span", {
                                                                        className: "font-bold text-on-surface",
                                                                        children: `${otherPct.toFixed(1)}%`
                                                                    })
                                                                ]
                                                            })
                                                        ]
                                                    })
                                                ]
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsxs("section", {
                                        className: "bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-solid border-outline-variant flex flex-col justify-between",
                                        children: [
                                            jsxRuntimeExports.jsx("h3", {
                                                className: "font-label-md text-label-md text-on-surface-variant uppercase mb-6 m-0",
                                                children: "Portfolio Growth"
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "h-40 relative chart-gradient flex items-end justify-between px-2 gap-1.5",
                                                children: growthData.map((dItem, idx) => {
                                                    const pctHeight = maxGrowthValue > 0 ? (dItem.value / maxGrowthValue) * 90 : 10;
                                                    const barBgClasses = ["bg-primary/20", "bg-primary/20", "bg-primary/30", "bg-primary/40", "bg-primary/50", "bg-primary/60", "bg-primary/80", "bg-primary"];
                                                    const barClass = barBgClasses[idx] || "bg-primary";
                                                    return jsxRuntimeExports.jsx("div", {
                                                        style: {
                                                            height: `${pctHeight || 10}%`
                                                        },
                                                        className: `w-full ${barClass} hover:opacity-80 rounded-t-sm transition-all`,
                                                        title: `${dItem.year}: ${fmtIndianAbbr(dItem.value)}`
                                                    }, idx);
                                                })
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex justify-between mt-3 font-caption-xs text-caption-xs text-on-surface-variant px-1 opacity-60",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        children: years[0]
                                                    }),
                                                    jsxRuntimeExports.jsx("span", {
                                                        children: years[Math.floor(years.length / 2)]
                                                    }),
                                                    jsxRuntimeExports.jsx("span", {
                                                        children: years[years.length - 1]
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "mt-6 p-4 bg-surface-container rounded-lg flex justify-between items-center",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "font-label-sm text-label-sm text-on-surface-variant",
                                                        children: "Overall Growth Status"
                                                    }),
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "font-headline-md text-headline-md text-primary font-bold flex items-center",
                                                        children: [
                                                            `${gainPct > 0 ? "+" : ""}${gainPct.toFixed(1)}%`,
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "font-body-md text-body-md font-normal text-growth-indicator ml-1",
                                                                children: "↑"
                                                            })
                                                        ]
                                                    })
                                                ]
                                            })
                                        ]
                                    })
                                ]
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "flex flex-col gap-gutter",
                        children: [
                            jsxRuntimeExports.jsxs("section", {
                                className: "bg-surface-container-lowest rounded-xl p-6 shadow-sm border border-solid border-outline-variant",
                                children: [
                                    jsxRuntimeExports.jsx("h3", {
                                        className: "font-label-md text-label-md text-on-surface-variant uppercase mb-6 m-0",
                                        children: "Property Health Analysis"
                                    }),
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "space-y-4",
                                        children: [
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex flex-col gap-1",
                                                children: [
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "flex justify-between items-center",
                                                        children: [
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "font-label-md text-label-md",
                                                                children: "Diversification"
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: `font-label-sm text-label-sm ${divPct >= 70 ? "text-growth-indicator" : "text-secondary"}`,
                                                                children: divPct >= 90 ? "High" : divPct >= 60 ? "Medium" : "Low"
                                                            })
                                                        ]
                                                    }),
                                                    jsxRuntimeExports.jsx("div", {
                                                        className: "h-1 bg-surface-container rounded-full overflow-hidden",
                                                        children: jsxRuntimeExports.jsx("div", {
                                                            className: "h-full bg-growth-indicator",
                                                            style: {
                                                                width: `${divPct}%`
                                                            }
                                                        })
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex flex-col gap-1",
                                                children: [
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "flex justify-between items-center",
                                                        children: [
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "font-label-md text-label-md",
                                                                children: "Yield Performance"
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "font-label-sm text-label-sm text-growth-indicator",
                                                                children: avgYield >= 5 ? "Optimal" : avgYield >= 3 ? "Moderate" : "Low"
                                                            })
                                                        ]
                                                    }),
                                                    jsxRuntimeExports.jsx("div", {
                                                        className: "h-1 bg-surface-container rounded-full overflow-hidden",
                                                        children: jsxRuntimeExports.jsx("div", {
                                                            className: "h-full bg-growth-indicator",
                                                            style: {
                                                                width: `${yieldPct}%`
                                                            }
                                                        })
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex flex-col gap-1",
                                                children: [
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "flex justify-between items-center",
                                                        children: [
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "font-label-md text-label-md",
                                                                children: "Appreciation Rate"
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "font-label-sm text-label-sm text-on-surface-variant",
                                                                children: gainPct >= 30 ? "Strong" : gainPct >= 10 ? "Stable" : "Sluggish"
                                                            })
                                                        ]
                                                    }),
                                                    jsxRuntimeExports.jsx("div", {
                                                        className: "h-1 bg-surface-container rounded-full overflow-hidden",
                                                        children: jsxRuntimeExports.jsx("div", {
                                                            className: "h-full bg-growth-indicator",
                                                            style: {
                                                                width: `${appPct}%`
                                                            }
                                                        })
                                                    })
                                                ]
                                            })
                                        ]
                                    })
                                ]
                            }),
                            jsxRuntimeExports.jsxs("section", {
                                className: "bg-surface-container-lowest rounded-xl p-6 shadow-sm border border-solid border-outline-variant",
                                children: [
                                    jsxRuntimeExports.jsx("h3", {
                                        className: "font-label-md text-label-md text-on-surface-variant uppercase mb-6 m-0",
                                        children: "Ownership Distribution"
                                    }),
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "space-y-6",
                                        children: sortedOwners.length === 0 ? (
                                            jsxRuntimeExports.jsx("p", {
                                                className: "text-on-surface-variant font-label-md",
                                                children: "No owners assigned yet"
                                            })
                                        ) : sortedOwners.map((ownerItem, idx) => (
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "flex items-center gap-4",
                                                children: [
                                                    getOwnerAvatar(ownerItem.name),
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "flex-1",
                                                        children: [
                                                            jsxRuntimeExports.jsxs("div", {
                                                                className: "flex justify-between mb-1",
                                                                children: [
                                                                    jsxRuntimeExports.jsx("span", {
                                                                        className: "font-label-md text-label-md text-on-surface",
                                                                        children: ownerItem.name
                                                                    }),
                                                                    jsxRuntimeExports.jsx("span", {
                                                                        className: "font-numeric-data text-label-sm font-bold text-on-surface",
                                                                        children: `${ownerItem.pct.toFixed(0)}%`
                                                                    })
                                                                ]
                                                            }),
                                                            jsxRuntimeExports.jsx("div", {
                                                                className: "h-2 bg-surface-container rounded-full overflow-hidden",
                                                                children: jsxRuntimeExports.jsx("div", {
                                                                    className: `h-full ${idx === 0 ? "bg-primary-container" : idx === 1 ? "bg-surface-tint" : "bg-outline-variant"}`,
                                                                    style: {
                                                                        width: `${ownerItem.pct}%`
                                                                    }
                                                                })
                                                            })
                                                        ]
                                                    })
                                                ]
                                            }, idx)))
                                    }),
                                    jsxRuntimeExports.jsx("div", {
                                        className: "mt-8 pt-6 border-t border-solid border-outline-variant",
                                        children: jsxRuntimeExports.jsxs("p", {
                                            className: "font-label-sm text-label-sm text-on-surface-variant flex items-center gap-2 m-0",
                                            children: [
                                                jsxRuntimeExports.jsx("span", {
                                                    className: "material-symbols-outlined text-[18px]",
                                                    children: "verified"
                                                }),
                                                "Family Office Consensus: Healthy"
                                            ]
                                        })
                                    })
                                ]
                            })
                        ]
                    })
                ]
            }),
            jsxRuntimeExports.jsxs("section", {
                className: "bg-surface-container-lowest rounded-xl shadow-sm border border-solid border-outline-variant overflow-hidden mb-12",
                children: [
                    jsxRuntimeExports.jsxs("div", {
                        className: "p-6 border-b border-solid border-outline-variant flex justify-between items-center",
                        children: [
                            jsxRuntimeExports.jsx("h3", {
                                className: "font-headline-md text-headline-md text-primary m-0 font-bold",
                                children: "Property Holdings"
                            }),
                            jsxRuntimeExports.jsxs("div", {
                                className: "relative",
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant",
                                        children: "search"
                                    }),
                                    jsxRuntimeExports.jsx("input", {
                                        type: "text",
                                        className: "pl-10 pr-4 py-2 bg-surface border border-solid border-outline-variant rounded-full font-label-md text-label-md focus:ring-primary focus:border-primary outline-none",
                                        placeholder: "Search properties...",
                                        value: searchQuery,
                                        onChange: (e) => setSearchQuery(e.target.value)
                                    })
                                ]
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "overflow-x-auto",
                        children: [
                            jsxRuntimeExports.jsxs("table", {
                                className: "w-full text-left border-collapse",
                                children: [
                                    jsxRuntimeExports.jsx("thead", {
                                        className: "bg-surface",
                                        children: jsxRuntimeExports.jsxs("tr", {
                                            children: [
                                                jsxRuntimeExports.jsx("th", {
                                                    className: "p-4 font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider",
                                                    children: "Property Name"
                                                }),
                                                jsxRuntimeExports.jsx("th", {
                                                    className: "p-4 font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider",
                                                    children: "Location"
                                                }),
                                                jsxRuntimeExports.jsx("th", {
                                                    className: "p-4 font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider",
                                                    children: "Purch. Value"
                                                }),
                                                jsxRuntimeExports.jsx("th", {
                                                    className: "p-4 font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider text-right",
                                                    children: "Curr. Value"
                                                }),
                                                jsxRuntimeExports.jsx("th", {
                                                    className: "p-4 font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider text-right",
                                                    children: "Yield"
                                                }),
                                                jsxRuntimeExports.jsx("th", {
                                                    className: "p-4 font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider text-right",
                                                    children: "Status"
                                                })
                                            ]
                                        })
                                    }),
                                    jsxRuntimeExports.jsx("tbody", {
                                        className: "divide-y divide-solid divide-outline-variant",
                                        children: filteredProperties.length === 0 ? (
                                            jsxRuntimeExports.jsx("tr", {
                                                children: jsxRuntimeExports.jsx("td", {
                                                    colSpan: 6,
                                                    className: "p-8 text-center text-on-surface-variant",
                                                    children: "No properties match your search query."
                                                })
                                            })
                                        ) : filteredProperties.map((pItem) => {
                                            const yld = getRentalYield(pItem.type);
                                            const isLeased = yld > 0;
                                            return jsxRuntimeExports.jsxs("tr", {
                                                className: "hover:bg-surface-container-low transition-colors cursor-pointer",
                                                onClick: () => setSelectedProperty(pItem),
                                                children: [
                                                    jsxRuntimeExports.jsx("td", {
                                                        className: "p-4",
                                                        children: jsxRuntimeExports.jsxs("div", {
                                                            className: "flex flex-col",
                                                            children: [
                                                                jsxRuntimeExports.jsx("span", {
                                                                    className: "font-label-md text-label-md font-bold text-on-surface",
                                                                    children: pItem.propertyName
                                                                }),
                                                                jsxRuntimeExports.jsxs("span", {
                                                                    className: "font-caption-xs text-caption-xs text-on-surface-variant uppercase mt-0.5",
                                                                    children: [pItem.type, " • ", pItem.area, " ", pItem.areaUnit]
                                                                })
                                                            ]
                                                        })
                                                    }),
                                                    jsxRuntimeExports.jsx("td", {
                                                        className: "p-4 font-body-md text-body-md text-on-surface",
                                                        children: pItem.location
                                                    }),
                                                    jsxRuntimeExports.jsx("td", {
                                                        className: "p-4 font-numeric-data text-label-md text-on-surface",
                                                        children: fmtIndianAbbr(pItem.purchaseValue)
                                                    }),
                                                    jsxRuntimeExports.jsx("td", {
                                                        className: "p-4 font-numeric-data text-label-md text-right font-bold text-primary",
                                                        children: fmtIndianAbbr(pItem.marketValue)
                                                    }),
                                                    jsxRuntimeExports.jsx("td", {
                                                        className: "p-4 font-numeric-data text-label-md text-right text-growth-indicator",
                                                        children: `${(yld * 100).toFixed(1)}%`
                                                    }),
                                                    jsxRuntimeExports.jsx("td", {
                                                        className: "p-4 text-right",
                                                        children: jsxRuntimeExports.jsx("span", {
                                                            className: `px-2 py-0.5 rounded-full font-caption-xs text-caption-xs font-bold uppercase ${isLeased ? "bg-primary-fixed text-on-primary-fixed-variant" : "bg-surface-variant text-on-surface-variant"}`,
                                                            children: isLeased ? "Leased" : "Personal"
                                                        })
                                                    })
                                                ]
                                            }, pItem.id);
                                        })
                                    })
                                ]
                            })
                        ]
                    })
                ]
            }),
            jsxRuntimeExports.jsxs("section", {
                className: "bg-surface-container-lowest rounded-xl p-6 shadow-sm border border-solid border-outline-variant mb-12",
                children: [
                    jsxRuntimeExports.jsxs("div", {
                        className: "flex justify-between items-center mb-6",
                        children: [
                            jsxRuntimeExports.jsx("h3", {
                                className: "font-label-md text-label-md text-on-surface-variant uppercase m-0",
                                children: "Property Value Projection"
                            }),
                            jsxRuntimeExports.jsxs("div", {
                                className: "flex gap-2",
                                children: [
                                    jsxRuntimeExports.jsx("button", {
                                        className: "px-3 py-1 bg-primary text-on-primary font-caption-xs text-caption-xs rounded-full font-bold border-none",
                                        children: "Growth"
                                    }),
                                    jsxRuntimeExports.jsx("button", {
                                        className: "px-3 py-1 bg-surface-container text-on-surface font-caption-xs text-caption-xs rounded-full font-bold border-none",
                                        children: "Yield"
                                    })
                                ]
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "h-64 flex items-end justify-between gap-8 px-8",
                        children: [
                            jsxRuntimeExports.jsxs("div", {
                                className: "flex-1 flex flex-col items-center gap-2 group",
                                children: [
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "w-full bg-surface-container rounded-t-lg relative flex flex-col justify-end hover:shadow-lg transition-all duration-300",
                                        style: {
                                            height: `${Math.round((value5yr / maxProjValue) * 100)}%`
                                        },
                                        children: [
                                            jsxRuntimeExports.jsx("div", {
                                                className: "w-full bg-primary opacity-30 rounded-t-lg",
                                                style: {
                                                    height: `${Math.round(((value5yr - totalPortfolioValue) / value5yr) * 100)}%`
                                                }
                                            }),
                                            jsxRuntimeExports.jsx("div", {
                                                className: "w-full bg-primary",
                                                style: {
                                                    height: `${Math.round((totalPortfolioValue / value5yr) * 100)}%`
                                                }
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsx("span", {
                                        className: "font-label-sm text-label-sm text-on-surface",
                                        children: "5 Years"
                                    }),
                                    jsxRuntimeExports.jsx("span", {
                                        className: "font-numeric-data text-label-sm text-on-surface font-bold",
                                        children: fmtIndianAbbr(value5yr)
                                    })
                                ]
                            }),
                            jsxRuntimeExports.jsxs("div", {
                                className: "flex-1 flex flex-col items-center gap-2 group",
                                children: [
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "w-full bg-surface-container rounded-t-lg relative flex flex-col justify-end hover:shadow-lg transition-all duration-300",
                                        style: {
                                            height: `${Math.round((value10yr / maxProjValue) * 100)}%`
                                        },
                                        children: [
                                            jsxRuntimeExports.jsx("div", {
                                                className: "w-full bg-primary opacity-30 rounded-t-lg",
                                                style: {
                                                    height: `${Math.round(((value10yr - totalPortfolioValue) / value10yr) * 100)}%`
                                                }
                                            }),
                                            jsxRuntimeExports.jsx("div", {
                                                className: "w-full bg-primary",
                                                style: {
                                                    height: `${Math.round((totalPortfolioValue / value10yr) * 100)}%`
                                                }
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsx("span", {
                                        className: "font-label-sm text-label-sm text-on-surface",
                                        children: "10 Years"
                                    }),
                                    jsxRuntimeExports.jsx("span", {
                                        className: "font-numeric-data text-label-sm text-on-surface font-bold",
                                        children: fmtIndianAbbr(value10yr)
                                    })
                                ]
                            }),
                            jsxRuntimeExports.jsxs("div", {
                                className: "flex-1 flex flex-col items-center gap-2 group",
                                children: [
                                    jsxRuntimeExports.jsxs("div", {
                                        className: "w-full bg-surface-container rounded-t-lg relative flex flex-col justify-end hover:shadow-lg transition-all duration-300",
                                        style: {
                                            height: `${Math.round((value15yr / maxProjValue) * 100)}%`
                                        },
                                        children: [
                                            jsxRuntimeExports.jsx("div", {
                                                className: "w-full bg-primary opacity-30 rounded-t-lg",
                                                style: {
                                                    height: `${Math.round(((value15yr - totalPortfolioValue) / value15yr) * 100)}%`
                                                }
                                            }),
                                            jsxRuntimeExports.jsx("div", {
                                                className: "w-full bg-primary",
                                                style: {
                                                    height: `${Math.round((totalPortfolioValue / value15yr) * 100)}%`
                                                }
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsx("span", {
                                        className: "font-label-sm text-label-sm text-on-surface",
                                        children: "15 Years"
                                    }),
                                    jsxRuntimeExports.jsx("span", {
                                        className: "font-numeric-data text-label-sm text-on-surface font-bold",
                                        children: fmtIndianAbbr(value15yr)
                                    })
                                ]
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "mt-8 flex gap-6 text-on-surface-variant font-caption-xs text-caption-xs items-center uppercase",
                        children: [
                            jsxRuntimeExports.jsxs("div", {
                                className: "flex items-center gap-2",
                                children: [
                                    jsxRuntimeExports.jsx("div", {
                                        className: "w-3 h-3 bg-primary rounded-sm"
                                    }),
                                    "Current Value"
                                ]
                            }),
                            jsxRuntimeExports.jsxs("div", {
                                className: "flex items-center gap-2",
                                children: [
                                    jsxRuntimeExports.jsx("div", {
                                        className: "w-3 h-3 bg-primary opacity-30 rounded-sm"
                                    }),
                                    "Projected Appreciation"
                                ]
                            })
                        ]
                    })
                ]
            }),
            o && jsxRuntimeExports.jsxs(Modal, {
                title: d ? "Edit Property" : "Add Property",
                onClose: () => {
                    c(!1);
                    h(null);
                    rt([]);
                },
                wide: !0,
                children: [
                    _.length > 0 && jsxRuntimeExports.jsx("div", {
                        style: {
                            marginBottom: 16,
                            padding: 12,
                            background: theme.accentRed + "22",
                            border: `1px solid ${theme.accentRed}44`,
                            borderRadius: 8
                        },
                        children: _.map((lt, ct) => jsxRuntimeExports.jsxs("div", {
                            style: {
                                fontSize: 13,
                                color: theme.accentRed,
                                marginBottom: ct < _.length - 1 ? 4 : 0
                            },
                            children: ["• ", lt]
                        }, ct))
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "form-grid form-grid-2",
                        children: [
                            jsxRuntimeExports.jsx(Field, {
                                label: "Property Name",
                                children: jsxRuntimeExports.jsx(NoNumbersInput, {
                                    value: _e.propertyName,
                                    onChange: lt => tt("propertyName", lt),
                                    placeholder: "e.g., Home, Plot 42"
                                })
                            }),
                            jsxRuntimeExports.jsx(Field, {
                                label: "Type",
                                children: jsxRuntimeExports.jsx("select", {
                                    value: _e.type,
                                    onChange: lt => tt("type", lt.target.value),
                                    children: ["Residential", "Commercial", "Agricultural", "Industrial", "Plot/Land"].map(lt => jsxRuntimeExports.jsx("option", {
                                        children: lt
                                    }, lt))
                                })
                            }),
                            jsxRuntimeExports.jsx(Field, {
                                label: "Owner",
                                children: jsxRuntimeExports.jsx(OwnerSelect, {
                                    value: _e.owner_id,
                                    onChange: lt => tt("owner_id", lt),
                                    owners: e
                                })
                            }),
                            jsxRuntimeExports.jsx(Field, {
                                label: "Location",
                                children: jsxRuntimeExports.jsx(NoNumbersInput, {
                                    value: _e.location,
                                    onChange: lt => tt("location", lt),
                                    placeholder: "City, State"
                                })
                            }),
                            jsxRuntimeExports.jsx(Field, {
                                label: "Area",
                                children: jsxRuntimeExports.jsxs("div", {
                                    style: {
                                        display: "flex",
                                        gap: 8
                                    },
                                    children: [
                                        jsxRuntimeExports.jsx(IndianNumberInput, {
                                            value: _e.area,
                                            onChange: lt => tt("area", lt),
                                            placeholder: "1200"
                                        }),
                                        jsxRuntimeExports.jsx("select", {
                                            value: _e.areaUnit,
                                            onChange: lt => tt("areaUnit", lt.target.value),
                                            style: {
                                                width: 90
                                            },
                                            children: ["sq ft", "sq m", "acres", "cents"].map(lt => jsxRuntimeExports.jsx("option", {
                                                children: lt
                                            }, lt))
                                        })
                                    ]
                                })
                            }),
                            jsxRuntimeExports.jsx(Field, {
                                label: "Purchase Date",
                                children: jsxRuntimeExports.jsx("input", {
                                    type: "date",
                                    value: _e.purchaseDate,
                                    onChange: lt => tt("purchaseDate", lt.target.value)
                                })
                            }),
                            jsxRuntimeExports.jsx(Field, {
                                label: "Purchase Value (₹)",
                                children: jsxRuntimeExports.jsx(IndianNumberInput, {
                                    value: _e.purchaseValue,
                                    onChange: lt => tt("purchaseValue", lt),
                                    placeholder: "0.00"
                                })
                            }),
                            jsxRuntimeExports.jsx(Field, {
                                label: "Current Market Value (₹)",
                                children: jsxRuntimeExports.jsx(IndianNumberInput, {
                                    value: _e.marketValue,
                                    onChange: lt => tt("marketValue", lt),
                                    placeholder: "0.00"
                                })
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        style: {
                            display: "flex",
                            gap: 10,
                            marginTop: 20,
                            justifyContent: "flex-end"
                        },
                        children: [
                            jsxRuntimeExports.jsx("button", {
                                className: "btn btn-secondary",
                                onClick: () => {
                                    c(!1);
                                    h(null);
                                },
                                children: "Cancel"
                            }),
                            jsxRuntimeExports.jsxs("button", {
                                className: "btn btn-primary",
                                onClick: it,
                                children: [
                                    jsxRuntimeExports.jsx(Icon, {
                                        name: "save"
                                    }),
                                    " Save"
                                ]
                            })
                        ]
                    })
                ]
            }),
            selectedProperty && jsxRuntimeExports.jsxs("div", {
                className: "fixed inset-y-0 right-0 w-full max-w-md bg-surface-container-lowest shadow-2xl z-[100] transition-transform duration-300 ease-in-out border-l border-solid border-outline-variant flex flex-col translate-x-0",
                children: [
                    jsxRuntimeExports.jsxs("div", {
                        className: "p-6 border-b border-solid border-outline-variant flex items-center justify-between bg-surface-container-low",
                        children: [
                            jsxRuntimeExports.jsx("h2", {
                                className: "font-headline-md text-headline-md text-primary m-0 font-bold",
                                children: selectedProperty.propertyName
                            }),
                            jsxRuntimeExports.jsx("button", {
                                className: "p-2 hover:bg-surface-container rounded-full border-none bg-transparent cursor-pointer flex items-center",
                                onClick: () => setSelectedProperty(null),
                                children: jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined",
                                    children: "chevron_right"
                                })
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "flex-1 overflow-y-auto p-8 space-y-8 custom-scrollbar",
                        children: [
                            jsxRuntimeExports.jsx("div", {
                                className: "h-48 rounded-xl overflow-hidden shadow-sm border border-solid border-outline-variant mb-6",
                                children: jsxRuntimeExports.jsx("img", {
                                    src: `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300" viewBox="0 0 600 300"><defs><linearGradient id="pg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#002d1f"/><stop offset="100%" stop-color="#004532"/></linearGradient></defs><rect width="600" height="300" fill="url(#pg)"/><text x="50%" y="45%" dominant-baseline="middle" text-anchor="middle" font-family="-apple-system, sans-serif" font-size="28" font-weight="bold" fill="#dcfce7">Prime Real Estate Property</text><text x="50%" y="60%" dominant-baseline="middle" text-anchor="middle" font-family="-apple-system, sans-serif" font-size="14" fill="#86efac">MyCFO Private Asset Management</text></svg>')}`,
                                    alt: "Property View",
                                    className: "w-full h-full object-cover"
                                })
                            }),
                            jsxRuntimeExports.jsxs("div", {
                                className: "space-y-6",
                                children: [
                                    jsxRuntimeExports.jsxs("section", {
                                        children: [
                                            jsxRuntimeExports.jsx("span", {
                                                className: "font-caption-xs text-caption-xs uppercase text-on-surface-variant tracking-widest",
                                                children: "Performance Summary"
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "grid grid-cols-2 gap-4 mt-3",
                                                children: [
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "p-4 bg-surface-container-low rounded-lg border border-solid border-outline-variant",
                                                        children: [
                                                            jsxRuntimeExports.jsx("div", {
                                                                className: "font-caption-xs text-caption-xs text-on-surface-variant uppercase",
                                                                children: "NET YIELD"
                                                            }),
                                                            jsxRuntimeExports.jsx("div", {
                                                                className: "font-label-md text-label-md font-bold text-growth-indicator mt-1",
                                                                children: `${(getRentalYield(selectedProperty.type) * 100).toFixed(1)}%`
                                                            })
                                                        ]
                                                    }),
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "p-4 bg-surface-container-low rounded-lg border border-solid border-outline-variant",
                                                        children: [
                                                            jsxRuntimeExports.jsx("div", {
                                                                className: "font-caption-xs text-caption-xs text-on-surface-variant uppercase",
                                                                children: "TOTAL GAIN"
                                                            }),
                                                            jsxRuntimeExports.jsx("div", {
                                                                className: "font-label-md text-label-md font-bold text-primary mt-1",
                                                                children: selectedProperty.purchaseValue > 0 
                                                                    ? `${(((selectedProperty.marketValue - selectedProperty.purchaseValue) / selectedProperty.purchaseValue) * 100).toFixed(1)}%`
                                                                    : "0.0%"
                                                            })
                                                        ]
                                                    })
                                                ]
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsxs("section", {
                                        className: "space-y-4",
                                        children: [
                                            jsxRuntimeExports.jsx("span", {
                                                className: "font-caption-xs text-caption-xs uppercase text-on-surface-variant tracking-widest",
                                                children: "Key Metrics"
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "space-y-3",
                                                children: [
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "flex justify-between border-b border-solid border-outline-variant pb-2",
                                                        children: [
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "text-on-surface-variant font-label-md text-label-md",
                                                                children: "Current Valuation"
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "font-numeric-data text-numeric-data font-bold text-on-surface",
                                                                children: fmtCurr(selectedProperty.marketValue)
                                                            })
                                                        ]
                                                    }),
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "flex justify-between border-b border-solid border-outline-variant pb-2",
                                                        children: [
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "text-on-surface-variant font-label-md text-label-md",
                                                                children: "Purchase Price"
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "font-numeric-data text-numeric-data font-bold text-on-surface",
                                                                children: fmtCurr(selectedProperty.purchaseValue)
                                                            })
                                                        ]
                                                    }),
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "flex justify-between border-b border-solid border-outline-variant pb-2",
                                                        children: [
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "text-on-surface-variant font-label-md text-label-md",
                                                                children: "Total Area"
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "font-numeric-data text-numeric-data font-bold text-on-surface",
                                                                children: `${selectedProperty.area} ${selectedProperty.areaUnit}`
                                                            })
                                                        ]
                                                    }),
                                                    jsxRuntimeExports.jsxs("div", {
                                                        className: "flex justify-between border-b border-solid border-outline-variant pb-2",
                                                        children: [
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "text-on-surface-variant font-label-md text-label-md",
                                                                children: "Annual Taxes (Est.)"
                                                            }),
                                                            jsxRuntimeExports.jsx("span", {
                                                                className: "font-numeric-data text-numeric-data font-bold text-on-surface",
                                                                children: fmtCurr(selectedProperty.marketValue * 0.005)
                                                            })
                                                        ]
                                                    })
                                                ]
                                            })
                                        ]
                                    }),
                                    jsxRuntimeExports.jsxs("section", {
                                        className: "bg-surface-container-lowest p-4 rounded-lg border border-solid border-outline-variant",
                                        children: [
                                            jsxRuntimeExports.jsx("span", {
                                                className: "font-caption-xs text-caption-xs uppercase text-on-surface-variant tracking-widest",
                                                children: "Maintenance Status"
                                            }),
                                            jsxRuntimeExports.jsxs("div", {
                                                className: "mt-2 flex items-center gap-2 text-growth-indicator",
                                                children: [
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "material-symbols-outlined text-[18px]",
                                                        children: "verified_user"
                                                    }),
                                                    jsxRuntimeExports.jsx("span", {
                                                        className: "font-label-md text-label-md font-bold uppercase",
                                                        children: "Good Standing"
                                                    })
                                                ]
                                            }),
                                            jsxRuntimeExports.jsx("p", {
                                                className: "font-label-md text-label-md text-on-surface-variant mt-2 opacity-80 mb-0",
                                                children: "Last inspection completed recently. No major repairs required for the current period."
                                            })
                                        ]
                                    })
                                ]
                            })
                        ]
                    }),
                    jsxRuntimeExports.jsxs("div", {
                        className: "p-6 border-t border-solid border-outline-variant bg-surface-container-low flex gap-3 shrink-0",
                        children: [
                            jsxRuntimeExports.jsxs("button", {
                                className: "flex-1 bg-surface-container-high text-on-surface py-3 rounded-lg font-bold hover:bg-surface-variant active:scale-95 transition-all border-none cursor-pointer flex items-center justify-center gap-2",
                                onClick: () => {
                                    h(selectedProperty);
                                    et(selectedProperty);
                                    rt([]);
                                    setSelectedProperty(null);
                                    c(!0);
                                },
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-[18px]",
                                        children: "edit"
                                    }),
                                    "Edit"
                                ]
                            }),
                            jsxRuntimeExports.jsxs("button", {
                                className: "flex-1 bg-error text-on-error py-3 rounded-lg font-bold hover:bg-error/90 active:scale-95 transition-all border-none cursor-pointer flex items-center justify-center gap-2",
                                onClick: () => {
                                    b(selectedProperty.id);
                                },
                                children: [
                                    jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-[18px]",
                                        children: "delete"
                                    }),
                                    "Delete"
                                ]
                            })
                        ]
                    })
                ]
            }),
            g && jsxRuntimeExports.jsx(ConfirmDialog, {
                msg: "Delete this property?",
                onConfirm: () => nt(g),
                onCancel: () => b(null)
            })
        ]
    })
};export const LoansSection = ({
    owners: e,
    showToast: s
}) => {
    const fmtCurr = (v) => {
        if (v === undefined || v === null || isNaN(Number(v))) return '₹0';
        const num = Math.round(Number(v));
        return (num < 0 ? '-' : '') + '₹' + Math.abs(num).toLocaleString('en-IN');
    };

    const fmtDate = (d) => {
        if (!d) return '—';
        return formatDateLocalized(d, 'short');
    };

    const [i, a] = useState(() => {
        return DB.get("loans") || [];
    }), [o, c] = useState(!1), [d, h] = useState(!1), [g, b] = useState(null), [_, rt] = useState(null), [j, _e] = useState([]), [et, tt] = useState({
        "loan-1": !0,
        "loan-2": !0,
        "loan-3": !0
    }), [ot, it] = useState({}), [nt, st] = useState(() => {
        const Bt = DB.getObj("retirement_cfg", {});
        return Number(Bt.currentIncome) || Number(Bt.monthlyIncome) || 300000;
    }), [at, dt] = useState(!1), [lt, ct] = useState(""), [pt, xt] = useState(null), [Nt, Ft] = useState(!1), [_t, Ot] = useState(""), [Mt, Dt] = useState(""), [mt, bt] = useState(0);
    useEffect(() => {
        let Bt = !0;
        return (async () => {
            const mr = await fetchLiveHomeLoanRates();
            Bt && xt(mr.rates)
        })(), () => {
            Bt = !1
        }
    }, []);
    const ut = {
            owner_id: e && e.length > 0 ? e[0].id : "",
            loanType: "Home Loan",
            lender: "",
            accountNo: "",
            principal: "",
            outstanding: "",
            rate: "",
            emi: "",
            startDate: today(),
            endDate: "",
            tenure: "",
            purpose: "Real Estate",
            assetLink: "",
            coApplicant: ""
        },
        [ft, Tt] = useState(ut),
        Ct = (Bt, nr) => Tt(mr => ({
            ...mr,
            [Bt]: nr
        }));
    useEffect(() => {
        e.length === 1 && !g && !ft.owner_id && Tt(Bt => ({
            ...Bt,
            owner_id: e[0].id
        }))
    }, [e, g, ft.owner_id]);
    const gt = async () => {
        _e([]);
        const Bt = validateForm(ft, ["owner_id", "loanType", "lender", "accountNo", "principal", "outstanding", "rate", "emi", "startDate"]);
        if (!Bt.valid) {
            _e(Bt.errors), s("Please fill all required fields", "error");
            return
        }
        if (isDuplicate(i, "accountNo", ft.accountNo, g == null ? void 0 : g.id)) {
            _e(["Loan with same Account No already exists"]), s("Duplicate loan entry detected", "error");
            return
        }
        const nr = validatePositiveNumbers(ft, ["principal", "outstanding", "rate", "emi", "tenure"]);
        if (nr.length > 0) {
            _e(nr), s("Numeric values should be positive", "error");
            return
        }
        const mr = {
                ...ft,
                id: g ? g.id : genId(),
                principal: Number(ft.principal) || 0,
                outstanding: Number(ft.outstanding) || 0,
                rate: Number(ft.rate) || 0,
                emi: Number(ft.emi) || 0,
                tenure: Number(ft.tenure) || 0
            },
            Er = g ? i.map(dr => dr.id === g.id ? mr : dr) : [...i, mr];
        DB.set("loans", Er), a(Er), c(!1), b(null), _e([]), Tt(ut), s("Loan saved!", "success")
    }, Rt = Bt => {
        const nr = i.filter(mr => mr.id !== Bt);
        DB.set("loans", nr), a(nr), rt(null), c(!1), b(null), s("Record deleted", "success")
    }, ht = Bt => Number(Bt.principal) || Math.round(Number(Bt.outstanding || 0) * 1.25) || 1e6, Et = Bt => Number(Bt.tenure) || 120, Lt = i.reduce((Bt, nr) => Bt + ht(nr), 0), Ut = i.reduce((Bt, nr) => Bt + Number(nr.outstanding || 0), 0), Qt = i.reduce((Bt, nr) => Bt + Math.max(0, ht(nr) - Number(nr.outstanding || 0)), 0), Gt = Lt > 0 ? Math.round(Ut / Lt * 100) : 0, Ht = Lt > 0 ? (Qt / Lt * 100).toFixed(1) : "0.0", er = new Date().getDate(), ar = i.filter(Bt => Bt.startDate ? new Date(Bt.startDate).getDate() === er : !1).length, ur = () => {
        if (!pt) return {
            bankName: "LIC Housing Finance",
            rate: 7.15
        };
        let Bt = null,
            nr = 999;
        return Object.values(pt).forEach(mr => {
            mr.rate > 5 && mr.rate < nr && (nr = mr.rate, Bt = mr)
        }), Bt || {
            bankName: "LIC Housing Finance",
            rate: 7.15
        }
    }, Zt = Bt => {
        if (!Bt) return 0;
        try {
            const nr = new Date(Bt),
                mr = new Date;
            return Math.max(0, (mr.getFullYear() - nr.getFullYear()) * 12 + mr.getMonth() - nr.getMonth())
        } catch {
            return 0
        }
    }, gr = Bt => {
        const nr = Zt(Bt.startDate),
            mr = Et(Bt);
        return Math.max(1, mr - nr)
    }, cr = (Bt, nr, mr) => {
        if (nr <= 0) return 0;
        const Er = nr / 12 / 100,
            dr = Bt * Er * Math.pow(1 + Er, mr) / (Math.pow(1 + Er, mr) - 1);
        return Math.round(dr)
    }, rr = ur(), ir = rr.rate, pr = rr.bankName, yr = i.filter(Bt => {
        const nr = (Bt.loanType || "").toLowerCase();
        return nr.includes("home") || nr.includes("mortgage") || nr.includes("property") || nr.includes("credit line")
    }), vr = yr.reduce((Bt, nr) => Number(nr.rate) > Number((Bt == null ? void 0 : Bt.rate) || 0) ? nr : Bt, null), Sr = vr && Number(vr.rate) > ir + .25, Wt = Sr ? Math.round(Number(vr.outstanding) * (Number(vr.rate) - ir) / 100) : 0, wt = vr ? gr(vr) : 0, zt = vr ? cr(Number(vr.outstanding), ir, wt) : 0;
    vr && Math.max(0, Number(vr.emi) - zt);
    const vt = nt,
        It = i.reduce((Bt, nr) => Bt + Number(nr.emi || 0), 0),
        Jt = vt > 0 ? (It / vt * 100).toFixed(1) : "0.0",
        sr = Number(Jt) < 36 ? "EXCELLENT" : Number(Jt) <= 45 ? "GOOD" : "HIGH",
        Vt = Bt => {
            const nr = ht(Bt),
                mr = Number(Bt.emi) || 0,
                Er = Et(Bt),
                dr = Number(Bt.rate) || 0,
                Rr = mr * Er;
            return Rr > nr ? Rr - nr : nr * (dr / 100) * (Er / 12) * .5
        },
        $t = i.reduce((Bt, nr) => Bt + Vt(nr), 0),
        br = Bt => {
            const nr = ht(Bt),
                mr = Number(Bt.outstanding) || 0,
                Er = Vt(Bt),
                dr = Zt(Bt.startDate),
                Rr = Number(Bt.emi) || 0,
                Nr = Math.max(0, nr - mr),
                yt = Rr * dr - Nr;
            if (yt > 0 && yt < Er) return yt;
            const At = nr > 0 ? (nr - mr) / nr : 0;
            return Er * At
        },
        Cr = It > 0 ? (vt / It).toFixed(1) : "10.0",
        Ir = Number(Cr) > 3 ? "Low" : Number(Cr) >= 1.5 ? "Moderate" : "High";
    useEffect(() => {
        if (Nt) {
            const Bt = vr || yr[0] || i[0];
            Bt && Ot(Bt.id);
            const nr = rr;
            if (nr) {
                const mr = pt || {
                        bankofindia: {
                            bankName: "Bank of India",
                            rate: 7.1
                        },
                        lichousingfinance: {
                            bankName: "LIC Housing Finance",
                            rate: 7.15
                        },
                        statebankofindia: {
                            bankName: "State Bank of India",
                            rate: 7.25
                        },
                        hdfcbank: {
                            bankName: "HDFC Bank",
                            rate: 7.2
                        }
                    },
                    Er = Object.keys(mr).find(dr => mr[dr].bankName === nr.bankName) || Object.keys(mr)[0];
                Dt(Er), bt(nr.rate)
            }
        }
    }, [Nt, pt]);
    const Vr = (Bt, nr, mr) => {
            if (Number(mr) === 0 || !Bt) return null;
            try {
                const Er = new Date(Bt),
                    dr = new Date;
                if (nr) {
                    const Nr = new Date(nr);
                    if (dr > Nr) return null
                }
                let Rr = new Date(dr.getFullYear(), dr.getMonth(), Er.getDate());
                if (Rr < dr && Rr.setMonth(Rr.getMonth() + 1), nr) {
                    const Nr = new Date(nr);
                    if (Rr > Nr) return null
                }
                return Rr
            } catch {
                return null
            }
        },
        kr = i.map(Bt => {
            const nr = Vr(Bt.startDate, Bt.endDate, Bt.outstanding);
            return {
                ...Bt,
                nextDue: nr,
                nextDueDateStr: nr ? formatDateLocalized(nr, 'short') : null
            }
        }).filter(Bt => Bt.nextDue !== null).sort((Bt, nr) => Bt.nextDue - nr.nextDue),
        Fr = (() => {
            const Bt = [],
                nr = new Date;
            return i.forEach(mr => {
                const Er = mr.startDate ? new Date(mr.startDate).getDate() : 5,
                    dr = Number(mr.emi) || 0;
                [-2, -1, 0, 1].forEach(Rr => {
                    const Nr = new Date(nr.getFullYear(), nr.getMonth() + Rr, Er);
                    if (mr.startDate && Nr < new Date(mr.startDate) || mr.endDate && Nr > new Date(mr.endDate)) return;
                    let Br = "UPCOMING";
                    Rr < 0 ? Br = "PAID" : Rr === 0 && (Br = Nr.getDate() === nr.getDate() ? "DUE TODAY" : Nr < nr ? "PAID" : "UPCOMING"), !(Number(mr.outstanding) === 0 && Br !== "PAID") && Bt.push({
                        date: Nr,
                        dateStr: formatDateLocalized(Nr, 'short'),
                        item: mr.loanType,
                        lender: mr.lender,
                        amount: dr,
                        status: Br
                    })
                })
            }), Bt.sort((mr, Er) => Er.date - mr.date)
        })(),
        zr = Bt => {
            tt(nr => ({
                ...nr,
                [Bt]: !nr[Bt]
            }))
        },
        Dr = Bt => {
            it(nr => ({
                ...nr,
                [Bt]: !nr[Bt]
            }))
        },
        Ur = () => {
            ct(String(nt)), dt(!0)
        },
        Gr = () => {
            const Bt = Number(String(lt).replace(/[^0-9.]/g, ""));
            if (isNaN(Bt) || Bt <= 0) {
                s("Please enter a valid positive number", "error");
                return
            }
            st(Bt);
            const nr = DB.getObj("retirement_cfg", {});
            nr.monthlyIncome = Bt, DB.setObj("retirement_cfg", nr), dt(!1), s("Monthly income updated successfully", "success")
        },
        Wr = Bt => {
            b(Bt), Tt(Bt), _e([]), c(!0)
        },
        jr = () => {
            b(null), Tt(ut), _e([]), c(!0)
        },
        wr = () => {
            const Bt = i.map(Er => ({
                    "Loan Type": Er.loanType || "",
                    Lender: Er.lender || "",
                    "Account / Loan No": Er.accountNo || "",
                    "Principal Amount ($)": Number(Er.principal) || 0,
                    "Outstanding Amount ($)": Number(Er.outstanding) || 0,
                    "Interest Rate (%)": Number(Er.rate) || 0,
                    "EMI ($)": Number(Er.emi) || 0,
                    "Tenure (months)": Number(Er.tenure) || 0,
                    "Start Date": Er.startDate || "",
                    "End Date": Er.endDate || "",
                    Purpose: Er.purpose || "",
                    "Asset/Property Link": Er.assetLink || "",
                    "Co-applicant": Er.coApplicant || "",
                    Owner: ownerName(Er.owner_id, e)
                })),
                nr = utils.json_to_sheet(Bt),
                mr = utils.book_new();
            utils.book_append_sheet(mr, nr, "Loans"), writeFileSync(mr, `loans_report_${today()}.xlsx`), s("Loans report exported to Excel successfully", "success")
        },
        Or = (Bt, nr) => {
            if (nr && (nr.imported !== void 0 || nr.updated !== void 0)) DB.set("loans", Bt), a(Bt), s(`Imported ${nr.imported} new, updated ${nr.updated} records!`, "success");
            else {
                const mr = [...i, ...Bt];
                DB.set("loans", mr), a(mr), s(`${Bt.length} loans imported!`, "success")
            }
        },
        Tr = [{
            key: "loanType",
            label: "Loan Type",
            example: "Home Loan"
        }, {
            key: "lender",
            label: "Lender",
            example: "HDFC Bank"
        }, {
            key: "accountNo",
            label: "Account / Loan No",
            example: "HL-98765432"
        }, {
            key: "principal",
            label: "Principal Amount",
            example: "5000000"
        }, {
            key: "outstanding",
            label: "Outstanding Amount",
            example: "4200000"
        }, {
            key: "rate",
            label: "Interest Rate (%)",
            example: "8.75"
        }, {
            key: "emi",
            label: "EMI Amount",
            example: "45000"
        }, {
            key: "tenure",
            label: "Tenure (months)",
            example: "240"
        }, {
            key: "startDate",
            label: "Start Date",
            example: "2022-04-01"
        }, {
            key: "endDate",
            label: "End Date",
            example: "2042-04-01"
        }, {
            key: "purpose",
            label: "Purpose",
            example: "Real Estate"
        }, {
            key: "assetLink",
            label: "Asset/Property Link",
            example: "Manhattan Penthouse"
        }, {
            key: "coApplicant",
            label: "Co-applicant",
            example: "Eleanor Sterling (Spouse)"
        }];
    return jsxRuntimeExports.jsxs("div", {
        className: "w-full",
        children: [jsxRuntimeExports.jsxs("div", {
            className: "flex flex-col md:flex-row justify-between items-end mb-8 gap-6",
            children: [jsxRuntimeExports.jsxs("div", {
                children: [jsxRuntimeExports.jsx("h1", {
                    className: "font-display-lg text-display-lg text-primary mb-2",
                    children: "Loans Management"
                }), jsxRuntimeExports.jsx("p", {
                    className: "font-body-lg text-body-lg text-on-surface-variant",
                    children: "Strategic liability oversight and amortization intelligence."
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "flex gap-4",
                children: [jsxRuntimeExports.jsxs("button", {
                    onClick: wr,
                    className: "flex items-center gap-2 px-6 py-3 bg-white border border-outline-variant text-primary rounded-lg font-label-md hover:bg-surface-container-low transition-all",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined",
                        children: "download"
                     }), " Export Report"]
                }), jsxRuntimeExports.jsxs("button", {
                    onClick: jr,
                    className: "flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-lg font-label-md hover:opacity-90 transition-all",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined",
                        children: "add"
                    }), " Add Credit Line"]
                })]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "grid grid-cols-1 md:grid-cols-3 gap-gutter mb-section-gap",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "bg-white border border-outline-variant rounded-xl p-8 shadow-[0_2px_4px_rgba(0,0,0,0.02)] transition-all hover:translate-y-[-2px]",
                children: [jsxRuntimeExports.jsx("p", {
                    className: "font-label-sm text-label-sm text-on-surface-variant uppercase mb-2",
                    children: "Total Sanctioned"
                }), jsxRuntimeExports.jsx("p", {
                    className: "font-display-lg text-display-lg text-on-surface",
                    children: fmtCurr(Lt)
                }), jsxRuntimeExports.jsxs("div", {
                    className: "mt-4 flex items-center text-secondary font-label-md",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-[20px] mr-1 font-medium",
                        children: "analytics"
                    }), jsxRuntimeExports.jsxs("span", {
                        children: [Gt, "% Portfolio Utilization"]
                    })]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-white border border-outline-variant rounded-xl p-8 shadow-[0_2px_4px_rgba(0,0,0,0.02)] transition-all hover:translate-y-[-2px]",
                children: [jsxRuntimeExports.jsx("p", {
                    className: "font-label-sm text-label-sm text-on-surface-variant uppercase mb-2",
                    children: "Total Paid"
                }), jsxRuntimeExports.jsx("p", {
                    className: "font-display-lg text-display-lg text-primary",
                    children: fmtCurr(Qt)
                }), jsxRuntimeExports.jsxs("div", {
                    className: `mt-4 flex items-center font-label-md ${Lt > 0 ? "text-primary" : "text-on-surface-variant"}`,
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-[20px] mr-1 font-medium",
                        children: Lt > 0 ? "task_alt" : "credit_card_off"
                    }), jsxRuntimeExports.jsx("span", {
                        children: Lt > 0 ? `${((Qt / Lt) * 100).toFixed(1)}% Principal Amortized` : "No Active Liabilities"
                    })]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-white border border-outline-variant rounded-xl p-8 shadow-[0_2px_4px_rgba(0,0,0,0.02)] transition-all hover:translate-y-[-2px]",
                children: [jsxRuntimeExports.jsx("p", {
                    className: "font-label-sm text-label-sm text-on-surface-variant uppercase mb-2",
                    children: "Outstanding Balance"
                }), jsxRuntimeExports.jsx("p", {
                    className: "font-display-lg text-display-lg text-on-surface",
                    children: fmtCurr(Ut)
                }), jsxRuntimeExports.jsxs("div", {
                    className: "mt-4 flex items-center text-error font-label-md",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-[20px] mr-1 font-medium",
                        children: "notification_important"
                    }), jsxRuntimeExports.jsx("span", {
                        children: ar > 0 ? `${ar} EMI${ar===1?"":"s"} Due Today` : "No EMIs Due Today"
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "grid grid-cols-12 gap-gutter",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "col-span-12 lg:col-span-8 flex flex-col gap-8",
                children: [i.length > 0 && jsxRuntimeExports.jsxs("section", {
                    className: "mb-2 animate-in fade-in slide-in-from-bottom-4 duration-500",
                    children: [jsxRuntimeExports.jsxs("h2", {
                        className: "font-headline-md text-headline-md text-on-surface flex items-center gap-3 mb-4",
                        children: [jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-primary",
                            children: "insights"
                        }), "Intelligence Alert"]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "bg-white border-l-4 border-l-primary-container border-y border-r border-outline-variant rounded-lg p-6 shadow-sm flex flex-col md:flex-row items-center gap-6",
                        children: [jsxRuntimeExports.jsx("div", {
                            className: "w-12 h-12 bg-primary-fixed/30 flex items-center justify-center rounded-full flex-shrink-0",
                            children: jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined text-primary text-[28px]",
                                children: "auto_awesome"
                            })
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "flex-1",
                            children: [jsxRuntimeExports.jsx("h3", {
                                className: "font-headline-md text-[20px] text-primary mb-1",
                                children: "AI Refinancing Intelligence"
                            }), jsxRuntimeExports.jsx("p", {
                                className: "text-on-surface-variant font-body-md",
                                children: Sr ? jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, {
                                    children: ["Market Alert: ", jsxRuntimeExports.jsx("strong", {
                                        children: pr
                                    }), " is currently offering starting rates at ", jsxRuntimeExports.jsxs("strong", {
                                        children: [ir, "% p.a."]
                                    }), " on Home Loans. Shifting your ", jsxRuntimeExports.jsx("strong", {
                                        children: vr.lender
                                    }), " loan could save you approximately ", jsxRuntimeExports.jsx("span", {
                                        className: "font-bold text-primary",
                                        children: fmtCurr(Wt)
                                    }), " in annual interest."]
                                }) : yr.length > 0 ? jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, {
                                    children: ["Your home loan rates are highly competitive. Top market lender ", jsxRuntimeExports.jsx("strong", {
                                        children: pr
                                    }), " starts at ", jsxRuntimeExports.jsxs("strong", {
                                        children: [ir, "% p.a."]
                                    }), " View comparison to analyze your portfolio and run real-time simulations."]
                                }) : jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, {
                                    children: ["No home loan or mortgage detected in your active credit lines. Real-time market rates for home loans start at ", jsxRuntimeExports.jsxs("strong", {
                                        children: [ir, "% p.a."]
                                    }), " (offered by ", pr, "). Open the comparison tool to simulate a new loan."]
                                })
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "mt-2 flex items-center gap-1.5 text-xs text-on-surface-variant",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"
                                }), jsxRuntimeExports.jsx("span", {
                                    className: "font-semibold text-emerald-800",
                                    children: "Live rates synchronized from Google/Paisabazaar"
                                })]
                            })]
                        }), jsxRuntimeExports.jsx("div", {
                            className: "flex-shrink-0",
                            children: jsxRuntimeExports.jsx("button", {
                                onClick: () => Ft(!0),
                                className: "px-6 py-2 border border-primary text-primary rounded-lg font-label-md hover:bg-surface-container-low transition-all whitespace-nowrap",
                                children: "View Comparison"
                            })
                        })]
                    })]
                }), jsxRuntimeExports.jsxs("h2", {
                    className: "font-headline-md text-headline-md text-on-surface flex items-center gap-3 mt-4",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-primary",
                        children: "account_balance_wallet"
                    }), "Active Portfolio"]
                }), i.length === 0 ? jsxRuntimeExports.jsxs("div", {
                    className: "empty-state",
                    children: [jsxRuntimeExports.jsx("div", {
                        className: "empty-icon",
                        children: "📂"
                    }), jsxRuntimeExports.jsx("div", {
                        className: "empty-text",
                        children: "No active loans"
                    }), jsxRuntimeExports.jsx("div", {
                        className: "empty-sub",
                        children: 'Click "Add Credit Line" to get started'
                    })]
                }) : i.map(Bt => {
                    var Br;
                    const nr = et[Bt.id] !== !1,
                        mr = !!ot[Bt.id],
                        Er = ht(Bt),
                        dr = Et(Bt),
                        Rr = Er > 0 ? Math.round(Number(Bt.outstanding) / Er * 100) : 0,
                        Nr = Bt.loanType && (Bt.loanType.toLowerCase().includes("mortgage") || Bt.loanType.toLowerCase().includes("home"));
                     return jsxRuntimeExports.jsxs("div", {
                        className: "bg-white border border-outline-variant rounded-xl overflow-hidden shadow-[0_2px_4px_rgba(0,0,0,0.02)]",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "p-8 border-b border-outline-variant",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex justify-between items-center mb-6 cursor-pointer group/header",
                                onClick: () => zr(Bt.id),
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "flex gap-4",
                                    children: [jsxRuntimeExports.jsx("div", {
                                        className: `w-12 h-12 flex items-center justify-center rounded-lg ${Nr?"bg-primary-fixed text-primary":"bg-secondary-container text-on-secondary-container"}`,
                                        children: jsxRuntimeExports.jsx("span", {
                                            className: "material-symbols-outlined font-medium text-[24px]",
                                            children: Nr ? "domain" : "directions_car"
                                        })
                                    }), jsxRuntimeExports.jsxs("div", {
                                        children: [jsxRuntimeExports.jsx("h3", {
                                            className: "font-headline-md text-headline-md",
                                            children: Bt.loanType
                                        }), jsxRuntimeExports.jsxs("p", {
                                            className: "font-label-md text-label-md text-on-surface-variant",
                                            children: [Bt.lender, " • ", Bt.accountNo]
                                        })]
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex items-center gap-4",
                                    children: [jsxRuntimeExports.jsxs("div", {
                                        className: "hidden md:flex flex-col items-end",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: `px-3 py-1 rounded-full text-label-sm font-label-sm mb-2 ${Nr?"bg-primary-container text-on-primary-container":"bg-surface-variant text-on-surface-variant"}`,
                                            children: Nr ? "Secured" : "Unsecured"
                                        }), Bt.assetLink && jsxRuntimeExports.jsxs("span", {
                                            className: "text-primary font-label-sm flex items-center gap-1 hover:underline",
                                            children: [jsxRuntimeExports.jsx("span", {
                                                className: "material-symbols-outlined text-[14px] font-medium",
                                                children: "link"
                                            }), " ", Bt.assetLink]
                                        })]
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-on-surface-variant transition-transform duration-300",
                                        style: { transform: nr ? "rotate(0deg)" : "rotate(180deg)" },
                                        children: "expand_less"
                                    })]
                                })]
                            }), nr && jsxRuntimeExports.jsxs("div", {
                                className: "overflow-hidden transition-[max-height] duration-300 ease-in-out",
                                style: { maxHeight: nr ? "1000px" : "0px" },
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "grid grid-cols-3 gap-6 mb-8",
                                    children: [jsxRuntimeExports.jsxs("div", {
                                        children: [jsxRuntimeExports.jsx("p", {
                                            className: "font-label-sm text-label-sm text-on-surface-variant uppercase mb-1",
                                            children: "Balance"
                                        }), jsxRuntimeExports.jsx("p", {
                                            className: "font-numeric-data text-numeric-data text-primary font-bold",
                                            children: fmtCurr(Bt.outstanding)
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        children: [jsxRuntimeExports.jsx("p", {
                                            className: "font-label-sm text-label-sm text-on-surface-variant uppercase mb-1",
                                            children: "Sanctioned"
                                        }), jsxRuntimeExports.jsx("p", {
                                            className: "font-numeric-data text-numeric-data text-on-surface",
                                            children: fmtCurr(Er)
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        children: [jsxRuntimeExports.jsx("p", {
                                            className: "font-label-sm text-label-sm text-on-surface-variant uppercase mb-1",
                                            children: "Tenure"
                                        }), jsxRuntimeExports.jsx("p", {
                                            className: "font-numeric-data text-numeric-data text-on-surface",
                                            children: dr % 12 === 0 ? `${dr/12} Years` : `${dr} Months`
                                        })]
                                    })]
                                }), jsxRuntimeExports.jsx("div", {
                                    className: "h-1 bg-surface-container rounded-full overflow-hidden mb-8",
                                    children: jsxRuntimeExports.jsx("div", {
                                        className: "h-full bg-primary",
                                        style: {
                                            width: `${Rr}%`
                                        }
                                    })
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "grid grid-cols-2 md:grid-cols-4 gap-6",
                                    children: [jsxRuntimeExports.jsxs("div", {
                                        className: "flex flex-col",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "text-label-sm text-on-surface-variant",
                                            children: "EMI"
                                        }), jsxRuntimeExports.jsxs("span", {
                                            className: "font-label-md font-semibold text-on-surface",
                                            children: [fmtCurr(Bt.emi), " /mo"]
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex flex-col",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "text-label-sm text-on-surface-variant",
                                            children: "Rate"
                                        }), jsxRuntimeExports.jsxs("span", {
                                            className: "font-label-md font-semibold text-on-surface",
                                            children: [Bt.rate, "% (Float)"]
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex flex-col",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "text-label-sm text-on-surface-variant",
                                            children: "Next Due"
                                        }), jsxRuntimeExports.jsx("span", {
                                            className: "font-label-md font-semibold text-on-surface",
                                            children: fmtDate(Vr(Bt.startDate, Bt.endDate, Bt.outstanding))
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "flex flex-col",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "text-label-sm text-on-surface-variant",
                                            children: "Purpose"
                                        }), jsxRuntimeExports.jsx("span", {
                                            className: "font-label-md font-semibold text-on-surface",
                                            children: Bt.purpose
                                        })]
                                    })]
                                })]
                            })]
                        }), nr && jsxRuntimeExports.jsx("div", {
                            className: `disclosure-content px-8 bg-surface-container-low ${mr ? "open" : ""}`,
                            children: jsxRuntimeExports.jsx("div", {
                                className: "py-8 border-t border-outline-variant/30",
                                children: Nr ? jsxRuntimeExports.jsxs("div", {
                                    className: "grid grid-cols-2 gap-8",
                                    children: [jsxRuntimeExports.jsxs("div", {
                                        children: [jsxRuntimeExports.jsx("h4", {
                                            className: "font-label-md text-primary mb-4 uppercase tracking-wider",
                                            children: "Details"
                                        }), jsxRuntimeExports.jsxs("div", {
                                            className: "space-y-3 text-sm",
                                            children: [jsxRuntimeExports.jsxs("div", {
                                                className: "flex justify-between",
                                                children: [jsxRuntimeExports.jsx("span", {
                                                    className: "text-on-surface-variant font-medium",
                                                    children: "Co-applicant"
                                                }), jsxRuntimeExports.jsx("span", {
                                                    className: "font-semibold text-on-surface",
                                                    children: Bt.coApplicant || "Eleanor Sterling (Spouse)"
                                                })]
                                            }), jsxRuntimeExports.jsxs("div", {
                                                className: "flex justify-between",
                                                children: [jsxRuntimeExports.jsx("span", {
                                                    className: "text-on-surface-variant font-medium",
                                                    children: "App. Date"
                                                }), jsxRuntimeExports.jsx("span", {
                                                    className: "font-semibold text-on-surface",
                                                    children: fmtDate(Bt.startDate)
                                                })]
                                            }), jsxRuntimeExports.jsxs("div", {
                                                className: "flex justify-between",
                                                children: [jsxRuntimeExports.jsx("span", {
                                                    className: "text-on-surface-variant font-medium",
                                                    children: "Frequency"
                                                }), jsxRuntimeExports.jsx("span", {
                                                    className: "font-semibold text-on-surface",
                                                    children: "Monthly"
                                                })]
                                            })]
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        children: [jsxRuntimeExports.jsx("h4", {
                                            className: "font-label-md text-primary mb-4 uppercase tracking-wider",
                                            children: "Interest Info"
                                        }), jsxRuntimeExports.jsxs("div", {
                                            className: "space-y-3 text-sm",
                                            children: [jsxRuntimeExports.jsxs("div", {
                                                className: "flex justify-between",
                                                children: [jsxRuntimeExports.jsx("span", {
                                                    className: "text-on-surface-variant font-medium",
                                                    children: "Total Interest"
                                                }), jsxRuntimeExports.jsx("span", {
                                                    className: "font-semibold text-on-surface",
                                                    children: fmtCurr(Vt(Bt))
                                                })]
                                            }), jsxRuntimeExports.jsxs("div", {
                                                className: "flex justify-between",
                                                children: [jsxRuntimeExports.jsx("span", {
                                                    className: "text-on-surface-variant font-medium",
                                                    children: "Paid Interest"
                                                }), jsxRuntimeExports.jsx("span", {
                                                    className: "font-semibold text-on-surface",
                                                    children: fmtCurr(br(Bt))
                                                })]
                                            }), jsxRuntimeExports.jsxs("div", {
                                                className: "flex justify-between",
                                                children: [jsxRuntimeExports.jsx("span", {
                                                    className: "text-on-surface-variant font-medium",
                                                    children: "Bench. Rate"
                                                }), jsxRuntimeExports.jsx("span", {
                                                    className: "font-semibold text-on-surface",
                                                    children: "MCLR + 0.4%"
                                                })]
                                            })]
                                        })]
                                    })]
                                }) : jsxRuntimeExports.jsxs("div", {
                                    children: [jsxRuntimeExports.jsx("h4", {
                                        className: "font-label-md text-primary mb-4 uppercase tracking-wider",
                                        children: "Asset Valuation"
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "grid grid-cols-3 gap-6",
                                        children: [jsxRuntimeExports.jsxs("div", {
                                            className: "p-4 bg-white border border-outline-variant rounded-lg",
                                            children: [jsxRuntimeExports.jsx("p", {
                                                className: "text-label-sm text-on-surface-variant mb-1",
                                                children: "Purchase Price"
                                            }), jsxRuntimeExports.jsx("p", {
                                                className: "font-bold text-on-surface",
                                                children: fmtCurr(Er * 1.15)
                                            })]
                                        }), jsxRuntimeExports.jsxs("div", {
                                            className: "p-4 bg-white border border-outline-variant rounded-lg",
                                            children: [jsxRuntimeExports.jsx("p", {
                                                className: "text-label-sm text-on-surface-variant mb-1",
                                                children: "Current Value"
                                            }), jsxRuntimeExports.jsx("p", {
                                                className: "font-bold text-on-surface",
                                                children: fmtCurr(Er * .85)
                                            })]
                                        }), jsxRuntimeExports.jsxs("div", {
                                            className: "p-4 bg-white border border-outline-variant rounded-lg",
                                            children: [jsxRuntimeExports.jsx("p", {
                                                className: "text-label-sm text-on-surface-variant mb-1",
                                                children: "LTV Ratio"
                                            }), jsxRuntimeExports.jsx("p", {
                                                className: "font-bold text-secondary",
                                                children: [Math.round(Number(Bt.outstanding) / (Er * .85) * 100), "%"]
                                            })]
                                        })]
                                    })]
                                })
                            })
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "px-8 py-4 bg-surface-container-low flex justify-between items-center border-t border-outline-variant",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "text-label-sm text-on-surface-variant italic",
                                children: Nr ? `Co-applicant: ${Bt.coApplicant||"Eleanor Sterling (Spouse)"}` : `Individual Applicant: ${Bt.coApplicant||"Sterling J."}`
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex gap-4",
                                children: [jsxRuntimeExports.jsx("button", {
                                    className: "text-primary font-label-md hover:underline",
                                    onClick: () => Wr(Bt),
                                    children: "Edit"
                                }), nr && jsxRuntimeExports.jsx("button", {
                                    className: "bg-primary text-white px-4 py-2 rounded-lg text-label-md hover:opacity-90 transition-all",
                                    onClick: () => Dr(Bt.id),
                                    children: mr ? "Hide Details" : "View Details"
                                })]
                            })]
                        })]
                    }, Bt.id)
                })]
            }), jsxRuntimeExports.jsxs("aside", {
                className: "col-span-12 lg:col-span-4 flex flex-col gap-8",
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "bg-white border border-outline-variant rounded-xl p-8 shadow-[0_2px_4px_rgba(0,0,0,0.02)]",
                    children: [jsxRuntimeExports.jsx("h3", {
                        className: "font-headline-md text-headline-md mb-6",
                        children: "EMI Schedule"
                    }), kr.length === 0 ? jsxRuntimeExports.jsx("p", {
                        className: "text-label-sm text-on-surface-variant font-medium",
                        children: "No upcoming EMI payments"
                    }) : jsxRuntimeExports.jsx("div", {
                        className: "space-y-8 relative before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[2px] before:bg-outline-variant",
                        children: kr.slice(0, 3).map((Bt, nr) => {
                            const mr = new Date(Bt.nextDue).getDate() === new Date().getDate();
                            const isFirst = nr === 0;
                            return jsxRuntimeExports.jsxs("div", {
                                className: `relative pl-8 ${nr>0?"opacity-60":""}`,
                                children: [jsxRuntimeExports.jsx("div", {
                                    className: `absolute left-0 top-1 w-6 h-6 rounded-full flex items-center justify-center z-10 ${isFirst?(mr?"bg-error text-white":"bg-primary text-white"):"bg-surface-container text-on-surface-variant"}`,
                                    children: jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined text-[14px] font-medium",
                                        children: mr ? "notification_important" : (isFirst ? "calendar_today" : "event")
                                    })
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex justify-between items-start",
                                    children: [jsxRuntimeExports.jsxs("div", {
                                        children: [jsxRuntimeExports.jsx("p", {
                                            className: "font-label-md font-bold text-on-surface",
                                            children: Bt.nextDueDateStr
                                        }), jsxRuntimeExports.jsxs("p", {
                                            className: "text-label-sm text-on-surface-variant",
                                            children: [Bt.loanType, " EMI"]
                                        })]
                                    }), jsxRuntimeExports.jsx("span", {
                                        className: "font-numeric-data text-numeric-data",
                                        children: fmtCurr(Bt.emi)
                                    })]
                                })]
                            }, Bt.id)
                        })
                    }), jsxRuntimeExports.jsx("button", {
                        className: "w-full mt-8 text-primary font-label-md hover:underline",
                        onClick: () => h(!0),
                        children: "View Full Calendar"
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "bg-white border border-outline-variant rounded-xl p-8 shadow-[0_2px_4px_rgba(0,0,0,0.02)]",
                    children: [jsxRuntimeExports.jsx("h3", {
                        className: "font-headline-md text-headline-md mb-6",
                        children: "Health Indices"
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-6",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "flex justify-between items-end border-b border-outline-variant pb-4 relative group cursor-help",
                            children: [jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("p", {
                                    className: "text-label-sm text-on-surface-variant mb-1",
                                    children: "Debt-to-Income Ratio"
                                }), jsxRuntimeExports.jsx("p", {
                                    className: "font-numeric-data text-numeric-data",
                                    children: [Jt, "%"]
                                })]
                            }), jsxRuntimeExports.jsx("span", {
                                className: `text-primary font-label-sm font-bold bg-primary-fixed px-2 py-0.5 rounded`,
                                children: sr
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "absolute bottom-full left-0 mb-2 w-64 p-3 bg-on-surface text-white text-label-sm rounded-lg shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-20",
                                children: ["Calculation: Total Monthly Debt Payments (", fmtCurr(It), ") ÷ Gross Monthly Income (", fmtCurr(vt), "). Targets under 36% for prime liquidity status."]
                            })]
                        }), jsxRuntimeExports.jsx("div", {
                            className: "flex justify-between items-end border-b border-outline-variant pb-4",
                            children: jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("p", {
                                    className: "text-label-sm text-on-surface-variant mb-1",
                                    children: "Total Interest Payable"
                                }), jsxRuntimeExports.jsx("p", {
                                    className: "font-numeric-data text-numeric-data",
                                    children: fmtCurr($t)
                                })]
                            })
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "flex justify-between items-end border-b border-outline-variant pb-4 relative group cursor-help",
                            children: [jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("p", {
                                    className: "text-label-sm text-on-surface-variant mb-1",
                                    children: "Effective Loan Burden"
                                }), jsxRuntimeExports.jsx("p", {
                                    className: "font-numeric-data text-numeric-data",
                                    children: Ir
                                })]
                            }), jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined text-primary",
                                style: {
                                    fontVariationSettings: "'FILL' 1"
                                },
                                children: "verified"
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "absolute bottom-full right-0 mb-2 w-64 p-3 bg-on-surface text-white text-label-sm rounded-lg shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-20",
                                children: ["Based on your debt-servicing coverage ratio (DSCR) of ", Cr, "x. Indicates ", Number(Cr) > 2 ? "high" : "moderate", " resilience to rate fluctuations."]
                            })]
                        })]
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: `fixed inset-0 z-[100] drawer ${o?"open":""}`,
            children: [jsxRuntimeExports.jsx("div", {
                className: "absolute inset-0 bg-black/20 backdrop-blur-sm drawer-backdrop",
                onClick: () => c(!1)
            }), jsxRuntimeExports.jsxs("div", {
                className: "absolute top-0 right-0 h-full w-full max-w-[500px] bg-white shadow-2xl drawer-panel flex flex-col",
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "p-6 border-b border-[#ecefeb] flex justify-between items-center bg-[#f1f4f0]",
                    children: [jsxRuntimeExports.jsx("h2", {
                        className: "text-lg font-bold text-[#004532]",
                        children: g ? "Edit Loan Details" : "Add New Credit Line"
                    }), jsxRuntimeExports.jsx("button", {
                        className: "p-2 hover:bg-[#ecefeb] rounded-full btn-ghost flex items-center",
                        onClick: () => c(!1),
                        children: jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined",
                            children: "close"
                        })
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "flex-1 overflow-y-auto p-8 space-y-6 scrollbar-hide",
                    children: [j.length > 0 && jsxRuntimeExports.jsx("div", {
                        style: {
                            padding: 12,
                            background: theme.accentRed + "22",
                            border: `1px solid ${theme.accentRed}44`,
                            borderRadius: 8,
                            marginBottom: 16
                        },
                        children: j.map((Bt, nr) => jsxRuntimeExports.jsxs("div", {
                            style: {
                                fontSize: 13,
                                color: theme.accentRed,
                                fontWeight: 500
                            },
                            children: ["• ", Bt]
                        }, nr))
                    }), !g && jsxRuntimeExports.jsxs("div", {
                        className: "p-4 bg-[#f1f4f0] border border-[rgba(111,121,115,0.2)] rounded-lg mb-4 flex flex-col gap-2",
                        children: [jsxRuntimeExports.jsx("p", {
                            className: "text-xs font-bold text-[#004532] uppercase tracking-wider",
                            children: "Bulk Import from CSV"
                        }), jsxRuntimeExports.jsx(ExcelImportBtn, {
                            onImport: (Bt, nr) => {
                                Or(Bt, nr), c(!1)
                            },
                            fields: Tr,
                            sectionName: "Loans",
                            owners: e,
                            existingData: i,
                            uniqueKey: "accountNo"
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                            children: "Loan Type"
                        }), jsxRuntimeExports.jsx("select", {
                            className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                            value: ft.loanType,
                            onChange: Bt => Ct("loanType", Bt.target.value),
                            children: ["Home Loan", "Commercial Mortgage", "Car Loan", "Luxury Vehicle Loan", "Personal Loan", "Education Loan", "Business Loan", "Gold Loan", "Loan Against Property"].map(Bt => jsxRuntimeExports.jsx("option", {
                                children: Bt
                            }, Bt))
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                            children: "Bank Name / Lender"
                        }), jsxRuntimeExports.jsx(NoNumbersInput, {
                            className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                            value: ft.lender,
                            onChange: Bt => Ct("lender", Bt),
                            placeholder: "Lender Institution"
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                            children: "Owner"
                        }), jsxRuntimeExports.jsx(OwnerSelect, {
                            value: ft.owner_id,
                            onChange: Bt => Ct("owner_id", Bt),
                            owners: e
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                            children: "Account / Loan No."
                        }), jsxRuntimeExports.jsx("input", {
                            className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                            value: ft.accountNo,
                            onChange: Bt => Ct("accountNo", Bt.target.value),
                            placeholder: "e.g. **** 8291"
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                                children: "Sanction Amount (₹)"
                            }), jsxRuntimeExports.jsx(IndianNumberInput, {
                                className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                                value: ft.principal,
                                onChange: Bt => Ct("principal", Bt),
                                placeholder: "0.00"
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                                children: "Outstanding (₹)"
                            }), jsxRuntimeExports.jsx(IndianNumberInput, {
                                className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                                value: ft.outstanding,
                                onChange: Bt => Ct("outstanding", Bt),
                                placeholder: "0.00"
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                                children: "Interest Rate (%)"
                            }), jsxRuntimeExports.jsx(IndianNumberInput, {
                                className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                                value: ft.rate,
                                onChange: Bt => Ct("rate", Bt),
                                placeholder: "8.5"
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                                children: "EMI (₹)"
                            }), jsxRuntimeExports.jsx(IndianNumberInput, {
                                className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                                value: ft.emi,
                                onChange: Bt => Ct("emi", Bt),
                                placeholder: "0.00"
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                                children: "Tenure (months)"
                            }), jsxRuntimeExports.jsx(IndianNumberInput, {
                                className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                                value: ft.tenure,
                                onChange: Bt => Ct("tenure", Bt),
                                placeholder: "120"
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                                children: "Purpose"
                            }), jsxRuntimeExports.jsxs("select", {
                                className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                                value: ft.purpose,
                                onChange: Bt => Ct("purpose", Bt.target.value),
                                children: [jsxRuntimeExports.jsx("option", {
                                    children: "Real Estate"
                                }), jsxRuntimeExports.jsx("option", {
                                    children: "Asset Purchase"
                                }), jsxRuntimeExports.jsx("option", {
                                    children: "Purchase"
                                }), jsxRuntimeExports.jsx("option", {
                                    children: "Business Expansion"
                                }), jsxRuntimeExports.jsx("option", {
                                    children: "Other"
                                })]
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                                children: "Start Date"
                            }), jsxRuntimeExports.jsx("input", {
                                type: "date",
                                className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                                value: ft.startDate,
                                onChange: Bt => Ct("startDate", Bt.target.value)
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                                children: "End Date"
                            }), jsxRuntimeExports.jsx("input", {
                                type: "date",
                                className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                                value: ft.endDate,
                                onChange: Bt => Ct("endDate", Bt.target.value)
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                            children: "Asset / Property Link"
                        }), jsxRuntimeExports.jsx("input", {
                            className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                            value: ft.assetLink,
                            onChange: Bt => Ct("assetLink", Bt.target.value),
                            placeholder: "e.g. Manhattan Penthouse"
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "block text-xs font-bold text-on-surface-variant mb-2 uppercase tracking-wider",
                            children: "Co-applicant / Joint Applicant"
                        }), jsxRuntimeExports.jsx("input", {
                            className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                            value: ft.coApplicant,
                            onChange: Bt => Ct("coApplicant", Bt.target.value),
                            placeholder: "e.g. Eleanor Sterling (Spouse)"
                        })]
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "p-6 border-t border-[#ecefeb] bg-[#f1f4f0] flex gap-4",
                    children: [g && jsxRuntimeExports.jsx("button", {
                        className: "px-4 py-3 bg-[#ba1a1a] text-white rounded-lg font-semibold hover:opacity-90 transition-all text-sm",
                        onClick: () => rt(g.id),
                        children: "Delete"
                    }), jsxRuntimeExports.jsx("button", {
                        className: "flex-1 py-3 bg-[#004532] text-white rounded-lg font-semibold hover:opacity-90 transition-all text-sm",
                        onClick: gt,
                        children: g ? "Update Details" : "Save Credit Line"
                    }), jsxRuntimeExports.jsx("button", {
                        className: "flex-1 py-3 border border-[rgba(111,121,115,0.3)] text-on-surface-variant rounded-lg font-semibold hover:bg-[#ecefeb] transition-all text-sm",
                        onClick: () => {
                            c(!1), b(null)
                        },
                        children: "Cancel"
                    })]
                })]
            })]
        }), d && jsxRuntimeExports.jsxs("div", {
            className: "fixed inset-0 z-[110] flex items-center justify-center p-4",
            children: [jsxRuntimeExports.jsx("div", {
                className: "absolute inset-0 bg-black/60 backdrop-blur-sm",
                onClick: () => h(!1)
            }), jsxRuntimeExports.jsxs("div", {
                className: "relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200",
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "p-6 border-b border-[#ecefeb] flex justify-between items-center bg-[#f1f4f0]",
                    children: [jsxRuntimeExports.jsxs("h2", {
                        className: "text-lg font-bold text-[#004532]",
                        children: ["Repayment Calendar ", new Date().getFullYear()]
                    }), jsxRuntimeExports.jsx("button", {
                        className: "p-2 hover:bg-[#ecefeb] rounded-full btn-ghost flex items-center",
                        onClick: () => h(!1),
                        children: jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined",
                            children: "close"
                        })
                    })]
                }), jsxRuntimeExports.jsx("div", {
                    className: "p-8 max-h-[70vh] overflow-y-auto scrollbar-hide",
                    children: jsxRuntimeExports.jsxs("table", {
                        className: "w-full text-left",
                        children: [jsxRuntimeExports.jsx("thead", {
                            children: jsxRuntimeExports.jsxs("tr", {
                                className: "text-xs font-semibold text-on-surface-variant uppercase tracking-wider",
                                children: [jsxRuntimeExports.jsx("th", {
                                    className: "pb-4",
                                    children: "Date"
                                }), jsxRuntimeExports.jsx("th", {
                                    className: "pb-4",
                                    children: "Loan Item"
                                }), jsxRuntimeExports.jsx("th", {
                                    className: "pb-4",
                                    children: "Lender"
                                }), jsxRuntimeExports.jsx("th", {
                                    className: "pb-4 text-right",
                                    children: "Amount"
                                }), jsxRuntimeExports.jsx("th", {
                                    className: "pb-4 text-center",
                                    children: "Status"
                                })]
                            })
                        }), jsxRuntimeExports.jsx("tbody", {
                            className: "text-sm font-medium text-on-surface",
                            children: Fr.map((Bt, nr) => jsxRuntimeExports.jsxs("tr", {
                                className: "border-t border-[rgba(111,121,115,0.15)]",
                                children: [jsxRuntimeExports.jsx("td", {
                                    className: "py-4 font-semibold",
                                    children: Bt.dateStr
                                }), jsxRuntimeExports.jsx("td", {
                                    className: "py-4 font-semibold",
                                    children: Bt.item
                                }), jsxRuntimeExports.jsx("td", {
                                    className: "py-4 text-on-surface-variant",
                                    children: Bt.lender
                                }), jsxRuntimeExports.jsx("td", {
                                    className: "py-4 text-right font-bold",
                                    children: fmtCurr(Bt.amount)
                                }), jsxRuntimeExports.jsx("td", {
                                    className: "py-4 text-center",
                                    children: jsxRuntimeExports.jsx("span", {
                                        className: `px-2 py-0.5 rounded text-xs font-semibold ${Bt.status==="DUE TODAY"?"bg-[#fcdd7c] text-[#231b00]":Bt.status==="PAID"?"bg-[#b3efd4] text-[#002116]":"bg-[#ecefeb] text-[#3f4944]"}`,
                                        children: Bt.status
                                    })
                                })]
                            }, nr))
                        })]
                    })
                }), jsxRuntimeExports.jsx("div", {
                    className: "p-6 border-t border-[#ecefeb] text-center bg-[#f1f4f0]",
                    children: jsxRuntimeExports.jsx("button", {
                        onClick: () => {
                            s("Annual schedule PDF download started", "success"), h(!1)
                        },
                        className: "text-[#004532] font-semibold text-sm hover:underline btn-ghost",
                        children: "Download Annual Schedule (PDF)"
                    })
                })]
            })]
        }), at && jsxRuntimeExports.jsx(Modal, {
            title: "Edit Assumed Monthly Income",
            onClose: () => dt(!1),
            children: jsxRuntimeExports.jsxs("div", {
                style: {
                    display: "flex",
                    flexDirection: "column",
                    gap: 16
                },
                children: [jsxRuntimeExports.jsx(Field, {
                    label: "Assumed Gross Monthly Income (₹)",
                    children: jsxRuntimeExports.jsx(IndianNumberInput, {
                        className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                        value: lt,
                        onChange: Bt => ct(Bt),
                        placeholder: "e.g. 3,00,000"
                    })
                }), jsxRuntimeExports.jsxs("div", {
                    style: {
                        display: "flex",
                        gap: 10,
                        justifyContent: "flex-end",
                        marginTop: 16
                    },
                    children: [jsxRuntimeExports.jsx("button", {
                        className: "btn btn-secondary",
                        onClick: () => dt(!1),
                        children: "Cancel"
                    }), jsxRuntimeExports.jsx("button", {
                        className: "btn btn-primary",
                        onClick: Gr,
                        children: "Save"
                    })]
                })]
            })
        }), Nt && jsxRuntimeExports.jsx(Modal, {
            title: "AI Refinancing Comparison Analysis",
            onClose: () => Ft(!1),
            wide: !0,
            children: jsxRuntimeExports.jsx("div", {
                style: {
                    display: "flex",
                    flexDirection: "column",
                    gap: 20
                },
                children: i.length === 0 ? jsxRuntimeExports.jsx("p", {
                    style: {
                        margin: 0,
                        textAlign: "center",
                        color: "rgba(30,41,37,0.6)"
                    },
                    children: "No loans available to analyze."
                }) : (() => {
                    var Pt;
                    const Bt = pt || {
                            bankofindia: {
                                bankName: "Bank of India",
                                rate: 7.1
                            },
                            lichousingfinance: {
                                bankName: "LIC Housing Finance",
                                rate: 7.15
                            },
                            statebankofindia: {
                                bankName: "State Bank of India",
                                rate: 7.25
                            },
                            hdfcbank: {
                                bankName: "HDFC Bank",
                                rate: 7.2
                            },
                            icicibank: {
                                bankName: "ICICI Bank",
                                rate: 7.5
                            },
                            axisbank: {
                                bankName: "Axis Bank",
                                rate: 8
                            },
                            hsbc: {
                                bankName: "HSBC India",
                                rate: 7.45
                            }
                        },
                        nr = i.find(kt => kt.id === _t) || vr || i[0];
                    if (!nr) return null;
                    const mr = Number(nr.outstanding) || 0,
                        Er = Number(nr.emi) || 0,
                        dr = Number(nr.rate) || 0,
                        Rr = gr(nr),
                        Nr = cr(mr, mt || 7.15, Rr),
                        Br = Math.max(0, Er - Nr),
                        yt = Math.max(0, Er * Rr - mr),
                        At = Math.max(0, Nr * Rr - mr),
                        jt = Math.max(0, yt - At),
                        St = Mt === "custom" ? "Custom Lender" : ((Pt = Bt[Mt]) == null ? void 0 : Pt.bankName) || "Selected Lender";
                    return jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, {
                        children: [jsxRuntimeExports.jsx("p", {
                            style: {
                                margin: 0,
                                fontSize: 14,
                                fontWeight: 500,
                                color: "rgba(30,41,37,0.7)",
                                lineHeight: "1.5"
                            },
                            children: "Select an active credit line and compare it against real-time market lending rates synchronized from Google/Paisabazaar. Use the custom slider to run customized negotiation simulations."
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "grid grid-cols-1 md:grid-cols-2 gap-4",
                            children: [jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("label", {
                                    className: "block text-xs font-bold text-on-surface-variant mb-1.5 uppercase tracking-wider",
                                    children: "SELECT ACTIVE CREDIT LINE"
                                }), jsxRuntimeExports.jsx("select", {
                                    value: _t,
                                    onChange: kt => Ot(kt.target.value),
                                    className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                                    children: i.map(kt => jsxRuntimeExports.jsxs("option", {
                                        value: kt.id,
                                        children: [kt.loanType, " (", kt.lender, ") - ", fmtCurr(kt.outstanding), " @ ", kt.rate, "%"]
                                    }, kt.id))
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("label", {
                                    className: "block text-xs font-bold text-on-surface-variant mb-1.5 uppercase tracking-wider",
                                    children: "SELECT TARGET LENDER RATE"
                                }), jsxRuntimeExports.jsxs("select", {
                                    value: Mt,
                                    onChange: kt => {
                                        const Xt = kt.target.value;
                                        Dt(Xt), Xt !== "custom" && Bt[Xt] && bt(Bt[Xt].rate)
                                    },
                                    className: "w-full border-[rgba(111,121,115,0.3)] rounded-lg focus:ring-[#004532] focus:border-[#004532]",
                                    children: [Object.keys(Bt).map(kt => jsxRuntimeExports.jsxs("option", {
                                        value: kt,
                                        children: [Bt[kt].bankName, " (", Bt[kt].rate, "% p.a.)"]
                                    }, kt)), jsxRuntimeExports.jsx("option", {
                                        value: "custom",
                                        children: "Custom Simulation..."
                                    })]
                                })]
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "bg-[#f1f4f0] p-4 rounded-xl border border-[rgba(111,121,115,0.15)]",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex justify-between items-center mb-1.5",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "text-xs font-bold text-on-surface-variant uppercase tracking-wider",
                                    children: "SIMULATE CUSTOM TARGET RATE"
                                }), jsxRuntimeExports.jsxs("span", {
                                    className: "text-sm font-bold text-[#004532]",
                                    children: [mt.toFixed(2), "% p.a."]
                                })]
                            }), jsxRuntimeExports.jsx("input", {
                                type: "range",
                                min: "6.00",
                                max: "12.00",
                                step: "0.05",
                                value: mt,
                                onChange: kt => {
                                    const Xt = parseFloat(kt.target.value);
                                    bt(Xt);
                                    const tr = Object.keys(Bt).find(Yt => Bt[Yt].rate === Xt);
                                    Dt(tr || "custom")
                                },
                                className: "w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[#004532]"
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "flex justify-between text-[10px] text-on-surface-variant font-medium mt-1",
                                children: [jsxRuntimeExports.jsx("span", {
                                    children: "6.0% (Prime Market Floor)"
                                }), jsxRuntimeExports.jsx("span", {
                                    children: "12.0%"
                                })]
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            style: {
                                display: "grid",
                                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                                gap: 20
                            },
                            children: [jsxRuntimeExports.jsxs("div", {
                                style: {
                                    padding: 18,
                                    background: "rgba(252,221,124,0.08)",
                                    border: "1px solid rgba(252,221,124,0.25)",
                                    borderRadius: 12
                                },
                                children: [jsxRuntimeExports.jsx("h4", {
                                    style: {
                                        margin: "0 0 14px 0",
                                        fontSize: 11,
                                        fontWeight: 700,
                                        color: "#725c00",
                                        textTransform: "uppercase",
                                        letterSpacing: "0.05em"
                                    },
                                    children: "CURRENT CREDIT POSITION"
                                }), jsxRuntimeExports.jsxs("div", {
                                    style: {
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: 10,
                                        fontSize: 13
                                    },
                                    children: [jsxRuntimeExports.jsxs("div", {
                                        style: {
                                            display: "flex",
                                            justifyContent: "space-between"
                                        },
                                        children: [jsxRuntimeExports.jsx("span", {
                                            style: {
                                                color: "rgba(30,41,37,0.6)"
                                            },
                                            children: "Lender"
                                        }), jsxRuntimeExports.jsx("span", {
                                            style: {
                                                fontWeight: 600
                                            },
                                            children: nr.lender
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        style: {
                                            display: "flex",
                                            justifyContent: "space-between"
                                        },
                                        children: [jsxRuntimeExports.jsx("span", {
                                            style: {
                                                color: "rgba(30,41,37,0.6)"
                                            },
                                            children: "Interest Rate"
                                        }), jsxRuntimeExports.jsxs("span", {
                                            style: {
                                                fontWeight: 600,
                                                color: "#ba1a1a"
                                            },
                                            children: [dr, "% p.a."]
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        style: {
                                            display: "flex",
                                            justifyContent: "space-between"
                                        },
                                        children: [jsxRuntimeExports.jsx("span", {
                                            style: {
                                                color: "rgba(30,41,37,0.6)"
                                            },
                                            children: "Monthly EMI"
                                        }), jsxRuntimeExports.jsx("span", {
                                            style: {
                                                fontWeight: 600
                                            },
                                            children: fmtCurr(Er)
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        style: {
                                            display: "flex",
                                            justifyContent: "space-between"
                                        },
                                        children: [jsxRuntimeExports.jsx("span", {
                                            style: {
                                                color: "rgba(30,41,37,0.6)"
                                            },
                                            children: "Remaining Tenure"
                                        }), jsxRuntimeExports.jsxs("span", {
                                            style: {
                                                fontWeight: 600
                                            },
                                            children: [Rr, " Months"]
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        style: {
                                            display: "flex",
                                            justifyContent: "space-between"
                                        },
                                        children: [jsxRuntimeExports.jsx("span", {
                                            style: {
                                                color: "rgba(30,41,37,0.6)"
                                            },
                                            children: "Outstanding Balance"
                                        }), jsxRuntimeExports.jsx("span", {
                                            style: {
                                                fontWeight: 600
                                            },
                                            children: fmtCurr(mr)
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        style: {
                                            display: "flex",
                                            justifyContent: "space-between",
                                            borderTop: "1px solid rgba(114,92,0,0.15)",
                                            paddingTop: 8
                                        },
                                        children: [jsxRuntimeExports.jsx("span", {
                                            style: {
                                                color: "rgba(30,41,37,0.6)"
                                            },
                                            children: "Remaining Interest"
                                        }), jsxRuntimeExports.jsx("span", {
                                            style: {
                                                fontWeight: 600
                                            },
                                            children: fmtCurr(yt)
                                        })]
                                    })]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                style: {
                                    padding: 18,
                                    background: "rgba(0,69,50,0.04)",
                                    border: "1px solid rgba(0,69,50,0.1)",
                                    borderRadius: 12
                                },
                                children: [jsxRuntimeExports.jsx("h4", {
                                    style: {
                                        margin: "0 0 14px 0",
                                        fontSize: 11,
                                        fontWeight: 700,
                                        color: "#004532",
                                        textTransform: "uppercase",
                                        letterSpacing: "0.05em"
                                    },
                                    children: "REFINANCED OPTION (SIMULATED)"
                                }), jsxRuntimeExports.jsxs("div", {
                                    style: {
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: 10,
                                        fontSize: 13
                                    },
                                    children: [jsxRuntimeExports.jsxs("div", {
                                        style: {
                                            display: "flex",
                                            justifyContent: "space-between"
                                        },
                                        children: [jsxRuntimeExports.jsx("span", {
                                            style: {
                                                color: "rgba(30,41,37,0.6)"
                                            },
                                            children: "New Lender"
                                        }), jsxRuntimeExports.jsx("span", {
                                            style: {
                                                fontWeight: 600,
                                                color: "#004532"
                                            },
                                            children: St
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        style: {
                                            display: "flex",
                                            justifyContent: "space-between"
                                        },
                                        children: [jsxRuntimeExports.jsx("span", {
                                            style: {
                                                color: "rgba(30,41,37,0.6)"
                                            },
                                            children: "Simulated Rate"
                                        }), jsxRuntimeExports.jsxs("span", {
                                            style: {
                                                fontWeight: 600,
                                                color: "#004532"
                                            },
                                            children: [mt.toFixed(2), "% p.a."]
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        style: {
                                            display: "flex",
                                            justifyContent: "space-between"
                                        },
                                        children: [jsxRuntimeExports.jsx("span", {
                                            style: {
                                                color: "rgba(30,41,37,0.6)"
                                            },
                                            children: "Estimated EMI"
                                        }), jsxRuntimeExports.jsx("span", {
                                            style: {
                                                fontWeight: 600,
                                                color: "#004532"
                                            },
                                            children: fmtCurr(Nr)
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        style: {
                                            display: "flex",
                                            justifyContent: "space-between"
                                        },
                                        children: [jsxRuntimeExports.jsx("span", {
                                            style: {
                                                color: "rgba(30,41,37,0.6)"
                                            },
                                            children: "Remaining Tenure"
                                        }), jsxRuntimeExports.jsxs("span", {
                                            style: {
                                                fontWeight: 600
                                            },
                                            children: [Rr, " Months"]
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        style: {
                                            display: "flex",
                                            justifyContent: "space-between"
                                        },
                                        children: [jsxRuntimeExports.jsx("span", {
                                            style: {
                                                color: "rgba(30,41,37,0.6)"
                                            },
                                            children: "Outstanding Balance"
                                        }), jsxRuntimeExports.jsx("span", {
                                            style: {
                                                fontWeight: 600
                                            },
                                            children: fmtCurr(mr)
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        style: {
                                            display: "flex",
                                            justifyContent: "space-between",
                                            borderTop: "1px solid rgba(0,69,50,0.1)",
                                            paddingTop: 8
                                        },
                                        children: [jsxRuntimeExports.jsx("span", {
                                            style: {
                                                color: "rgba(30,41,37,0.6)"
                                            },
                                            children: "Remaining Interest"
                                        }), jsxRuntimeExports.jsx("span", {
                                            style: {
                                                fontWeight: 600,
                                                color: "#004532"
                                            },
                                            children: fmtCurr(At)
                                        })]
                                    })]
                                })]
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "grid grid-cols-1 md:grid-cols-2 gap-4",
                            children: [jsxRuntimeExports.jsxs("div", {
                                style: {
                                    padding: "16px 20px",
                                    background: "rgba(0,69,50,0.06)",
                                    border: "1px solid rgba(0,69,50,0.15)",
                                    borderRadius: 12,
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 4
                                },
                                children: [jsxRuntimeExports.jsx("span", {
                                    style: {
                                        fontSize: 11,
                                        fontWeight: 700,
                                        color: "rgba(30,41,37,0.5)",
                                        textTransform: "uppercase",
                                        letterSpacing: "0.05em"
                                    },
                                    children: "MONTHLY CASHFLOW SAVED"
                                }), jsxRuntimeExports.jsxs("span", {
                                    style: {
                                        fontSize: 24,
                                        fontWeight: 800,
                                        color: "#004532"
                                    },
                                    children: [fmtCurr(Br), " ", jsxRuntimeExports.jsx("span", {
                                        style: {
                                            fontSize: 14,
                                            fontWeight: 500
                                        },
                                        children: "/ month"
                                    })]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                style: {
                                    padding: "16px 20px",
                                    background: "rgba(0,69,50,0.06)",
                                    border: "1px solid rgba(0,69,50,0.15)",
                                    borderRadius: 12,
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 4
                                },
                                children: [jsxRuntimeExports.jsx("span", {
                                    style: {
                                        fontSize: 11,
                                        fontWeight: 700,
                                        color: "rgba(30,41,37,0.5)",
                                        textTransform: "uppercase",
                                        letterSpacing: "0.05em"
                                    },
                                    children: "TOTAL AMORTIZATION SAVINGS"
                                }), jsxRuntimeExports.jsxs("span", {
                                    style: {
                                        fontSize: 24,
                                        fontWeight: 800,
                                        color: "#004532"
                                    },
                                    children: [fmtCurr(jt), " ", jsxRuntimeExports.jsx("span", {
                                        style: {
                                            fontSize: 14,
                                            fontWeight: 500
                                        },
                                        children: "over remaining term"
                                    })]
                                })]
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            style: {
                                padding: 14,
                                background: "#f1f4f0",
                                borderRadius: 8,
                                fontSize: 11,
                                fontWeight: 500,
                                color: "rgba(30,41,37,0.6)",
                                display: "flex",
                                alignItems: "center",
                                gap: 8
                            },
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined",
                                style: {
                                    fontSize: 16,
                                    color: "#004532"
                                },
                                children: "info"
                            }), jsxRuntimeExports.jsx("span", {
                                children: "Projections are based on real-time starting rates fetched from Google/Paisabazaar. Calculations use exact PMT amortization equations. Actual refinance terms may vary by lender criteria and processing fees."
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            style: {
                                display: "flex",
                                gap: 10,
                                justifyContent: "flex-end",
                                borderTop: "1px solid #ecefeb",
                                paddingTop: 16
                            },
                            children: [jsxRuntimeExports.jsx("button", {
                                className: "btn btn-secondary",
                                onClick: () => Ft(!1),
                                children: "Close"
                            }), jsxRuntimeExports.jsx("button", {
                                className: "btn btn-primary",
                                onClick: () => {
                                    Ft(!1), s(`Refinancing inquiry generated for ${St}`, "success")
                                },
                                children: "Inquire Refinancing"
                            })]
                        })]
                    })
                })()
            })
        }), _ && jsxRuntimeExports.jsx(ConfirmDialog, {
            msg: "Delete this loan?",
            onConfirm: () => Rt(_),
            onCancel: () => rt(null)
        })]
    })
};

export const InsuranceSection = ({
    owners: e,
    showToast: s
}) => {
    const [i, a] = useState(() => DB.get("insurance")), [o, c] = useState(!1), [d, h] = useState(null), [g, b] = useState(null), [_, rt] = useState([]), [j, _e] = useState(() => new Date().getFullYear()), [et, tt] = useState(null), ot = {
        owner_id: "",
        policyNo: "",
        insurer: "",
        type: "Term Life",
        planName: "",
        sumAssured: "",
        premium: "",
        premiumFreq: "Annual",
        startDate: today(),
        endDate: "",
        nominee: ""
    }, [it, nt] = useState(ot), [st, at] = useState({}), {
        goBack: backFn
    } = useContext(SectionNavigationContext) || {};

    const dt = (vt, It) => nt(Jt => ({
            ...Jt,
            [vt]: It
        })),
        lt = () => {
            var vt;
            h(null), nt({
                ...ot,
                owner_id: ((vt = e[0]) == null ? void 0 : vt.id) || ""
            }), rt([]), c(!0)
        },
        ct = vt => {
            h(vt), nt(vt), rt([]), c(!0)
        },
        pt = () => {
            c(!1), h(null), rt([])
        },
        xt = async vt => {
            vt && vt.preventDefault(), rt([]);
            const It = validateForm(it, ["owner_id", "policyNo", "insurer", "type", "planName", "sumAssured", "premium", "premiumFreq", "startDate"]);
            if (!It.valid) {
                rt(It.errors), s("Please fill all required fields", "error");
                return
            }
            if (isDuplicate(i, ["policyNo", "insurer"], [it.policyNo, it.insurer], d == null ? void 0 : d.id)) {
                rt(["Insurance policy with same Policy No already exists"]), s("Duplicate insurance policy detected", "error");
                return
            }
            const Jt = validatePositiveNumbers(it, ["sumAssured", "premium"]);
            if (Jt.length > 0) {
                rt(Jt), s("Numeric values should be positive", "error");
                return
            }
            const sr = {
                    ...it,
                    sumAssured: Number(it.sumAssured),
                    premium: Number(it.premium)
                },
                Vt = d ? i.map($t => $t.id === d.id ? {
                    ...sr,
                    id: d.id
                } : $t) : [...i, {
                    ...sr,
                    id: genId()
                }];
            await DB.set("insurance", Vt), a(Vt), c(!1), h(null), nt(ot), rt([]), s("Insurance policy saved!", "success")
        }, Nt = async vt => {
            const It = i.filter(Jt => Jt.id !== (vt && vt.id ? vt.id : vt));
            await DB.set("insurance", It), a(It), b(null), c(!1), s("Record deleted", "success")
        }, Ft = vt => {
            at(It => ({
                ...It,
                [vt]: !It[vt]
            }))
        }, _t = i.reduce((vt, It) => vt + Number(It.sumAssured || 0), 0), Ot = i.reduce((vt, It) => {
            const Jt = Number(It.premium || 0);
            let sr = 1;
            switch (It.premiumFreq) {
                case "Monthly":
                    sr = 12;
                    break;
                case "Quarterly":
                    sr = 4;
                    break;
                case "Semi-Annual":
                    sr = 2;
                    break;
                case "Annual":
                    sr = 1;
                    break;
                case "Single":
                    sr = 0;
                    break;
                default:
                    sr = 1
            }
            return vt + Jt * sr
        }, 0), Mt = i.length, Dt = vt => calcNextPremiumDate(vt.startDate, vt.premiumFreq) || vt.startDate, mt = i.filter(vt => {
            const It = Dt(vt);
            if (!It) return !1;
            const Jt = daysUntil(It);
            return Jt !== null && Jt >= 0 && Jt <= 60
        }).length, bt = (() => {
            const vt = [];
            for (let sr = 0; sr < 12; sr++) {
                const Vt = new Date(j, sr, 1),
                    $t = Vt.toLocaleDateString("en-US", {
                        month: "short",
                        year: "numeric"
                    }).toUpperCase();
                vt.push({
                    label: $t,
                    date: Vt
                })
            }
            return vt
        })(), [ut, ft] = useState(() => new Date().getMonth()), Tt = bt[ut], Ct = (vt, It) => {
            const Jt = new Date(vt.startDate),
                sr = new Date(Jt.getFullYear(), Jt.getMonth(), 1),
                Vt = new Date(It.getFullYear(), It.getMonth(), 1);
            if (Vt < sr) return !1;
            if (vt.endDate) {
                const br = new Date(vt.endDate),
                    Cr = new Date(br.getFullYear(), br.getMonth(), 1);
                if (Vt > Cr) return !1
            }
            const $t = (Vt.getFullYear() - sr.getFullYear()) * 12 + (Vt.getMonth() - sr.getMonth());
            switch (vt.premiumFreq) {
                case "Monthly":
                    return !0;
                case "Quarterly":
                    return $t % 3 === 0;
                case "Semi-Annual":
                    return $t % 6 === 0;
                case "Annual":
                    return $t % 12 === 0;
                case "Single":
                    return $t === 0;
                default:
                    return $t % 12 === 0
            }
        }, Rt = i.filter(vt => Ct(vt, Tt.date))[0], ht = useRef(null), [Et, Lt] = useState(!1), [showPopover, setShowPopover] = useState(true), [popoverCoords, setPopoverCoords] = useState({ x: 0, y: 0, arrowX: 150, flipUp: false });
    const updatePopoverPosition = () => {
        if (!ht.current) return;
        const trackRect = ht.current.getBoundingClientRect();
        const pct = ut / (bt.length - 1);
        const anchorX = trackRect.left + trackRect.width * pct;
        const fixedAnchorY = trackRect.top + trackRect.height / 2;
        const popoverWidth = 240;
        const popoverHeight = 175;
        const spacing = 18;
        let left = anchorX - popoverWidth / 2;
        let top = fixedAnchorY - popoverHeight - spacing;
        let flipUp = true;
        if (left + popoverWidth > window.innerWidth - 20) {
            left = window.innerWidth - popoverWidth - 20;
        }
        if (left < 20) {
            left = 20;
        }
        if (top < 20) {
            top = fixedAnchorY + spacing;
            flipUp = false;
        }
        const arrowX = Math.max(15, Math.min(popoverWidth - 15, anchorX - left));
        setPopoverCoords({ x: left, y: top, arrowX, flipUp });
    };
    useEffect(() => {
        updatePopoverPosition();
    }, [ut, j, showPopover]);
    useEffect(() => {
        window.addEventListener("resize", updatePopoverPosition);
        return () => window.removeEventListener("resize", updatePopoverPosition);
    }, [ut, j]);
    useEffect(() => {
        if (!showPopover) return;
        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                setShowPopover(false);
            }
        };
        const handleScroll = () => {
            setShowPopover(false);
        };
        const handleOutsideClick = (e) => {
            const popoverEl = document.getElementById("timeline-policy-popover");
            const trackEl = ht.current;
            if (popoverEl && !popoverEl.contains(e.target) && trackEl && !trackEl.contains(e.target)) {
                setShowPopover(false);
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        window.addEventListener("scroll", handleScroll, true);
        document.addEventListener("mousedown", handleOutsideClick);
        document.addEventListener("touchstart", handleOutsideClick);
        return () => {
            window.removeEventListener("keydown", handleKeyDown);
            window.removeEventListener("scroll", handleScroll, true);
            document.removeEventListener("mousedown", handleOutsideClick);
            document.removeEventListener("touchstart", handleOutsideClick);
        };
    }, [showPopover]);
    const Ut = vt => {
            if (!ht.current) return;
            const It = ht.current.getBoundingClientRect(),
                sr = Math.max(0, Math.min(vt - It.left, It.width)) / It.width,
                Vt = Math.round(sr * (bt.length - 1));
            ft(Vt);
            setShowPopover(true);
        }, Qt = vt => {
            Ut(vt.clientX)
        }, Gt = vt => {
            vt.preventDefault(), Lt(!0), setShowPopover(true)
        };
    useEffect(() => {
        const vt = Jt => {
                var Vt;
                if (!Et) return;
                const sr = Jt.clientX !== void 0 ? Jt.clientX : Jt.touches && ((Vt = Jt.touches[0]) == null ? void 0 : Vt.clientX);
                sr !== void 0 && Ut(sr)
            },
            It = () => {
                Lt(!1)
            };
        return Et && (window.addEventListener("mousemove", vt), window.addEventListener("mouseup", It), window.addEventListener("touchmove", vt), window.addEventListener("touchend", It)), () => {
            window.removeEventListener("mousemove", vt), window.removeEventListener("mouseup", It), window.removeEventListener("touchmove", vt), window.removeEventListener("touchend", It)
        }
    }, [Et]);
    const Ht = i.reduce((vt, It) => {
            const Jt = Number(It.sumAssured || 0),
                sr = It.type.toLowerCase();
            return sr.includes("life") ? vt.life += Jt : sr.includes("health") || sr.includes("care") || sr.includes("medical") ? vt.health += Jt : vt.asset += Jt, vt
        }, {
            life: 0,
            health: 0,
            asset: 0
        }),
        er = Math.max(1, Ht.life + Ht.health + Ht.asset),
        ar = Math.round(Ht.life / er * 100),
        ur = Math.round(Ht.health / er * 100),
        Zt = Math.round(Ht.asset / er * 100),
        gr = 251.32,
        cr = Ht.life / er * gr,
        rr = Ht.asset / er * gr,
        ir = Ht.health / er * gr,
        pr = i.map(vt => {
            const It = Dt(vt);
            return {
                ...vt,
                nextDate: It,
                days: daysUntil(It) || 0
            }
        }).filter(vt => vt.days >= 0).sort((vt, It) => new Date(vt.nextDate) - new Date(It.nextDate)).slice(0, 3),
        yr = vt => "₹" + Math.round(Number(vt) || 0).toLocaleString("en-IN"),
        vr = vt => "₹" + (Number(vt) || 0).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }),
        Sr = vt => {
            const It = Number(vt) || 0;
            return It >= 1e7 ? `₹${(It/1e7).toFixed(2)}Cr` : It >= 1e5 ? `₹${(It/1e5).toFixed(2)}L` : `₹${It.toLocaleString("en-IN")}`
        },
        Wt = vt => {
            const It = vt.toLowerCase();
            return It.includes("life") ? {
                bg: "bg-surface-container-lowest",
                iconBg: "bg-primary-fixed flex items-center justify-center text-primary",
                icon: "shield",
                tag: "TERM LIFE",
                tagColor: "text-primary"
            } : It.includes("health") || It.includes("care") ? {
                bg: "bg-surface-container-lowest",
                iconBg: "bg-tertiary-fixed flex items-center justify-center text-tertiary",
                icon: "health_and_safety",
                tag: "HEALTH CARE",
                tagColor: "text-tertiary"
            } : It.includes("property") || It.includes("home") ? {
                bg: "bg-surface-container-lowest",
                iconBg: "bg-secondary-fixed flex items-center justify-center text-secondary",
                icon: "home",
                tag: "PROPERTY",
                tagColor: "text-secondary"
            } : {
                bg: "bg-surface-container-lowest",
                iconBg: "bg-primary-fixed flex items-center justify-center text-primary",
                icon: "finance",
                tag: vt.toUpperCase(),
                tagColor: "text-primary"
            }
        },
        wt = vt => vt ? new Date(vt).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "long",
            year: "numeric"
        }) : "—",
        zt = vt => vt ? new Date(vt).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        }) : "—";
    return jsxRuntimeExports.jsxs("div", {
        className: "w-full py-2",
        children: [jsxRuntimeExports.jsx("style", {
            children: `
        .glass-card {
            background: rgba(255, 255, 255, 0.8);
            backdrop-filter: blur(8px);
        }
        .custom-scrollbar::-webkit-scrollbar {
            height: 4px;
            width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
            background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
            background: #bec9c2;
            border-radius: 10px;
        }
        
        #policy-drawer-overlay {
            transition: opacity 0.3s ease-out;
        }
        #policy-drawer {
            transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .drawer-open #policy-drawer {
            transform: translateX(0);
        }
        .drawer-open #policy-drawer-overlay {
            opacity: 1;
            pointer-events: auto;
        }

        /* Interactive Timeline Styles */
        .timeline-container {
            position: relative;
            user-select: none;
        }
        .timeline-track {
            height: 8px;
            background: #e0e3df;
            border-radius: 4px;
            position: relative;
            cursor: pointer;
        }
        .timeline-progress {
            position: absolute;
            height: 100%;
            background: #004532;
            border-radius: 4px;
            width: 0%;
            transition: width 0.1s ease-out;
        }
        .timeline-handle {
            position: absolute;
            top: 50%;
            transform: translate(-50%, -50%);
            width: 24px;
            height: 24px;
            background: #004532;
            border: 4px solid #ffffff;
            border-radius: 50%;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
            cursor: grab;
            z-index: 20;
            transition: left 0.1s ease-out;
        }
        .timeline-handle:active {
            cursor: grabbing;
            transform: translate(-50%, -50%) scale(1.1);
        }
        .month-marker {
            position: absolute;
            top: 20px;
            transform: translateX(-50%);
            text-align: center;
        }
        .renewal-indicator {
            position: absolute;
            top: -4px;
            width: 16px;
            height: 16px;
            background: #004532;
            border: 3px solid #ffffff;
            border-radius: 50%;
            transform: translateX(-50%);
            z-index: 10;
        }
        .policy-popover {
            position: absolute;
            bottom: 40px;
            transform: translateX(-50%);
            width: 300px;
            z-index: 50;
            opacity: 0;
            pointer-events: none;
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            visibility: hidden;
        }
        .policy-popover.active {
            opacity: 1;
            pointer-events: auto;
            visibility: visible;
            bottom: 50px;
        }

        /* Collapsible Card Logic */
        .collapsible-content {
            max-height: 0;
            overflow: hidden;
            transition: max-height 0.4s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s ease;
            opacity: 0;
        }
        .expanded .collapsible-content {
            max-height: 500px;
            opacity: 1;
        }
        .expanded .chevron-icon {
            transform: rotate(180deg);
        }
        .chevron-icon {
            transition: transform 0.3s ease;
        }
      `
        }), jsxRuntimeExports.jsxs("div", {
            className: `fixed inset-0 z-[100] ${o?"pointer-events-auto":"pointer-events-none"}`,
            children: [jsxRuntimeExports.jsx("div", {
                className: `absolute inset-0 bg-[#181c1a]/40 transition-opacity duration-300 ${o?"opacity-100":"opacity-0"}`,
                onClick: pt
            }), jsxRuntimeExports.jsxs("div", {
                className: `absolute top-0 right-0 h-full w-full max-w-[450px] bg-white border-l border-[#bec9c2] shadow-2xl transition-transform duration-300 ease-in-out flex flex-col ${o?"translate-x-0":"translate-x-full"}`,
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "px-6 py-6 border-b border-outline-variant flex items-center justify-between",
                    children: [jsxRuntimeExports.jsx("h2", {
                        className: "font-headline-md text-headline-md text-on-surface",
                        children: d ? "Edit Policy" : "Add New Policy"
                    }), jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "p-2 hover:bg-surface-container-low rounded-full transition-colors border-none bg-transparent cursor-pointer",
                        onClick: pt,
                        children: jsxRuntimeExports.jsx("span", {
                            className: "material-symbols-outlined text-on-surface-variant",
                            children: "close"
                        })
                    })]
                }), jsxRuntimeExports.jsxs("form", {
                    onSubmit: xt,
                    className: "flex-1 overflow-y-auto custom-scrollbar p-6 space-y-6",
                    children: [_.length > 0 && jsxRuntimeExports.jsx("div", {
                        className: "p-4 bg-error-container/10 border border-error/20 rounded-lg",
                        children: _.map((vt, It) => jsxRuntimeExports.jsxs("div", {
                            className: "text-[13px] text-error",
                            children: ["• ", vt]
                        }, It))
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "font-label-md text-on-surface-variant block",
                            children: "Policy Type"
                        }), jsxRuntimeExports.jsxs("select", {
                            value: it.type,
                            onChange: vt => dt("type", vt.target.value),
                            className: "w-full bg-surface-container-low border-outline-variant rounded-lg border focus:border-primary focus:ring-1 focus:ring-primary py-2.5 px-4 font-body-md text-on-surface transition-all outline-none",
                            children: [jsxRuntimeExports.jsx("option", {
                                value: "Term Life",
                                children: "Term Life"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Health Care",
                                children: "Health Care"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Property",
                                children: "Property"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Universal Life",
                                children: "Universal Life"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Auto",
                                children: "Auto"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Endowment",
                                children: "Endowment"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "ULIP",
                                children: "ULIP"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Whole Life",
                                children: "Whole Life"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Motor",
                                children: "Motor"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Home",
                                children: "Home"
                            }), jsxRuntimeExports.jsx("option", {
                                value: "Travel",
                                children: "Travel"
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "font-label-md text-on-surface-variant block",
                            children: "Insurer"
                        }), jsxRuntimeExports.jsx("input", {
                            type: "text",
                            value: it.insurer,
                            onChange: vt => dt("insurer", vt.target.value),
                            placeholder: "e.g. Allianz Global",
                            className: "w-full bg-surface-container-low border-outline-variant rounded-lg border focus:border-primary focus:ring-1 focus:ring-primary py-2.5 px-4 font-body-md text-on-surface transition-all outline-none"
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "font-label-md text-on-surface-variant block",
                            children: "Plan Name"
                        }), jsxRuntimeExports.jsx("input", {
                            type: "text",
                            value: it.planName,
                            onChange: vt => dt("planName", vt.target.value),
                            placeholder: "e.g. Allianz Elite Plan",
                            className: "w-full bg-surface-container-low border-outline-variant rounded-lg border focus:border-primary focus:ring-1 focus:ring-primary py-2.5 px-4 font-body-md text-on-surface transition-all outline-none"
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "font-label-md text-on-surface-variant block",
                            children: "Policy Number"
                        }), jsxRuntimeExports.jsx("input", {
                            type: "text",
                            value: it.policyNo,
                            onChange: vt => dt("policyNo", vt.target.value),
                            placeholder: "e.g. POL-9821-AZ",
                            className: "w-full bg-surface-container-low border-outline-variant rounded-lg border focus:border-primary focus:ring-1 focus:ring-primary py-2.5 px-4 font-body-md text-on-surface transition-all outline-none"
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "font-label-md text-on-surface-variant block",
                                children: "Annual Premium"
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "relative",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant",
                                    children: "₹"
                                }), jsxRuntimeExports.jsx(IndianNumberInput, {
                                    value: it.premium,
                                    onChange: vt => dt("premium", vt),
                                    placeholder: "0",
                                    style: {
                                        width: "100%",
                                        background: "#ecefeb",
                                        border: "1px solid #bec9c2",
                                        borderRadius: "8px",
                                        padding: "10px 16px 10px 32px",
                                        fontSize: "16px",
                                        color: "#181c1a",
                                        outline: "none"
                                    }
                                })]
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "font-label-md text-on-surface-variant block",
                                children: "Sum Assured"
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "relative",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant",
                                    children: "₹"
                                }), jsxRuntimeExports.jsx(IndianNumberInput, {
                                    value: it.sumAssured,
                                    onChange: vt => dt("sumAssured", vt),
                                    placeholder: "0",
                                    style: {
                                        width: "100%",
                                        background: "#ecefeb",
                                        border: "1px solid #bec9c2",
                                        borderRadius: "8px",
                                        padding: "10px 16px 10px 32px",
                                        fontSize: "16px",
                                        color: "#181c1a",
                                        outline: "none"
                                    }
                                })]
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "font-label-md text-on-surface-variant block",
                                children: "Frequency"
                            }), jsxRuntimeExports.jsxs("select", {
                                value: it.premiumFreq,
                                onChange: vt => dt("premiumFreq", vt.target.value),
                                className: "w-full bg-surface-container-low border-outline-variant rounded-lg border focus:border-primary focus:ring-1 focus:ring-primary py-2.5 px-4 font-body-md text-on-surface transition-all outline-none",
                                children: [jsxRuntimeExports.jsx("option", {
                                    value: "Monthly",
                                    children: "Monthly"
                                }), jsxRuntimeExports.jsx("option", {
                                    value: "Quarterly",
                                    children: "Quarterly"
                                }), jsxRuntimeExports.jsx("option", {
                                    value: "Semi-Annual",
                                    children: "Semi-Annual"
                                }), jsxRuntimeExports.jsx("option", {
                                    value: "Annual",
                                    children: "Annual"
                                }), jsxRuntimeExports.jsx("option", {
                                    value: "Single",
                                    children: "Single"
                                })]
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "font-label-md text-on-surface-variant block",
                                children: "Owner"
                            }), jsxRuntimeExports.jsxs("select", {
                                value: it.owner_id,
                                onChange: vt => dt("owner_id", vt.target.value),
                                className: "w-full bg-surface-container-low border-outline-variant rounded-lg border focus:border-primary focus:ring-1 focus:ring-primary py-2.5 px-4 font-body-md text-on-surface transition-all outline-none",
                                children: [jsxRuntimeExports.jsx("option", {
                                    value: "",
                                    children: "Select Owner"
                                }), e.map(vt => jsxRuntimeExports.jsx("option", {
                                    value: vt.id,
                                    children: vt.name
                                }, vt.id))]
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-1.5",
                        children: [jsxRuntimeExports.jsx("label", {
                            className: "font-label-md text-on-surface-variant block",
                            children: "Nominee"
                        }), jsxRuntimeExports.jsx("input", {
                            type: "text",
                            value: it.nominee,
                            onChange: vt => dt("nominee", vt.target.value),
                            placeholder: "Full name",
                            className: "w-full bg-surface-container-low border-outline-variant rounded-lg border focus:border-primary focus:ring-1 focus:ring-primary py-2.5 px-4 font-body-md text-on-surface transition-all outline-none"
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "font-label-md text-on-surface-variant block",
                                children: "Start Date"
                            }), jsxRuntimeExports.jsx("input", {
                                type: "date",
                                value: it.startDate,
                                onChange: vt => dt("startDate", vt.target.value),
                                className: "w-full bg-surface-container-low border-outline-variant rounded-lg border focus:border-primary focus:ring-1 focus:ring-primary py-2.5 px-4 font-body-md text-on-surface transition-all outline-none"
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1.5",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "font-label-md text-on-surface-variant block",
                                children: "Maturity Date"
                            }), jsxRuntimeExports.jsx("input", {
                                type: "date",
                                value: it.endDate,
                                onChange: vt => dt("endDate", vt.target.value),
                                className: "w-full bg-surface-container-low border-outline-variant rounded-lg border focus:border-primary focus:ring-1 focus:ring-primary py-2.5 px-4 font-body-md text-on-surface transition-all outline-none"
                            })]
                        })]
                    })]
                }), jsxRuntimeExports.jsxs("div", {
                    className: "p-6 border-t border-outline-variant bg-surface-container-lowest flex gap-4",
                    children: [d && jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "px-4 py-3 rounded-lg border border-solid border-error text-error hover:bg-error-container/10 transition-colors cursor-pointer mr-auto bg-white font-label-md",
                        onClick: () => b(d.id),
                        children: "Delete"
                    }), jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "px-6 py-3 border border-solid border-outline-variant rounded-lg font-label-md text-on-surface-variant hover:bg-surface-container-low transition-colors cursor-pointer bg-white",
                        onClick: pt,
                        children: "Cancel"
                    }), jsxRuntimeExports.jsx("button", {
                        type: "button",
                        className: "px-6 py-3 bg-primary text-on-primary rounded-lg font-label-md hover:opacity-90 transition-all shadow-sm cursor-pointer border-none",
                        onClick: xt,
                        children: "Save Asset"
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsxs("header", {
            className: "mb-6 flex justify-between items-start pt-6",
            children: [jsxRuntimeExports.jsxs("div", {
                children: [jsxRuntimeExports.jsx("h1", {
                    className: "font-headline-lg text-headline-lg text-on-surface m-0 leading-tight",
                    children: "Insurance Portfolio"
                }), jsxRuntimeExports.jsx("p", {
                    className: "font-body-md text-on-surface-variant m-0 mt-1",
                    children: "Overview of your risk coverage and upcoming policy renewals."
                })]
            }), jsxRuntimeExports.jsxs("button", {
                className: "bg-primary text-on-primary px-6 py-2.5 rounded-lg font-label-md text-label-md flex items-center gap-2 transition-transform active:scale-95 shadow-sm border-none cursor-pointer",
                onClick: lt,
                children: [jsxRuntimeExports.jsx("span", {
                    className: "material-symbols-outlined text-[18px]",
                    children: "add"
                }), "Add New Policy"]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "grid grid-cols-1 md:grid-cols-3 gap-6 mb-12",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest border border-[#bec9c2] rounded-xl p-6 shadow-[0_2px_4px_rgba(0,0,0,0.02)]",
                children: [jsxRuntimeExports.jsx("p", {
                    className: "font-label-sm text-label-sm text-on-surface-variant uppercase m-0 mb-2",
                    children: "Total Sum Assured"
                }), jsxRuntimeExports.jsx("p", {
                    className: "font-display-lg text-display-lg text-on-surface m-0 tracking-tight",
                    children: yr(_t)
                }), jsxRuntimeExports.jsxs("div", {
                    className: "mt-4 flex items-center text-secondary text-sm",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-sm mr-1",
                        children: "verified_user"
                    }), jsxRuntimeExports.jsx("span", {
                        children: "98% Coverage Optimized"
                    })]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest border border-[#bec9c2] rounded-xl p-6 shadow-[0_2px_4px_rgba(0,0,0,0.02)]",
                children: [jsxRuntimeExports.jsx("p", {
                    className: "font-label-sm text-label-sm text-on-surface-variant uppercase m-0 mb-2",
                    children: "Total Annual Premium"
                }), jsxRuntimeExports.jsx("p", {
                    className: "font-display-lg text-display-lg text-primary m-0 tracking-tight",
                    children: vr(Ot)
                }), jsxRuntimeExports.jsxs("div", {
                    className: "mt-4 flex items-center text-primary-fixed-dim text-sm",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-sm mr-1",
                        children: "trending_up"
                    }), jsxRuntimeExports.jsx("span", {
                        children: "2.4% from last year"
                    })]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest border border-[#bec9c2] rounded-xl p-6 shadow-[0_2px_4px_rgba(0,0,0,0.02)]",
                children: [jsxRuntimeExports.jsx("p", {
                    className: "font-label-sm text-label-sm text-on-surface-variant uppercase m-0 mb-2",
                    children: "Active Policies"
                }), jsxRuntimeExports.jsx("p", {
                    className: "font-display-lg text-display-lg text-on-surface m-0 tracking-tight",
                    children: Mt
                }), jsxRuntimeExports.jsxs("div", {
                    className: "mt-4 flex items-center text-on-surface-variant text-sm",
                    children: [jsxRuntimeExports.jsx("span", {
                        className: "material-symbols-outlined text-sm mr-1",
                        children: "history"
                    }), jsxRuntimeExports.jsxs("span", {
                        children: [mt, " ", mt === 1 ? "Policy" : "Policies", " Renewing Soon"]
                    })]
                })]
            })]
        }), jsxRuntimeExports.jsx("section", {
            className: "mb-6",
            children: jsxRuntimeExports.jsxs("div", {
                className: "bg-surface-container-lowest border border-[#bec9c2] rounded-2xl p-12 shadow-sm relative overflow-visible",
                children: [jsxRuntimeExports.jsxs("div", {
                    className: "flex flex-col md:flex-row justify-between items-start md:items-center mb-16 gap-4",
                    children: [jsxRuntimeExports.jsxs("div", {
                        children: [jsxRuntimeExports.jsx("h2", {
                            className: "font-headline-md text-headline-md text-on-surface m-0",
                            children: "Renewal Timeline"
                        }), jsxRuntimeExports.jsx("p", {
                            className: "text-on-surface-variant text-body-md m-0 mt-1",
                            children: "Drag the indicator to explore upcoming policy milestones"
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "flex items-center gap-3",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#bec9c2] rounded-lg shadow-sm",
                            children: [jsxRuntimeExports.jsx("label", {
                                className: "text-[10px] font-bold text-on-surface-variant uppercase tracking-wider select-none",
                                children: "Year"
                            }), jsxRuntimeExports.jsx("select", {
                                value: j,
                                onChange: vt => _e(parseInt(vt.target.value)),
                                className: "bg-transparent border-none py-0 pl-1 pr-6 text-xs font-bold text-[#004532] focus:ring-0 cursor-pointer outline-none font-sans",
                                children: [2024, 2025, 2026, 2027, 2028, 2029, 2030].map(vt => jsxRuntimeExports.jsx("option", {
                                    value: vt,
                                    children: vt
                                }, vt))
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "flex items-center gap-3 px-4 py-2 bg-[#ecefeb] rounded-full border border-[#bec9c2]",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined text-primary",
                                children: "calendar_month"
                            }), jsxRuntimeExports.jsx("span", {
                                className: "font-label-md text-on-surface font-semibold",
                                children: Tt.label
                            })]
                        })]
                    })]
                }), jsxRuntimeExports.jsx("div", {
                    className: "timeline-container py-24 px-12",
                    children: jsxRuntimeExports.jsxs("div", {
                        className: "timeline-track",
                        ref: ht,
                        onClick: Qt,
                        children: [showPopover && jsxRuntimeExports.jsx("div", {
                            id: "timeline-policy-popover",
                            className: "policy-popover active",
                            style: {
                                position: "fixed",
                                left: `${popoverCoords.x}px`,
                                top: `${popoverCoords.y}px`,
                                width: "240px",
                                zIndex: 1000,
                                pointerEvents: "auto",
                                visibility: "visible",
                                opacity: 1,
                                bottom: "auto",
                                transform: "none"
                            },
                            onClick: vt => vt.stopPropagation(),
                            children: jsxRuntimeExports.jsxs("div", {
                                className: "bg-white rounded-xl shadow-2xl border border-[#bec9c2] overflow-hidden relative",
                                children: [Rt ? jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, {
                                    children: [jsxRuntimeExports.jsxs("div", {
                                        className: "bg-[#004532] px-4 py-2.5 text-left",
                                        children: [jsxRuntimeExports.jsx("p", {
                                            className: "text-[9px] uppercase tracking-widest text-[#a6f2d1] font-bold m-0 mb-0.5",
                                            children: Rt.type
                                        }), jsxRuntimeExports.jsx("h4", {
                                            className: "text-white font-bold text-sm m-0 leading-tight truncate",
                                            children: Rt.planName
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "p-4 space-y-2 text-left",
                                        children: [jsxRuntimeExports.jsxs("div", {
                                            className: "flex justify-between items-center",
                                            children: [jsxRuntimeExports.jsx("span", {
                                                className: "text-on-surface-variant text-[11px] font-medium",
                                                children: "Insurer"
                                            }), jsxRuntimeExports.jsx("span", {
                                                className: "text-on-surface font-semibold text-xs",
                                                children: Rt.insurer
                                            })]
                                        }), jsxRuntimeExports.jsxs("div", {
                                            className: "flex justify-between items-center",
                                            children: [jsxRuntimeExports.jsx("span", {
                                                className: "text-on-surface-variant text-[11px] font-medium",
                                                children: "Premium"
                                            }), jsxRuntimeExports.jsx("span", {
                                                className: "text-primary font-bold text-xs",
                                                children: yr(Rt.premium)
                                            })]
                                        }), jsxRuntimeExports.jsxs("div", {
                                            className: "flex justify-between items-center",
                                            children: [jsxRuntimeExports.jsx("span", {
                                                className: "text-on-surface-variant text-[11px] font-medium",
                                                children: "Sum Assured"
                                            }), jsxRuntimeExports.jsx("span", {
                                                className: "text-on-surface font-semibold text-xs",
                                                children: yr(Rt.sumAssured)
                                            })]
                                        }), jsxRuntimeExports.jsxs("button", {
                                            onClick: () => tt(Rt),
                                            className: "w-full mt-2.5 bg-[#f1f4f0] border border-solid border-[#bec9c2] py-2 rounded-lg text-[#004532] text-[11px] font-bold hover:bg-[#ecefeb] transition-colors cursor-pointer flex items-center justify-center gap-1",
                                            children: [jsxRuntimeExports.jsx("span", {
                                                className: "material-symbols-outlined text-[14px]",
                                                children: "visibility"
                                            }), "View Policy"]
                                        })]
                                    })]
                                }) : jsxRuntimeExports.jsxs("div", {
                                    className: "p-4 text-center flex flex-col items-center justify-center min-h-[100px]",
                                    children: [jsxRuntimeExports.jsx("div", {
                                        className: "w-8 h-8 rounded-full bg-[#f1f4f0] flex items-center justify-center mb-2",
                                        children: jsxRuntimeExports.jsx("span", {
                                            className: "material-symbols-outlined text-[#707974] text-[16px]",
                                            children: "event_busy"
                                        })
                                    }), jsxRuntimeExports.jsx("h4", {
                                        className: "text-on-surface font-bold text-xs m-0",
                                        children: "No Renewals"
                                    }), jsxRuntimeExports.jsxs("p", {
                                        className: "text-on-surface-variant text-[10px] m-0 mt-1 max-w-[180px] leading-normal",
                                        children: ["No policy renewals scheduled for ", Tt.label]
                                    })]
                                }), jsxRuntimeExports.jsx("div", {
                                    className: `absolute w-4 h-4 rotate-45 z-10 ${popoverCoords.flipUp ? "bg-white -bottom-2 border-r border-b border-[#bec9c2]" : (Rt ? "bg-[#004532] -top-2 border-l border-t border-[#004532]" : "bg-white -top-2 border-l border-t border-[#bec9c2]")}`,
                                    style: {
                                        left: `${popoverCoords.arrowX}px`,
                                        transform: "translateX(-50%)"
                                    }
                                })]
                            })
                        }), jsxRuntimeExports.jsx("div", {
                            className: "timeline-progress",
                            style: {
                                width: `${ut/(bt.length-1)*100}%`
                            }
                        }), jsxRuntimeExports.jsx("div", {
                            className: "timeline-handle",
                            style: {
                                left: `${ut/(bt.length-1)*100}%`
                            },
                            onMouseDown: Gt,
                            onTouchStart: Gt
                        }), jsxRuntimeExports.jsx("div", {
                            className: "relative w-full h-full",
                            children: bt.map((vt, It) => {
                                const Jt = It / (bt.length - 1) * 100,
                                    sr = i.some(Vt => Ct(Vt, vt.date));
                                return jsxRuntimeExports.jsxs(Fragment, {
                                    children: [sr && jsxRuntimeExports.jsx("div", {
                                        className: "renewal-indicator",
                                        style: {
                                            left: `${Jt}%`
                                        }
                                    }), jsxRuntimeExports.jsx("div", {
                                        className: "month-marker",
                                        style: {
                                            left: `${Jt}%`
                                        },
                                        children: jsxRuntimeExports.jsx("span", {
                                            className: "text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block mt-1",
                                            children: vt.label
                                        })
                                    })]
                                }, It)
                            })
                        })]
                    })
                })]
            })
        }), jsxRuntimeExports.jsxs("section", {
            className: "mb-12",
            children: [jsxRuntimeExports.jsxs("div", {
                className: "mb-6",
                children: [jsxRuntimeExports.jsx("h2", {
                    className: "font-headline-md text-headline-md text-on-surface m-0",
                    children: "Active Portfolio"
                }), jsxRuntimeExports.jsx("p", {
                    className: "text-on-surface-variant text-body-md m-0 mt-1",
                    children: "Manage and view details of your current insurance assets."
                })]
            }), jsxRuntimeExports.jsx("div", {
                className: "grid grid-cols-1 md:grid-cols-2 gap-6",
                children: i.map(vt => {
                    const It = !!st[vt.id],
                        Jt = Wt(vt.type);
                    return jsxRuntimeExports.jsxs("div", {
                        className: `bg-surface-container-lowest border border-[#bec9c2] rounded-2xl overflow-hidden transition-all duration-300 shadow-sm hover:shadow-md ${It?"expanded":""}`,
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "p-6 cursor-pointer flex items-center justify-between group",
                            onClick: () => Ft(vt.id),
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex items-center gap-4",
                                children: [jsxRuntimeExports.jsx("div", {
                                    className: `w-12 h-12 rounded-full ${Jt.iconBg}`,
                                    children: jsxRuntimeExports.jsx("span", {
                                        className: "material-symbols-outlined",
                                        children: Jt.icon
                                    })
                                }), jsxRuntimeExports.jsxs("div", {
                                    children: [jsxRuntimeExports.jsx("span", {
                                        className: `text-[10px] font-bold tracking-widest uppercase block ${Jt.tagColor}`,
                                        children: Jt.tag
                                    }), jsxRuntimeExports.jsx("h3", {
                                        className: "font-headline-md text-lg text-on-surface m-0 leading-tight",
                                        children: vt.planName
                                    })]
                                })]
                            }), jsxRuntimeExports.jsxs("button", {
                                className: "flex items-center gap-1 text-primary font-label-md border-none bg-transparent cursor-pointer",
                                children: ["View Details", jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined chevron-icon",
                                    children: "expand_more"
                                })]
                            })]
                        }), jsxRuntimeExports.jsx("div", {
                            className: "collapsible-content",
                            children: jsxRuntimeExports.jsxs("div", {
                                className: "px-6 pb-6 pt-4 border-t border-outline-variant/30 space-y-6",
                                children: [jsxRuntimeExports.jsxs("div", {
                                    className: "grid grid-cols-2 gap-6 text-left",
                                    children: [jsxRuntimeExports.jsxs("div", {
                                        children: [jsxRuntimeExports.jsx("p", {
                                            className: "text-label-sm text-on-surface-variant uppercase m-0 mb-1",
                                            children: "Insurer"
                                        }), jsxRuntimeExports.jsx("p", {
                                            className: "text-on-surface font-semibold m-0",
                                            children: vt.insurer
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        children: [jsxRuntimeExports.jsx("p", {
                                            className: "text-label-sm text-on-surface-variant uppercase m-0 mb-1",
                                            children: "Annual Premium"
                                        }), jsxRuntimeExports.jsx("p", {
                                            className: "text-primary font-bold m-0",
                                            children: yr(vt.premium)
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        children: [jsxRuntimeExports.jsx("p", {
                                            className: "text-label-sm text-on-surface-variant uppercase m-0 mb-1",
                                            children: "Sum Assured"
                                        }), jsxRuntimeExports.jsx("p", {
                                            className: "text-on-surface font-semibold m-0",
                                            children: yr(vt.sumAssured)
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        children: [jsxRuntimeExports.jsx("p", {
                                            className: "text-label-sm text-on-surface-variant uppercase m-0 mb-1",
                                            children: "Nominee"
                                        }), jsxRuntimeExports.jsx("p", {
                                            className: "text-on-surface font-semibold m-0",
                                            children: vt.nominee || "—"
                                        })]
                                    }), jsxRuntimeExports.jsxs("div", {
                                        className: "col-span-2",
                                        children: [jsxRuntimeExports.jsx("p", {
                                            className: "text-label-sm text-on-surface-variant uppercase m-0 mb-1",
                                            children: "Renewal Date"
                                        }), jsxRuntimeExports.jsx("p", {
                                            className: "text-on-surface font-semibold m-0",
                                            children: wt(Dt(vt))
                                        })]
                                    })]
                                }), jsxRuntimeExports.jsxs("div", {
                                    className: "flex gap-3 pt-4 border-t border-outline-variant/30",
                                    children: [jsxRuntimeExports.jsxs("button", {
                                        onClick: () => ct(vt),
                                        className: "flex-1 py-2.5 rounded-lg border border-solid border-outline-variant text-on-surface-variant font-label-md hover:bg-surface-container-low transition-colors flex items-center justify-center gap-2 bg-white cursor-pointer",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "material-symbols-outlined text-[18px]",
                                            children: "edit"
                                        }), " Edit"]
                                    }), jsxRuntimeExports.jsxs("button", {
                                        onClick: () => s("Statement download started", "success"),
                                        className: "flex-1 py-2.5 rounded-lg bg-primary text-white border-none font-label-md hover:opacity-90 transition-all flex items-center justify-center gap-2 cursor-pointer",
                                        children: [jsxRuntimeExports.jsx("span", {
                                            className: "material-symbols-outlined text-[18px]",
                                            children: "download"
                                        }), " Download"]
                                    })]
                                })]
                            })
                        })]
                    }, vt.id)
                })
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "grid grid-cols-1 lg:grid-cols-12 gap-6",
            children: [jsxRuntimeExports.jsx("div", {
                className: "lg:col-span-4",
                children: jsxRuntimeExports.jsxs("div", {
                    className: "bg-surface-container-lowest border border-[#bec9c2] rounded-xl p-6 shadow-sm h-full flex flex-col justify-between",
                    children: [jsxRuntimeExports.jsxs("div", {
                        children: [jsxRuntimeExports.jsx("h3", {
                            className: "font-label-md text-label-md text-on-surface font-bold m-0 mb-6 text-left",
                            children: "Protection Breakdown"
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "relative w-48 h-48 mx-auto flex items-center justify-center",
                            children: [jsxRuntimeExports.jsxs("svg", {
                                className: "w-full h-full transform -rotate-90",
                                viewBox: "0 0 100 100",
                                children: [jsxRuntimeExports.jsx("circle", {
                                    cx: "50",
                                    cy: "50",
                                    fill: "transparent",
                                    r: "40",
                                    stroke: "#f1f4f0",
                                    strokeWidth: "12"
                                }), cr > 0 && jsxRuntimeExports.jsx("circle", {
                                    cx: "50",
                                    cy: "50",
                                    fill: "transparent",
                                    r: "40",
                                    stroke: "#004532",
                                    strokeDasharray: `${cr} ${gr}`,
                                    strokeDashoffset: "0",
                                    strokeWidth: "12"
                                }), rr > 0 && jsxRuntimeExports.jsx("circle", {
                                    cx: "50",
                                    cy: "50",
                                    fill: "transparent",
                                    r: "40",
                                    stroke: "#725c00",
                                    strokeDasharray: `${rr} ${gr}`,
                                    strokeDashoffset: `-${cr}`,
                                    strokeWidth: "12"
                                }), ir > 0 && jsxRuntimeExports.jsx("circle", {
                                    cx: "50",
                                    cy: "50",
                                    fill: "transparent",
                                    r: "40",
                                    stroke: "#652925",
                                    strokeDasharray: `${ir} ${gr}`,
                                    strokeDashoffset: `-${cr+rr}`,
                                    strokeWidth: "12"
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                className: "absolute inset-0 flex flex-col items-center justify-center",
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "text-label-sm text-on-surface-variant font-bold",
                                    children: "TOTAL"
                                }), jsxRuntimeExports.jsx("span", {
                                    className: "font-headline-md text-on-surface font-bold",
                                    children: Sr(_t)
                                })]
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "mt-8 space-y-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "flex items-center justify-between",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex items-center gap-3",
                                children: [jsxRuntimeExports.jsx("div", {
                                    className: "w-3 h-3 rounded-full bg-[#004532]"
                                }), jsxRuntimeExports.jsx("span", {
                                    className: "text-label-md text-on-surface font-medium",
                                    children: "Life Protection"
                                })]
                            }), jsxRuntimeExports.jsxs("span", {
                                className: "font-numeric-data text-on-surface font-bold text-right",
                                children: [ar, "%"]
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "flex items-center justify-between",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex items-center gap-3",
                                children: [jsxRuntimeExports.jsx("div", {
                                    className: "w-3 h-3 rounded-full bg-[#725c00]"
                                }), jsxRuntimeExports.jsx("span", {
                                    className: "text-label-md text-on-surface font-medium",
                                    children: "Asset Protection"
                                })]
                            }), jsxRuntimeExports.jsxs("span", {
                                className: "font-numeric-data text-on-surface font-bold text-right",
                                children: [Zt, "%"]
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "flex items-center justify-between",
                            children: [jsxRuntimeExports.jsxs("div", {
                                className: "flex items-center gap-3",
                                children: [jsxRuntimeExports.jsx("div", {
                                    className: "w-3 h-3 rounded-full bg-[#652925]"
                                }), jsxRuntimeExports.jsx("span", {
                                    className: "text-label-md text-on-surface font-medium",
                                    children: "Health Coverage"
                                })]
                            }), jsxRuntimeExports.jsxs("span", {
                                className: "font-numeric-data text-on-surface font-bold text-right",
                                children: [ur, "%"]
                            })]
                        })]
                    })]
                })
            }), jsxRuntimeExports.jsx("div", {
                className: "lg:col-span-5",
                children: jsxRuntimeExports.jsxs("div", {
                    className: "bg-surface-container-lowest border border-[#bec9c2] rounded-xl p-6 shadow-sm h-full text-left",
                    children: [jsxRuntimeExports.jsx("h3", {
                        className: "font-label-md text-label-md text-on-surface font-bold m-0 mb-6",
                        children: "Upcoming Renewals"
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "space-y-8 relative before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[2px] before:bg-outline-variant",
                        children: [pr.map((vt, It) => jsxRuntimeExports.jsxs("div", {
                            className: "relative pl-10",
                            children: [jsxRuntimeExports.jsx("div", {
                                className: `absolute left-0 top-1 w-6 h-6 rounded-full flex items-center justify-center ring-4 ring-white ${It===0?"bg-primary text-white":"bg-surface-variant text-on-surface-variant"}`,
                                children: jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined text-[14px]",
                                    children: It === 0 ? "priority_high" : "schedule"
                                })
                            }), jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("p", {
                                    className: `text-label-sm font-bold uppercase m-0 ${It===0?"text-primary":"text-on-surface-variant"}`,
                                    children: zt(vt.nextDate)
                                }), jsxRuntimeExports.jsx("p", {
                                    className: "text-on-surface font-medium text-lg m-0 mt-0.5",
                                    children: vt.planName
                                }), jsxRuntimeExports.jsxs("p", {
                                    className: "text-label-md text-on-surface-variant m-0 mt-0.5",
                                    children: [yr(vt.premium), " due • ", vt.type]
                                })]
                            })]
                        }, vt.id)), pr.length === 0 && jsxRuntimeExports.jsx("p", {
                            className: "text-on-surface-variant font-body-md italic text-center py-6",
                            children: "No upcoming renewals."
                        })]
                    })]
                })
            }), jsxRuntimeExports.jsx("div", {
                className: "lg:col-span-3",
                children: jsxRuntimeExports.jsxs("div", {
                    className: "bg-primary text-[#a6f2d1] rounded-xl p-6 shadow-sm h-full flex flex-col justify-between text-left",
                    children: [jsxRuntimeExports.jsxs("div", {
                        children: [jsxRuntimeExports.jsx("h3", {
                            className: "font-label-md text-label-md font-bold m-0 mb-4 text-white",
                            children: "Risk Coverage Ratio"
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "flex items-end gap-2 mb-6",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "text-5xl font-bold text-white leading-none",
                                children: "0.92"
                            }), jsxRuntimeExports.jsx("span", {
                                className: "text-white/60 text-label-md mb-1 font-semibold",
                                children: "/ 1.0"
                            })]
                        }), jsxRuntimeExports.jsx("div", {
                            className: "h-2 w-full bg-[#065f46] rounded-full overflow-hidden mb-6",
                            children: jsxRuntimeExports.jsx("div", {
                                className: "h-full bg-[#a6f2d1] transition-all duration-1000",
                                style: {
                                    width: "92%"
                                }
                            })
                        })]
                    }), jsxRuntimeExports.jsx("p", {
                        className: "text-label-md text-white/80 leading-relaxed italic m-0 pt-4 border-t border-white/10",
                        children: '"Your coverage is currently optimized. We recommend keeping the status quo for the next 6 months."'
                    })]
                })
            })]
        }), g && jsxRuntimeExports.jsx(ConfirmDialog, {
            msg: "Delete this policy?",
            onConfirm: () => Nt(g),
            onCancel: () => b(null)
        }), et && jsxRuntimeExports.jsx(Modal, {
            title: "Insurance Policy Overview",
            onClose: () => tt(null),
            children: (() => {
                var Vt;
                const vt = daysUntil(Dt(et)),
                    It = ((Vt = e.find($t => $t.id === et.owner_id)) == null ? void 0 : Vt.name) || "Primary Account Holder",
                    sr = {
                        "Term Life": {
                            bg: "bg-emerald-50",
                            text: "text-emerald-700",
                            border: "border-emerald-200",
                            icon: "shield_heart"
                        },
                        Health: {
                            bg: "bg-blue-50",
                            text: "text-blue-700",
                            border: "border-blue-200",
                            icon: "medical_services"
                        },
                        Motor: {
                            bg: "bg-amber-50",
                            text: "text-amber-700",
                            border: "border-amber-200",
                            icon: "directions_car"
                        },
                        Travel: {
                            bg: "bg-purple-50",
                            text: "text-purple-700",
                            border: "border-purple-200",
                            icon: "flight"
                        },
                        Home: {
                            bg: "bg-rose-50",
                            text: "text-rose-700",
                            border: "border-rose-200",
                            icon: "home"
                        }
                    } [et.type] || {
                        bg: "bg-gray-50",
                        text: "text-gray-700",
                        border: "border-gray-200",
                        icon: "policy"
                    };
                return jsxRuntimeExports.jsxs("div", {
                    className: "flex flex-col gap-6 text-left",
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: `p-6 rounded-2xl border border-solid ${sr.border} ${sr.bg} flex items-center justify-between`,
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "space-y-1",
                            children: [jsxRuntimeExports.jsxs("span", {
                                className: `inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${sr.text} bg-white border border-solid ${sr.border}`,
                                children: [jsxRuntimeExports.jsx("span", {
                                    className: "material-symbols-outlined text-[14px]",
                                    children: sr.icon
                                }), et.type]
                            }), jsxRuntimeExports.jsx("h3", {
                                className: "text-xl font-bold text-on-surface pt-1",
                                children: et.planName
                            }), jsxRuntimeExports.jsx("p", {
                                className: "text-sm text-on-surface-variant font-medium",
                                children: et.insurer
                            })]
                        }), jsxRuntimeExports.jsx("div", {
                            className: "w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-sm border border-solid border-outline-variant/30",
                            children: jsxRuntimeExports.jsx("span", {
                                className: `material-symbols-outlined text-[32px] ${sr.text}`,
                                children: sr.icon
                            })
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "grid grid-cols-1 md:grid-cols-2 gap-4",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "p-4 bg-surface-container-low border border-solid border-outline-variant/30 rounded-xl space-y-4",
                            children: [jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("p", {
                                    className: "text-[10px] font-bold text-on-surface-variant uppercase tracking-wider mb-1",
                                    children: "Policy Number"
                                }), jsxRuntimeExports.jsx("p", {
                                    className: "text-sm font-semibold text-on-surface font-mono",
                                    children: et.policyNo || "—"
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("p", {
                                    className: "text-[10px] font-bold text-on-surface-variant uppercase tracking-wider mb-1",
                                    children: "Insured Member"
                                }), jsxRuntimeExports.jsx("p", {
                                    className: "text-sm font-semibold text-on-surface",
                                    children: It
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("p", {
                                    className: "text-[10px] font-bold text-on-surface-variant uppercase tracking-wider mb-1",
                                    children: "Nominee Beneficiary"
                                }), jsxRuntimeExports.jsx("p", {
                                    className: "text-sm font-semibold text-on-surface",
                                    children: et.nominee || "Not Specified"
                                })]
                            })]
                        }), jsxRuntimeExports.jsxs("div", {
                            className: "p-4 bg-surface-container-low border border-solid border-outline-variant/30 rounded-xl space-y-4",
                            children: [jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("p", {
                                    className: "text-[10px] font-bold text-on-surface-variant uppercase tracking-wider mb-1",
                                    children: "Sum Assured Coverage"
                                }), jsxRuntimeExports.jsx("p", {
                                    className: "text-base font-extrabold text-on-surface",
                                    children: yr(et.sumAssured)
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("p", {
                                    className: "text-[10px] font-bold text-on-surface-variant uppercase tracking-wider mb-1",
                                    children: "Premium Installment"
                                }), jsxRuntimeExports.jsxs("p", {
                                    className: "text-base font-extrabold text-primary",
                                    children: [yr(et.premium), " ", jsxRuntimeExports.jsxs("span", {
                                        className: "text-xs font-normal text-on-surface-variant",
                                        children: ["/ ", et.premiumFreq]
                                    })]
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("p", {
                                    className: "text-[10px] font-bold text-on-surface-variant uppercase tracking-wider mb-1",
                                    children: "Coverage Term"
                                }), jsxRuntimeExports.jsxs("p", {
                                    className: "text-xs font-semibold text-on-surface-variant",
                                    children: [wt(et.startDate), " to ", wt(et.endDate) || "Ongoing"]
                                })]
                            })]
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "p-4 bg-surface-container-lowest border border-solid border-outline-variant/30 rounded-xl flex items-center justify-between",
                        children: [jsxRuntimeExports.jsxs("div", {
                            className: "flex items-center gap-3",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: `w-3.5 h-3.5 rounded-full flex items-center justify-center ${vt<=0?"bg-red-500 animate-pulse":vt<=30?"bg-amber-500 animate-pulse":"bg-emerald-500"}`
                            }), jsxRuntimeExports.jsxs("div", {
                                children: [jsxRuntimeExports.jsx("p", {
                                    className: "text-xs font-bold text-on-surface",
                                    children: "Premium Status"
                                }), jsxRuntimeExports.jsxs("p", {
                                    className: "text-xs text-on-surface-variant",
                                    children: ["Next payment due on ", jsxRuntimeExports.jsx("strong", {
                                        className: "text-on-surface",
                                        children: wt(Dt(et))
                                    })]
                                })]
                            })]
                        }), jsxRuntimeExports.jsx("span", {
                            className: `px-3 py-1 rounded-lg text-xs font-bold ${vt<=0?"bg-red-100 text-red-700":vt<=30?"bg-amber-100 text-amber-700":"bg-emerald-100 text-emerald-700"}`,
                            children: vt <= 0 ? "Overdue" : vt <= 30 ? `Due in ${vt}d` : `In ${vt} days`
                        })]
                    }), jsxRuntimeExports.jsxs("div", {
                        className: "flex justify-end gap-3 border-t border-solid border-outline-variant/30 pt-4 mt-2",
                        children: [jsxRuntimeExports.jsx("button", {
                            onClick: () => tt(null),
                            className: "px-5 py-2.5 rounded-xl border border-solid border-outline-variant text-on-surface font-semibold text-sm hover:bg-[#ecefeb] transition-colors cursor-pointer bg-white",
                            children: "Close"
                        }), jsxRuntimeExports.jsxs("button", {
                            onClick: () => {
                                tt(null), ct(et)
                            },
                            className: "px-6 py-2.5 rounded-xl bg-[#004532] text-white border-none font-semibold text-sm hover:opacity-90 transition-all cursor-pointer flex items-center gap-1.5",
                            children: [jsxRuntimeExports.jsx("span", {
                                className: "material-symbols-outlined text-[18px]",
                                children: "edit"
                            }), "Edit Policy"]
                        })]
                    })]
                })
            })()
        })]
    })
};

export const ReportsSection = ({
    owners: e,
    setOwners: s,
    showToast: i
}) => {
    const a = () => {
            const st = {
                    exportDate: new Date().toISOString(),
                    version: "2.0",
                    owners: DB.get("owners"),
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
                    snapshots: DB.get("snapshots")
                },
                at = new Blob([JSON.stringify(st, null, 2)], {
                    type: "application/json"
                }),
                dt = URL.createObjectURL(at),
                lt = document.createElement("a");
            lt.href = dt, lt.download = `MyCFO_Export_${fmtDate(today()).replace(/\//g,"-")}.json`, lt.click(), URL.revokeObjectURL(dt), i("Data exported successfully!", "success")
        },
        o = st => {
            const at = st.target.files[0];
            if (!at) return;
            const dt = new FileReader;
            dt.onload = async lt => {
                try {
                    const ct = JSON.parse(lt.target.result);
                    ct.owners && Array.isArray(ct.owners) ? (await DB.set("owners", ct.owners), s(ct.owners), console.log("✅ Imported owners:", ct.owners)) : console.warn("⚠️ No owners found in import file");
                    const pt = ["savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
                    for (const xt of pt) ct[xt] && Array.isArray(ct[xt]) && (await DB.set(xt, ct[xt]), console.log(`✅ Imported ${xt}:`, ct[xt].length, "records"));
                    i("✅ Data imported successfully! Refreshing page...", "success"), setTimeout(() => window.location.reload(), 2e3)
                } catch (ct) {
                    console.error("Import error:", ct), i("❌ Import failed: " + ct.message, "error")
                }
            }, dt.readAsText(at), st.target.value = ""
        },
        c = async () => {
            if (!confirm("⚠️ This will DELETE ALL DATA permanently. Are you sure?")) return;
            const st = ["owners", "savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
            for (const at of st) await DB.set(at, []);
            s([]), i("All data cleared! Refreshing...", "success"), setTimeout(() => window.location.reload(), 1e3)
        }, d = DB.get("savings").reduce((st, at) => st + Number(at.balance || 0), 0), h = DB.get("fd").reduce((st, at) => st + Number(at.principal || 0), 0), g = DB.get("stocks").reduce((st, at) => st + Number(at.qty || 0) * Number(at.cmp || 0), 0), b = DB.get("mf").reduce((st, at) => st + Number(at.marketValue || 0), 0), _ = DB.get("retirals").reduce((st, at) => st + Number(at.currentAmount || 0), 0), rt = DB.get("bonds").reduce((st, at) => st + Number(at.valueAtMarket || 0), 0), j = DB.get("commodities").reduce((st, at) => st + Number(at.amount || 0), 0), _e = DB.get("pms").reduce((st, at) => st + Number(at.currentAmount || 0), 0), et = DB.get("property").reduce((st, at) => st + Number(at.marketValue || 0), 0), tt = DB.get("loans").reduce((st, at) => st + Number(at.outstanding || 0), 0), ot = d + h + g + b + _ + rt + j + _e + et, it = ot - tt, nt = [{
            category: "Savings Accounts",
            amount: d,
            type: "asset"
        }, {
            category: "Fixed Deposits",
            amount: h,
            type: "asset"
        }, {
            category: "Stocks",
            amount: g,
            type: "asset"
        }, {
            category: "Mutual Funds",
            amount: b,
            type: "asset"
        }, {
            category: "Retirement Accounts",
            amount: _,
            type: "asset"
        }, {
            category: "Bonds",
            amount: rt,
            type: "asset"
        }, {
            category: "Commodities",
            amount: j,
            type: "asset"
        }, {
            category: "PMS/Alternative",
            amount: _e,
            type: "asset"
        }, {
            category: "Property",
            amount: et,
            type: "asset"
        }, {
            category: "Loans",
            amount: tt,
            type: "liability"
        }];
    return jsxRuntimeExports.jsxs(SectionWrap, {
        title: "Reports & Export",
        icon: "report",
        children: [jsxRuntimeExports.jsxs("div", {
            style: {
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: 12,
                marginBottom: 24
            },
            children: [jsxRuntimeExports.jsxs("div", {
                className: "stat-card",
                style: {
                    borderLeft: `3px solid ${theme.accent}`
                },
                children: [jsxRuntimeExports.jsx("div", {
                    className: "stat-label",
                    children: "Net Worth"
                }), jsxRuntimeExports.jsx("div", {
                    className: "stat-value",
                    style: {
                        color: theme.accent
                    },
                    children: fmtCurr(it, !0)
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "stat-card",
                style: {
                    borderLeft: `3px solid ${theme.accentGreen}`
                },
                children: [jsxRuntimeExports.jsx("div", {
                    className: "stat-label",
                    children: "Total Assets"
                }), jsxRuntimeExports.jsx("div", {
                    className: "stat-value",
                    style: {
                        color: theme.accentGreen
                    },
                    children: fmtCurr(ot, !0)
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "stat-card",
                style: {
                    borderLeft: `3px solid ${theme.accentRed}`
                },
                children: [jsxRuntimeExports.jsx("div", {
                    className: "stat-label",
                    children: "Total Liabilities"
                }), jsxRuntimeExports.jsx("div", {
                    className: "stat-value",
                    style: {
                        color: theme.accentRed
                    },
                    children: fmtCurr(tt, !0)
                })]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            style: {
                marginBottom: 24
            },
            children: [jsxRuntimeExports.jsx("h3", {
                className: "syne",
                style: {
                    fontSize: 16,
                    fontWeight: 700,
                    marginBottom: 12
                },
                children: "Portfolio Summary"
            }), jsxRuntimeExports.jsx("div", {
                style: {
                    overflowX: "auto",
                    borderRadius: 12,
                    border: `1px solid ${theme.border}`
                },
                children: jsxRuntimeExports.jsxs("table", {
                    children: [jsxRuntimeExports.jsx("thead", {
                        children: jsxRuntimeExports.jsxs("tr", {
                            children: [jsxRuntimeExports.jsx("th", {
                                children: "Category"
                            }), jsxRuntimeExports.jsx("th", {
                                children: "Type"
                            }), jsxRuntimeExports.jsx("th", {
                                style: {
                                    textAlign: "right"
                                },
                                children: "Amount"
                            }), jsxRuntimeExports.jsx("th", {
                                style: {
                                    textAlign: "right"
                                },
                                children: "% of Total"
                            })]
                        })
                    }), jsxRuntimeExports.jsx("tbody", {
                        children: nt.filter(st => st.amount > 0).map((st, at) => jsxRuntimeExports.jsxs("tr", {
                            children: [jsxRuntimeExports.jsx("td", {
                                children: st.category
                            }), jsxRuntimeExports.jsx("td", {
                                children: jsxRuntimeExports.jsx("span", {
                                    className: st.type === "asset" ? "badge badge-green" : "badge badge-red",
                                    children: st.type === "asset" ? "Asset" : "Liability"
                                })
                            }), jsxRuntimeExports.jsx("td", {
                                style: {
                                    textAlign: "right"
                                },
                                className: "mono",
                                children: fmtCurr(st.amount)
                            }), jsxRuntimeExports.jsx("td", {
                                style: {
                                    textAlign: "right"
                                },
                                className: "mono",
                                children: fmtPct(st.amount / ot * 100)
                            })]
                        }, at))
                    })]
                })
            })]
        }), jsxRuntimeExports.jsxs("div", {
            style: {
                display: "flex",
                flexDirection: "column",
                gap: 16
            },
            children: [jsxRuntimeExports.jsxs("div", {
                className: "card",
                children: [jsxRuntimeExports.jsx("h3", {
                    className: "syne",
                    style: {
                        fontSize: 16,
                        fontWeight: 700,
                        marginBottom: 8
                    },
                    children: "📤 Export Data"
                }), jsxRuntimeExports.jsx("p", {
                    style: {
                        fontSize: 13,
                        color: theme.textMuted,
                        marginBottom: 12
                    },
                    children: "Download all your financial data including family members as a JSON file for backup."
                }), jsxRuntimeExports.jsxs("button", {
                    className: "btn btn-primary",
                    onClick: a,
                    children: [jsxRuntimeExports.jsx(Icon, {
                        name: "download"
                    }), " Export All Data"]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "card",
                children: [jsxRuntimeExports.jsx("h3", {
                    className: "syne",
                    style: {
                        fontSize: 16,
                        fontWeight: 700,
                        marginBottom: 8
                    },
                    children: "📥 Import Data"
                }), jsxRuntimeExports.jsx("p", {
                    style: {
                        fontSize: 13,
                        color: theme.textMuted,
                        marginBottom: 12
                    },
                    children: "Import previously exported data. This will REPLACE all current data."
                }), jsxRuntimeExports.jsx("input", {
                    type: "file",
                    accept: ".json",
                    onChange: o,
                    style: {
                        display: "none"
                    },
                    id: "import-file"
                }), jsxRuntimeExports.jsxs("label", {
                    htmlFor: "import-file",
                    className: "btn btn-secondary",
                    style: {
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8
                    },
                    children: [jsxRuntimeExports.jsx(Icon, {
                        name: "upload"
                    }), " Import Data"]
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "card",
                style: {
                    borderLeft: `3px solid ${theme.accentRed}`
                },
                children: [jsxRuntimeExports.jsx("h3", {
                    className: "syne",
                    style: {
                        fontSize: 16,
                        fontWeight: 700,
                        marginBottom: 8,
                        color: theme.accentRed
                    },
                    children: "⚠️ Clear All Data"
                }), jsxRuntimeExports.jsx("p", {
                    style: {
                        fontSize: 13,
                        color: theme.textMuted,
                        marginBottom: 12
                    },
                    children: "Permanently delete all data including family members. This cannot be undone!"
                }), jsxRuntimeExports.jsxs("button", {
                    className: "btn btn-danger",
                    onClick: c,
                    children: [jsxRuntimeExports.jsx(Icon, {
                        name: "del"
                    }), " Clear All Data"]
                })]
            })]
        })]
    })
};

export const RetirementSection = () => {
    const e = DB.getObj("retirement_cfg", {
            currentAge: 35,
            retireAge: 60,
            lifeExp: 85,
            monthlyExpenses: 5e4,
            monthlyIncome: 15e4,
            expectedReturn: 10,
            inflation: 6,
            currentNetWorth: 0
        }),
        [s, i] = useState(e),
        a = (h, g) => i(b => ({
            ...b,
            [h]: g
        })),
        [o, c] = useState(null),
        d = () => {
            const h = s.retireAge - s.currentAge,
                g = s.lifeExp - s.retireAge,
                b = s.expectedReturn / 100,
                _ = s.inflation / 100,
                j = (s.monthlyIncome - s.monthlyExpenses) * 12,
                _e = (1 + b) / (1 + _) - 1,
                et = (Number(s.currentNetWorth) || 0) * Math.pow(1 + b, h),
                tt = j * ((Math.pow(1 + b, h) - 1) / b),
                ot = et + tt,
                it = s.monthlyExpenses * Math.pow(1 + _, h),
                st = it * 12 * ((1 - Math.pow(1 + _e, -g)) / _e),
                at = ot - st;
            DB.setObj("retirement_cfg", s), c({
                corpus: ot,
                reqCorpus: st,
                surplus: at,
                monthlyExpRetire: it,
                fvCurrentNW: et,
                fvSavings: tt,
                yearsToRetire: h,
                retireYears: g
            })
        };
    return jsxRuntimeExports.jsxs("div", {
        className: "w-full px-4 py-8",
        style: {
            display: "flex",
            flexDirection: "column",
            gap: 24
        },
        children: [jsxRuntimeExports.jsx("h1", {
            className: "syne",
            style: {
                fontSize: 24,
                fontWeight: 800
            },
            children: "🎯 Retirement Planner"
        }), jsxRuntimeExports.jsxs("div", {
            style: {
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 24
            },
            children: [jsxRuntimeExports.jsxs("div", {
                className: "card",
                children: [jsxRuntimeExports.jsx("div", {
                    className: "section-title",
                    style: {
                        marginBottom: 20
                    },
                    children: "Planning Parameters"
                }), jsxRuntimeExports.jsxs("div", {
                    className: "form-grid form-grid-2",
                    children: [jsxRuntimeExports.jsx(Field, {
                        label: "Current Age",
                        children: jsxRuntimeExports.jsx(IndianNumberInput, {
                            value: s.currentAge,
                            onChange: h => a("currentAge", Number(h || 0))
                        })
                    }), jsxRuntimeExports.jsx(Field, {
                        label: "Retirement Age",
                        children: jsxRuntimeExports.jsx(IndianNumberInput, {
                            value: s.retireAge,
                            onChange: h => a("retireAge", Number(h || 0))
                        })
                    }), jsxRuntimeExports.jsx(Field, {
                        label: "Life Expectancy",
                        children: jsxRuntimeExports.jsx(IndianNumberInput, {
                            value: s.lifeExp,
                            onChange: h => a("lifeExp", Number(h || 0))
                        })
                    }), jsxRuntimeExports.jsx(Field, {
                        label: "Expected Return (%)",
                        children: jsxRuntimeExports.jsx(IndianNumberInput, {
                            value: s.expectedReturn,
                            onChange: h => a("expectedReturn", Number(h || 0))
                        })
                    }), jsxRuntimeExports.jsx(Field, {
                        label: "Inflation (%)",
                        children: jsxRuntimeExports.jsx(IndianNumberInput, {
                            value: s.inflation,
                            onChange: h => a("inflation", Number(h || 0))
                        })
                    }), jsxRuntimeExports.jsx(Field, {
                        label: "Monthly Income (₹)",
                        children: jsxRuntimeExports.jsx(IndianNumberInput, {
                            value: s.monthlyIncome,
                            onChange: h => a("monthlyIncome", Number(h || 0))
                        })
                    }), jsxRuntimeExports.jsx(Field, {
                        label: "Monthly Expenses (₹)",
                        children: jsxRuntimeExports.jsx(IndianNumberInput, {
                            value: s.monthlyExpenses,
                            onChange: h => a("monthlyExpenses", Number(h || 0))
                        })
                    }), jsxRuntimeExports.jsx(Field, {
                        label: "Current Net Worth (₹)",
                        children: jsxRuntimeExports.jsx(IndianNumberInput, {
                            value: s.currentNetWorth,
                            onChange: h => a("currentNetWorth", Number(h || 0))
                        })
                    })]
                }), jsxRuntimeExports.jsx("button", {
                    className: "btn btn-primary",
                    style: {
                        marginTop: 20,
                        width: "100%"
                    },
                    onClick: d,
                    children: "📊 Calculate Retirement Projections"
                })]
            }), jsxRuntimeExports.jsx("div", {
                style: {
                    display: "flex",
                    flexDirection: "column",
                    gap: 16
                },
                children: o ? jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, {
                    children: [jsxRuntimeExports.jsxs("div", {
                        className: "card",
                        style: {
                            borderTop: `3px solid ${o.surplus>=0?theme.accentGreen:theme.accentRed}`
                        },
                        children: [jsxRuntimeExports.jsx("div", {
                            className: "stat-label",
                            children: "Retirement Status"
                        }), jsxRuntimeExports.jsx("div", {
                            style: {
                                fontSize: 28,
                                fontWeight: 800,
                                fontFamily: "Times New Roman, serif",
                                color: o.surplus >= 0 ? theme.accentGreen : theme.accentRed,
                                marginTop: 8
                            },
                            children: o.surplus >= 0 ? "✅ On Track" : "⚠️ Shortfall"
                        }), jsxRuntimeExports.jsxs("div", {
                            style: {
                                fontSize: 14,
                                color: theme.textMuted,
                                marginTop: 4
                            },
                            children: [o.surplus >= 0 ? "Surplus" : "Deficit", ": ", jsxRuntimeExports.jsx("span", {
                                className: "mono",
                                children: fmtCurr(Math.abs(o.surplus), !0)
                            })]
                        })]
                    }), [{
                        l: "Projected Corpus at Retirement",
                        v: o.corpus,
                        c: theme.accent
                    }, {
                        l: "Required Corpus (Inflation-adj.)",
                        v: o.reqCorpus,
                        c: theme.accentGold
                    }, {
                        l: "FV of Current Net Worth",
                        v: o.fvCurrentNW,
                        c: theme.accentGreen
                    }, {
                        l: "FV of Future Savings",
                        v: o.fvSavings,
                        c: "#A78BFA"
                    }, {
                        l: "Monthly Expense at Retirement",
                        v: o.monthlyExpRetire,
                        c: theme.textMuted
                    }].map(h => jsxRuntimeExports.jsxs("div", {
                        className: "stat-card",
                        children: [jsxRuntimeExports.jsx("div", {
                            className: "stat-label",
                            children: h.l
                        }), jsxRuntimeExports.jsx("div", {
                            className: "stat-value",
                            style: {
                                color: h.c,
                                fontSize: 18,
                                marginTop: 6
                            },
                            children: fmtCurr(h.v, !0)
                        })]
                    }, h.l)), jsxRuntimeExports.jsxs("div", {
                        className: "card",
                        children: [jsxRuntimeExports.jsx("div", {
                            style: {
                                fontSize: 13,
                                color: theme.textMuted,
                                marginBottom: 12
                            },
                            children: "TIMELINE"
                        }), jsxRuntimeExports.jsxs("div", {
                            style: {
                                display: "flex",
                                gap: 20
                            },
                            children: [jsxRuntimeExports.jsxs("div", {
                                style: {
                                    flex: 1,
                                    textAlign: "center"
                                },
                                children: [jsxRuntimeExports.jsx("div", {
                                    style: {
                                        fontSize: 32,
                                        fontWeight: 800,
                                        fontFamily: "Times New Roman, serif",
                                        color: theme.accent
                                    },
                                    children: o.yearsToRetire
                                }), jsxRuntimeExports.jsx("div", {
                                    style: {
                                        fontSize: 12,
                                        color: theme.textMuted
                                    },
                                    children: "years to retire"
                                })]
                            }), jsxRuntimeExports.jsxs("div", {
                                style: {
                                    flex: 1,
                                    textAlign: "center"
                                },
                                children: [jsxRuntimeExports.jsx("div", {
                                    style: {
                                        fontSize: 32,
                                        fontWeight: 800,
                                        fontFamily: "Times New Roman, serif",
                                        color: theme.accentGold
                                    },
                                    children: o.retireYears
                                }), jsxRuntimeExports.jsx("div", {
                                    style: {
                                        fontSize: 12,
                                        color: theme.textMuted
                                    },
                                    children: "years in retirement"
                                })]
                            })]
                        })]
                    })]
                }) : jsxRuntimeExports.jsx("div", {
                    className: "card",
                    style: {
                        flex: 1,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center"
                    },
                    children: jsxRuntimeExports.jsxs("div", {
                        className: "empty-state",
                        children: [jsxRuntimeExports.jsx("div", {
                            className: "empty-icon",
                            children: "🎯"
                        }), jsxRuntimeExports.jsx("div", {
                            className: "empty-text",
                            children: "Fill parameters and click Calculate"
                        }), jsxRuntimeExports.jsx("div", {
                            className: "empty-sub",
                            children: "Get your retirement projection"
                        })]
                    })
                })
            })]
        })]
    })
};

export const CommoditiesSection = ({
    owners: e,
    showToast: s
}) => {
    const [i, a] = useState(() => DB.get("commodities")), [o, c] = useState(!1), [d, h] = useState(null), [g, b] = useState(null), [_, rt] = useState([]), j = {
        owner_id: "",
        commodityType: "Gold",
        grams: "",
        ratePerGram: "",
        amount: ""
    }, [_e, et] = useState(j), tt = () => {
        const at = Number(_e.grams) || 0,
            dt = Number(_e.ratePerGram) || 0;
        et(lt => ({
            ...lt,
            amount: at * dt
        }))
    };
    useEffect(() => {
        e.length === 1 && !d && !_e.owner_id && et(at => ({
            ...at,
            owner_id: e[0].id
        }))
    }, [e, d, _e.owner_id]);
    const ot = async () => {
        rt([]);
        const at = validateForm(_e, ["owner_id", "commodityType", "grams", "ratePerGram"]);
        if (!at.valid) {
            rt(at.errors), s("Please fill all required fields", "error");
            return
        }
        const dt = validatePositiveNumbers(_e, ["grams", "ratePerGram"]);
        if (dt.length > 0) {
            rt(dt), s("Numeric values should be positive and > 0", "error");
            return
        }
        const lt = Number(_e.grams) || 0,
            ct = Number(_e.ratePerGram) || 0,
            pt = lt * ct,
            xt = {
                ..._e,
                amount: pt
            },
            Nt = d ? i.map(Ft => Ft.id === d.id ? {
                ...xt,
                id: d.id
            } : Ft) : [...i, {
                ...xt,
                id: genId()
            }];
        await DB.set("commodities", Nt), a(Nt), c(!1), h(null), et(j), s("Commodity saved!", "success")
    }, it = async at => {
        const dt = i.filter(lt => lt.id !== (at && at.id ? at.id : at));
        await DB.set("commodities", dt), a(dt), b(null), s("Record deleted", "success")
    }, nt = i.reduce((at, dt) => at + Number(dt.amount || 0), 0), st = [{
        key: "commodityType",
        label: "Type",
        render: at => jsxRuntimeExports.jsx("span", {
            className: "badge badge-gold",
            children: at
        })
    }, {
        key: "owner_id",
        label: "Owner",
        render: at => jsxRuntimeExports.jsxs("span", {
            className: "owner-chip",
            children: [jsxRuntimeExports.jsx(Icon, {
                name: "user",
                size: 10
            }), ownerName(at, e)]
        })
    }, {
        key: "grams",
        label: "Grams",
        render: at => jsxRuntimeExports.jsxs("span", {
            className: "mono",
            children: [Number(at).toFixed(2), "g"]
        })
    }, {
        key: "ratePerGram",
        label: "Rate/Gram",
        render: at => jsxRuntimeExports.jsxs("span", {
            className: "mono",
            children: ["₹", Number(at).toLocaleString("en-IN")]
        })
    }, {
        key: "amount",
        label: "Total Value",
        render: at => jsxRuntimeExports.jsx("span", {
            className: "mono",
            style: {
                color: theme.accentGreen
            },
            children: fmtCurr(at)
        })
    }];
    return jsxRuntimeExports.jsxs(SectionWrap, {
        title: "Commodities",
        icon: "commodity",
        onAdd: () => {
            h(null), et(j), rt([]), c(!0)
        },
        total: nt,
        totalLabel: "Total Value",
        children: [jsxRuntimeExports.jsx(DataTable, {
            cols: st,
            rows: i,
            onEdit: at => {
                h(at), et(at), rt([]), c(!0)
            },
            onDelete: at => b(at)
        }), o && jsxRuntimeExports.jsxs(Modal, {
            title: d ? "Edit Commodity" : "Add Commodity",
            onClose: () => {
                c(!1), h(null), rt([])
            },
            wide: !0,
            children: [_.length > 0 && jsxRuntimeExports.jsxs("div", {
                style: {
                    marginBottom: 20,
                    padding: 10,
                    background: theme.accentRed + "20",
                    border: `1px solid ${theme.accentRed}`,
                    borderRadius: 8
                },
                children: [jsxRuntimeExports.jsx("div", {
                    style: {
                        fontWeight: 600,
                        color: theme.accentRed,
                        marginBottom: 5
                    },
                    children: "Please fix the following errors:"
                }), jsxRuntimeExports.jsx("ul", {
                    style: {
                        margin: 0,
                        paddingLeft: 20,
                        color: theme.accentRed
                    },
                    children: _.map((at, dt) => jsxRuntimeExports.jsx("li", {
                        children: at
                    }, dt))
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "form-grid form-grid-2",
                children: [jsxRuntimeExports.jsx(Field, {
                    label: "Owner",
                    children: jsxRuntimeExports.jsx(OwnerSelect, {
                        value: _e.owner_id,
                        onChange: at => et({
                            ..._e,
                            owner_id: at
                        }),
                        owners: e
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Commodity Type",
                    children: jsxRuntimeExports.jsx("select", {
                        value: _e.commodityType,
                        onChange: at => et({
                            ..._e,
                            commodityType: at.target.value
                        }),
                        style: _.some(at => at.includes("Commodity Type")) ? {
                            borderColor: theme.accentRed
                        } : {},
                        children: commodityTypes.map(at => jsxRuntimeExports.jsx("option", {
                            children: at
                        }, at))
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Grams",
                    children: jsxRuntimeExports.jsx("input", {
                        type: "number",
                        step: "0.01",
                        value: _e.grams,
                        onChange: at => {
                            et({
                                ..._e,
                                grams: at.target.value
                            }), setTimeout(tt, 0)
                        },
                        placeholder: "0.00",
                        style: _.some(at => at.includes("Grams")) ? {
                            borderColor: theme.accentRed
                        } : {}
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Rate per Gram (₹)",
                    children: jsxRuntimeExports.jsx(IndianNumberInput, {
                        value: _e.ratePerGram,
                        onChange: at => {
                            et({
                                ..._e,
                                ratePerGram: at
                            }), setTimeout(tt, 0)
                        },
                        placeholder: "0.00",
                        style: _.some(at => at.includes("Rate Per Gram")) ? {
                            borderColor: theme.accentRed
                        } : {}
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Total Amount (₹)",
                    col: "1 / -1",
                    children: jsxRuntimeExports.jsx("div", {
                        style: {
                            padding: "8px 12px",
                            background: theme.surfaceAlt,
                            borderRadius: 8,
                            fontFamily: "Times New Roman, serif",
                            fontSize: 16,
                            color: theme.accentGreen
                        },
                        children: fmtCurr(_e.amount || 0)
                    })
                })]
            }), jsxRuntimeExports.jsxs("div", {
                style: {
                    display: "flex",
                    gap: 10,
                    marginTop: 20,
                    justifyContent: "flex-end"
                },
                children: [jsxRuntimeExports.jsx("button", {
                    className: "btn btn-secondary",
                    onClick: () => {
                        c(!1), h(null)
                    },
                    children: "Cancel"
                }), jsxRuntimeExports.jsxs("button", {
                    className: "btn btn-primary",
                    onClick: ot,
                    children: [jsxRuntimeExports.jsx(Icon, {
                        name: "save"
                    }), " Save"]
                })]
            })]
        }), g && jsxRuntimeExports.jsx(ConfirmDialog, {
            msg: "Delete this commodity?",
            onConfirm: () => it(g),
            onCancel: () => b(null)
        })]
    })
};

export const PMSSection = ({
    owners: e,
    showToast: s
}) => {
    const [i, a] = useState(() => DB.get("pms")), [o, c] = useState(!1), [d, h] = useState(null), [g, b] = useState(null), [_, rt] = useState([]), j = {
        owner_id: "",
        investmentType: "PMS",
        company: "",
        pmsName: "",
        investedDate: today(),
        investedAmount: "",
        currentAmount: "",
        gain: "",
        gainPct: ""
    }, [_e, et] = useState(j);
    useEffect(() => {
        e.length === 1 && !d && !_e.owner_id && et(at => ({
            ...at,
            owner_id: e[0].id
        }))
    }, [e, d, _e.owner_id]);
    const tt = () => {
            const at = Number(_e.investedAmount) || 0,
                lt = (Number(_e.currentAmount) || 0) - at,
                ct = at > 0 ? lt / at * 100 : 0;
            et(pt => ({
                ...pt,
                gain: lt,
                gainPct: ct
            }))
        },
        ot = async () => {
            rt([]);
            const at = validateForm(_e, ["owner_id", "investmentType", "company", "pmsName", "investedDate", "investedAmount", "currentAmount"]);
            if (!at.valid) {
                rt(at.errors), s("Please fill all required fields", "error");
                return
            }
            const dt = validatePositiveNumbers(_e, ["investedAmount", "currentAmount"]);
            if (dt.length > 0) {
                rt(dt), s("Numeric values should be positive and > 0", "error");
                return
            }
            const lt = Number(_e.investedAmount) || 0,
                pt = (Number(_e.currentAmount) || 0) - lt,
                xt = lt > 0 ? pt / lt * 100 : 0,
                Nt = {
                    ..._e,
                    gain: pt,
                    gainPct: xt
                },
                Ft = d ? i.map(_t => _t.id === d.id ? {
                    ...Nt,
                    id: d.id
                } : _t) : [...i, {
                    ...Nt,
                    id: genId()
                }];
            await DB.set("pms", Ft), a(Ft), c(!1), h(null), et(j), s("PMS record saved!", "success")
        }, it = async at => {
            const dt = i.filter(lt => lt.id !== (at && at.id ? at.id : at));
            await DB.set("pms", dt), a(dt), b(null), s("Record deleted", "success")
        }, nt = i.reduce((at, dt) => at + Number(dt.currentAmount || 0), 0), st = [{
            key: "investmentType",
            label: "Type",
            render: at => jsxRuntimeExports.jsx("span", {
                className: "badge badge-blue",
                children: at
            })
        }, {
            key: "company",
            label: "Company"
        }, {
            key: "pmsName",
            label: "Portfolio Name"
        }, {
            key: "owner_id",
            label: "Owner",
            render: at => jsxRuntimeExports.jsxs("span", {
                className: "owner-chip",
                children: [jsxRuntimeExports.jsx(Icon, {
                    name: "user",
                    size: 10
                }), ownerName(at, e)]
            })
        }, {
            key: "investedAmount",
            label: "Invested",
            render: at => jsxRuntimeExports.jsx("span", {
                className: "mono",
                children: fmtCurr(at)
            })
        }, {
            key: "currentAmount",
            label: "Current Value",
            render: at => jsxRuntimeExports.jsx("span", {
                className: "mono",
                style: {
                    color: theme.accentGreen
                },
                children: fmtCurr(at)
            })
        }, {
            key: "gain",
            label: "Gain",
            render: (at, dt) => {
                const lt = Number(dt.gain) || 0,
                    ct = Number(dt.gainPct) || 0;
                return jsxRuntimeExports.jsxs("span", {
                    className: lt >= 0 ? "badge badge-green" : "badge badge-red",
                    children: [fmtCurr(lt, !0), " (", fmtPct(ct), ")"]
                })
            }
        }];
    return jsxRuntimeExports.jsxs(SectionWrap, {
        title: "PMS / Alternative Investments",
        icon: "pms",
        onAdd: () => {
            h(null), et(j), c(!0)
        },
        total: nt,
        totalLabel: "Current Value",
        children: [jsxRuntimeExports.jsx(DataTable, {
            cols: st,
            rows: i,
            onEdit: at => {
                h(at), et(at), rt([]), c(!0)
            },
            onDelete: at => b(at)
        }), o && jsxRuntimeExports.jsxs(Modal, {
            title: d ? "Edit PMS" : "Add PMS Investment",
            onClose: () => {
                c(!1), h(null)
            },
            wide: !0,
            children: [_.length > 0 && jsxRuntimeExports.jsxs("div", {
                style: {
                    marginBottom: 20,
                    padding: 10,
                    background: theme.accentRed + "20",
                    border: `1px solid ${theme.accentRed}`,
                    borderRadius: 8
                },
                children: [jsxRuntimeExports.jsx("div", {
                    style: {
                        fontWeight: 600,
                        color: theme.accentRed,
                        marginBottom: 5
                    },
                    children: "Please fix the following errors:"
                }), jsxRuntimeExports.jsx("ul", {
                    style: {
                        margin: 0,
                        paddingLeft: 20,
                        color: theme.accentRed
                    },
                    children: _.map((at, dt) => jsxRuntimeExports.jsx("li", {
                        children: at
                    }, dt))
                })]
            }), jsxRuntimeExports.jsxs("div", {
                className: "form-grid form-grid-3",
                children: [jsxRuntimeExports.jsx(Field, {
                    label: "Owner",
                    children: jsxRuntimeExports.jsx(OwnerSelect, {
                        value: _e.owner_id,
                        onChange: at => et({
                            ..._e,
                            owner_id: at
                        }),
                        owners: e
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Investment Type",
                    children: jsxRuntimeExports.jsx("select", {
                        value: _e.investmentType,
                        onChange: at => et({
                            ..._e,
                            investmentType: at.target.value
                        }),
                        children: pmsTypes.map(at => jsxRuntimeExports.jsx("option", {
                            children: at
                        }, at))
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Company",
                    children: jsxRuntimeExports.jsx("input", {
                        value: _e.company,
                        onChange: at => et({
                            ..._e,
                            company: at.target.value
                        }),
                        placeholder: "e.g., Motilal Oswal"
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Portfolio Name",
                    children: jsxRuntimeExports.jsx("input", {
                        value: _e.pmsName,
                        onChange: at => et({
                            ..._e,
                            pmsName: at.target.value
                        }),
                        placeholder: "Fund name"
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Invested Date",
                    children: jsxRuntimeExports.jsx("input", {
                        type: "date",
                        value: _e.investedDate,
                        onChange: at => et({
                            ..._e,
                            investedDate: at.target.value
                        })
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Invested Amount (₹)",
                    children: jsxRuntimeExports.jsx(IndianNumberInput, {
                        value: _e.investedAmount,
                        onChange: at => {
                            et({
                                ..._e,
                                investedAmount: at
                            }), setTimeout(tt, 0)
                        },
                        placeholder: "0.00"
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Current Amount (₹)",
                    col: "1 / -1",
                    children: jsxRuntimeExports.jsx(IndianNumberInput, {
                        value: _e.currentAmount,
                        onChange: at => {
                            et({
                                ..._e,
                                currentAmount: at
                            }), setTimeout(tt, 0)
                        },
                        placeholder: "0.00"
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Gain (₹)",
                    col: "1 / 2",
                    children: jsxRuntimeExports.jsx("div", {
                        style: {
                            padding: "8px 12px",
                            background: theme.surfaceAlt,
                            borderRadius: 8,
                            fontFamily: "Times New Roman, serif",
                            fontSize: 16,
                            color: (Number(_e.gain) || 0) >= 0 ? theme.accentGreen : theme.accentRed
                        },
                        children: fmtCurr(_e.gain || 0)
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Gain (%)",
                    col: "2 / -1",
                    children: jsxRuntimeExports.jsx("div", {
                        style: {
                            padding: "8px 12px",
                            background: theme.surfaceAlt,
                            borderRadius: 8,
                            fontFamily: "Times New Roman, serif",
                            fontSize: 16,
                            color: (Number(_e.gainPct) || 0) >= 0 ? theme.accentGreen : theme.accentRed
                        },
                        children: fmtPct(_e.gainPct || 0)
                    })
                })]
            }), jsxRuntimeExports.jsxs("div", {
                style: {
                    display: "flex",
                    gap: 10,
                    marginTop: 20,
                    justifyContent: "flex-end"
                },
                children: [jsxRuntimeExports.jsx("button", {
                    className: "btn btn-secondary",
                    onClick: () => {
                        c(!1), h(null)
                    },
                    children: "Cancel"
                }), jsxRuntimeExports.jsxs("button", {
                    className: "btn btn-primary",
                    onClick: ot,
                    children: [jsxRuntimeExports.jsx(Icon, {
                        name: "save"
                    }), " Save"]
                })]
            })]
        }), g && jsxRuntimeExports.jsx(ConfirmDialog, {
            msg: "Delete this PMS investment?",
            onConfirm: () => it(g),
            onCancel: () => b(null)
        })]
    })
};

export const SnapshotsSection = ({
    owners: e,
    showToast: s
}) => {
    const [i, a] = useState(() => DB.get("snapshots")), [o, c] = useState(!1), [d, h] = useState(null), [g, b] = useState({
        snapshotDate: today(),
        notes: ""
    }), _ = async () => {
        const _e = DB.get("savings"),
            et = DB.get("fd"),
            tt = DB.get("stocks"),
            ot = DB.get("mf"),
            it = DB.get("retirals"),
            nt = DB.get("bonds"),
            st = DB.get("commodities"),
            at = DB.get("pms"),
            dt = DB.get("property"),
            lt = DB.get("loans"),
            ct = _e.reduce((Rt, ht) => Rt + Number(ht.balance || 0), 0),
            pt = et.reduce((Rt, ht) => Rt + Number(ht.principal || 0), 0),
            xt = tt.reduce((Rt, ht) => Rt + Number(ht.qty || 0) * Number(ht.cmp || 0), 0),
            Nt = ot.reduce((Rt, ht) => Rt + Number(ht.marketValue || 0), 0),
            Ft = it.reduce((Rt, ht) => Rt + Number(ht.currentAmount || 0), 0),
            _t = nt.reduce((Rt, ht) => Rt + Number(ht.valueAtMarket || 0), 0),
            Ot = st.reduce((Rt, ht) => Rt + Number(ht.amount || 0), 0),
            Mt = at.reduce((Rt, ht) => Rt + Number(ht.currentAmount || 0), 0),
            Dt = dt.reduce((Rt, ht) => Rt + Number(ht.marketValue || 0), 0),
            mt = lt.reduce((Rt, ht) => Rt + Number(ht.outstanding || 0), 0),
            ut = ct + pt + xt + Nt + Ft + _t + Ot + Mt + Dt,
            ft = ut - mt,
            Tt = {};
        e.forEach(Rt => {
            const ht = Rt.id,
                Et = _e.filter(ir => ir.owner_id === ht).reduce((ir, pr) => ir + Number(pr.balance || 0), 0),
                Lt = et.filter(ir => ir.owner_id === ht).reduce((ir, pr) => ir + Number(pr.principal || 0), 0),
                Ut = tt.filter(ir => ir.owner_id === ht).reduce((ir, pr) => ir + Number(pr.qty || 0) * Number(pr.cmp || 0), 0),
                Qt = ot.filter(ir => ir.owner_id === ht).reduce((ir, pr) => ir + Number(pr.marketValue || 0), 0),
                Gt = it.filter(ir => ir.owner_id === ht).reduce((ir, pr) => ir + Number(pr.currentAmount || 0), 0),
                Ht = nt.filter(ir => ir.owner_id === ht).reduce((ir, pr) => ir + Number(pr.valueAtMarket || 0), 0),
                er = st.filter(ir => ir.owner_id === ht).reduce((ir, pr) => ir + Number(pr.amount || 0), 0),
                ar = at.filter(ir => ir.owner_id === ht).reduce((ir, pr) => ir + Number(pr.currentAmount || 0), 0),
                ur = dt.filter(ir => ir.owner_id === ht).reduce((ir, pr) => ir + Number(pr.marketValue || 0), 0),
                Zt = lt.filter(ir => ir.owner_id === ht).reduce((ir, pr) => ir + Number(pr.outstanding || 0), 0),
                cr = Et + Lt + Ut + Qt + Gt + Ht + er + ar + ur,
                rr = cr - Zt;
            Tt[ht] = {
                ownerName: Rt.name,
                netWorth: rr,
                totalAssets: cr,
                totalLiabilities: Zt,
                savings: Et,
                fd: Lt,
                stocks: Ut,
                mf: Qt,
                retirals: Gt,
                bonds: Ht,
                commodities: er,
                pms: ar,
                property: ur,
                loans: Zt
            }
        });
        const Ct = {
                id: genId(),
                snapshotDate: g.snapshotDate,
                notes: g.notes,
                totals: {
                    netWorth: ft,
                    totalAssets: ut,
                    totalLiabilities: mt,
                    savings: ct,
                    fd: pt,
                    stocks: xt,
                    mf: Nt,
                    retirals: Ft,
                    bonds: _t,
                    commodities: Ot,
                    pms: Mt,
                    property: Dt,
                    loans: mt
                },
                byOwner: Tt
            },
            gt = [...i, Ct];
        await DB.set("snapshots", gt), a(gt), c(!1), b({
            snapshotDate: today(),
            notes: ""
        }), s(`Snapshot created for ${fmtDate(g.snapshotDate)}!`, "success")
    }, rt = async _e => {
        const et = i.filter(tt => tt.id !== (_e && _e.id ? _e.id : _e));
        await DB.set("snapshots", et), a(et), h(null), s("Snapshot deleted", "success")
    }, j = [{
        key: "snapshotDate",
        label: "Date",
        render: _e => jsxRuntimeExports.jsx("strong", {
            children: fmtDate(_e)
        })
    }, {
        key: "notes",
        label: "Notes"
    }, {
        key: "totals",
        label: "Net Worth",
        render: (_e, et) => {
            var tt;
            return jsxRuntimeExports.jsx("span", {
                className: "mono",
                style: {
                    color: theme.accent
                },
                children: fmtCurr(((tt = et.totals) == null ? void 0 : tt.netWorth) || 0, !0)
            })
        }
    }, {
        key: "byOwner",
        label: "Owners",
        render: (_e, et) => jsxRuntimeExports.jsxs("span", {
            style: {
                fontSize: 12,
                color: theme.textMuted
            },
            children: [Object.keys(et.byOwner || {}).length, " owner(s)"]
        })
    }];
    return jsxRuntimeExports.jsxs(SectionWrap, {
        title: "Snapshots",
        icon: "snapshot",
        onAdd: () => {
            b({
                snapshotDate: today(),
                notes: ""
            }), c(!0)
        },
        children: [jsxRuntimeExports.jsx(DataTable, {
            cols: j,
            rows: i,
            onEdit: () => {},
            onDelete: _e => h(_e)
        }), o && jsxRuntimeExports.jsxs(Modal, {
            title: "Take Snapshot",
            onClose: () => c(!1),
            children: [jsxRuntimeExports.jsxs("div", {
                className: "form-grid",
                children: [jsxRuntimeExports.jsx(Field, {
                    label: "Snapshot Date",
                    children: jsxRuntimeExports.jsx("input", {
                        type: "date",
                        value: g.snapshotDate,
                        onChange: _e => b({
                            ...g,
                            snapshotDate: _e.target.value
                        })
                    })
                }), jsxRuntimeExports.jsx(Field, {
                    label: "Notes (optional)",
                    children: jsxRuntimeExports.jsx("input", {
                        value: g.notes,
                        onChange: _e => b({
                            ...g,
                            notes: _e.target.value
                        }),
                        placeholder: "e.g., Q1 2025 Financial Review"
                    })
                })]
            }), jsxRuntimeExports.jsxs("div", {
                style: {
                    marginTop: 16,
                    padding: 12,
                    background: theme.accent + "15",
                    borderRadius: 8,
                    fontSize: 13
                },
                children: ["📸 This will capture all financial data as of ", fmtDate(g.snapshotDate), ", including owner-level breakdown."]
            }), jsxRuntimeExports.jsxs("div", {
                style: {
                    display: "flex",
                    gap: 10,
                    marginTop: 20,
                    justifyContent: "flex-end"
                },
                children: [jsxRuntimeExports.jsx("button", {
                    className: "btn btn-secondary",
                    onClick: () => c(!1),
                    children: "Cancel"
                }), jsxRuntimeExports.jsxs("button", {
                    className: "btn btn-primary",
                    onClick: _,
                    children: [jsxRuntimeExports.jsx(Icon, {
                        name: "snapshot"
                    }), " Take Snapshot"]
                })]
            })]
        }), d && jsxRuntimeExports.jsx(ConfirmDialog, {
            msg: "Delete this snapshot?",
            onConfirm: () => rt(d),
            onCancel: () => h(null)
        })]
    })
};

export const SettingsSection = ({
    showToast: e
}) => {
    const [s, i] = useState("~/.config/MyCFO/data/mycfo.db"), a = useRef();
    useEffect(() => {
        isElectron && window.electronAPI.getDbPath().then(h => i(h))
    }, []);
    const o = async () => {
        let h;
        if (isElectron) h = await window.electronAPI.exportAll();
        else {
            const rt = ["owners", "savings", "fd", "stocks", "mf", "retirals", "bonds", "property", "commodities", "pms", "loans", "insurance"];
            h = {}, rt.forEach(j => {
                h[j] = DB.get(j)
            })
        }
        const g = new Blob([JSON.stringify(h, null, 2)], {
                type: "application/json"
            }),
            b = URL.createObjectURL(g),
            _ = document.createElement("a");
        _.href = b, _.download = `MyCFO_backup_${today()}.json`, _.click(), URL.revokeObjectURL(b), e("Data exported successfully!", "success")
    }, c = async h => {
        const g = h.target.files[0];
        if (!g) return;
        const b = new FileReader;
        b.onload = async _ => {
            try {
                const rt = JSON.parse(_.target.result);
                if (isElectron) {
                    const j = await window.electronAPI.importAll(rt);
                    j.success ? (await DB.loadAll(), e("Data imported! Please navigate away and back to refresh.", "success")) : e("Import failed: " + j.error, "error")
                } else Object.entries(rt).forEach(([j, _e]) => DB.set(j, _e)), e("Data imported! Please refresh the page.", "success")
            } catch {
                e("Invalid backup file", "error")
            }
        }, b.readAsText(g), h.target.value = ""
    }, d = async () => {
        if (!window.confirm("⚠️ This will delete ALL data. Are you absolutely sure?")) return;
        const h = ["owners", "savings", "fd", "stocks", "mf", "retirals", "bonds", "property", "commodities", "pms", "loans", "insurance"];
        if (isElectron)
            for (const g of h) {
                const b = await window.electronAPI.getAll(g);
                for (const _ of b) await window.electronAPI.delete(g, _.id);
                DB._cache[g] = []
            } else tables.forEach(g => localStorage.removeItem(`mycfo_${g}`));
        e("All data cleared. Refreshing...", "success"), setTimeout(() => window.location.reload(), 1500)
    };
    return jsxRuntimeExports.jsxs("div", {
        className: "w-full px-4 py-8",
        style: {
            display: "flex",
            flexDirection: "column",
            gap: 24
        },
        children: [jsxRuntimeExports.jsx("h1", {
            className: "syne",
            style: {
                fontSize: 24,
                fontWeight: 800
            },
            children: "⚙️ Settings"
        }), jsxRuntimeExports.jsxs("div", {
            className: "card",
            children: [jsxRuntimeExports.jsx("div", {
                className: "section-title",
                style: {
                    marginBottom: 4
                },
                children: "About MyCFO"
            }), jsxRuntimeExports.jsx("div", {
                style: {
                    fontSize: 13,
                    color: theme.textMuted,
                    marginBottom: 16
                },
                children: "Your personal financial dashboard. All data is stored locally and never leaves your device."
            }), jsxRuntimeExports.jsx("div", {
                style: {
                    display: "flex",
                    gap: 10,
                    flexWrap: "wrap"
                },
                children: [{
                    l: "Version",
                    v: "1.0.0"
                }, {
                    l: "Storage",
                    v: isElectron ? "SQLite" : "Browser"
                }, {
                    l: "Privacy",
                    v: "100% Offline"
                }].map(h => jsxRuntimeExports.jsxs("div", {
                    className: "stat-card",
                    style: {
                        flex: 1,
                        minWidth: 120
                    },
                    children: [jsxRuntimeExports.jsx("div", {
                        className: "stat-label",
                        children: h.l
                    }), jsxRuntimeExports.jsx("div", {
                        style: {
                            fontSize: 14,
                            fontWeight: 600,
                            marginTop: 6,
                            color: theme.accentGreen
                        },
                        children: h.v
                    })]
                }, h.l))
            })]
        }), isElectron && jsxRuntimeExports.jsxs("div", {
            className: "card",
            children: [jsxRuntimeExports.jsx("div", {
                className: "section-title",
                style: {
                    marginBottom: 8
                },
                children: "Database Location"
            }), jsxRuntimeExports.jsx("div", {
                style: {
                    fontSize: 12,
                    color: theme.textMuted,
                    marginBottom: 8
                },
                children: "Your SQLite database file is stored at:"
            }), jsxRuntimeExports.jsx("div", {
                className: "mono",
                style: {
                    fontSize: 12,
                    background: theme.surfaceAlt,
                    padding: "10px 14px",
                    borderRadius: 8,
                    border: `1px solid ${theme.border}`,
                    wordBreak: "break-all",
                    color: theme.accent
                },
                children: s
            }), jsxRuntimeExports.jsx("div", {
                style: {
                    fontSize: 11,
                    color: theme.textMuted,
                    marginTop: 8
                },
                children: "Back up this file to keep a copy of all your financial data."
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "card",
            children: [jsxRuntimeExports.jsx("div", {
                className: "section-title",
                style: {
                    marginBottom: 4
                },
                children: "Data Management"
            }), jsxRuntimeExports.jsx("div", {
                style: {
                    fontSize: 13,
                    color: theme.textMuted,
                    marginBottom: 16
                },
                children: "Export or import your financial data as a JSON backup."
            }), jsxRuntimeExports.jsxs("div", {
                style: {
                    display: "flex",
                    gap: 10,
                    flexWrap: "wrap"
                },
                children: [jsxRuntimeExports.jsxs("button", {
                    className: "btn btn-secondary",
                    onClick: o,
                    children: [jsxRuntimeExports.jsx(Icon, {
                        name: "download"
                    }), " Export Backup (JSON)"]
                }), jsxRuntimeExports.jsxs("button", {
                    className: "btn btn-secondary",
                    onClick: () => a.current.click(),
                    children: [jsxRuntimeExports.jsx(Icon, {
                        name: "upload"
                    }), " Import Backup"]
                }), jsxRuntimeExports.jsx("input", {
                    ref: a,
                    type: "file",
                    accept: ".json",
                    style: {
                        display: "none"
                    },
                    onChange: c
                })]
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "card",
            style: {
                border: `1px solid ${theme.accentRed}44`
            },
            children: [jsxRuntimeExports.jsx("div", {
                className: "section-title",
                style: {
                    marginBottom: 4,
                    color: theme.accentRed
                },
                children: "Danger Zone"
            }), jsxRuntimeExports.jsx("div", {
                style: {
                    fontSize: 13,
                    color: theme.textMuted,
                    marginBottom: 16
                },
                children: "This will permanently delete all your financial data. This action cannot be undone."
            }), jsxRuntimeExports.jsx("button", {
                className: "btn btn-danger",
                onClick: d,
                children: "🗑️ Clear All Data"
            })]
        }), jsxRuntimeExports.jsxs("div", {
            className: "card",
            children: [jsxRuntimeExports.jsx("div", {
                className: "section-title",
                style: {
                    marginBottom: 12
                },
                children: "CSV Import Format"
            }), jsxRuntimeExports.jsx("div", {
                style: {
                    fontSize: 13,
                    color: theme.textMuted,
                    lineHeight: 1.8
                },
                children: `Import CSV files from each section's "Import CSV" button. First row must be headers matching the field names. Date fields should be in YYYY-MM-DD format. Numbers should not include currency symbols or commas.`
            })]
        })]
    })
};

