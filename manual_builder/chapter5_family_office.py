# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 5: Family Office & Multi-Member Management Subsystem
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, make_callout, make_table
)

def build_chapter5():
    story = []

    story.append(Paragraph("CHAPTER 5: FAMILY OFFICE & MULTI-MEMBER MANAGEMENT SUBSYSTEM", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("5.1 Multi-Generational Family Office Architecture", h2_style))
    story.append(Paragraph(
        "A foundational limitation of retail financial applications is their rigid assumption that wealth belongs to an isolated "
        "individual. In real-world affluent households and family offices, wealth is fundamentally multi-generational. Real estate "
        "and bank accounts are frequently held in joint survivorship; mutual fund folios are registered across spouses and adult children; "
        "and education funds are earmarked for specific minors.",
        body_style
    ))
    story.append(Paragraph(
        "MyCFO solves this through the <b>Owners Subsystem</b> (`src/components/OwnersSection.jsx` & `src/utils/ownerAssetEngine.js`). "
        "The system treats the primary account as a Private Family Office with a designated Primary Executive ('Self') and an "
        "unlimited registry of related family members.",
        body_style
    ))

    story.append(Spacer(1, 6))

    owner_headers = ["FIELD NAME", "SQL DATA TYPE", "NORMALIZATION LOGIC & REGULATORY PURPOSE"]
    owner_rows = [
        ["<b>id</b>", "TEXT PRIMARY KEY", "Unique deterministic owner identifier (e.g. `owner_1`, `owner_171542...`)."],
        ["<b>name</b>", "TEXT NOT NULL", "Full legal name as recorded on official identity documents."],
        ["<b>relationship</b>", "TEXT DEFAULT 'Self'", "Standardized kinship: `Self`, `Spouse`, `Son`, `Daughter`, `Father`, `Mother`, `Brother`, `Sister`, `Dependent`."],
        ["<b>is_primary</b>", "INTEGER DEFAULT 0", "Flag (1 or 0) indicating whether this member is the primary CFO executive."],
        ["<b>dob</b>", "TEXT", "ISO Date of Birth (`YYYY-MM-DD`). Drives dynamic actuarial age calculations."],
        ["<b>age</b>", "INTEGER DEFAULT 35", "Actuarial age; automatically synchronized with DOB when DOB is populated."],
        ["<b>pan</b>", "TEXT", "Indian Permanent Account Number (10 alphanumeric chars). Required for tax aggregation."],
        ["<b>aadhaar</b>", "TEXT", "Indian 12-digit Unique Identification Number. Stored with masking for privacy."],
        ["<b>ckyc</b>", "TEXT", "14-digit Central KYC Registry number for institutional compliance audits."],
        ["<b>photo / avatar</b>", "TEXT", "Base64 encoded JPEG profile photo or algorithmic SVG initials avatar string."]
    ]
    story.append(make_table(owner_headers, owner_rows, col_widths=[90, 110, 332]))

    story.append(Spacer(1, 10))

    story.append(Paragraph("5.2 Actuarial Age Calculation Algorithm", h2_style))
    story.append(Paragraph(
        "Accurate age calculation is critical because insurance human life values, retirement accumulation horizons, and senior "
        "citizen banking benefits (+0.50% FD rate premiums) depend entirely on precise age. In `src/utils/financeEngines.js`, "
        "MyCFO implements the actuarial age derivation algorithm:",
        body_style
    ))
    story.append(Paragraph("• If `dob` is populated, the algorithm computes elapsed years: `floor((today - birthDate) / 31557600000)`, accounting for Gregorian leap years (365.25 days per average Julian year).", bullet_style))
    story.append(Paragraph("• If the birth month/day has not yet occurred in the current calendar year, age is decremented by 1.", bullet_style))
    story.append(Paragraph("• Fallback to static `age` occurs gracefully only if `dob` is null or invalid.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("5.3 Custom SVG Avatar Generation & Photo Cropping Engine", h2_style))
    story.append(Paragraph(
        "To provide an institutional aesthetic without external cloud asset dependencies, `src/utils/avatarHelper.js` executes:",
        body_style
    ))
    story.append(Paragraph("• <b>Deterministic Initials SVG Generator:</b> If no photo is uploaded, the engine extracts initials from the member's legal name, hashes the name string to select a harmonious emerald/slate background gradient, and generates an inline SVG image string.", bullet_style))
    story.append(Paragraph("• <b>Client-Side Photo Cropper (`ProfilePhotoModal.jsx`):</b> When an executive uploads a photo, the client performs local canvas cropping, scales the image to a standardized 256x256 square, compresses it into an optimized WebP/JPEG Base64 string, and stores it directly in the SQLite database.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("5.4 Consolidated vs Per-Member Balance Sheet Filtering", h2_style))
    story.append(Paragraph(
        "Every asset (stocks, mutual funds, FDs, properties), liability (loans), and insurance policy in MyCFO carries an `owner_id` "
        "and optional `joint_owner_id`. This enables dual-mode analytical views across the entire platform:",
        body_style
    ))
    story.append(Paragraph("1. <b>Consolidated Family Office View:</b> Aggregates all assets, debts, and cash flows across all registered family members into an overarching master balance sheet.", bullet_style))
    story.append(Paragraph("2. <b>Individual Member View:</b> Filters the entire interface to display exclusively the assets, tax liabilities, and retirement progress belonging to a selected family member.", bullet_style))

    story.append(PageBreak())
    return story
