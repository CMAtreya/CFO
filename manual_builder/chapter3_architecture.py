# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 3: System Architecture & Technology Stack
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, make_callout, make_table
)

def build_chapter3():
    story = []

    story.append(Paragraph("CHAPTER 3: SYSTEM ARCHITECTURE & TECHNOLOGY STACK", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("3.1 Multi-Process Desktop Architecture (Electron 29)", h2_style))
    story.append(Paragraph(
        "MyCFO is engineered with a strict multi-process desktop architecture adhering to modern Electron security guidelines. "
        "Direct Node.js API exposure in the rendering engine is strictly disabled (<code>nodeIntegration: false</code>, <code>contextIsolation: true</code>). "
        "Communication between the UI and system resources occurs exclusively through strongly typed IPC channels bridged by a secure Preload script.",
        body_style
    ))

    # Clean Multi-Tier Architecture Table
    arch_headers = ["PROCESS TIER", "SECURITY CONTEXT & ENCLOSURE", "PRIMARY RESPONSIBILITIES & WORKLOAD"]
    arch_rows = [
        [
            "<b>1. Renderer Process</b><br/>(React 18 & Vite 5)",
            "Sandboxed browser window<br/><code>nodeIntegration: false</code><br/><code>contextIsolation: true</code>",
            "• React 18 reactive component tree (Dashboard, AssetWorkspace, FinScore, Retirement).<br/>"
            "• Reactive state machine & in-memory cache layer (<code>src/utils/db.js</code>).<br/>"
            "• Framer Motion UI animations, glassmorphic styling, and dynamic themes."
        ],
        [
            "<b>2. Preload ContextBridge</b><br/>(preload.js)",
            "Isolated execution bridge<br/>exposing <code>window.api</code>",
            "• Exposes strictly validated methods: <code>window.api.getAll()</code>, <code>bulkInsert()</code>, <code>login()</code>.<br/>"
            "• Intercepts renderer calls and forwards them via <code>ipcRenderer.invoke()</code>.<br/>"
            "• Zero Node.js primitives or file-system handles exposed to client scripts."
        ],
        [
            "<b>3. Main Process</b><br/>(Electron 29 & Node 20)",
            "Privileged OS container<br/>Better-SQLite3 WAL driver",
            "• <b>Storage & Drive Safety Engine:</b> External drive & portable USB auto-detection.<br/>"
            "• <b>Better-SQLite3 Engine:</b> WAL-mode multi-user databases with foreign keys.<br/>"
            "• <b>Legacy Migration Engine:</b> Automatic schema discovery and lossless migration.<br/>"
            "• Encrypted CAS PDF parsing stream & live price fetcher subprocesses.<br/>"
            "• 10-minute inactivity session monitor, native tray integration, and OS alerts."
        ]
    ]
    story.append(make_table(arch_headers, arch_rows, col_widths=[120, 140, 272]))

    story.append(Spacer(1, 8))

    callout_arch = (
        "<b>Security Advantage of Context Isolation:</b> Even if untrusted content were injected into the UI (e.g. from an "
        "external CAS statement or RSS feed), the renderer process has zero access to the operating system shell, the file "
        "system, or the raw SQLite driver. Every operation must pass through typed IPC validation handlers."
    )
    story.append(make_callout("ARCHITECTURAL ISOLATION MANDATE", callout_arch, "emerald"))

    story.append(Spacer(1, 10))

    story.append(Paragraph("3.2 Storage & Drive Safety Engine (External & Portable Resolution)", h2_style))
    story.append(Paragraph(
        "A major architectural innovation in MyCFO V10.0 is the <b>Storage & Drive Safety Engine</b> implemented in <code>electron/main.js</code>. "
        "Traditional desktop applications default to storing databases in the Windows <code>AppData</code> folder on the C-drive. "
        "This creates severe data loss risks when operating systems are reinstalled or drives are formatted. MyCFO executes a "
        "4-tier storage directory resolution protocol on boot:",
        body_style
    ))
    story.append(Paragraph("1. <b>Tier 1 (User Configured Custom Path):</b> Checks <code>storage_config.json</code> in the user data directory for an explicit custom storage path.", bullet_style))
    story.append(Paragraph("2. <b>Tier 2 (Portable Executable Mode):</b> If launched from a USB drive as a portable <code>.exe</code> (<code>process.env.PORTABLE_EXECUTABLE_DIR</code>), creates a local <code>./data</code> directory on the removable media, enabling fully self-contained portable wealth offices.", bullet_style))
    story.append(Paragraph("3. <b>Tier 3 (Non-C Drive Auto-Detection):</b> If installed on a secondary drive (e.g. <code>D:\\MyCFO\\MyCFO.exe</code>), automatically binds data storage to <code>D:\\MyCFO\\data</code> to preserve C-drive OS independence.", bullet_style))
    story.append(Paragraph("4. <b>Tier 4 (Default AppData Fallback):</b> If no secondary drive is present, safely defaults to the OS user data directory.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("3.3 Legacy SQLite Auto-Migration Engine", h2_style))
    story.append(Paragraph(
        "When upgrading from older iterations (V1.0 through V9.0), MyCFO includes a zero-touch <b>Legacy Database Migration Engine</b>. "
        "During user registration or initial login, the engine checks candidate locations (<code>mycfo.db</code>, <code>data.db</code>, AppData directories). "
        "If a legacy database with records is detected, it maps legacy schemas to V10.0 schemas with complete normalization:",
        body_style
    ))
    story.append(Paragraph("• <code>savings_accounts</code> -> <code>savings</code> (normalizes bank_name, account_number, and owner_id).", bullet_style))
    story.append(Paragraph("• <code>fixed_deposits</code> -> <code>fd</code> (normalizes fd_number, maturity_amount, interest_rate, and investedDate).", bullet_style))
    story.append(Paragraph("• <code>family_members</code> -> <code>owners</code> (normalizes relation, is_primary, and assigns default actuarial age).", bullet_style))
    story.append(Paragraph("• <code>mutual_funds</code> -> <code>mf</code> (normalizes schemeName, folioNo, purchase_nav, and current market values).", bullet_style))
    story.append(Paragraph("• Migrates all historical records inside an atomic SQLite transaction (<code>BEGIN TRANSACTION</code>), guaranteeing zero data corruption.", bullet_style))

    story.append(Spacer(1, 10))

    story.append(Paragraph("3.4 Technology Stack Inventory", h2_style))
    
    stack_headers = ["LAYER / MODULE", "TECHNOLOGY", "VERSION", "ARCHITECTURAL PURPOSE"]
    stack_rows = [
        ["Desktop Runtime", "<b>Electron</b>", "v29.1.0", "Cross-platform desktop application container, IPC bridge, system tray, window lifecycle."],
        ["Embedded Database", "<b>better-sqlite3</b>", "v12.11.1", "Synchronous, high-performance SQLite engine with Write-Ahead Logging (WAL) and foreign keys."],
        ["Frontend Framework", "<b>React</b>", "v18.2.0", "Reactive UI component tree, hooks, context API, and synthetic event system."],
        ["Build Tool & Bundler", "<b>Vite</b>", "v5.1.4", "Sub-millisecond Hot Module Replacement (HMR), tree-shaking, and optimized ES production bundling."],
        ["Animations & Motion", "<b>Framer Motion</b>", "v14.0.0", "Fluid page transitions, slide-in modals, edge back button gestures, and micro-interactions."],
        ["Data Visualization", "<b>Chart.js</b>", "v4.5.1", "HTML5 Canvas charting for asset allocation donuts, net worth curves, and risk distributions."],
        ["PDF Compilation", "<b>pdf-lib & pdf-parse</b>", "v1.17.1", "Client-side PDF generation, statement parsing, and binary stream manipulation."],
        ["Spreadsheet Styler", "<b>xlsx-js-style</b>", "v1.2.0", "Excel workbook export with customized emerald cell borders, headers, and number formatting."],
        ["Cryptography", "<b>bcryptjs</b>", "v3.0.3", "Salted password hashing for multi-user authentication and PIN protection."],
        ["Packaging & Setup", "<b>electron-builder</b>", "v24.9.1", "Automated Windows NSIS installer and portable executable generation."]
    ]
    story.append(make_table(stack_headers, stack_rows, col_widths=[90, 100, 60, 282]))

    story.append(PageBreak())
    return story
