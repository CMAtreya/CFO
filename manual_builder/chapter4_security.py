# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 4: Security, Authentication & Multi-User Isolation
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, C_AMBER, make_callout, make_table
)

def build_chapter4():
    story = []

    story.append(Paragraph("CHAPTER 4: SECURITY, AUTHENTICATION & MULTI-USER ISOLATION", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("4.1 Multi-User Registry & Physical Database Isolation", h2_style))
    story.append(Paragraph(
        "Commercial personal finance apps frequently combine multi-user records inside a single shared table partitioned "
        "only by a logical <code>user_id</code> column. A single SQL injection bug or missing WHERE clause in such systems results in catastrophic "
        "cross-account financial data exposure. MyCFO eliminates this risk entirely through <b>physical multi-database segregation</b>:",
        body_style
    ))
    story.append(Paragraph("• <b>Global User Registry (<code>registry.db</code>):</b> A lightweight database containing strictly user account metadata: <code>id</code>, <code>username</code> (COLLATE NOCASE), <code>password_hash</code>, <code>email</code>, <code>google_id</code>, and <code>created_at</code>. No financial asset records ever touch this database.", bullet_style))
    story.append(Paragraph("• <b>Per-Account Isolated Databases (<code>users/&lt;userId&gt;/mycfo.db</code>):</b> Each registered user is provisioned with a physically separate SQLite database on disk. When a user logs in, <code>electron/main.js</code> opens that specific database instance and verifies session integrity. When a user logs out, the database connection is immediately closed, checkpointed, and memory pointers are nullified.", bullet_style))
    story.append(Paragraph("• <b>Web Fallback User Scoping:</b> In browser mode, the DB layer enforces per-user storage isolation using dynamic prefixed storage keys: <code>mycfo_u_${safeUser}_${table}</code>.", bullet_style))

    story.append(Spacer(1, 8))

    # Clean Database Segregation Table
    sec_headers = ["DATABASE TIER", "PHYSICAL STORAGE PATH", "CONTENTS & SECURITY CONTEXT"]
    sec_rows = [
        [
            "<b>Global User Registry</b>",
            "<code>registry.db</code> (Root Data Dir)",
            "• Managed by Better-SQLite3 with WAL mode.<br/>"
            "• Contains user identities, Bcrypt password hashes, and Google OAuth credentials.<br/>"
            "• <b>Zero Financial Asset Records:</b> Insulated from portfolio balances."
        ],
        [
            "<b>User A Isolated Vault</b>",
            "<code>users/user_4a8f9b.../mycfo.db</code>",
            "• Physically isolated database file on disk.<br/>"
            "• Contains User A's family members, liquid assets, loans, property, and tax schedules.<br/>"
            "• Accessible only when User A's active session is unlocked."
        ],
        [
            "<b>User B Isolated Vault</b>",
            "<code>users/user_9c2e11.../mycfo.db</code>",
            "• Completely separate SQLite file with independent schema and encryption state.<br/>"
            "• 100% barrier against cross-account query execution or memory leakage."
        ]
    ]
    story.append(make_table(sec_headers, sec_rows, col_widths=[140, 160, 232]))

    story.append(Spacer(1, 8))

    callout_sec = (
        "<b>Zero Residue Account Deletion:</b> When a user elects to delete their account in <code>SettingsSection.jsx</code>, MyCFO "
        "executes a complete forensic purge. It drops the user entry from <code>registry.db</code>, recursively unlinks and wipes the "
        "entire <code>users/&lt;userId&gt;</code> folder from disk, flushes in-memory cache objects, clears scoped local storage, and resets the session."
    )
    story.append(make_callout("CRYPTOGRAPHIC PURGE & ZERO DATA RESIDUE", callout_sec, "amber"))

    story.append(Spacer(1, 10))

    story.append(Paragraph("4.2 Password Hashing, Session Security & Brute-Force Rate Limiting", h2_style))
    story.append(Paragraph(
        "User authentication adheres to cryptographic industry standards for desktop and mobile clients:",
        body_style
    ))
    story.append(Paragraph("• <b>Salted Password Hashing:</b> Passwords are never stored in plaintext. They are processed using <code>bcryptjs</code> with adaptive salt generation rounds, providing robust defense against offline dictionary and rainbow-table attacks.", bullet_style))
    story.append(Paragraph("• <b>Brute-Force Rate Limiting:</b> The authentication handler in <code>electron/main.js</code> maintains an in-memory attempt tracker per username and IP/session. Repeated failed attempts trigger progressive exponential backoff delays and temporary lockout states.", bullet_style))
    story.append(Paragraph("• <b>Emergency PIN & Security Recovery:</b> During onboarding, users can configure an emergency 4-digit PIN and security question stored in the user's isolated <code>auth</code> table to permit local password resets without internet dependencies.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("4.3 Inactivity Auto-Lock Monitor & Session Protection", h2_style))
    story.append(Paragraph(
        "To protect confidential family wealth data from unauthorized viewing in shared office or home environments, MyCFO "
        "incorporates an active <b>Inactivity Session Monitor</b>:",
        body_style
    ))
    story.append(Paragraph("• <b>Throttled Activity Telemetry:</b> The React renderer attaches listeners to user input events (<code>mousemove</code>, <code>keydown</code>, <code>click</code>, <code>scroll</code>). To prevent IPC bus saturation, activity pings to the main process are throttled to at most once every 10 seconds.", bullet_style))
    story.append(Paragraph("• <b>10-Minute Inactivity Expiry:</b> If no activity ping is received within 10 minutes (600,000 ms), the Electron main process marks <code>activeSession.isLocked = true</code> and emits an IPC notification to the renderer.", bullet_style))
    story.append(Paragraph("• <b>LockScreen Guard (<code>LockScreen.jsx</code>):</b> The UI immediately renders a full-screen blurred lock overlay masking all account balances and net worth figures. The user must re-enter their password or PIN to resume.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("4.4 Google OAuth2 Sign-In & Drive Scope Containment", h2_style))
    story.append(Paragraph(
        "When cloud synchronization is enabled, MyCFO interfaces with Google Cloud Identity using standard OAuth2 protocols:",
        body_style
    ))
    story.append(Paragraph("• <b>Minimal Scope Privilege:</b> Only the <code>https://www.googleapis.com/auth/drive.file</code> scope is requested. This critical privacy constraint ensures MyCFO can <i>only</i> read and write files it created in its dedicated 'MyCFO Backups' directory. It possesses zero access to any other files or folders in the user's Google Drive.", bullet_style))
    story.append(Paragraph("• <b>Token Lifecycle Management:</b> Access tokens are kept in memory and refreshed asynchronously. Tokens are never written to unencrypted shared disks.", bullet_style))

    story.append(PageBreak())
    return story
