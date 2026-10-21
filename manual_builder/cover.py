# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Cover Page & Table of Contents
"""

import os
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph, Spacer, Image, PageBreak, HRFlowable, Table, TableStyle
from manual_builder.styles import (
    title_style, subtitle_style, h1_style, h2_style, h3_style, body_style,
    table_cell_bold, table_cell_style, table_header_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, C_ACCENT_MINT, C_TEXT_DARK, C_TEXT_MUTED,
    C_BG_LIGHT, C_BORDER, make_callout, make_table
)

def build_cover(workspace_root):
    story = []

    # Top Spacer
    story.append(Spacer(1, 15))

    # Logo
    logo_path = os.path.join(workspace_root, "public", "mycfo-logo.png")
    if os.path.exists(logo_path):
        img = Image(logo_path, width=80, height=80)
        img.hAlign = 'CENTER'
        story.append(img)
        story.append(Spacer(1, 12))

    # Banner Tag
    banner_p = Paragraph(
        "<font color='#00674E'><b>ENTERPRISE PRIVATE WEALTH INTELLIGENCE PLATFORM</b></font>",
        ParagraphStyle('CoverBanner', parent=subtitle_style, fontSize=9, leading=12, alignment=1)
    )
    story.append(banner_p)
    story.append(Spacer(1, 6))

    # Main Title
    story.append(Paragraph("MyCFO V10.0", title_style))
    story.append(Spacer(1, 4))
    story.append(Paragraph("Comprehensive Technical Architecture, Actuarial Blueprint & Development Reference Manual", subtitle_style))
    story.append(Spacer(1, 8))

    # Sub-tagline
    tagline_p = Paragraph(
        "<i>A Zero-Hallucination, Privacy-First Personal Financial Office for High-Net-Worth Individuals & Family Offices</i>",
        ParagraphStyle('CoverTagline', parent=subtitle_style, fontSize=10, leading=14, textColor=C_TEXT_DARK, alignment=1)
    )
    story.append(tagline_p)
    story.append(Spacer(1, 14))

    # Decorative Rule
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=4, spaceAfter=14))

    # Metadata Table
    meta_headers = ["SPECIFICATION ATTRIBUTE", "SYSTEM VALUE & COMPLIANCE STANDARD"]
    meta_rows = [
        ["Platform Name & Version", "<b>MyCFO Enterprise Private Office — Version 10.0.0</b>"],
        ["Target Audience", "Family Offices, High-Net-Worth Individuals (HNIs), Quant Engineers, Actuaries"],
        ["Security & Data Model", "<b>100% Local-First Storage (Zero Cloud Leakage)</b>, Isolated Multi-User Better-SQLite3 Databases"],
        ["Cloud Sync Engine", "Optional Google Drive Private App Folder Sync (OAuth2 / drive.file Scope / AES-256)"],
        ["Core Technology Stack", "Electron 29.1, Node.js 20, Chromium 122, React 18.2, Vite 5.1, Better-SQLite3 WAL"],
        ["Financial & Tax Standards", "Indian Income Tax Act 1961 (FY 2025-26 Budget Amendments), SEBI/AMFI Regulations"],
        ["Actuarial Standards", "CFA Institute Wealth Planning Protocols, Actuarial Society Growing Annuity Standards"],
        ["Banking & Insurance Frameworks", "RBI D-SIB Framework (SBI/HDFC/ICICI), DICGC ₹5 Lakh Deposit Insurance Guarantee"],
        ["Engine Capabilities", "Multi-Bucket Dual-Inflation Drawdown, 1,000-Run Monte Carlo, Universal CAS PDF Parser"],
        ["Release Date & Status", "<b>October 2026 — Certified Production Master Release</b>"]
    ]
    t = make_table(meta_headers, meta_rows, col_widths=[170, 362])
    story.append(t)

    story.append(Spacer(1, 14))

    # Executive Abstract Callout
    abstract_text = (
        "<b>Executive Abstract:</b> This master manual provides an exhaustive, forensic-grade technical and functional "
        "documentation of the entire MyCFO application ecosystem. Developed as an institutional-grade alternative to "
        "commercial personal finance applications and fragmented spreadsheets, MyCFO combines native cross-platform desktop "
        "performance (Electron 29 + Better-SQLite3 WAL) with actuarial modeling, full-spectrum multi-asset tracking, "
        "universal CAS PDF statement parsing, dynamic tax harvesting, and multi-generational family office data isolation. "
        "Every algorithm, formula, database schema, security guardrail, and development milestone is documented herein."
    )
    story.append(make_callout("SYSTEM GOVERNANCE & DOCUMENTATION MANDATE", abstract_text, "emerald"))

    story.append(PageBreak())

    # ═══════════════════════════════════════════════════════════════════════════
    # TABLE OF CONTENTS
    # ═══════════════════════════════════════════════════════════════════════════
    story.append(Paragraph("TABLE OF CONTENTS & NAVIGATION GUIDE", h1_style))
    story.append(Paragraph("Master Structural Index of the MyCFO V10.0 Technical & Functional Architecture Manual", subtitle_style))
    story.append(HRFlowable(width="100%", thickness=1, color=C_PRIMARY_MID, spaceBefore=4, spaceAfter=10))

    toc_headers = ["CHAPTER #", "CHAPTER TITLE", "CORE SUBSYSTEMS & TECHNICAL TOPICS COVERED"]
    toc_rows = [
        ["Chapter 1", "<b>Executive Summary & Platform Overview</b>", "Platform Vision, The Broken Wealth Management Paradigm, Zero-Hallucination Mandate, Dual Runtime (Desktop vs Web)"],
        ["Chapter 2", "<b>Development Chronology & Developer Contributions</b>", "Forensic Git History Analysis, Key Commit Milestones (98d5dab to 2e68280), Complete File Inventory of 50+ Modules"],
        ["Chapter 3", "<b>System Architecture & Technology Stack</b>", "Electron 29 Multi-Process Model, ContextBridge Sandboxing, Storage Path Resolution (External Drives & Portable Mode), Legacy SQLite Migration Engine"],
        ["Chapter 4", "<b>Security, Authentication & Data Isolation</b>", "Multi-User Registry (registry.db), Per-Account Isolated Databases, Bcrypt/PBKDF2 Hashing, 10-Min Inactivity Auto-Lock, Google OAuth2"],
        ["Chapter 5", "<b>Family Office & Multi-Member Profiles</b>", "Owners Subsystem, Dynamic Age Calculation from DOB, Regulatory KYC (PAN, Aadhaar, CKYC), SVG Avatar Generator & Photo Cropping"],
        ["Chapter 6", "<b>Liquid Assets Subsystems Deep Dive</b>", "Savings, Fixed Deposits (RBI D-SIB & DICGC Engine), Equities & ICICI Ticker Resolver, Universal CAS PDF Parser, Retirals, Bonds, Commodities, PMS, Custom Assets"],
        ["Chapter 7", "<b>Non-Liquid Assets: Real Estate Subsystem</b>", "Property Types (Residential/Commercial/REITs), Purchase Cost vs Current Market Value, Historical CAGR, Rental Yields & Occupancy Tracking"],
        ["Chapter 8", "<b>Liabilities, Loans & Debt Management</b>", "Loan Facilities (Home/Auto/Personal/LAP), Amortization Engine, EMI Breakdown, Debt-to-Income (DTI) & Debt-to-Asset (DTA) Ratios, Prepayment Simulator"],
        ["Chapter 9", "<b>Protection & Insurance Subsystem</b>", "Term Life, Health/Medical, Critical Illness, Motor, Human Life Value (HLV) Calculation, Insurance Adequacy Score, Policy Renewal Calendar"],
        ["Chapter 10", "<b>Actuarial Retirement Intelligence Engine v2.0</b>", "Discrete 7-Bucket Compounding, Dual-Inflation Decoupling (6% CPI vs 8% Med-CPI), Growing Annuity Formulation, Proportional Drawdown, 1,000-Iteration Monte Carlo, Freedom Graph"],
        ["Chapter 11", "<b>Comprehensive Financial Health Score (FinScore)</b>", "5 Pillars (20 Pts Each = 100 Pts Total), Fortress / Prime / Stable / Attention Tiers, Interactive ScoreWave Trend Projection"],
        ["Chapter 12", "<b>Child Higher Education Financial Forecasting</b>", "Milestone Educational Tracks (IIT, MBBS, IIM, Overseas UG/MS), Future Cost Compounding at Age 18, Required Monthly SIP Accumulation"],
        ["Chapter 13", "<b>Master Tax Aggregation & Statutory Compliance</b>", "Indian Income Tax Act (FY 2025-26 Budget Amendments), Section 112A LTCG (12.5% > ₹1.25L), Section 111A STCG (20%), Section 50AA Debt Funds, Loss Set-Offs, PDF Generator"],
        ["Chapter 14", "<b>Data Governance, Cloud Sync, Backup & Schemas</b>", "Google Drive Cloud Auto-Sync, Portfolio Snapshots, Styled Excel Import/Export, Multi-Jurisdiction Engine (IN/US), Database Schema Dictionary, Vitest Audit Suite"]
    ]
    t_toc = make_table(toc_headers, toc_rows, col_widths=[58, 174, 300])
    story.append(t_toc)

    story.append(PageBreak())

    return story
