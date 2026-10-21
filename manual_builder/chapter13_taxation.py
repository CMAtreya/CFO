# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 13: Master Tax Aggregation & Statutory Compliance Engine
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, make_callout, make_table
)

def build_chapter13():
    story = []

    story.append(Paragraph("CHAPTER 13: MASTER TAX AGGREGATION & STATUTORY COMPLIANCE ENGINE", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("13.1 Indian Income Tax Act Compliance (FY 2025-26 / Budget 2024)", h2_style))
    story.append(Paragraph(
        "Tax liability is the largest friction drag on portfolio compounding. In `src/utils/taxComputationEngine.js`, `src/utils/taxRules.js`, "
        "and `src/utils/taxReportPdfGenerator.js`, MyCFO implements a master tax engine fully aligned with the Indian Income Tax Act, 1961, "
        "incorporating the landmark Finance Act 2024 (Budget 2024) amendments applicable for Assessment Year 2026-27:",
        body_style
    ))

    tax_headers = ["TAX HEAD & SECTION", "PRIOR PROVISION", "BUDGET 2024 / FY 2025-26 AMENDMENT (MYCFO STANDARD)"]
    tax_rows = [
        ["<b>Section 112A (Equity LTCG)</b>", "10% tax on gains exceeding ₹1,00,000 exemption limit.", "<b>12.5% Tax</b> on long-term capital gains exceeding revised <b>₹1,25,000 exemption limit</b> (holding period > 12 months)."],
        ["<b>Section 111A (Equity STCG)</b>", "15% flat tax on short-term equity gains.", "<b>20% Flat Tax</b> on short-term capital gains (holding period ≤ 12 months)."],
        ["<b>Section 50AA (Debt Mutual Funds)</b>", "20% with indexation benefit for units bought before Apr 2023.", "<b>Taxed at Individual Slab Rates</b> without indexation for specified mutual funds (> 65% debt) acquired post-Apr 1, 2023."],
        ["<b>Section 24(b) (Home Loan Interest)</b>", "Deduction up to ₹2,00,000 for self-occupied property.", "Maintained ₹2,00,000 interest deduction for self-occupied; actual interest for let-out property."],
        ["<b>Section 80C Deductions</b>", "Deduction up to ₹1,50,000 across EPF, PPF, ELSS.", "Consolidated deduction cap of ₹1,50,000 under Old Tax Regime."],
        ["<b>Section 80D (Health Insurance)</b>", "₹25,000 self/family + ₹50,000 senior parents.", "₹25,000 self + ₹50,000 for senior citizen parents (total ₹75,000–₹1,00,000 deduction)."],
        ["<b>Section 80TTA / 80TTB (Interest)</b>", "₹10,000 (80TTA) / ₹50,000 (80TTB seniors).", "₹10,000 savings interest deduction; ₹50,000 total interest (FD + Savings) for seniors under 80TTB."]
    ]
    story.append(make_table(tax_headers, tax_rows, col_widths=[140, 150, 242]))

    story.append(Spacer(1, 10))

    story.append(Paragraph("13.2 Capital Gain & Loss Set-Off Engine (Sections 70 & 71)", h2_style))
    story.append(Paragraph(
        "A critical capability implemented in `src/utils/taxComputationEngine.js` is the statutory <b>Intra-Head and Inter-Head "
        "Loss Set-Off Engine</b> compliant with Sections 70 and 71:",
        body_style
    ))
    story.append(Paragraph("1. <b>Realized Short-Term Capital Losses (STCL):</b> Can be set off against <i>both</i> Short-Term Capital Gains (STCG) and Long-Term Capital Gains (LTCG).", bullet_style))
    story.append(Paragraph("2. <b>Realized Long-Term Capital Losses (LTCL):</b> Can <i>ONLY</i> be set off against Long-Term Capital Gains (LTCG). Under statutory law, LTCL is prohibited from being set off against STCG.", bullet_style))
    story.append(Paragraph("3. <b>Prohibition on Cross-Head Offsets:</b> Capital losses cannot be set off against income from Salary, House Property, or Other Sources (e.g. FD interest).", bullet_style))
    story.append(Paragraph("4. <b>Net Exemption Sequencing:</b> The ₹1.25 Lakh exemption under Section 112A is applied strictly to the <i>net</i> LTCG remaining after all statutory loss set-offs have been completed.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("13.3 Tax Harvesting & Professional PDF Report Generator", h2_style))
    story.append(Paragraph(
        "MyCFO actively identifies <b>Tax-Loss Harvesting</b> and <b>Gain-Harvesting Opportunities</b>:",
        body_style
    ))
    story.append(Paragraph("• <b>LTCG Exemption Harvesting:</b> Scans unrealized equity gains and advises booking up to ₹1.25 Lakhs of long-term gains prior to March 31 to permanently reset purchase cost basis at zero tax liability.", bullet_style))
    story.append(Paragraph("• <b>Tax-Loss Harvesting:</b> Identifies underwater stock and mutual fund positions with unrealized short-term losses to offset taxable realized gains before financial year closing.", bullet_style))
    story.append(Paragraph("• <b>Vector PDF Tax Report Generator (`taxReportPdfGenerator.js`):</b> Compiles a multi-page, publication-grade tax computation schedule ready for chartered accountants and tax filers, detailing gross capital gains, turnover, loss set-offs, advance tax schedules, and regime comparisons (Old vs New).", bullet_style))

    story.append(PageBreak())
    return story
