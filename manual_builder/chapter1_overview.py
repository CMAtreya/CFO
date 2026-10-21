# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 1: Executive Summary & Platform Overview
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, make_callout, make_table
)

def build_chapter1():
    story = []

    story.append(Paragraph("CHAPTER 1: EXECUTIVE SUMMARY & PLATFORM OVERVIEW", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("1.1 The Core Mission & Problem Statement", h2_style))
    story.append(Paragraph(
        "Modern wealth management for high-net-worth individuals (HNIs), business owners, and affluent families is deeply "
        "fragmented. In typical practice, an individual holds liquid assets across multiple commercial banks, equity portfolios "
        "across discount and full-service brokers, mutual fund folios scattered between AMCs and RTAs (CAMS, KFintech), retirement "
        "savings across EPFO, NPS, and PPF accounts, physical and digital real estate, alternative investments (PMS, AIFs), "
        "and insurance policies across life and general insurers.",
        body_style
    ))
    story.append(Paragraph(
        "This fragmentation leads to five critical systemic failures in personal finance:",
        body_style
    ))
    story.append(Paragraph("• <b>Cloud Privacy & Data Leakage Risk:</b> Mainstream commercial aggregators require users to upload sensitive bank credentials, PAN details, and statements to multi-tenant cloud servers, creating severe cyber-security vulnerabilities and unsolicited financial product cross-selling.", bullet_style))
    story.append(Paragraph("• <b>Superficial Mathematical Calculations:</b> Consumer calculators rely on naive, static compound interest models ($A = P(1+r)^t$) that ignore sequence-of-returns risk, dual pre/post retirement inflation rates, and asset-specific tax drag.", bullet_style))
    story.append(Paragraph("• <b>Lack of Family Office Entity Architecture:</b> Most apps track assets for a single user, completely failing to model joint ownership, spousal assets, dependent children's future education corpuses, and elderly parents' healthcare liabilities.", bullet_style))
    story.append(Paragraph("• <b>Opaque Broker Statements & Formats:</b> Broker platforms (e.g. ICICI Direct) export statements with proprietary internal mnemonic codes rather than official exchange symbols, preventing automated live price fetching.", bullet_style))
    story.append(Paragraph("• <b>Regulatory Disconnect:</b> Financial software often lags behind statutory tax reforms (such as the Indian Finance Act 2024 amendments to Section 112A equity LTCG rates and Section 50AA debt mutual fund taxation).", bullet_style))

    story.append(Spacer(1, 8))

    callout_1 = (
        "<b>MyCFO Solution Mandate:</b> MyCFO was architected from the ground up as a zero-cloud-leakage, institutional-grade "
        "Private Financial Office. It combines a local-first, encrypted SQLite database architecture with CFA Institute actuarial "
        "formulations, multi-user isolation, automated CAS statement parsing, live market tickers, and comprehensive tax compliance."
    )
    story.append(make_callout("ARCHITECTURAL MANDATE: ZERO-HALLUCINATION & LOCAL-FIRST", callout_1, "emerald"))

    story.append(Spacer(1, 10))

    story.append(Paragraph("1.2 The Core Value Propositions of MyCFO V10.0", h2_style))
    
    val_headers = ["PILLAR", "TRADITIONAL CONSUMER APPS", "MYCFO V10.0 PRIVATE OFFICE ADVANTAGE"]
    val_rows = [
        ["<b>Data Privacy & Storage</b>", "Remote multi-tenant SaaS servers; data monetized for credit cards and loans.", "<b>100% Local-First Better-SQLite3 Database</b> with WAL mode. Zero cloud telemetry. Optional encrypted Google Drive sync."],
        ["<b>Family Architecture</b>", "Single individual login; joint and multi-member assets impossible to isolate.", "<b>Multi-Generational Family Office</b>: Primary owner, spouse, children, parents, joint holdings, individual vs consolidated balance sheets."],
        ["<b>Retirement Actuarial Engine</b>", "Static SWR (e.g. 4% rule) with uniform single inflation compounding.", "<b>Deterministic Actuarial Engine v2.0</b>: 7 discrete asset buckets, dual inflation decoupling (6% CPI vs 8% Med-CPI), growing annuities, 1,000-run Monte Carlo."],
        ["<b>Equities & Statement Import</b>", "Manual transaction entry or fragile screen scraping.", "<b>Universal CAS PDF Parser</b> (CAMS/KFintech/CDSL/NSDL) and <b>ICICI Direct Ticker Resolver</b> for live real-time NSE/BSE updates."],
        ["<b>Banking & FD Safety</b>", "Generic FD rates without credit risk modeling.", "<b>Institutional FD Engine</b>: RBI D-SIB framework (SBI/HDFC/ICICI), DICGC ₹5 Lakh limit audit, senior citizen rate bonuses."],
        ["<b>Tax & Regulatory Compliance</b>", "Rudimentary P&L summaries; outdated tax slabs.", "<b>Statutory Master Tax Engine</b>: Budget 2024 compliance (12.5% LTCG > ₹1.25L, 20% STCG, Sec 50AA slab debt, Sec 70/71 loss set-offs)."],
        ["<b>Financial Health Intelligence</b>", "Basic credit score simulator (CIBIL/Equifax only).", "<b>Comprehensive 100-Point FinScore</b> across 5 institutional pillars: Liquidity, Solvency, Diversification, Freedom, and Protection."]
    ]
    story.append(make_table(val_headers, val_rows, col_widths=[90, 190, 252]))

    story.append(Spacer(1, 10))

    story.append(Paragraph("1.3 Dual-Runtime Execution Architecture: Desktop & Web", h2_style))
    story.append(Paragraph(
        "MyCFO is engineered with a hybrid dual-runtime architecture, allowing seamless operation across native desktop environments "
        "and sandboxed web browser environments:",
        body_style
    ))
    story.append(Paragraph("• <b>Native Desktop Environment (Electron 29 Container):</b> Utilizes Node.js 20 and Better-SQLite3 for direct file-system database persistence in WAL mode, hardware-accelerated rendering, system tray integration, native OS notifications, and automated storage path resolution across external and portable drives.", bullet_style))
    story.append(Paragraph("• <b>Web Browser Environment (Vite + React 18):</b> Provides high-speed reactive UI rendering, Web SQL / IndexedDB / Scoped localStorage persistence, and cross-platform accessibility with complete layout responsiveness.", bullet_style))

    story.append(PageBreak())
    return story
