# Technical & Actuarial Specifications Document: Retirement Intelligence Engine

**Platform:** MyCFO Financial Intelligence Platform  
**Module:** Retirement Intelligence Engine (`src/utils/retirementEngine.js`)  
**Engine Class:** Deterministic Actuarial Microservice & Asset-Class-Bucket Simulation Engine  
**Version:** 2.0 (Actuarial & Audit Certified)  
**Standard Compliance:** CFA Institute Wealth Planning Standards, Actuarial Society Growing Annuity Protocols, Indian Tax & CPI Benchmark Guidelines (6% General CPI / 8% Healthcare Inflation).

---

## Executive Summary & Architectural Overview

The **Retirement Intelligence Engine** is a high-precision, zero-hallucination planning engine designed for high-net-worth individuals (HNIs), family offices, and retail users. Unlike conventional single-rate compound interest calculators, this engine executes:

1. **Multi-Asset Class Bucket Modeling:** Aggregates live assets across 7 discrete asset classes (`equity`, `debt`, `gold`, `realEstate`, `cash`, `retirals`, `alternatives`), applying independent pre-retirement asset compounding and rate-switching at the retirement milestone.
2. **Dual-Inflation Actuarial Formulation:** Decouples General Consumer Price Index ($6.0\%$ CPI) during the wealth accumulation phase from Healthcare & Lifestyle Inflation ($8.0\%$ Med-CPI) during the post-retirement drawdown phase.
3. **Actuarial Growing Annuity Target Corpus:** Derives the capital requirement via finite-horizon growing annuities rather than flawed static safe withdrawal assumptions.
4. **Proportional Multi-Bucket Drawdown:** Reconciles annual withdrawals and life milestone shocks across all asset buckets proportionally to eliminate single-asset depletion artifacts.
5. **8-Pillar Retirement Health Score (0–100):** Evaluates multidimensional retirement preparedness with hard circuit-breakers for debt overhang and illiquidity stress.
6. **1,000-Iteration Seeded Monte Carlo Engine:** Evaluates sequence-of-returns risk and portfolio longevity confidence using Gaussian stochastic volatility.

---

# PART 1: Input Metrics & Data Architecture

The engine ingests data from seven platform subsystems. The table below outlines every input metric, internal key, source table, normalization logic, and default benchmark.

### Data Dictionary & Variable Ingestion Specification

