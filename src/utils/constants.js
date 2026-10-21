// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Constants & Configuration
// ═══════════════════════════════════════════════════════════════════════════════

export const theme = {
  bg: "#f7faf6",
  surface: "#ffffff",
  surfaceAlt: "#f1f4f0",
  border: "#bec9c2",
  accent: "#004532",
  accentGold: "#725c00",
  accentGreen: "#065f46",
  accentRed: "#ba1a1a",
  text: "#181c1a",
  textMuted: "#3f4944",
  textDim: "#6f7973",
};

export const icons = {
  dashboard: "⊞", bank: "🏦", fd: "📋", stock: "📈", mf: "🏛️", retire: "🎯",
  bond: "🔗", property: "🏠", loan: "💳", insurance: "🛡️", report: "📊",
  settings: "⚙️", add: "+", edit: "✏️", del: "🗑️", close: "✕", save: "💾",
  upload: "↑", download: "↓", user: "👤", search: "🔍", menu: "☰",
  chevron: "›", arrow: "→", info: "ℹ️", warning: "⚠️", success: "✓",
  eye: "👁", calendar: "📅", trend: "📉", profit: "↗", loss: "↘",
  family: "👨‍👩‍👧‍👦", refresh: "↻", filter: "▼", excel: "📊",
  commodity: "🪙", pms: "📊", snapshot: "📸", bell: "🔔",
};

export const relationships = ["Self", "Spouse", "Child", "Parent", "HUF", "Other"];

export const fdCategories = ["Bank FD", "Corporate FD", "Post Office FD", "NBFC FD"];

export const retiralCategories = ["EPF", "VPF", "PPF", "NPS", "Gratuity", "Superannuation", "Other"];

export const bondTypes = ["NCD", "Tax Free Bond", "Govt Bond", "Corporate Bond", "SGBs"];

export const propertyTypes = ["Residential", "Commercial", "Agricultural", "Industrial", "Plot/Land"];

export const loanTypes = ["Home Loan", "Car Loan", "Personal Loan", "Education Loan", "Business Loan", "Gold Loan", "Loan Against Property"];

export const insuranceTypes = ["Term Life", "Endowment", "ULIP", "Whole Life", "Health", "Motor", "Home", "Travel"];

export const premiumFrequencies = ["Monthly", "Quarterly", "Semi-Annual", "Annual", "Single"];

// NEW in v2
export const commodityTypes = ["Gold", "Silver", "Platinum", "Jewellery", "Diamond", "Other"];

export const pmsTypes = ["PMS", "AIF Cat I", "AIF Cat II", "AIF Cat III", "Hedge Fund", "REITs", "InvITs", "Other"];

export const fundTypes = ["Equity", "Debt", "Hybrid", "Other"];

export const fundSubTypes = {
  Equity: ["Large Cap", "Mid Cap", "Small Cap", "Multi Cap", "Flexi Cap", "Value", "Contra", "Sectoral", "Thematic", "ELSS", "Index", "Other"],
  Debt: ["Liquid", "Ultra Short", "Short Duration", "Medium Duration", "Long Duration", "Dynamic Bond", "Credit Risk", "Gilt", "Other"],
  Hybrid: ["Aggressive", "Conservative", "Balanced", "Multi Asset", "Arbitrage", "Other"],
  Other: ["International", "Gold", "FoF", "Other"],
};

export const secretQuestions = [
  "What was your first car?",
  "What is your mother's maiden name?",
  "What city were you born in?",
  "What is your favorite book?",
  "What was the name of your first pet?",
  "What was your childhood nickname?",
  "What is your father's middle name?",
  "What was the name of your elementary school?",
];

export const areaUnits = ["sq ft", "sq m", "acres", "cents"];

export const CHART_COLORS = [
  theme.accent,      // cyan
  theme.accentGold,  // gold
  "#A78BFA",         // purple
  theme.accentGreen, // green
  "#FB923C",         // orange
  "#34D399",         // emerald
  "#F472B6",         // pink
  "#60A5FA",         // blue
  "#FBBF24",         // amber
  "#A3E635",         // lime
];
