import sqlite3
import os
import json
import math

app_data = os.environ.get('APPDATA', '')
users_dir = os.path.join(app_data, 'MyCFO', 'users')
reg_path = os.path.join(app_data, 'MyCFO', 'registry.db')

reg_conn = sqlite3.connect(reg_path)
reg_cur = reg_conn.cursor()
reg_cur.execute("SELECT id, username FROM users")
user_map = dict(reg_cur.fetchall())

def format_inr(val, compact=False):
    if val is None or math.isnan(val): return 'N/A'
    v = abs(val)
    if compact:
        if v >= 10000000:
            cr = val / 10000000.0
            return f"₹{cr:.2f} Cr".replace('.00', '')
        elif v >= 100000:
            lakh = val / 100000.0
            return f"₹{lakh:.2f} L".replace('.00', '')
    return f"₹{val:,.0f}"

for u_id in os.listdir(users_dir):
    uname = user_map.get(u_id, u_id)
    db_file = os.path.join(users_dir, u_id, 'mycfo.db')
    if os.path.exists(db_file):
        conn = sqlite3.connect(db_file)
        c = conn.cursor()
        c.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables = [t[0] for t in c.fetchall()]
        
        # Check if John is owner or user is Chinmaya/CM123
        owners = []
        if 'owners' in tables:
            c.execute("SELECT * FROM owners")
            owners = c.fetchall()
        
        is_john = any('john' in str(o).lower() for o in owners) or uname.lower() in ['john', 'chinmaya', 'cm123']
        if is_john:
            print(f"\n==========================================")
            print(f"USER: {uname} (ID: {u_id}) | Owners: {owners}")
            print(f"==========================================")
            
            # Load app_settings
            settings = {}
            if 'app_settings' in tables:
                c.execute("SELECT key, value FROM app_settings")
                for k, v in c.fetchall():
                    try:
                        settings[k] = json.loads(v)
                    except:
                        settings[k] = v
            
            assumptions = settings.get('retirement_assumptions', {
                'currentAge': 35,
                'retirementAge': 45,
                'targetAge': 55,
                'preRetirementRate': 0.11,
                'postRetirementRate': 0.09,
                'inflationRate': 0.06,
                'healthcareInflationRate': 0.08,
                'safeWithdrawalRate': 0.04,
                'recommendedSavingsRate': 0.20
            })
            
            print("Assumptions:", assumptions)
            
            # Calculate financial assets & real estate
            fin_assets = 0
            # stocks
            if 'stocks' in tables:
                c.execute("SELECT SUM(qty * cmp) FROM stocks")
                st_val = c.fetchone()[0] or 0
                fin_assets += st_val
                print(f"  Stocks: {st_val}")
            # mf
            if 'mf' in tables:
                c.execute("SELECT SUM(marketValue) FROM mf")
                mf_val = c.fetchone()[0] or 0
                fin_assets += mf_val
                print(f"  MF: {mf_val}")
            # fd
            if 'fd' in tables:
                c.execute("SELECT SUM(maturityAmount) FROM fd")
                fd_val = c.fetchone()[0] or 0
                fin_assets += fd_val
                print(f"  FD: {fd_val}")
            # bonds
            if 'bonds' in tables:
                c.execute("SELECT SUM(valueAtMarket) FROM bonds")
                bd_val = c.fetchone()[0] or 0
                fin_assets += bd_val
                print(f"  Bonds: {bd_val}")
            # commodities
            if 'commodities' in tables:
                c.execute("SELECT SUM(amount) FROM commodities")
                cm_val = c.fetchone()[0] or 0
                fin_assets += cm_val
                print(f"  Commodities: {cm_val}")
            # retirals
            if 'retirals' in tables:
                c.execute("SELECT SUM(currentAmount) FROM retirals")
                rt_val = c.fetchone()[0] or 0
                fin_assets += rt_val
                print(f"  Retirals: {rt_val}")
            # pms
            if 'pms' in tables:
                c.execute("SELECT SUM(currentAmount) FROM pms")
                pm_val = c.fetchone()[0] or 0
                fin_assets += pm_val
                print(f"  PMS: {pm_val}")
            # savings
            if 'savings' in tables:
                c.execute("SELECT SUM(balance) FROM savings")
                sv_val = c.fetchone()[0] or 0
                fin_assets += sv_val
                print(f"  Savings: {sv_val}")
            
            # real estate
            re_assets = 0
            if 'property' in tables:
                c.execute("SELECT SUM(marketValue) FROM property")
                re_assets = c.fetchone()[0] or 0
                print(f"  Property: {re_assets}")
                
            total_corpus = fin_assets + re_assets
            print(f"  Total Current Corpus: {total_corpus} ({format_inr(total_corpus, True)})")
            
            # Expenses
            # insurance
            ins_annual = 0
            if 'insurance' in tables:
                c.execute("SELECT SUM(annualPremium) FROM insurance WHERE status != 'Inactive' AND status != 'Lapsed'")
                ins_annual = c.fetchone()[0] or 0
                print(f"  Insurance Annual: {ins_annual}")
            
            exp_cats = settings.get('expense_categories', [])
            manual_exp = sum((float(e.get('monthlyAmount', 0)) * 12) for e in exp_cats)
            total_annual_expenses = manual_exp + ins_annual
            if total_annual_expenses == 0:
                total_annual_expenses = 3330000 # default
            print(f"  Total Annual Expenses: {total_annual_expenses} ({format_inr(total_annual_expenses, True)})")
            
            # Income
            inc_sources = settings.get('income_sources', [])
            total_income = sum(float(i.get('amount', 0)) for i in inc_sources)
            if total_income == 0:
                total_income = 6600000
            print(f"  Total Annual Income: {total_income} ({format_inr(total_income, True)})")
            
            # Life events
            life_events = settings.get('life_events', [])
            print(f"  Life Events: {life_events}")
            
            # Check simulation results if saved
            sim_res = settings.get('retirement_simulation_results', None)
            if sim_res:
                print("\n  [Saved Deterministic Engine Simulation Results]")
                print("  liveCorpus:", sim_res.get('liveCorpus'))
                print("  peakCorpusAge45 (rawRetirementCorpus):", sim_res.get('peakCorpusAge45'))
                print("  targetRequiredCorpus (rawTargetCorpus):", sim_res.get('targetRequiredCorpus'))
                print("  coverageRatioPct (rawCoverageRatio):", sim_res.get('coverageRatioPct'))
                print("  residualCorpusAge75 (Corpus at Life Exp):", sim_res.get('residualCorpusAge75'))
                print("  monthlySafeDrawdownNominal:", sim_res.get('monthlySafeDrawdownNominal'))
                print("  monthlySafeDrawdownReal:", sim_res.get('monthlySafeDrawdownReal'))
                print("  healthScore:", sim_res.get('healthScore'))
                print("  monteCarloProbabilityPct:", sim_res.get('monteCarloProbabilityPct'))