| Metric Name | Variable Key | Ingestion Subsystem | Ingestion Schema / Table | Frequency & Normalization Logic | Default Benchmark / Fallback |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Current Age** | `currentAge`, `current_age` | User Profile / Owners | `DB.get('owners')` | Normalized from Primary Owner `age`. Coerced to integer $> 0$. | `35` years |
| **Retirement Age** | `retirementAge`, `retirement_age` | Assumptions | `retirement_assumptions` | Target age when active earnings cease and drawdown commences. | `58` years (Configurable: 40–75) |
| **Life Expectancy** | `targetAge`, `life_expectancy` | Assumptions | `retirement_assumptions` | Terminal simulation horizon. Must satisfy $\text{targetAge} > \text{retirementAge}$. | `95` years (Configurable: 60–105) |
| **Annual Income** | `annualIncome`, `annual_income` | Income Sources | `income_sources` / `owners` | Standardized to annual: $\sum \text{amount}$. If monthly, $\text{monthly} \times 12$. | ₹0 |
| **Monthly Savings** | `monthlySavings`, `monthly_sip` | Wealth & Cashflow | Derived / Direct Input | $\max(0, \text{MonthlyIncome} - \text{MonthlyExpenses})$ or explicit SIP input. | $\text{AnnualSavings} / 12$ |
| **Annual Savings** | `annualSavings`, `annual_savings` | Wealth & Cashflow | Derived / Direct Input | Standardized to annual: $\text{monthlySavings} \times 12$. | $20\%$ of Annual Income |
| **Annual Expenses Today** | `annualExpenses`, `annual_expenses` | Spending & Liabilities | `expense_categories` + `insurance` + `loans` | Standardized to annual: $(\sum \text{CustomExpenses}_{\text{mo}} \times 12) + \text{AnnualInsurancePremiums}$. If zero, fallbacks to active loan EMIs. | ₹0 (Triggers `NEEDS_SETUP` state if zero) |
| **Monthly Expenses Today** | `monthlyExpenses` | Spending & Liabilities | Derived | $\text{AnnualExpenses} / 12$. | ₹0 |
| **Financial Assets** | `financialAssets`, `financial_assets` | Liquid Assets Subsystem | `savings`, `fd`, `stocks`, `mf`, `bonds`, `commodities`, `pms`, `retirals` | Sum of all liquid and semi-liquid financial instruments across family members. | ₹0 |
| **Real Estate Assets** | `realEstate`, `real_estate_assets` | Real Estate Subsystem | `property` | $\sum \text{property.marketValue}$. Illiquid asset component. | ₹0 |
| **Unsecured Debt** | `unsecuredDebt`, `creditCardDebt` | Loans Subsystem | `loans` | Outstanding balance on credit cards, personal loans, and consumer debt. | ₹0 |
| **Annual Debt Service (EMI)** | `annualEMI`, `annual_emi` | Loans Subsystem | `loans` | $\sum \text{loan.emi} \times 12$ across all active debt facilities. | ₹0 |
| **Liquid Cash Reserve** | `liquidCash`, `liquidAssets` | Liquid Assets | `savings` + `commodities` | Instant access reserves for emergency fund calculations. | $\text{Savings} + \text{Gold}$ |
| **Emergency Fund Months** | `emergencyFundMonths` | Liquidity Audit | Derived | $\text{LiquidCash} / \text{MonthlyExpenses}$. | $0$ (Optimal: $\geq 6$ months) |
| **Insurance Score** | `insuranceScore` | Protection Subsystem | `insurance` | Derived from insurance engine score ($0–100$) based on human life value and coverage gap. | $80$ (Default) |
| **General Inflation Rate** | `inflationRate`, `inflation` | Assumptions | `retirement_assumptions` | Annual compounding rate for consumer living expenses prior to retirement. | $6.0\%$ ($0.06$) |
| **Healthcare Inflation Rate** | `healthcareInflationRate`, `med_inflation` | Assumptions | `retirement_assumptions` | Medical and geriatric lifestyle escalation rate applied during retirement drawdown. | $8.0\%$ ($0.08$) |
| **Pre-Retirement Return** | `preRetirementRate`, `pre_ret_return` | Assumptions / Blended | `retirement_assumptions` | Weighted asset class growth rate or uniform pre-retirement growth assumption. | $11.0\%$ ($0.11$) |
| **Post-Retirement Return** | `postRetirementRate`, `post_ret_return` | Assumptions | `retirement_assumptions` | Conservative capital preservation return rate in drawdown phase. | $7.0\%$ ($0.07$) |
| **Safe Withdrawal Rate (SWR)** | `safeWithdrawalRate`, `swr` | Assumptions | `retirement_assumptions` | Maximum safe annual withdrawal fraction benchmark from peak corpus. | $4.0\%$ ($0.04$) |
| **Recommended Savings Rate** | `recommendedSavingsRate` | Benchmark Standards | Fixed Standard | Target percentage of gross earnings allocated to wealth accumulation. | $20.0\%$ ($0.20$) |
| **Annual SIP Step-Up** | `annualSipStepUp`, `annual_sip_step_up` | Wealth Growth | User Input | Percentage by which monthly SIP contributions increase annually. | $0.0\%$ ($0.10$ for step-up scenarios) |
| **Life Events Schedule** | `lifeEvents`, `life_events` | Life Events Subsystem | `life_events` | Array of milestone goals: `[{ name, year, cost_today, inflation }]`. | `[]` |
| **Market Return Vector** | `marketReturns`, `market_returns` | Stress-Testing | Direct Engine Parameter | Year-by-year override map for sequence-of-returns crash simulation. | `null` |
| **Drawdown Timing Protocol** | `drawdownTiming`, `drawdown_timing` | Execution Mode | Engine Configuration | `'standard'` (end of year) vs `'start_of_year'` (annuity due / crash simulation). | `'standard'` |
| **Compounding Frequency** | `compoundingFrequency` | Asset Properties | Account Metadata | `'monthly'` vs `'annual'` discrete compounding for cash and FDs. | `'annual'` |

---

# PART 2: Mathematical Formulas & Algorithm Specifications

