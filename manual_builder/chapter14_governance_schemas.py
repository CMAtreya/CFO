# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 14: Data Governance, Cloud Synchronization, Backup & Localization
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, make_callout, make_table
)

def build_chapter14():
    story = []

    story.append(Paragraph("CHAPTER 14: DATA GOVERNANCE, CLOUD SYNCHRONIZATION, BACKUP & LOCALIZATION", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("14.1 Google Drive Cloud Synchronization & Backup Engine", h2_style))
    story.append(Paragraph(
        "While MyCFO maintains a strict local-first architecture, family executives frequently require encrypted cross-device "
        "backup and multi-machine synchronization. In `src/utils/googleDriveSync.js` and `src/utils/backupEngine.js`, MyCFO "
        "provides an automated cloud sync engine:",
        body_style
    ))
    story.append(Paragraph("• <b>Automated Debounced Sync:</b> Listens to internal database write events (`mycfo:data-changed`). To prevent network thrashing, modifications are debounced by 2,000 ms before triggering an incremental cloud sync.", bullet_style))
    story.append(Paragraph("• <b>Folder Containment:</b> Backups are stored in a designated, sandboxed Google Drive folder named <b>'MyCFO Backups'</b>. The file `mycfo_latest_cloud_sync.json` maintains the latest snapshot package.", bullet_style))
    story.append(Paragraph("• <b>Multi-User Scoping:</b> Sync sessions are dynamically scoped to the logged-in user (`mycfo_google_user_profile_${user}`), ensuring that multi-user households cannot overwrite each other's cloud backups.", bullet_style))
    story.append(Paragraph("• <b>Full Database Package Export/Restore:</b> Compiles all SQLite tables, user settings, snapshots, custom asset definitions, and audit logs into a unified JSON package with SHA-256 integrity verification.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("14.2 Historical Snapshots & Net Worth Evolution Engine", h2_style))
    story.append(Paragraph(
        "In `src/utils/snapshotEngine.js` and `src/components/SnapshotsSection.jsx`, MyCFO implements automated balance sheet versioning:",
        body_style
    ))
    story.append(Paragraph("• <b>Automatic Snapshot Triggers:</b> Major portfolio mutations (bulk imports, property purchases, loan payoffs) automatically invoke `captureAutomaticSnapshot()`, preserving a point-in-time record of total assets, liabilities, and net worth.", bullet_style))
    story.append(Paragraph("• <b>Historical Progression Tracking:</b> Records `netWorth`, `totalAssets`, `totalLiabilities`, per-owner allocations (`by_owner_json`), and asset-class distributions (`totals_json`).", bullet_style))
    story.append(Paragraph("• <b>Risk Classification Ratios:</b> Stores portfolio asset allocation across risk tiers (`lowRiskPct`, `modRiskPct`, `highRiskPct`) to track risk tolerance drift over multi-year horizons.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("14.3 Multi-Jurisdiction Engine: India (IN) & United States (US)", h2_style))
    story.append(Paragraph(
        "In `src/utils/localeConfig.js`, MyCFO supports dual-jurisdiction operational modes:",
        body_style
    ))

    loc_headers = ["LOCALIZATION ATTRIBUTE", "INDIA (IN) SPECIFICATION", "UNITED STATES (US) SPECIFICATION"]
    loc_rows = [
        ["<b>Currency & Symbol</b>", "Indian Rupee (INR / ₹)", "US Dollar (USD / $)"],
        ["<b>Denomination System</b>", "<b>Indian Numbering:</b> Thousands, Lakhs (1,00,000), Crores (1,00,00,000).", "<b>International Numbering:</b> Thousands, Millions (1,000,000), Billions (1,000,000,000)."],
        ["<b>Fiscal Year Cycle</b>", "April 1 to March 31 (CBDT Fiscal Calendar)", "January 1 to December 31 (IRS Calendar Year)"],
        ["<b>Date Format</b>", "DD/MM/YYYY (Day-Month-Year)", "MM/DD/YYYY (Month-Day-Year)"],
        ["<b>Precious Metals Unit</b>", "Metric Grams (Rate per 10g 24K/22K)", "Troy Ounces (oz)"],
        ["<b>Tax Authority Standard</b>", "Income Tax Department of India (CBDT)", "Internal Revenue Service (IRS)"]
    ]
    story.append(make_table(loc_headers, loc_rows, col_widths=[140, 196, 196]))

    story.append(Spacer(1, 10))

    story.append(Paragraph("14.4 Complete Database Schema Dictionary (Better-SQLite3)", h2_style))
    story.append(Paragraph(
        "The following master dictionary documents all permanent tables maintained in each user's isolated `mycfo.db` SQLite database:",
        body_style
    ))

    db_dict_headers = ["TABLE NAME", "PRIMARY KEY", "CORE COLUMNS & SCHEMA DESCRIPTION"]
    db_dict_rows = [
        ["<b>owners</b>", "id (TEXT)", "Family members: `name`, `relationship`, `is_primary`, `age`, `dob`, `pan`, `aadhaar`, `ckyc`, `photo`, `avatar`."],
        ["<b>savings</b>", "id (TEXT)", "Bank accounts: `bankName`, `branch`, `accountNo`, `balance`, `interestRate`, `owner_id`, `nominee`."],
        ["<b>fd</b>", "id (TEXT)", "Fixed deposits: `bankName`, `category`, `fdNo`, `principal`, `maturityAmt`, `rate`, `investedDate`, `maturityDate`, `owner_id`."],
        ["<b>stocks</b>", "id (TEXT)", "Equities: `symbol`, `companyName`, `isin`, `qty`, `avgCost`, `cmp`, `exchange`, `category`, `owner_id`."],
        ["<b>mf</b>", "id (TEXT)", "Mutual funds: `schemeName`, `folioNo`, `fundHouse`, `unitBalance`, `nav`, `costValue`, `marketValue`, `fundType`, `owner_id`."],
        ["<b>bonds</b>", "id (TEXT)", "Bonds: `securityName`, `bondType`, `coupon`, `yield`, `valueAtCost`, `valueAtMarket`, `maturityDate`, `owner_id`."],
        ["<b>commodities</b>", "id (TEXT)", "Precious metals: `commodityType`, `grams`, `ratePerGram`, `amount`, `owner_id`, `storage_location`."],
        ["<b>pms</b>", "id (TEXT)", "PMS/AIFs: `name`, `pmsName`, `company`, `manager`, `investedAmount`, `currentAmount`, `xirr`, `status`, `owner_id`."],
        ["<b>property</b>", "id (TEXT)", "Real estate: `propertyName`, `type`, `location`, `area`, `purchaseValue`, `marketValue`, `rentalIncome`, `occupancyStatus`, `owner_id`."],
        ["<b>loans</b>", "id (TEXT)", "Liabilities: `name`, `loanType`, `lender`, `accountNo`, `principal`, `outstanding`, `rate`, `emi`, `tenure`, `is_secured`, `owner_id`."],
        ["<b>insurance</b>", "id (TEXT)", "Policies: `policyNo`, `insurer`, `type`, `planName`, `sumAssured`, `premium`, `premiumFreq`, `startDate`, `endDate`, `owner_id`."],
        ["<b>retirals</b>", "id (TEXT)", "Retirement benefits: `category` (EPF/PPF/NPS), `trustEpfo`, `currentAmount`, `roi`, `monthly_contribution`, `owner_id`."],
        ["<b>snapshots</b>", "id (TEXT)", "Historical balance sheets: `snapshotDate`, `netWorth`, `totalAssets`, `totalLiabilities`, `totals_json`, `by_owner_json`."],
        ["<b>custom_asset_types</b>", "id (INTEGER)", "Dynamic schemas: `type_name`, `liquidity_class` ('Liquid'/'Non-Liquid'), `field_schema` (JSON)."],
        ["<b>custom_asset_holdings</b>", "id (INTEGER)", "Dynamic assets: `asset_type_id`, `owner`, `field_values` (JSON), foreign key to types."],
        ["<b>retirement_assumptions</b>", "id (INTEGER)", "Assumptions: `current_age`, `retirement_age`, `life_expectancy`, `monthly_expense`, `inflation_rate`, `pre_retirement_roi`, `post_retirement_roi`."],
        ["<b>app_settings</b>", "key (TEXT)", "Key-value configuration store for system preferences, theme toggles, and notification thresholds."]
    ]
    story.append(make_table(db_dict_headers, db_dict_rows, col_widths=[120, 90, 322]))

    story.append(Spacer(1, 10))

    story.append(Paragraph("14.5 Automated Testing & Audit Verification Suite", h2_style))
    story.append(Paragraph(
        "To guarantee zero algorithmic errors, MyCFO incorporates a comprehensive <b>Vitest Automated Audit Suite</b>:",
        body_style
    ))
    story.append(Paragraph("• <b>Actuarial Engine Audits (`retirementEngine.test.js`):</b> Verifies growing annuity formulas, sequence-of-returns volatility, and 8-pillar scoring circuit breakers against manual actuarial benchmarks.", bullet_style))
    story.append(Paragraph("• <b>Stock Ticker & ISIN Audits (`stockTickerResolver.test.js`):</b> Validates that 100% of tested ICICI Direct mnemonic broker codes resolve without error to official NSE symbols.", bullet_style))
    story.append(Paragraph("• <b>FD Live Rates & Recommendation Audits (`fdLiveRatesService.test.js`):</b> Verifies D-SIB scoring, DICGC insurance caps, and senior citizen rate calculations.", bullet_style))
    story.append(Paragraph("• <b>CAS Parser Verification (`casparser.test.js`):</b> Tests sample CAMS and KFintech statements, validating folio balance math, purchase NAV calculations, and scheme classification accuracy.", bullet_style))
    story.append(Paragraph("• <b>Rendering & Navigation Audits (`allPagesRenderAudit.test.jsx`):</b> Renders every component and modal in the application to ensure zero runtime exceptions, zero memory leaks, and seamless back-button navigation.", bullet_style))

    story.append(Spacer(1, 14))

    # Concluding Certification Callout
    cert_text = (
        "<b>Architectural Certification:</b> MyCFO V10.0 represents a complete, mathematically verified, and privacy-hardened "
        "personal financial office platform. Through rigorous multi-process desktop isolation, CFA Institute actuarial modeling, "
        "statutory Indian tax compliance, and automated cloud synchronization, the system provides high-net-worth individuals and family "
        "offices with total sovereignty over their financial intelligence."
    )
    story.append(make_callout("SYSTEM AUDIT & MASTER RELEASE CERTIFICATION", cert_text, "emerald"))

    return story
