# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 6: Liquid Assets Subsystems Deep Dive
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, make_callout, make_table
)

def build_chapter6():
    story = []

    story.append(Paragraph("CHAPTER 6: LIQUID ASSETS SUBSYSTEMS DEEP DIVE", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("6.1 Overview of Liquid Asset Classes", h2_style))
    story.append(Paragraph(
        "Liquid and semi-liquid assets represent the operational core of family wealth. In MyCFO, the liquid subsystem "
        "encompasses 9 distinct financial asset classes, each powered by a specialized UI section, database table, and actuarial engine:",
        body_style
    ))
    story.append(Paragraph("1. <b>Savings Accounts:</b> Operational cash liquidity across commercial banking institutions.", bullet_style))
    story.append(Paragraph("2. <b>Fixed Deposits (FDs):</b> Guaranteed-return term deposits with institutional credit risk modeling.", bullet_style))
    story.append(Paragraph("3. <b>Stocks & Equities:</b> Listed exchange equities with broker mnemonic ticker resolution and live pricing.", bullet_style))
    story.append(Paragraph("4. <b>Mutual Funds:</b> Equity, debt, and hybrid schemes parsed from universal CAS statements.", bullet_style))
    story.append(Paragraph("5. <b>Retirals (EPF, VPF, PPF, NPS):</b> Statutory retirement benefits with monthly employee/employer contributions.", bullet_style))
    story.append(Paragraph("6. <b>Bonds & Debentures:</b> Sovereign Gold Bonds (SGB), PSU tax-free bonds, and corporate debentures.", bullet_style))
    story.append(Paragraph("7. <b>Commodities:</b> 24K/22K physical and digital gold, silver, and multi-city daily spot rates.", bullet_style))
    story.append(Paragraph("8. <b>PMS & Alternatives:</b> Portfolio Management Services and Alternative Investment Funds (AIF Cat I/II/III).", bullet_style))
    story.append(Paragraph("9. <b>Custom Asset Classes:</b> Dynamic user-defined asset classes with customizable schema fields.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("6.2 Fixed Deposits & Institutional Recommendation Engine", h2_style))
    story.append(Paragraph(
        "Unlike generic calculators that treat all banks as equally risk-free, MyCFO incorporates an <b>Institutional Fixed Deposit "
        "Recommendation & Risk Engine</b> (`src/utils/fdRecommendationEngine.js` & `src/components/CompareBankFdModal.jsx`):",
        body_style
    ))
    story.append(Paragraph("• <b>RBI D-SIB Framework Integration:</b> Incorporates the Reserve Bank of India's Domestic Systemically Important Bank framework. Deposits held in D-SIBs (State Bank of India, HDFC Bank, ICICI Bank) receive a Sovereign Fortress safety score of 98–99/100, reflecting their too-big-to-fail status.", bullet_style))
    story.append(Paragraph("• <b>DICGC Deposit Insurance Cap (€500,000 / ₹5,00,000):</b> Audits cumulative principal and accrued interest per banking institution against the statutory Deposit Insurance and Credit Guarantee Corporation limit. When total exposure exceeds ₹5 Lakhs in a non-D-SIB bank, the engine raises an alert and recommends tenure or institution laddering.", bullet_style))
    story.append(Paragraph("• <b>Senior Citizen Premium (+0.50%):</b> Automatically applies the 50 bps senior citizen rate addition based on the dynamic age of the assigned family owner.", bullet_style))
    story.append(Paragraph("• <b>Compare Bank FD Modal:</b> An interactive tool allowing users to evaluate live rates across PSU banks, private sector leaders, and Small Finance Banks (SFBs) side-by-side with interest tenure yields.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("6.3 Stocks & Equities Architecture: Broker Ticker Resolver", h2_style))
    story.append(Paragraph(
        "A notorious hurdle in Indian equity tracking is that major brokers export statements using internal mnemonic abbreviations "
        "rather than standard NSE/BSE symbols. For example, ICICI Direct uses `INFTEC` for Infosys (NSE: `INFY`), `RELIND` for Reliance "
        "(NSE: `RELIANCE`), and `TATCON` for TCS (NSE: `TCS`).",
        body_style
    ))
    story.append(Paragraph(
        "To solve this, MyCFO implements the <b>Stock Ticker & Broker Code Resolver</b> (`src/utils/stockTickerResolver.js`):",
        body_style
    ))
    story.append(Paragraph("• Contains a comprehensive mapping dictionary covering over 500 ICICI Direct and broker codes mapped to official NSE symbols.", bullet_style))
    story.append(Paragraph("• Secondary fallback utilizes 12-character ISIN (International Securities Identification Number) lookups.", bullet_style))
    story.append(Paragraph("• Tertiary fallback performs fuzzy string distance matching against the Nifty 500 company master database.", bullet_style))
    story.append(Paragraph("• Live prices are fetched via `src/utils/priceupdater.js`, computing current market values, realized/unrealized P&L, and sector allocations seamlessly.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("6.4 Universal Consolidated Account Statement (CAS) Parser", h2_style))
    story.append(Paragraph(
        "The <b>Universal CAS Parser</b> (`src/utils/casparser.js`, `src/utils/casParserClient.js`, `electron/casParser.js`) is one "
        "of the most sophisticated engineering achievements in MyCFO:",
        body_style
    ))
    story.append(Paragraph("• <b>Broad Format Support:</b> Ingests Consolidated Account Statements from CAMS, KFintech (KFinKart), MFCentral, CDSL, NSDL, and major stockbroker summary PDFs.", bullet_style))
    story.append(Paragraph("• <b>Encrypted Stream Processing:</b> Uses `pdf-parse` in Node.js / Electron to unlock password-protected statements (e.g. PAN + DOB combinations) entirely in local memory.", bullet_style))
    story.append(Paragraph("• <b>Automated Fund Classification:</b> Evaluates scheme name tokens to classify funds into Equity (Large, Mid, Small, Flexi Cap), Debt (Liquid, Gilt, Corporate Bond), Hybrid (Arbitrage, BAF), and International Feeder funds.", bullet_style))
    story.append(Paragraph("• <b>Folio Aggregation & Unit Balancing:</b> Reconciles multiple transaction tranches, computing cumulative unit balances, average purchase NAV, current valuation, and annualized CAGR/XIRR.", bullet_style))

    story.append(Spacer(1, 8))

    story.append(Paragraph("6.5 Retirals, Bonds, Commodities & PMS", h2_style))
    story.append(Paragraph(
        "• <b>Retirals Subsystem:</b> Models statutory Employee Provident Fund (EPF), Voluntary Provident Fund (VPF), Public Provident Fund (PPF), and National Pension System (NPS Tier I and Tier II). Accurately applies annual compounding interest rates and exempt-exempt-exempt (EEE) tax rules.",
        body_style
    ))
    story.append(Paragraph(
        "• <b>Bonds Subsystem:</b> Tracks Sovereign Gold Bonds (SGB) with semi-annual 2.50% coupon payouts, PSU tax-free bonds, and corporate debentures with face value, coupon rates, and Yield-to-Maturity (YTM).",
        body_style
    ))
    story.append(Paragraph(
        "• <b>Commodities Subsystem:</b> Records physical gold (24 Karat / 22 Karat), digital gold, and silver. Features live multi-city spot price tracking (Bengaluru, Mumbai, Delhi, Chennai) to update portfolio gold valuations in real time.",
        body_style
    ))
    story.append(Paragraph(
        "• <b>PMS & Alternatives:</b> Manages institutional high-ticket PMS portfolios and Alternative Investment Funds (AIFs) with capital commitment schedules, hurdle rates, fund manager tracking, and XIRR performance metrics.",
        body_style
    ))
    story.append(Paragraph(
        "• <b>Custom Asset Classes (`CustomAssetPage.jsx`):</b> Allows family offices to define bespoke investment categories (e.g. Private Equity, Angel Investments, Art & Antiques) with dynamic custom schema fields and liquidity classification.",
        body_style
    ))

    story.append(PageBreak())
    return story
