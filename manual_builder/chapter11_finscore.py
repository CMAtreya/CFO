# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 11: Comprehensive Financial Health Score (FinScore)
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, make_callout, make_table
)

def build_chapter11():
    story = []

    story.append(Paragraph("CHAPTER 11: COMPREHENSIVE FINANCIAL HEALTH SCORE (FINSCORE)", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("11.1 The 100-Point Institutional Health Score Architecture", h2_style))
    story.append(Paragraph(
        "Commercial credit scores (such as CIBIL, Experian, or Equifax) measure only a user's likelihood of repaying debt to banks; "
        "they provide zero insight into holistic financial independence, emergency resilience, or asset allocation health. "
        "In <code>src/utils/finscoreEngine.js</code> and <code>src/components/FinancialHealthScore.jsx</code>, MyCFO implements the <b>Comprehensive "
        "Financial Health Score (FinScore)</b>, standardized on Financial Health Network (FHN), CFPB, and private wealth frameworks.",
        body_style
    ))
    story.append(Paragraph(
        "The FinScore evaluates a family's financial vitality across 5 standardized pillars, each weighted at 20 points for a maximum "
        "score of 100:",
        body_style
    ))

    fin_headers = ["PILLAR (20 PTS EACH)", "EVALUATION METRICS & FORMULAS", "OPTIMAL BENCHMARK STANDARD"]
    fin_rows = [
        [
            "<b>1. Liquidity & Emergency Runway</b>",
            "<b>Runway Months = Liquid Cash / Monthly Expenses</b><br/>"
            "where Liquid Cash = Savings Accounts + Physical/Digital Gold.",
            "≥ 6 to 12 months living expenses in instant-access liquid reserves."
        ],
        [
            "<b>2. Solvency & Debt Discipline</b>",
            "<b>DTI = (Monthly EMIs / Monthly Income) × 100</b><br/>"
            "Evaluates toxic unsecured debt (credit cards, personal loans).",
            "DTI ≤ 30%, zero unsecured credit card debt, debt-to-assets ≤ 30%."
        ],
        [
            "<b>3. Asset Allocation & Diversification</b>",
            "<b>Herfindahl-Hirschman Index (HHI)</b> across 5 primary asset classes (Equity, Debt, Property, Gold, Cash).",
            "Balanced allocation; penalizes excessive single-asset concentration (> 55%)."
        ],
        [
            "<b>4. Financial Freedom & Retirement</b>",
            "<b>Coverage Ratio = Projected Corpus / Target Corpus</b><br/>"
            "Active Savings Rate = Monthly Savings / Gross Income.",
            "Savings rate ≥ 20% of income, funded retirement horizon to age 95."
        ],
        [
            "<b>5. Risk Protection & Insurance</b>",
            "<b>Term Life Coverage Ratio (% of HLV)</b><br/>"
            "Family Health Sum Assured vs Metro Hospitalization Baselines.",
            "Life cover ≥ 10x-15x income, Health cover ≥ ₹25 Lakhs in metro cities."
        ]
    ]
    story.append(make_table(fin_headers, fin_rows, col_widths=[140, 210, 182]))

    story.append(Spacer(1, 10))

    story.append(Paragraph("11.2 FinScore Rating Tiers & Health Classification", h2_style))
    story.append(Paragraph(
        "Based on the aggregate score (0–100), MyCFO classifies the family office into one of four institutional tiers:",
        body_style
    ))
    story.append(Paragraph("• <b>Financial Fortress (90 – 100 Pts / Top 5%):</b> Pristine balance sheet, multi-generational independence, debt-free or low-cost asset-backed leverage, and emergency liquidity exceeding 12 months. Sovereign resilience.", bullet_style))
    story.append(Paragraph("• <b>Prime Health (75 – 89 Pts / Top 20%):</b> Strong foundation with dependable cash flows, disciplined savings rate ≥ 20%, solid insurance protection, and adequate emergency reserves (6–9 months).", bullet_style))
    story.append(Paragraph("• <b>Expanding & Stable (55 – 74 Pts / Top 50%):</b> Positive net worth with actionable vulnerabilities: debt-to-income between 35% and 50%, under-insurance gaps, or over-concentration in illiquid physical real estate.", bullet_style))
    story.append(Paragraph("• <b>Needs Attention (0 – 54 Pts / Bottom 40%):</b> Critical financial distress risks identified: toxic unsecured credit card debt, emergency runway under 3 months, or near-zero retirement savings compounding.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("11.3 ScoreWave Predictive Trajectory Engine (`ScoreWaveChart.jsx`)", h2_style))
    story.append(Paragraph(
        "A static score provides only a snapshot of today. MyCFO includes the <b>ScoreWave Predictive Chart</b>, which models "
        "how the family's FinScore will evolve over the next 1, 3, and 5 years under three scenario trajectories:",
        body_style
    ))
    story.append(Paragraph("1. <i>Baseline Trajectory:</i> Maintains current savings rate and existing debt repayment schedules.", bullet_style))
    story.append(Paragraph("2. <i>Accelerated Debt Elimination:</i> Channels surplus cash into prepaying high-interest debt, accelerating the Solvency pillar to 20/20.", bullet_style))
    story.append(Paragraph("3. <i>Optimal Fortress Roadmap:</i> Implements recommended term insurance upgrades, rebalances asset concentration, and escalates monthly equity SIPs by 10% annually.", bullet_style))

    story.append(PageBreak())
    return story