```
                                  ┌────────────────────────────────────────────────────────┐
                                  │               MYCFO RETIREMENT ENGINE                  │
                                  └──────────────────────────┬─────────────────────────────┘
                                                             │
                    ┌────────────────────────────────────────┼────────────────────────────────────────┐
                    ▼                                        ▼                                        ▼
   ┌──────────────────────────────────┐   ┌──────────────────────────────────┐   ┌──────────────────────────────────┐
   │  PRE-RETIREMENT ACCUMULATION     │   │   ACTUARIAL TARGET CORPUS        │   │   POST-RETIREMENT DRAWDOWN       │
   │  • Multi-Bucket Compounding      │   │   • Dual Inflation Decoupling    │   │   • Proportional Multi-Bucket    │
   │  • Dynamic Step-Up SIP           │   │   • Growing Annuity Formulation  │   │   • SWR Pension Capacity         │
   │  • Milestone Inflow/Outflow      │   │   • Finite Longevity Horizon     │   │   • Sequence-of-Returns Shocks   │
   └──────────────────────────────────┘   └──────────────────────────────────┘   └──────────────────────────────────┘
                    │                                        │                                        │
                    └────────────────────────────────────────┼────────────────────────────────────────┘
                                                             │
                                                             ▼
                                  ┌────────────────────────────────────────────────────────┐
                                  │           8-PILLAR HEALTH SCORE & MONTE CARLO          │
                                  │           • 1,000 Gaussian Volatility Iterations       │
                                  │           • Debt & Illiquidity Circuit Breaker         │
                                  └────────────────────────────────────────────────────────┘
```

---

## 1. Pre-Retirement Accumulation Phase

### 1.1 Lump-Sum Compound Growth
For a lump-sum initial capital balance $C_0$ growing at nominal annual rate $r$ over $t$ years:

* **Discrete Annual Compounding:**
  $$C_t = C_0 \cdot (1 + r)^t$$

* **Discrete Monthly Compounding ($m = 12$ periods per year):**
  $$C_t = C_0 \cdot \left(1 + \frac{r}{12}\right)^{12t}$$

---

### 1.2 Recurring SIP with Annual Step-Up Compounding

#### Standard Monthly SIP (Fixed Contributions)
When a fixed monthly installment $\text{SIP}$ is deposited at the end of each month into an asset compounding at annual nominal rate $r$, the future value after 1 full year ($12$ months) is:

$$FV_{\text{SIP, 1yr}} = \text{SIP} \cdot \sum_{k=1}^{12} \left(1 + \frac{r}{12}\right)^{12 - k + 1} = \text{SIP} \cdot \left[ \frac{\left(1 + \frac{r}{12}\right)^{12} - 1}{\frac{r}{12}} \right] \cdot \left(1 + \frac{r}{12}\right)$$

#### Dynamic Annual Step-Up Mechanics
Let $s$ be the annual step-up rate (e.g., $s = 0.10$ for a $10\%$ annual hike).  
At accumulation year $y \in \{0, 1, \dots, Y-1\}$ where $Y = \text{retirementAge} - \text{currentAge}$:

$$\text{SIP}_y = \text{SIP}_0 \cdot (1 + s)^y$$

The month-by-month recurrence relation executed across the 12 months of year $y$ starting from opening corpus $C_y$:

$$C_{y, m} = C_{y, m-1} \cdot \left(1 + \frac{r}{12}\right) + \text{SIP}_y, \quad \text{for } m = 1, 2, \dots, 12 \quad (C_{y, 0} = C_y)$$

$$C_{y+1} = \max\left(0, C_{y, 12} - L_{y+1}\right)$$

where $L_{y+1}$ represents the sum of inflated capital commitments from scheduled life events occurring in that calendar year.

---

### 1.3 Asset-Specific Growth Rates & Portfolio Blending

The platform segregates capital into 7 independent asset class buckets $B_k$:

$$\mathbf{B} = \{ B_{\text{equity}}, B_{\text{debt}}, B_{\text{gold}}, B_{\text{realEstate}}, B_{\text{cash}}, B_{\text{retirals}}, B_{\text{alternatives}} \}$$

#### Standard Asset Class Growth Rate Matrix

| Asset Class Identifier | Vector Key $k$ | Annual Growth Rate $r_k$ | Underlying Instruments Aggregated |
| :--- | :--- | :--- | :--- |
| **Equities** | `equity` | $12.0\%$ ($0.12$) | Direct Listed Stocks (`stocks`) + Equity Mutual Funds (`mf` where category $\neq$ 'Debt') |
| **Fixed Income / Debt** | `debt` | $7.0\%$ ($0.07$) | Fixed Deposits (`fd` maturity value) + Bonds & Debentures (`bonds`) + Debt Mutual Funds (`mf`) |
| **Precious Metals / Gold** | `gold` | $8.0\%$ ($0.08$) | Physical Gold, Sovereign Gold Bonds, Silver (`commodities`) |
| **Real Estate & Land** | `realEstate` | $7.0\%$ ($0.07$) | Residential, Commercial, Land holdings (`property`) |
| **Liquid Cash** | `cash` | $4.0\%$ ($0.04$) | Savings Account Balances (`savings`) |
| **Retirals** | `retirals` | $8.0\%$ ($0.08$) | EPF, PPF, NPS, Gratuity balances (`retirals`) |
| **Alternative Assets** | `alternatives` | $14.0\%$ ($0.14$) | Portfolio Management Services (`pms`) + Private Equity (`custom_asset_holdings`) |

