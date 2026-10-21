# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 7: Non-Liquid Assets: Real Estate Subsystem
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, make_callout, make_table
)

def build_chapter7():
    story = []

    story.append(Paragraph("CHAPTER 7: NON-LIQUID ASSETS: REAL ESTATE SUBSYSTEM", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("7.1 Real Estate Portfolio Architecture", h2_style))
    story.append(Paragraph(
        "Real estate constitutes the largest illiquid wealth concentration for most affluent households. In `src/components/PropertySection.jsx`, "
        "MyCFO models physical property not as a static line item, but as a dynamic income-generating and appreciating asset facility:",
        body_style
    ))
    story.append(Paragraph("• <b>Property Categories:</b> Supports Residential (Apartments, Villas), Commercial (Offices, Retail), Land/Plots, Agricultural parcels, and Real Estate Investment Trusts (REITs).", bullet_style))
    story.append(Paragraph("• <b>Valuation Dynamics:</b> Ingests original purchase date, purchase cost (including registration and stamp duty), and current fair market value.", bullet_style))
    story.append(Paragraph("• <b>Historical CAGR Appreciation Engine:</b> Automatically computes the Compound Annual Growth Rate of each property: $CAGR = (V_{market} / V_{purchase})^{1/t} - 1$, where $t$ is the elapsed tenure in years.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("7.2 Rental Yield & Cash Flow Intelligence", h2_style))
    story.append(Paragraph(
        "Commercial and residential real estate assets frequently generate recurring operating income. MyCFO computes:",
        body_style
    ))
    story.append(Paragraph("• <b>Gross Rental Yield:</b> $Y_{gross} = \\frac{\\text{Annual Rental Income}}{\\text{Current Market Value}} \\times 100$.", bullet_style))
    story.append(Paragraph("• <b>Net Rental Yield:</b> $Y_{net} = \\frac{\\text{Annual Rental Income} - \\text{Property Taxes} - \\text{Maintenance Expenses}}{\\text{Current Market Value}} \\times 100$.", bullet_style))
    story.append(Paragraph("• <b>Occupancy & Lease Tracking:</b> Tracks tenant occupancy status (`Rented`, `Self-Occupied`, `Vacant`) to adjust active family cash-flow projections and emergency runway calculations.", bullet_style))
    story.append(Paragraph("• <b>Tax Shield Modeling:</b> Feeds property rental income into the Master Tax Engine, applying statutory 30% standard deductions under Section 24(a) and municipal tax offsets under Section 24(b).", bullet_style))

    story.append(Spacer(1, 10))

    prop_headers = ["PROPERTY METRIC", "COMPUTATION LOGIC", "SYSTEM INTEGRATION"]
    prop_rows = [
        ["<b>Market Valuation</b>", "Sum of current fair values across all properties.", "Feeds Total Assets and Non-Liquid Net Worth balance sheet."],
        ["<b>Appreciation CAGR</b>", "Annualized growth from purchase date to today.", "Used for historical performance benchmarking vs inflation."],
        ["<b>Gross Monthly Rent</b>", "Sum of monthly rental receipts across active leases.", "Feeds recurring cash inflows in FinScore and retirement projections."],
        ["<b>Property Tax Shield</b>", "Standard 30% deduction under Section 24(a).", "Feeds taxable income from house property in Tax Engine."]
    ]
    story.append(make_table(prop_headers, prop_rows, col_widths=[120, 200, 212]))

    story.append(PageBreak())
    return story
