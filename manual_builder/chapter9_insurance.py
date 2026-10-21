# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 9: Protection & Insurance Subsystem
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, make_callout, make_table
)

def build_chapter9():
    story = []

    story.append(Paragraph("CHAPTER 9: PROTECTION & INSURANCE SUBSYSTEM", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("9.1 Protection Philosophy & Risk Shielding", h2_style))
    story.append(Paragraph(
        "A financial plan without adequate insurance protection is built on sand. A single critical illness, disability, or premature "
        "demise can erase decades of disciplined wealth compounding. In <code>src/components/InsuranceSection.jsx</code> and <code>src/utils/insuranceEngine.js</code>, "
        "MyCFO tracks and audits protection policies across all family members.",
        body_style
    ))
    story.append(Paragraph("• <b>Policy Categories:</b> Pure Term Life Insurance, Comprehensive Health/Medical Floaters, Critical Illness Riders, Motor/Vehicle, and Commercial/Residential Property Insurance.", bullet_style))
    story.append(Paragraph("• <b>Contract Attributes:</b> Insurer company, policy number, plan name, sum assured, annual premium amount, premium payment frequency, start date, policy term, maturity/expiry date, assigned nominee, and active status.", bullet_style))
    story.append(Paragraph("• <b>Renewal Calendar & Alerts:</b> Integrates with the platform's top notification popover, alerting the executive 30, 15, and 7 days prior to premium due dates to prevent unintentional policy lapses.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("9.2 Human Life Value (HLV) & Insurance Adequacy Engine", h2_style))
    story.append(Paragraph(
        "Rather than relying on generic insurance agent heuristics, MyCFO implements the actuarial <b>Human Life Value (HLV) "
        "Income-Replacement Formulation</b>:",
        body_style
    ))
    story.append(Paragraph("• <b>Gross Human Life Value Formula:</b>", body_style))
    story.append(Paragraph("<b>HLV = Σ [ (Annual Income - Personal Taxes & Expenses) / (1 + r_real)^t ] + Total Active Debt + Future Milestone Obligations</b>", body_style))
    story.append(Paragraph("where <i>t</i> ranges from 1 to <i>T</i> (Retirement Age - Current Age), and <i>r_real</i> is the inflation-adjusted real discount rate.", body_style))
    story.append(Paragraph("• <b>Net Life Insurance Gap:</b>", body_style))
    story.append(Paragraph("<b>Protection Gap = MAX(0, HLV - Existing Life Coverage - Liquid Financial Reserves)</b>", body_style))
    story.append(Paragraph("• <b>Health Coverage Benchmark:</b> Evaluates family health insurance sum assured against tier-1 metropolitan hospitalization benchmarks. Minimum baseline standard: ₹25 Lakhs base coverage + ₹50 Lakhs super top-up for a family of four.", bullet_style))

    story.append(Spacer(1, 10))

    ins_headers = ["INSURANCE METRIC", "BENCHMARK STANDARD", "RISK CLASSIFICATION"]
    ins_rows = [
        ["<b>Term Life Coverage</b>", "10x to 15x Gross Annual Income + Outstanding Liabilities", "Sum Assured < 10x Income triggers Under-Insurance Alert."],
        ["<b>Health Floater Sum Assured</b>", "≥ ₹25,00,000 for family in Metro Tier-1 cities", "Coverage < ₹10 Lakhs classified as Inadequate Protection."],
        ["<b>Critical Illness Cover</b>", "3x Annual Living Expenses (Lump-sum recovery buffer)", "Absence of critical illness rider reduces FinScore Protection Pillar."],
        ["<b>Annual Premium to Income</b>", "3% to 7% of Gross Annual Income", "Premiums > 10% indicate expensive endowment/ULIP inefficiency."]
    ]
    story.append(make_table(ins_headers, ins_rows, col_widths=[140, 210, 182]))

    story.append(PageBreak())
    return story
