# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 8: Liabilities, Loans & Debt Management Subsystem
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, C_AMBER, make_callout, make_table
)

def build_chapter8():
    story = []

    story.append(Paragraph("CHAPTER 8: LIABILITIES, LOANS & DEBT MANAGEMENT SUBSYSTEM", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("8.1 Liabilities Architecture & Loan Facilities", h2_style))
    story.append(Paragraph(
        "Debt is a double-edged sword: while low-cost secured mortgages can provide effective capital leverage, unsecured high-interest "
        "debt is the single greatest destroyer of compounding wealth. In <code>src/components/LoansSection.jsx</code>, MyCFO provides a rigorous "
        "institutional debt management engine:",
        body_style
    ))
    story.append(Paragraph("• <b>Comprehensive Facility Tracking:</b> Supports Home Loans, Car/Auto Loans, Personal Loans, Education Loans, Loan Against Property (LAP), Business Facilities, and Overdrafts.", bullet_style))
    story.append(Paragraph("• <b>Facility Metadata:</b> Records Lender institution, account number, sanctioned amount, original principal, current outstanding balance, annual interest rate, monthly EMI, disbursement date, maturity date, and collateral pledged.", bullet_style))
    story.append(Paragraph("• <b>Secured vs Unsecured Partitioning:</b> Categorizes debt into secured facilities (backed by real estate, securities, or gold) vs toxic unsecured facilities (personal loans, credit card balances), directly informing the FinScore solvency pillar.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("8.2 Amortization & Solvency Ratio Algorithms", h2_style))
    story.append(Paragraph(
        "The loan engine in <code>src/utils/financeEngines.js</code> executes exact mathematical debt modeling:",
        body_style
    ))
    story.append(Paragraph("• <b>Monthly Equated Monthly Installment (EMI) Formula:</b>", body_style))
    story.append(Paragraph("<b>EMI = [ P · r · (1 + r)^n ] / [ (1 + r)^n - 1 ]</b>", body_style))
    story.append(Paragraph("where <i>P</i> is the outstanding principal, <i>r</i> is the monthly interest rate (annual rate / 12 / 100), and <i>n</i> is the remaining tenure in months.", body_style))
    story.append(Paragraph("• <b>Debt-to-Income (DTI) Ratio:</b> <b>DTI = (Total Monthly EMIs / Gross Monthly Household Income) × 100</b>. Benchmark standards: ≤ 30% is Optimal, 30% - 45% is Moderate, and > 45% triggers a Solvency Stress Warning.", bullet_style))
    story.append(Paragraph("• <b>Debt-to-Asset (DTA) Leverage Ratio:</b> <b>DTA = (Total Active Debt / Total Assets) × 100</b>. Benchmark standards: ≤ 20% is Conservative, 20% - 40% is Balanced, and > 50% indicates High Balance-Sheet Risk.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("8.3 Prepayment Impact Simulator & Switch Analysis", h2_style))
    story.append(Paragraph(
        "MyCFO includes an interactive <b>Loan Prepayment & Balance Transfer Simulator</b> (<code>src/utils/__tests__/loansCompareAndSwitch.test.js</code>). "
        "The simulator models:",
        body_style
    ))
    story.append(Paragraph("• <b>Lump-Sum Prepayment:</b> Projects exact interest savings and tenure reduction when a lump sum is paid against principal.", bullet_style))
    story.append(Paragraph("• <b>Monthly Prepayment Escalation:</b> Evaluates the compounding impact of increasing the monthly EMI by 5% or 10% each year, demonstrating how a 20-year home loan can be fully extinguished in under 11 years.", bullet_style))
    story.append(Paragraph("• <b>Balance Transfer Cost-Benefit Audit:</b> Factors in loan processing fees, foreclosure charges, and rate differentials to compute the exact net present value (NPV) benefit of switching lenders.", bullet_style))

    story.append(PageBreak())
    return story