#### Portfolio Weighted Return Formulation
Prior to retirement, the composite effective rate $r_{\text{pre}}$ is derived from the bucket distribution:

$$r_{\text{pre}} = \sum_{k} w_k \cdot r_k, \quad \text{where } w_k = \frac{B_k}{\sum_j B_j}$$

#### Rate-Switching Boundary Condition
At the exact retirement boundary milestone ($age = \text{retirementAge}$), the engine switches from pre-retirement bucket growth to a conservative post-retirement capital preservation rate $r_{\text{post}} \in [0.070, 0.090]$ across all liquid and yielding assets.

---

## 2. Target Required Corpus Formulation

### 2.1 Dual-Inflation Mathematical Decoupling
Living costs escalate at differing rates across life stages:

1. **Accumulation Phase (Age $\text{currentAge} \to \text{retirementAge}$):** General Consumer Price Index $i = 6.0\%$ ($0.06$).
2. **Retirement Drawdown Phase (Age $\text{retirementAge} \to \text{targetAge}$):** Healthcare & Geriatric Lifestyle Inflation $g = 8.0\%$ ($0.08$).

#### Projected Annual Living Expense at Retirement Milestone ($E_{\text{ret}}$):
Let $E_0$ be the annual living expenses today and $Y = \text{retirementAge} - \text{currentAge}$:

$$E_{\text{ret}} = E_0 \cdot (1 + i)^Y$$

---

### 2.2 The Actuarial Growing Annuity Formula

A retiree requires an escalating income stream $E_t = E_{\text{ret}} \cdot (1 + g)^{t - \text{retAge}}$ across $n = \text{targetAge} - \text{retirementAge}$ years of retirement, while the underlying corpus compounds at post-retirement return rate $r = r_{\text{post}}$.

The present value of this finite growing annuity at the retirement milestone defines the **Target Required Corpus ($C_{\text{target}}$)**:

$$C_{\text{target}} = \sum_{k=1}^{n} \frac{E_{\text{ret}} \cdot (1 + g)^{k-1}}{(1 + r)^k} = \frac{E_{\text{ret}}}{1 + g} \sum_{k=1}^{n} \left( \frac{1 + g}{1 + r} \right)^k$$

Let the inflation-discount ratio be $\delta = \frac{1 + g}{1 + r}$. Applying the geometric series summation formula:

$$a_{\overline{n}|r,g} = \begin{cases} 
\frac{1 - \left(\frac{1 + g}{1 + r}\right)^n}{r - g}, & \text{if } r \neq g \\
\frac{n}{1 + r}, & \text{if } r = g
\end{cases}$$

$$C_{\text{target}} = E_{\text{ret}} \cdot a_{\overline{n}|r,g}$$

---

### 2.3 Mathematical Proof: ₹2.03 Cr Actuarial Target vs. ₹1.63 Cr Static 4% SWR

Consider a standard platform benchmark:
* Current Age: $21$, Retirement Age: $50$, Life Expectancy: $80$ ($Y = 29$ years, $n = 30$ years).
* Annual Living Expenses Today: $E_0 = ₹1,20,000$ (₹10,000/mo).
* General Inflation: $i = 6.0\%$, Medical Inflation: $g = 8.0\%$, Post-Retirement Return: $r = 7.2\%$.

#### Step 1: Expense at Retirement
$$E_{\text{ret}} = 1,20,000 \cdot (1 + 0.06)^{29} = 1,20,000 \cdot 5.4183916 = ₹6,50,207/\text{year} \quad (₹54,184/\text{mo})$$

