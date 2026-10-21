# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 12: Child Higher Education Financial Forecasting
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, make_callout, make_table
)

def build_chapter12():
    story = []

    story.append(Paragraph("CHAPTER 12: CHILD HIGHER EDUCATION FINANCIAL FORECASTING", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("12.1 The Educational Inflation Challenge", h2_style))
    story.append(Paragraph(
        "Higher education inflation significantly outpaces headline consumer inflation across both India (10.0% to 12.0% "
        "annual escalation in premier private universities) and the United States (6.0% to 8.0% college tuition inflation). "
        "A 4-year engineering or medical degree costing ₹20 Lakhs today will compound to over ₹60 Lakhs to ₹1.2 Crores by the time a "
        "6-year-old child reaches college matriculation at age 18.",
        body_style
    ))
    story.append(Paragraph(
        "In <code>src/components/KidsEducationForecastModal.jsx</code>, MyCFO provides a specialized <b>Child Higher Education Forecasting "
        "& Goal Accumulation Engine</b>:",
        body_style
    ))

    story.append(Spacer(1, 6))

    edu_headers = ["EDUCATIONAL TRACK (PRESET)", "BASE COST TODAY", "TENURE", "ESTIMATED FUTURE COST (AT AGE 18)"]
    edu_rows = [
        ["<b>Indian Tech / Engineering (IIT/BITS/NIT)</b>", "₹20,00,000", "4 Years", "₹62,76,856 (at 10% inflation over 12 yrs)"],
        ["<b>Indian Medical (MBBS / MD Specialization)</b>", "₹35,00,000", "5 Years", "₹1,09,84,498 (at 10% inflation over 12 yrs)"],
        ["<b>Indian Premier Management (IIM / Top MBA)</b>", "₹30,00,000", "2 Years", "₹94,15,284 (at 10% inflation over 12 yrs)"],
        ["<b>Overseas Bachelor’s (Global 4-Yr Degree)</b>", "₹90,00,000", "4 Years", "₹2,82,45,852 (at 10% inflation over 12 yrs)"],
        ["<b>Overseas Master’s / STEM Graduate</b>", "₹65,00,000", "2 Years", "₹2,03,99,782 (at 10% inflation over 12 yrs)"],
        ["<b>US Ivy League / Elite (in USD)</b>", "$350,000", "4 Years", "$734,519 (at 6.5% tuition inflation over 12 yrs)"]
    ]
    story.append(make_table(edu_headers, edu_rows, col_widths=[170, 110, 60, 192]))

    story.append(Spacer(1, 10))

    story.append(Paragraph("12.2 Actuarial SIP Accumulation Algorithm", h2_style))
    story.append(Paragraph(
        "To fund the future education obligation without impairing the parents' retirement corpus, the engine executes:",
        body_style
    ))
    story.append(Paragraph("• <b>Step 1: Future Value Compounding:</b> <b>C_future = C_0 · (1 + i_edu)^(18 - ChildAge)</b>, where <i>i_edu</i> is the education inflation rate (default 10.0%).", bullet_style))
    story.append(Paragraph("• <b>Step 2: Required Monthly Systematic Investment Plan (SIP):</b>", body_style))
    story.append(Paragraph("<b>Monthly SIP = [ C_future · (r / 12) ] / [ (1 + r / 12) · ((1 + r / 12)^(12 · t) - 1) ]</b>", body_style))
    story.append(Paragraph("where <i>r</i> is the expected portfolio return (default 12.0% for diversified equity) and <i>t = 18 - ChildAge</i> is the accumulation tenure in years.", body_style))
    story.append(Paragraph("• <b>Step 3: Milestone Shock Synchronization:</b> The computed future education milestone is automatically injected into the Retirement Intelligence Engine as an anticipated cash outflow at year <i>t</i>, ensuring retirement drawdown models account for college funding without surprise shortfall.", bullet_style))

    story.append(PageBreak())
    return story
