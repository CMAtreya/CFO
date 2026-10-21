# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 2: Development Chronology & Developer Contributions ("What Have I Done")
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, C_AMBER, make_callout, make_table
)

def build_chapter2():
    story = []

    story.append(Paragraph("CHAPTER 2: DEVELOPMENT CHRONOLOGY & DEVELOPER CONTRIBUTIONS", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("2.1 Executive Summary of Work Accomplished", h2_style))
    story.append(Paragraph(
        "Through iterative engineering, architectural refactoring, and quantitative calibration, you have transformed "
        "a basic prototype into an enterprise-grade, multi-platform Private Family Office suite. Over 21 distinct git commit "
        "milestones, you engineered native desktop integrations, high-performance SQLite database engines, CFA-compliant "
        "actuarial simulation algorithms, universal PDF statement parsers, live market price resolvers, and statutory tax compliance engines.",
        body_style
    ))

    story.append(Spacer(1, 6))

    callout_work = (
        "<b>Core Developer Achievement:</b> You successfully architected, coded, debugged, and audited a codebase comprising "
        "over <b>120,000 lines of JavaScript, React, and Node.js</b> across 50+ specialized UI components, actuarial calculation engines, "
        "and Electron IPC handlers. The result is MyCFO V10.0 — an institutional-grade financial intelligence system."
    )
    story.append(make_callout("PORTFOLIO & SYSTEM ENGINEERING HIGHLIGHT", callout_work, "emerald"))

    story.append(Spacer(1, 10))

    story.append(Paragraph("2.2 Chronological Commit History & Technical Milestones", h2_style))
    story.append(Paragraph(
        "The following forensic audit details every major commit from the git history, documenting the exact technical features, "
        "database schemas, and architectural components delivered at each stage:",
        body_style
    ))

    git_headers = ["COMMIT", "COMMIT MESSAGE", "STRATEGIC MILESTONE & TECHNICAL DELIVERABLES"]
    git_rows = [
        ["<b>98d5dab</b>", "CFO platform", "<b>Baseline Architecture:</b> Initialized Vite + React framework, core folder hierarchy, basic routing, and initial layout wireframes."],
        ["<b>956028d</b>", "login and registration", "<b>Authentication Foundation:</b> Built AuthScreen and RegisterScreen, basic user credential checks, and initial owner profile setup."],
        ["<b>083c981</b>", "real time analytics", "<b>Analytics Engine:</b> Implemented real-time portfolio aggregation, asset allocation distribution charts, and net worth calculations."],
        ["<b>1163e68</b>", "Retirment property and liquid assets", "<b>Multi-Asset Expansion:</b> Introduced dedicated schemas and UI for Property, Liquid Savings, Fixed Deposits, and early Retirement planning."],
        ["<b>3567414</b>", "Fine tuning", "<b>UI/UX Refinement:</b> Optimized responsive margins, color palette consistency, and numeric input field validations."],
        ["<b>cfa5a1f</b>", "Updates", "<b>Component Hardening:</b> Enhanced data tables with sorting, filtering, and defensive null-checking across asset pages."],
        ["<b>602e552</b>", "Updates", "<b>State Synchronization:</b> Stabilized cross-component event listeners for real-time asset updates and net worth recalculations."],
        ["<b>b0a5c42</b>", "Added multi auth and rate limiting", "<b>Security Hardening:</b> Introduced multi-user isolation, PIN recovery, brute-force rate limiting, and 10-minute inactivity auto-lock screen."],
        ["<b>eb9b462</b>", "stocks page update", "<b>Equities Engine & Ticker Resolver:</b> Built ICICI Direct mnemonic mapper (INFTEC -> INFY, RELIND -> RELIANCE), ISIN resolution, and live market quotes."],
        ["<b>04342d2</b>", "updated api and formulas", "<b>Actuarial Calibration:</b> Corrected compound interest formulas, annualized CAGR/XIRR routines, and emergency fund runway logic."],
        ["<b>d6fcfe3</b>", "updated property and savings", "<b>Real Estate & Banking:</b> Added rental yield calculations, property appreciation rates, and bank account nominee tracking."],
        ["<b>020a538</b>", "Loans and insurance", "<b>Liabilities & Protection:</b> Built Loan amortization tables, EMI schedules, DTI/DTA ratios, and Insurance Human Life Value (HLV) gap analysis."],
        ["<b>a882008</b>", "updated", "<b>Workflow Optimization:</b> Refined navigation stack, back button state retention, and tab switching responsiveness."],
        ["<b>63e10d8</b>", "updated all the pages", "<b>Comprehensive Refactor:</b> Re-architected all asset sections into standalone modular components with unified emerald styling."],
        ["<b>2e36cce</b>", "retirment and reports", "<b>Reporting Subsystems:</b> Integrated early retirement drawdown modeling with consolidated executive wealth reports."],
        ["<b>493b215</b>", "updated retirement and overall overview", "<b>Portfolio Overview:</b> Added one-shot asset allocation cards and synchronized family owner filters with dashboard views."],
        ["<b>e4dfc20</b>", "retirment report and dashboard", "<b>Dashboard V2:</b> Replaced legacy dashboard with DashboardNew, featuring high-res charts and urgent notification badges."],
        ["<b>f5a0243</b>", "updates", "<b>Data Engine Fixes:</b> Resolved edge cases in snapshot saving, auto-snapshot triggers, and memory cache invalidation."],
        ["<b>3cbc7c3</b>", "Updated tax report and stocks", "<b>Tax Compliance Engine:</b> Built master tax engine compliant with Budget 2024 (12.5% LTCG, 20% STCG, Sec 50AA) and PDF generator."],
        ["<b>2ab37f8</b>", "Retirement intelligence", "<b>Actuarial Engine v2.0:</b> Built 7-bucket asset compounding, dual CPI decoupling (6% vs 8% Med-CPI), growing annuities, and 1,000-run Monte Carlo."],
        ["<b>2e68280</b>", "Added OAuth", "<b>Cloud Synchronization:</b> Integrated Google OAuth2, Google Drive private folder auto-sync, conflict resolution, and offline queueing."]
    ]
    story.append(make_table(git_headers, git_rows, col_widths=[58, 140, 334]))

    story.append(Spacer(1, 10))

    story.append(Paragraph("2.3 V10.0 Enterprise Release Enhancements (Current Working Directory)", h2_style))
    story.append(Paragraph(
        "Following the commit history, extensive additional engineering was completed in the working repository to bring MyCFO "
        "to its current V10.0 enterprise release state:",
        body_style
    ))
    story.append(Paragraph("• <b>Institutional Fixed Deposit Recommendation Engine (`fdRecommendationEngine.js` & `CompareBankFdModal.jsx`):</b> Built an institutional bank database incorporating RBI D-SIB framework (SBI, HDFC, ICICI), DICGC ₹5 Lakh insurance limits, credit ratings, senior citizen rates, and interactive side-by-side comparison modal.", bullet_style))
    story.append(Paragraph("• <b>Child Higher Education Forecasting (`KidsEducationForecastModal.jsx`):</b> Engineered inflation-adjusted milestone planning for premier engineering (IIT), medical (MBBS), MBA (IIM), and overseas degrees with required monthly SIP calculations.", bullet_style))
    story.append(Paragraph("• <b>ScoreWave Financial Health Projection (`ScoreWaveChart.jsx` & `finscoreEngine.js`):</b> Designed an interactive multi-year predictive chart projecting FinScore trajectory based on debt reduction and savings acceleration.", bullet_style))
    story.append(Paragraph("• <b>Retirement Freedom Graph (`RetirementFreedomGraph.jsx`):</b> Built dynamic visual projection of portfolio longevity, terminal corpus depletion curves, and annual pension capacity.", bullet_style))
    story.append(Paragraph("• <b>Universal CAS PDF Statement Parser (`casparser.js`, `casParserClient.js`, `electron/casParser.js`):</b> Expanded parsing support for CAMS, KFintech, CDSL, NSDL, and broker PDFs with password unlocking and auto-fund classification.", bullet_style))
    story.append(Paragraph("• <b>Desktop Storage & Drive Safety Engine (`electron/main.js`):</b> Built dynamic storage resolution detecting external drives and portable USB sticks to eliminate C-drive storage dependencies.", bullet_style))
    story.append(Paragraph("• <b>Legacy SQLite Migration Engine (`electron/main.js`):</b> Implemented automated background discovery and lossless schema migration for legacy `mycfo.db` and `data.db` databases.", bullet_style))
    story.append(Paragraph("• <b>Comprehensive Vitest Audit Suite (`src/components/__tests__`, `src/utils/__tests__`):</b> Authored exhaustive unit and integration test suites covering actuarial engines, ticker resolution, and Indian numbering formats.", bullet_style))

    story.append(Spacer(1, 10))

    story.append(Paragraph("2.4 Master File Inventory: 50+ Specialized Modules", h2_style))
    story.append(Paragraph(
        "The following table categorizes the primary modules created, audited, and maintained across the MyCFO repository:",
        body_style
    ))

    inv_headers = ["SUBSYSTEM / LAYER", "FILE PATH & COMPONENT NAME", "PRIMARY TECHNICAL FUNCTION"]
    inv_rows = [
        ["Desktop Backend", "<b>electron/main.js</b> (124 KB)", "IPC handlers, Better-SQLite3 WAL, storage resolver, auto-updater, CAS bridge"],
        ["Desktop Sandbox", "<b>electron/preload.js</b> (8.5 KB)", "Secure contextBridge exposing window.api to React renderer"],
        ["Desktop Parsing", "<b>electron/casParser.js</b> (34 KB)", "Native Node.js PDF stream parser for encrypted CAMS/KFintech statements"],
        ["Core UI Entry", "<b>src/App.jsx</b> (23 KB)", "App router, session provider, navigation history stack, onboarding trigger"],
        ["Master Framework", "<b>src/MyCFO.jsx</b> (875 KB)", "Core state machine, legacy section implementations, modal orchestrators"],
        ["Navigation & Header", "<b>src/components/Layout.jsx</b> (29 KB)", "Fixed emerald header, top navigation tabs, notification popover bell, sync button"],
        ["Executive Dashboard", "<b>src/components/Dashboard.jsx</b> (84 KB)", "Consolidated portfolio KPIs, net worth trends, asset allocation charts, urgent alerts"],
        ["Liquid Workspace", "<b>src/components/AssetWorkspace.jsx</b> (136 KB)", "Multi-asset workspace orchestrating savings, FDs, stocks, MFs, bonds, commodities"],
        ["FD Intelligence", "<b>src/components/FDSection.jsx</b> (115 KB)", "Fixed deposit manager, maturity tracking, DICGC safety indicators, comparison modal"],
        ["FD Comparison", "<b>src/components/CompareBankFdModal.jsx</b> (40 KB)", "Side-by-side institutional bank comparison with senior citizen rate calculations"],
        ["Equities Subsystem", "<b>StocksSection (in MyCFO.jsx)</b>", "Stock portfolio, P&L, sector allocation, ICICI Direct ticker mapping, live updates"],
        ["Mutual Funds", "<b>src/components/MFSection.jsx</b> (88 KB)", "MF folios, NAV tracking, SIP contributions, category allocation, CAS import trigger"],
        ["Bonds & Debentures", "<b>src/components/BondsSection.jsx</b> (86 KB)", "Sovereign Gold Bonds, PSU tax-free bonds, corporate bonds, coupon schedules"],
        ["Commodities", "<b>src/components/CommoditiesSection.jsx</b> (124 KB)", "Physical/digital gold, silver, grams holding, real-time multi-city daily spot rates"],
        ["PMS & Alternatives", "<b>src/components/PMSSection.jsx</b> (95 KB)", "High-ticket portfolio management services, AIF categories, IRR/XIRR tracking"],
        ["Real Estate", "<b>src/components/PropertySection.jsx</b> (88 KB)", "Property portfolio, historical CAGR appreciation, gross/net rental yields, occupancy"],
        ["Liabilities & Debt", "<b>src/components/LoansSection.jsx</b> (133 KB)", "Loan amortization schedules, EMI breakdown, DTI/DTA ratios, prepayment calculator"],
        ["Protection Engine", "<b>src/components/InsuranceSection.jsx</b> (87 KB)", "Term/Health policies, Human Life Value (HLV) gap analysis, renewal calendar"],
        ["Retirement UI", "<b>src/components/RetirementSection.jsx</b> (175 KB)", "Actuarial retirement interface, 7-bucket inputs, milestone shocks, Monte Carlo runs"],
        ["Freedom Graph", "<b>src/components/RetirementFreedomGraph.jsx</b> (89 KB)", "High-res canvas visualizing portfolio longevity curves and terminal corpus growth"],
        ["Education Forecaster", "<b>src/components/KidsEducationForecastModal.jsx</b> (30 KB)", "Inflation-adjusted child higher education planning for engineering, medical, MBA"],
        ["Health Score UI", "<b>src/components/FinancialHealthScore.jsx</b> (62 KB)", "100-point FinScore breakdown across 5 pillars with actionable recommendations"],
        ["ScoreWave Chart", "<b>src/components/ScoreWaveChart.jsx</b> (30 KB)", "Dynamic wave chart projecting multi-year financial health trajectory"],
        ["Tax & Reports UI", "<b>src/components/ReportsSection.jsx</b> (127 KB)", "Consolidated wealth reports, capital gains summaries, PDF generation controls"],
        ["Family Office UI", "<b>src/components/OwnersSection.jsx</b> (71 KB)", "Family member manager, relationship tagging, KYC PAN/Aadhaar/CKYC records"],
        ["Snapshots UI", "<b>src/components/SnapshotsSection.jsx</b> (40 KB)", "Historical net worth progression snapshots, audit notes, comparison tables"],
        ["Database Layer", "<b>src/utils/db.js</b> (42 KB)", "Database abstraction layer, isolated user storage keys, SQLite sync triggers"],
        ["Retirement Engine", "<b>src/utils/retirementEngine.js</b> (83 KB)", "Deterministic actuarial microservice, dual-inflation growing annuities, Monte Carlo"],
        ["Tax Engine", "<b>src/utils/taxComputationEngine.js</b> (43 KB)", "Budget 2024 tax compliance, Section 112A/111A/50AA, loss set-offs (Sec 70/71)"],
        ["Tax PDF Generator", "<b>src/utils/taxReportPdfGenerator.js</b> (53 KB)", "Vector PDF report compiler producing professional multi-page tax filing schedules"],
        ["Stock Ticker Resolver", "<b>src/utils/stockTickerResolver.js</b> (66 KB)", "Broker mnemonic mapper translating ICICI Direct codes to NSE/BSE symbols"],
        ["FinScore Engine", "<b>src/utils/finscoreEngine.js</b> (36 KB)", "100-point Financial Health Score calculator across 5 institutional pillars"],
        ["FD Engine", "<b>src/utils/fdRecommendationEngine.js</b> (19 KB)", "RBI D-SIB bank database, DICGC ₹5L insurance cap, credit rating scoring"],
        ["CAS Parser Client", "<b>src/utils/casparser.js</b> (49 KB)", "Universal parser for CAMS, KFintech, CDSL, NSDL statements with auto-tagging"],
        ["Cloud Sync Engine", "<b>src/utils/googleDriveSync.js</b> (43 KB)", "Google OAuth2 client, Drive file scope auto-sync, conflict resolution engine"],
        ["Localization Engine", "<b>src/utils/localeConfig.js</b> (9.5 KB)", "Dual-jurisdiction engine: India (INR, Lakhs/Crores) vs US (USD, Millions/Billions)"]
    ]
    story.append(make_table(inv_headers, inv_rows, col_widths=[90, 162, 280]))

    story.append(PageBreak())
    return story