#### Step 2: Static 4% SWR Fallacy
The conventional naive formula assumes a static 4% withdrawal rate:
$$C_{\text{static}} = \frac{E_{\text{ret}}}{\text{SWR}} = \frac{6,50,207}{0.04} = ₹1,62,55,175 \quad (₹1.63\text{ Cr})$$
*Why this fails actuarially:* The 4% rule assumes perpetual capital preservation where return $\geq$ inflation. When medical inflation ($8.0\%$) exceeds the portfolio return ($7.2\%$), the real return is negative ($\frac{1.08}{1.072} - 1 = +0.746\%$ cost drag), causing a static ₹1.63 Cr corpus to deplete prematurely by age 72.

#### Step 3: Actuarial Growing Annuity Valuation
Using the platform's exact growing annuity factor:
$$\frac{1 + g}{1 + r} = \frac{1 + 0.08}{1 + 0.072} = \frac{1.08}{1.072} = 1.007462687$$

$$\left(\frac{1 + g}{1 + r}\right)^{30} = (1.007462687)^{30} = 1.2501174$$

$$a_{\overline{30}|7.2\%, 8.0\%} = \frac{1 - 1.2501174}{0.072 - 0.080} = \frac{-0.2501174}{-0.008} = 31.264675$$

$$C_{\text{target}} = 6,50,207 \cdot 31.23528 = \mathbf{₹2,03,09,399 \quad (₹2.03\text{ Cr})}$$

$$\text{Target Coverage Ratio} = \frac{C_{\text{peak}}}{C_{\text{target}}} \times 100\%$$

---

## 3. Post-Retirement Drawdown & Longevity Simulation

### 3.1 Recurrence Relations for Portfolio Balances
Let $C_t$ denote the total portfolio corpus at age $t \in [\text{retirementAge}, \text{targetAge}]$.

#### Payout Escalation Vector
$$E_t = E_{t-1} \cdot (1 + g) = E_{\text{ret}} \cdot (1 + g)^{t - \text{retirementAge}}$$

#### Life Events Milestone Outflows
$$L_t = \sum_{e \in \text{Events}_t} \text{CostToday}_e \cdot (1 + i_e)^{t - \text{currentAge}}$$

#### Balance Progression Modes

* **Standard Mode (End-of-Year Drawdown):**
  $$C_t = \max\left(0, \left[ C_{t-1} \cdot (1 + r_t) \right] - E_t - L_t\right)$$

* **Annuity-Due Mode (Start-of-Year Drawdown / Sequence-of-Returns Shock Mode):**
  $$C_t = \max\left(0, \left[ C_{t-1} - E_t - L_t \right] \cdot (1 + r_t)\right)$$

---

### 3.2 Proportional Multi-Bucket Drawdown Mechanics
To ensure realistic multi-asset liquidation without artificial single-bucket depletion:

$$\text{GrossTotal}_t = \sum_{k} B_{k, t-1} \cdot (1 + r_{k, t})$$

$$\text{NetCashflow}_t = - (E_t + L_t)$$

$$B_{k, t} = \max\left(0, B_{k, t-1} \cdot (1 + r_{k, t}) + \text{NetCashflow}_t \cdot \left[ \frac{B_{k, t-1} \cdot (1 + r_{k, t})}{\text{GrossTotal}_t} \right]\right)$$

$$C_t = \sum_{k} B_{k, t}$$

#### Depletion Event Definition
$$\text{Depletion Year } t^* = \min \left\{ t \in [\text{retirementAge}, \text{targetAge}] \mid C_t = 0 \right\}$$

---

## 4. Purchasing Power Discounting

Future nominal safe withdrawals must be discounted back to present value to communicate intuitive real wealth to users:

* **Inflation Deflator ($Y = \text{retirementAge} - \text{currentAge}$):**
  $$\text{Deflator}_Y = (1 + i)^Y$$

* **Nominal Monthly 4% SWR Safe Pension at Retirement:**
  $$W_{\text{nominal}} = \frac{C_{\text{peak}} \cdot \text{SWR}}{12}$$

* **Present-Day Real Purchasing Power:**
  $$W_{\text{real}} = \frac{W_{\text{nominal}}}{\text{Deflator}_Y} = \frac{C_{\text{peak}} \cdot \text{SWR}}{12 \cdot (1 + i)^Y}$$

#### Example Verification:
For a 21-year-old retiring at 50 with a ₹15.86 Lakh peak corpus ($Y=29$ yrs, $i=6.0\%$, $\text{Deflator}_{29} = 1.06^{29} = 5.41839$):
$$W_{\text{nominal}} = \frac{15,86,313 \times 0.04}{12} = ₹5,288/\text{month}$$
$$W_{\text{real}} = \frac{5,288}{5.41839} = \mathbf{₹976/\text{month}}$$

