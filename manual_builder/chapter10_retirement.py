# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Chapter 10: Actuarial Retirement Intelligence Engine v2.0
"""

from reportlab.platypus import Paragraph, Spacer, PageBreak, HRFlowable
from manual_builder.styles import (
    h1_style, h2_style, h3_style, body_style, bullet_style,
    C_PRIMARY_DARK, C_PRIMARY_MID, make_callout, make_table
)

def build_chapter10():
    story = []

    story.append(Paragraph("CHAPTER 10: ACTUARIAL RETIREMENT INTELLIGENCE ENGINE V2.0", h1_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY_DARK, spaceBefore=2, spaceAfter=10))

    story.append(Paragraph("10.1 Architectural Overview & Standards Compliance", h2_style))
    story.append(Paragraph(
        "The <b>Retirement Intelligence Engine</b> (<code>src/utils/retirementEngine.js</code> & <code>src/components/RetirementSection.jsx</code>) "
        "is a certified, deterministic actuarial microservice and asset-class-bucket simulation engine. Standardized on "
        "CFA Institute Wealth Planning Protocols and Actuarial Society Growing Annuity standards, it departs radically from "
        "simplistic, single-rate compound interest calculators.",
        body_style
    ))
    story.append(Paragraph(
        "It executes five core actuarial innovations:",
        body_style
    ))
    story.append(Paragraph("1. <b>Multi-Asset Class Bucket Modeling:</b> Partitions wealth across 7 discrete asset classes (<code>equity</code>, <code>debt</code>, <code>gold</code>, <code>realEstate</code>, <code>cash</code>, <code>retirals</code>, <code>alternatives</code>), applying independent pre-retirement asset growth and rate-switching at the retirement milestone.", bullet_style))
    story.append(Paragraph("2. <b>Dual-Inflation Actuarial Formulation:</b> Decouples General Consumer Price Index (6.0% CPI) during the wealth accumulation phase from Healthcare & Lifestyle Inflation (8.0% Med-CPI) during the post-retirement drawdown phase.", bullet_style))
    story.append(Paragraph("3. <b>Actuarial Growing Annuity Target Corpus:</b> Computes the terminal capital requirement via finite-horizon growing annuities rather than flawed perpetual static withdrawal assumptions.", bullet_style))
    story.append(Paragraph("4. <b>Proportional Multi-Bucket Drawdown:</b> Reconciles annual living withdrawals and milestone shocks across all asset buckets proportionally to eliminate single-asset depletion artifacts.", bullet_style))
    story.append(Paragraph("5. <b>1,000-Iteration Seeded Monte Carlo Engine:</b> Evaluates sequence-of-returns risk and portfolio longevity confidence using Gaussian stochastic volatility.", bullet_style))

    story.append(Spacer(1, 8))

    # Clean Architecture Subsystems Table
    ret_arch_headers = ["PHASE / SUBSYSTEM", "ACTUARIAL FORMULATION", "ENGINE PROTOCOL & EXECUTION"]
    ret_arch_rows = [
        [
            "<b>1. Pre-Retirement Accumulation</b>",
            "Discrete multi-bucket compounding with annual dynamic SIP step-up.",
            "• Compounds 7 discrete asset buckets at asset-specific expected returns.<br/>"
            "• Ingests annual SIP escalation (e.g. +10%/yr) and milestone goal inflows."
        ],
        [
            "<b>2. Actuarial Target Corpus</b>",
            "Finite-horizon Growing Annuity with decoupled dual inflation.",
            "• Accumulation indexed at 6.0% General CPI.<br/>"
            "• Retirement drawdown indexed at 8.0% Healthcare & Lifestyle Med-CPI.<br/>"
            "• Finite actuarial life horizon (Target Age 95)."
        ],
        [
            "<b>3. Post-Retirement Drawdown</b>",
            "Proportional multi-bucket drawdown and SWR pension capacity.",
            "• Annual withdrawals distributed proportionally across active buckets.<br/>"
            "• Eliminates single-asset depletion artifacts; preserves balanced allocation.<br/>"
            "• Safe Withdrawal Rate (SWR) pension benchmark (4.0% rule)."
        ],
        [
            "<b>4. 8-Pillar Health Score & Monte Carlo</b>",
            "1,000 Gaussian volatility runs with debt & illiquidity circuit breakers.",
            "• Evaluates Sequence-of-Returns Risk (SRR) via Gaussian stochastic drift.<br/>"
            "• Circuit breaker: Outstanding debt at retirement caps score at 60/100."
        ]
    ]
    story.append(make_table(ret_arch_headers, ret_arch_rows, col_widths=[140, 150, 242]))

    story.append(Spacer(1, 8))

    story.append(Paragraph("10.2 Mathematical Formulas & Actuarial Specifications", h2_style))
    story.append(Paragraph(
        "<b>1. Pre-Retirement Accumulation Phase:</b><br/>"
        "Lump-sum asset growth across bucket <i>k</i> over accumulation horizon <i>t_ret = RetirementAge - CurrentAge</i>:<br/>"
        "<b>C_k(t_ret) = C_k,0 · (1 + r_k)^t_ret</b><br/>"
        "For recurring contributions with an annual SIP step-up rate <i>s</i> (e.g. 10% annual escalation):<br/>"
        "<b>FV_SIP = Σ [ 12 · M_y · (1 + r_sip / 12) · ((1 + r_sip / 12)^12 - 1) / (r_sip / 12) ] · (1 + r_sip)^(t_ret - y)</b><br/>"
        "where <i>M_y = M_0 · (1 + s)^(y - 1)</i> for year <i>y</i>.",
        body_style
    ))

    story.append(Spacer(1, 4))

    story.append(Paragraph(
        "<b>2. Dual-Inflation Decoupling:</b><br/>"
        "Living expenses escalate prior to retirement at general consumer inflation <i>i_gen = 6.0%</i>:<br/>"
        "<b>E_R = E_0 · (1 + i_gen)^t_ret</b><br/>"
        "Upon reaching retirement, living and healthcare costs escalate at medical/geriatric inflation <i>i_med = 8.0%</i>:<br/>"
        "<b>E(t) = E_R · (1 + i_med)^(t - t_ret)</b>",
        body_style
    ))

    story.append(Spacer(1, 4))

    story.append(Paragraph(
        "<b>3. Actuarial Growing Annuity Target Corpus:</b><br/>"
        "For a post-retirement preservation return <i>r_post = 7.0%</i>, healthcare inflation <i>i_med = 8.0%</i>, and drawdown horizon "
        "<i>N = LifeExpectancy - RetirementAge</i>, because <i>r_post ≠ i_med</i>, the actuarial target corpus is:<br/>"
        "<b>P = [ E_R / (r_post - i_med) ] · [ 1 - ((1 + i_med) / (1 + r_post))^N ]</b><br/>"
        "When <i>r_post &lt; i_med</i> (real negative return in retirement), the formula correctly accounts for the geometric compounding "
        "growth of medical expenses exceeding portfolio preservation yields.",
        body_style
    ))

    story.append(Spacer(1, 8))

    story.append(Paragraph("10.3 Proportional Multi-Bucket Drawdown Protocol", h2_style))
    story.append(Paragraph(
        "In traditional simulators, retirement withdrawals are deducted from a single aggregate cash pool. When that pool empties, "
        "the simulation erroneously declares bankruptcy. MyCFO executes a <b>Proportional Multi-Bucket Drawdown Protocol</b>:<br/>"
        "At year <i>t</i>, the net required withdrawal <i>W_t = E(t) + Milestones_t - Pensions_t</i> is distributed across all active "
        "asset buckets weighted by each bucket's liquid market value:<br/>"
        "<b>W_k,t = W_t · [ V_k,t / Σ V_j,t ]</b><br/>"
        "This maintains portfolio asset allocation discipline and reflects realistic systematic rebalancing throughout retirement.",
        body_style
    ))

    story.append(Spacer(1, 8))

    story.append(Paragraph("10.4 1,000-Iteration Seeded Monte Carlo Simulation", h2_style))
    story.append(Paragraph(
        "Deterministic projections fail to capture <b>Sequence-of-Returns Risk (SRR)</b> — the acute risk that a market crash "
        "in early retirement years permanently cripples portfolio longevity. MyCFO runs a 1,000-run Monte Carlo simulation:<br/>"
        "<b>r_t,i = μ + σ · Z_t,i</b><br/>"
        "where <i>Z_t,i</i> is a standard normal variate generated via the Box-Muller transform from deterministic Mersenne Twister seeds. "
        "The engine computes: <b>Probability of Success (Corpus Longevity to Age 95)</b>, Median Terminal Wealth, 5th Percentile "
        "Worst-Case Floor, and Safe Withdrawal Rate (SWR) Capacity.",
        body_style
    ))

    story.append(Spacer(1, 8))

    story.append(Paragraph("10.5 8-Pillar Retirement Health Score & Circuit Breakers", h2_style))
    
    ret_score_headers = ["PILLAR", "WEIGHT", "EVALUATION CRITERIA & CIRCUIT BREAKER"]
    ret_score_rows = [
        ["1. Corpus Coverage", "25 Pts", "Projected Peak Corpus vs Actuarial Target Corpus (C_peak / P)."],
        ["2. Savings Discipline", "15 Pts", "Active Monthly Savings Rate vs Benchmark 20% Gross Income."],
        ["3. Longevity Horizon", "15 Pts", "Number of retirement years funded before depletion (Age_depletion ≥ 95)."],
        ["4. Asset Diversification", "10 Pts", "Herfindahl-Hirschman Index across 7 asset buckets; penalizes > 60% concentration."],
        ["5. Debt Overhang", "10 Pts", "<b>Circuit Breaker:</b> Outstanding debt at retirement age caps score at 60/100."],
        ["6. Emergency Liquidity", "10 Pts", "Emergency cash runway ≥ 6 months living expenses."],
        ["7. Protection Adequacy", "10 Pts", "Insurance coverage score and absence of medical liability gaps."],
        ["8. Monte Carlo Confidence", "5 Pts", "Probability of survival ≥ 85% across 1,000 volatility runs."]
    ]
    story.append(make_table(ret_score_headers, ret_score_rows, col_widths=[120, 70, 342]))

    story.append(PageBreak())
    return story