---

## 5. 8-Pillar Retirement Health Score Algorithm

The Retirement Health Score ($S_{\text{final}} \in [0, 100]$) evaluates financial preparedness across 8 independent pillars.

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                   8-PILLAR HEALTH SCORE WEIGHTS                                 │
├───────────────────────────────┬───────────────────────────────┬─────────────────────────────────┤
│ Pillar 1: Corpus Trajectory   │ 20 Points                     │ Funding Ratio Coverage          │
│ Pillar 2: Diversification     │ 10 Points                     │ Liquid vs. Real Estate Balance  │
│ Pillar 3: Savings Rate        │ 20 Points                     │ Actual vs. 20% Benchmark        │
│ Pillar 4: Goal Independence   │ 10 Points                     │ Funded Life Event Milestones    │
│ Pillar 5: Debt Management     │ 10 Points                     │ DTI Ratio & Unsecured Debt      │
│ Pillar 6: Emergency Fund      │ 10 Points                     │ Months of Liquid Reserves       │
│ Pillar 7: Insurance Cover     │ 15 Points                     │ Protection Gap Score            │
│ Pillar 8: Liquidity Buffer    │ 5 Points                      │ Near-Cash Operating Runway      │
├───────────────────────────────┼───────────────────────────────┼─────────────────────────────────┤
│ TOTAL MAXIMUM SCORE           │ 100 Points                    │ Capped at 30 under Debt Stress  │
└───────────────────────────────┴───────────────────────────────┴─────────────────────────────────┘
```

### Pillar-by-Pillar Mathematical Formulations

#### 1. Corpus Trajectory / Funding Ratio Pillar ($S_1 \in [0, 20]$ pts)
$$\text{Ratio} = \begin{cases} \min\left(1.5, \frac{C_{\text{peak}}}{C_{\text{target}}}\right), & \text{if } C_{\text{target}} > 0 \\ 0, & \text{if } C_{\text{target}} \leq 0 \end{cases}$$
$$S_1 = \text{round}\left( \min\left(100, \frac{\text{Ratio}}{1.2} \times 100\right) \times \frac{20}{100} \right)$$

#### 2. Diversification Index Pillar ($S_2 \in [0, 10]$ pts)
Target allocation benchmark: $60\%$ liquid financial instruments vs. $40\%$ real estate.
$$\text{LiquidRatio} = \frac{\text{FinancialAssets}}{\text{TotalAssets}}$$
$$\text{DivScore}_{100} = \min\left(100, \max\left(0, 100 \cdot \left[1 - \frac{|\text{LiquidRatio} - 0.60|}{0.60}\right]\right)\right)$$
$$S_2 = \text{round}\left(\frac{\text{DivScore}_{100}}{100} \times 10\right)$$

#### 3. Savings Rate Pillar ($S_3 \in [0, 20]$ pts)
$$\text{SR}_{\text{actual}} = \frac{\text{MonthlySavings}}{\text{MonthlyIncome}}, \quad \text{SR}_{\text{rec}} = 0.20$$
$$S_3 = \begin{cases} \text{round}\left( \min\left(100, \frac{\text{SR}_{\text{actual}}}{0.20} \times 100\right) \times \frac{20}{100} \right), & \text{if } \text{MonthlyIncome} > 0 \\ 0, & \text{otherwise} \end{cases}$$

#### 4. Goal Funding Independence Pillar ($S_4 \in [0, 10]$ pts)
$$S_4 = \begin{cases} \text{round}\left( \frac{\text{FundedGoals}}{\text{TotalGoals}} \times 10 \right), & \text{if } \text{TotalGoals} > 0 \\ 10, & \text{if no life events configured} \end{cases}$$

#### 5. Debt Management Pillar ($S_5 \in [0, 10]$ pts)
$$\text{DTI} = \frac{\text{AnnualDebtService (EMI)}}{\text{AnnualIncome}}$$
$$S_5 = \begin{cases} 
0, & \text{if } \text{UnsecuredDebt} > 0 \lor \text{DTI} \geq 0.50 \\
3, & \text{if } 0.40 \leq \text{DTI} < 0.50 \\
6, & \text{if } 0.30 \leq \text{DTI} < 0.40 \\
8, & \text{if } 0 < \text{DTI} < 0.30 \\
10, & \text{if } \text{DTI} = 0 \text{ and } \text{UnsecuredDebt} = 0
\end{cases}$$

#### 6. Emergency Fund Pillar ($S_6 \in [0, 10]$ pts)
$$\text{Months} = \frac{\text{LiquidCash}}{\text{MonthlyExpenses}}$$
$$S_6 = \begin{cases} 
\min\left(2, \text{round}(\text{Months} \times 2)\right), & \text{if } \text{Months} \leq 1.0 \\
4, & \text{if } 1.0 < \text{Months} < 3.0 \\
7, & \text{if } 3.0 \leq \text{Months} < 6.0 \\
10, & \text{if } \text{Months} \geq 6.0
\end{cases}$$

#### 7. Insurance Protection Pillar ($S_7 \in [0, 15]$ pts)
$$S_7 = \text{round}\left(\frac{\text{InsuranceCoverageScore}}{100} \times 15\right)$$

#### 8. Liquidity Buffer Pillar ($S_8 \in [0, 5]$ pts)
$$S_8 = \min\left(5, \max\left(0, \text{round}\left(\frac{\text{LiquidRatio}}{0.60} \times 5\right)\right)\right)$$

---

### 5.2 Active Guardrails & Hard Circuit-Breakers

#### Debt Overhang & Illiquidity Circuit-Breaker
If a household carries dangerous unsecured liabilities ($\text{UnsecuredDebt} > 0 \lor \text{DTI} \geq 0.50$) combined with acute illiquidity ($\text{Months} \leq 1.5 \lor \text{LiquidRatio} < 0.10$), the raw sum is forcibly clamped to prevent false optimism:

$$S_{\text{raw}} = \sum_{k=1}^{8} S_k$$

$$\text{If } (\text{UnsecuredDebt} > 0 \lor \text{DTI} \geq 0.50) \land (\text{Months} \leq 1.5 \lor \text{LiquidRatio} < 0.10) \implies S_{\text{final}} = \min(30, S_{\text{raw}})$$

#### Zero-State & Missing Expense Guard
If a profile has zero assets, zero income, and zero expenses:
$$S_{\text{final}} = 0, \quad C_{\text{target}} = \text{null}, \quad \text{Status} = \text{"NEEDS\_SETUP"}$$

---

## 6. Monte Carlo Engine & Probability of Success

To protect retirees against **Sequence-of-Returns Risk (SRR)**, the engine executes $N = 1,000$ stochastic simulations using a deterministic pseudorandom number generator (PRNG) to ensure repeatable audit runs.

### 6.1 Deterministic Random Number Generation (SplitMix32 & Box-Muller)

```javascript
// Seeded PRNG ensures exact cross-platform repeatability
function createPRNG(seed = 424242) {
  let s = seed >>> 0;
  return function() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

Standard Normal Variables $Z \sim \mathcal{N}(0, 1)$ are generated via the **Box-Muller Transform**:

$$Z = \sqrt{-2 \ln(U_1)} \cdot \cos(2\pi U_2), \quad U_1, U_2 \sim \mathcal{U}(0, 1)$$

---

### 6.2 Stochastic Parameter Volatility Distributions

Each trial $m \in \{1, 2, \dots, 1000\}$ samples randomized annual parameters with structural boundary floors:

| Economic Parameter | Mean $\mu$ | Volatility $\sigma$ | Stochastic Formula $\tilde{X}$ | Hard Floor Clamp |
| :--- | :--- | :--- | :--- | :--- |
| **Equities** | $12.0\%$ | $14.0\%$ | $\tilde{r}_{\text{eq}} = \max(-0.25, 0.12 + 0.14 \cdot Z)$ | $-25.0\%$ |
| **Debt / Fixed Income** | $7.0\%$ | $3.0\%$ | $\tilde{r}_{\text{debt}} = \max(0.01, 0.07 + 0.03 \cdot Z)$ | $+1.0\%$ |
| **Commodities / Gold** | $8.0\%$ | $9.0\%$ | $\tilde{r}_{\text{gold}} = \max(-0.10, 0.08 + 0.09 \cdot Z)$ | $-10.0\%$ |
| **Real Estate** | $7.0\%$ | $5.0\%$ | $\tilde{r}_{\text{re}} = \max(-0.05, 0.07 + 0.05 \cdot Z)$ | $-5.0\%$ |
| **Cash Reserves** | $4.0\%$ | $1.0\%$ | $\tilde{r}_{\text{cash}} = \max(0.01, 0.04 + 0.01 \cdot Z)$ | $+1.0\%$ |
| **Retirals (EPF/NPS)** | $8.0\%$ | $2.0\%$ | $\tilde{r}_{\text{ret}} = \max(0.03, 0.08 + 0.02 \cdot Z)$ | $+3.0\%$ |
| **Alternative Assets** | $14.0\%$ | $16.0\%$ | $\tilde{r}_{\text{alt}} = \max(-0.30, 0.14 + 0.16 \cdot Z)$ | $-30.0\%$ |
| **General Inflation** | $6.0\%$ | $1.5\%$ | $\tilde{i} = \max(0.02, 0.06 + 0.015 \cdot Z)$ | $+2.0\%$ |
| **Healthcare Inflation** | $8.0\%$ | $1.5\%$ | $\tilde{g} = \max(0.03, 0.08 + 0.015 \cdot Z)$ | $+3.0\%$ |
| **Post-Retirement Return** | $r_{\text{post}}$ | $2.0\%$ | $\tilde{r}_{\text{post}} = \max(0.02, r_{\text{post}} + 0.02 \cdot Z)$ | $+2.0\%$ |

---

### 6.3 Probability of Success ($P_{\text{success}}$) Formulation

A trial is classified as **Successful ($\mathbb{I} = 1$)** if and only if the portfolio sustains solvency through terminal life expectancy without depletion ($C_{\text{targetAge}}^{(m)} > 0$):

$$P_{\text{success}} = \text{round}\left( \left[ \frac{1}{N} \sum_{m=1}^{N} \mathbb{I}\left(C_{\text{targetAge}}^{(m)} > 0\right) \right] \times 100 \right)$$

#### Confidence Rating Stratification

```
┌───────────────────────────┬───────────────────────────────────────────────────────────────┐
│ Probability of Success    │ Platform Confidence Label & Risk Rating                       │
├───────────────────────────┼───────────────────────────────────────────────────────────────┤
│ P_success >= 85%          │ "Very High Confidence" (Plan is fully insulated)             │
│ 70% <= P_success < 85%    │ "High Confidence" (Minor vulnerability to severe shocks)      │
│ 40% <= P_success < 70%    │ "Moderate Confidence" (Requires SIP step-up or SWR review)    │
│ P_success < 40%           │ "High Sequence-of-Returns Vulnerability / Premature Depletion"│
└───────────────────────────┴───────────────────────────────────────────────────────────────┘
```

---

# Verification & Test Suite Matrix

The mathematical integrity of this engine is enforced by an automated test suite comprising 33 test suites and 275 unit tests.

| Benchmark Scenario | Core Mathematical Assertions | Test File Reference |
| :--- | :--- | :--- |
| **FIRE 20% SIP Benchmark** | Target Corpus: ₹2.03 Cr; Peak Corpus: ₹2.19 Cr; Coverage: 108% (Surplus); Health: 81/100; MC: $\geq 90\%$. | `retirementEngine.test.js:L518` |
| **Baseline Deficit Lump Sum** | Peak Corpus: ₹15.86 L; Coverage: 7.8%; Depletion at Age 53; SWR: ₹5,288/mo (₹976 real); MC: 0%. | `retirementEngine.test.js:L570` |
| **Debt Stress & Illiquidity** | Debt Pillar: 0/10; Emergency: $\leq 2/10$; Hard Score Cap $\leq 30/100$ asserted under credit overhang. | `retirementEngine.test.js:L620` |
| **Zero-State Guard** | Null target corpus (no `NaN`/`Infinity`); Score: 0/100; Status: `NEEDS_SETUP`. | `retirementEngine.test.js:L667` |
| **Sequence-of-Returns Risk** | Two $-10\%$ shocks at Ages 50-51; Corpus collapses to ₹20.21 L at 75; Depletes at 76; MC $< 40\%$. | `retirementEngine.test.js:L698` |
| **10% Step-Up SIP** | Monthly ₹10k SIP stepping up 10%/yr expands corpus from ₹2.19 Cr to $\geq ₹5.26\text{ Cr}$ (Coverage $\geq 259\%$). | `retirementEngine.test.js:L739` |
| **Age 95 Longevity Shock** | Horizon extension 80 $\to$ 95 recalculates target corpus from ₹2.03 Cr $\to$ ₹2.95 Cr (Coverage drops 109% $\to$ 71%). | `retirementEngine.test.js:L771` |
| **Student Baseline** | ₹5.0 L lump sum compounding at $10\%$ monthly reaches ₹89.79 L at Age 50; Status: `NEEDS_SETUP`. | `retirementEngine.test.js:L804` |
