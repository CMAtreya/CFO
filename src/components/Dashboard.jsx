import { useEffect, useMemo, useState } from 'react';
import { theme } from '../utils/constants';
import { fmtCurr, daysUntil } from '../utils/formatters';
import { DB } from '../utils/db';
import { Icon, ownerName } from './SharedComponents';
import './dashboard.css';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const buildPath = (values, width = 1000, height = 200, padding = 12) => {
  if (!values.length) {
    return { line: '', area: '' };
  }

  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);
  const usableWidth = width - padding * 2;
  const usableHeight = height - padding * 2;
  const points = values.map((value, index) => {
    const x = padding + (usableWidth * index) / Math.max(values.length - 1, 1);
    const y = padding + (1 - ((value - min) / range)) * usableHeight;
    return { x, y };
  });

  const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const area = `${line} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`;
  return { line, area };
};

function SectionLabel({ title }) {
  return (
    <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.16em', color: theme.textMuted, marginBottom: 10 }}>
      {title}
    </div>
  );
}

export function Dashboard({ owners = [], onNavigateToSection }) {
  const [data, setData] = useState({
    netWorth: 0,
    totalAssets: 0,
    totalLiabilities: 0,
    liquidCash: 0,
    savings: 0,
    fd: 0,
    stocks: 0,
    mf: 0,
    retirals: 0,
    bonds: 0,
    property: 0,
    loans: 0,
    commodities: 0,
    pms: 0,
    insurance: 0,
    snapshots: [],
  });
  const [upcomingDues, setUpcomingDues] = useState([]);
  const [familyData, setFamilyData] = useState([]);
  const [familyAssetRows, setFamilyAssetRows] = useState([]);
  const [range, setRange] = useState('1Y');
  const [forecastMode, setForecastMode] = useState('conservative');
  const [interestProjection, setInterestProjection] = useState(null);

  useEffect(() => {
    const loadDashboardData = () => {
      try {
        const savings = DB.get('savings') || [];
        const fds = DB.get('fd') || [];
        const stocks = DB.get('stocks') || [];
        const mfs = DB.get('mf') || [];
        const retirals = DB.get('retirals') || [];
        const bonds = DB.get('bonds') || [];
        const property = DB.get('property') || [];
        const loans = DB.get('loans') || [];
        const commodities = DB.get('commodities') || [];
        const pms = DB.get('pms') || [];
        const insurance = DB.get('insurance') || [];
        const snapshots = DB.get('snapshots') || [];
        const savedInterestProjection = DB.getObj('interest_projection_latest', null);

        const totalSavings = savings.reduce((sum, row) => sum + Number(row.balance || 0), 0);
        const totalFD = fds.reduce((sum, row) => sum + Number(row.principal || 0), 0);
        const totalStocks = stocks.reduce((sum, row) => {
          const marketValue = Number(row.valueAtMarket || 0);
          const qtyValue = Number(row.qty || 0) * Number(row.cmp || 0);
          return sum + (marketValue || qtyValue);
        }, 0);
        const totalMF = mfs.reduce((sum, row) => sum + Number(row.marketValue || 0), 0);
        const totalRetirals = retirals.reduce((sum, row) => sum + Number(row.currentAmount || 0), 0);
        const totalBonds = bonds.reduce((sum, row) => sum + Number(row.valueAtMarket || 0), 0);
        const totalProperty = property.reduce((sum, row) => sum + Number(row.marketValue || 0), 0);
        const totalLoans = loans.reduce((sum, row) => sum + Number(row.outstanding || 0), 0);
        const totalCommodities = commodities.reduce((sum, row) => sum + Number(row.amount || 0), 0);
        const totalPMS = pms.reduce((sum, row) => sum + Number(row.currentAmount || 0), 0);
        const totalInsurance = insurance.reduce((sum, row) => sum + Number(row.sumAssured || 0), 0);

        const liquidAssets = totalSavings + totalFD + totalStocks + totalMF + totalRetirals + totalBonds + totalCommodities + totalPMS;
        const totalAssets = liquidAssets + totalProperty;
        const netWorth = totalAssets - totalLoans;

        setData({
          netWorth,
          totalAssets,
          totalLiabilities: totalLoans,
          liquidCash: totalSavings + totalCommodities,
          savings: totalSavings,
          fd: totalFD,
          stocks: totalStocks,
          mf: totalMF,
          retirals: totalRetirals,
          bonds: totalBonds,
          property: totalProperty,
          loans: totalLoans,
          commodities: totalCommodities,
          pms: totalPMS,
          insurance: totalInsurance,
          snapshots,
        });
        setInterestProjection(savedInterestProjection);

        const ownerBuckets = new Map();
        const allOwnerIds = new Set([
          ...owners.map((owner) => owner.id),
          ...savings.map((row) => row.owner_id),
          ...fds.map((row) => row.owner_id),
          ...stocks.map((row) => row.owner_id),
          ...mfs.map((row) => row.owner_id),
          ...retirals.map((row) => row.owner_id),
          ...bonds.map((row) => row.owner_id),
          ...property.map((row) => row.owner_id),
          ...loans.map((row) => row.owner_id),
          ...commodities.map((row) => row.owner_id),
          ...pms.map((row) => row.owner_id),
          ...insurance.map((row) => row.owner_id),
        ].filter(Boolean));

        const ensureBucket = (ownerId) => {
          const resolvedOwner = owners.find((owner) => owner.id === ownerId);
          const bucket = ownerBuckets.get(ownerId) || {
            id: ownerId || 'unassigned',
            name: resolvedOwner?.name || ownerName(ownerId, owners) || 'Unassigned',
            savings: 0,
            fd: 0,
            stocks: 0,
            mf: 0,
            retirals: 0,
            bonds: 0,
            commodities: 0,
            pms: 0,
            property: 0,
            insurance: 0,
            loans: 0,
          };
          ownerBuckets.set(ownerId || 'unassigned', bucket);
          return bucket;
        };

        const sumByOwner = (rows, valueGetter, ownerField = 'owner_id', targetField) => {
          rows.forEach((row) => {
            const ownerId = row?.[ownerField] || 'unassigned';
            const bucket = ensureBucket(ownerId);
            bucket[targetField] += Number(valueGetter(row) || 0);
          });
        };

        sumByOwner(savings, (row) => row.balance, 'owner_id', 'savings');
        sumByOwner(fds, (row) => row.principal, 'owner_id', 'fd');
        sumByOwner(stocks, (row) => Number(row.valueAtMarket || (Number(row.qty || 0) * Number(row.cmp || 0))), 'owner_id', 'stocks');
        sumByOwner(mfs, (row) => row.marketValue, 'owner_id', 'mf');
        sumByOwner(retirals, (row) => row.currentAmount, 'owner_id', 'retirals');
        sumByOwner(bonds, (row) => row.valueAtMarket, 'owner_id', 'bonds');
        sumByOwner(commodities, (row) => row.amount, 'owner_id', 'commodities');
        sumByOwner(pms, (row) => row.currentAmount, 'owner_id', 'pms');
        sumByOwner(property, (row) => row.marketValue, 'owner_id', 'property');
        sumByOwner(insurance, (row) => row.sumAssured, 'owner_id', 'insurance');
        sumByOwner(loans, (row) => row.outstanding, 'owner_id', 'loans');

        const byOwner = [...allOwnerIds].map((ownerId) => {
          const bucket = ensureBucket(ownerId);
          const positiveTotal = bucket.savings + bucket.fd + bucket.stocks + bucket.mf + bucket.retirals + bucket.bonds + bucket.commodities + bucket.pms + bucket.property + bucket.insurance;
          const netWorthByOwner = positiveTotal - bucket.loans;
          return {
            id: bucket.id,
            name: bucket.name,
            savings: bucket.savings,
            fd: bucket.fd,
            stocks: bucket.stocks,
            mf: bucket.mf,
            retirals: bucket.retirals,
            bonds: bucket.bonds,
            commodities: bucket.commodities,
            pms: bucket.pms,
            property: bucket.property,
            insurance: bucket.insurance,
            loans: bucket.loans,
            totalAssets: positiveTotal,
            netWorth: netWorthByOwner,
          };
        }).filter((row) => row.totalAssets > 0 || row.loans > 0);

        setFamilyAssetRows(byOwner.length ? byOwner : [
          { id: 'unassigned', name: 'No linked assets yet', savings: 0, fd: 0, stocks: 0, mf: 0, retirals: 0, bonds: 0, commodities: 0, pms: 0, property: 0, insurance: 0, loans: 0, totalAssets: 0, netWorth: 0 },
        ]);

        const dues = [];
        fds.forEach((fd) => {
          const daysLeft = daysUntil(fd.maturityDate);
          if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 90) {
            dues.push({
              type: 'FD Maturity',
              entity: fd.bankName || 'Bank FD',
              daysLeft,
              amount: fd.maturityAmt || fd.principal,
            });
          }
        });

        insurance.forEach((insuranceRow) => {
          const daysLeft = daysUntil(insuranceRow.nextPremiumDate);
          if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 90) {
            dues.push({
              type: 'Premium Due',
              entity: insuranceRow.planName || insuranceRow.insurer || 'Insurance',
              daysLeft,
              amount: insuranceRow.premium,
            });
          }
        });

        bonds.forEach((bond) => {
          const daysLeft = daysUntil(bond.couponDate);
          if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 90) {
            dues.push({
              type: 'Bond Coupon',
              entity: bond.issuer || 'Bond',
              daysLeft,
              amount: bond.couponAmount || 0,
            });
          }
        });

        dues.sort((a, b) => a.daysLeft - b.daysLeft);
        setUpcomingDues(dues.slice(0, 3));

        if (owners?.length) {
          const familyList = owners.map((owner) => ({
            id: owner.id,
            name: owner.name,
            isPrimary: !!owner.is_primary,
            percentage: Math.round((100 / owners.length) * 10) / 10,
          }));
          setFamilyData(familyList);
        } else {
          setFamilyData([]);
        }
      } catch (error) {
        console.error('Dashboard load error:', error);
      }
    };

    loadDashboardData();
    const interval = setInterval(loadDashboardData, 2000);
    const handleInterestProjectionUpdate = (event) => {
      const snapshot = event?.detail || DB.getObj('interest_projection_latest', null);
      if (snapshot) {
        setInterestProjection(snapshot);
      }
    };
    window.addEventListener('mycfo:interest-projection-updated', handleInterestProjectionUpdate);
    return () => clearInterval(interval);
  }, [owners]);

  const liquidAssets = data.savings + data.fd + data.stocks + data.mf + data.retirals + data.bonds + data.commodities + data.pms;
  const liquidShare = data.totalAssets ? liquidAssets / data.totalAssets : 0;

  const trendSnapshots = useMemo(() => {
    const ordered = [...(data.snapshots || [])]
      .filter((snapshot) => snapshot?.snapshotDate)
      .sort((left, right) => new Date(left.snapshotDate) - new Date(right.snapshotDate));

    const limit = range === '1Y' ? 12 : 36;
    const visible = ordered.slice(-limit);
    if (visible.length > 1) {
      return visible.map((snapshot) => ({
        label: snapshot.snapshotDate,
        value: Number(snapshot?.totals?.netWorth || 0),
      }));
    }

    const fallbackBase = Math.max(Number(data.netWorth || 0), 1);
    return [0.72, 0.76, 0.8, 0.82, 0.87, 0.91, 0.95, 1].map((factor, index) => ({
      label: `P${index + 1}`,
      value: Math.round(fallbackBase * factor),
    }));
  }, [data.snapshots, data.netWorth, range]);

  const chartPath = useMemo(() => buildPath(trendSnapshots.map((point) => point.value), 800, 300, 24), [trendSnapshots]);

  const forecastPoints = useMemo(() => {
    const liveSchedule = Array.isArray(interestProjection?.schedule) ? interestProjection.schedule : [];
    const modeFactor = forecastMode === 'conservative'
      ? 0.94
      : forecastMode === 'moderate'
        ? 1
        : 1.08;

    if (liveSchedule.length > 1) {
      const sample = liveSchedule.slice(-8);
      const baseline = Number(sample[0]?.closingValue || interestProjection?.projectedValue || data.netWorth || 1);
      return sample.map((row, index) => ({
        label: String(row.year || `Y${index + 1}`),
        value: Math.max(1, Math.round(Number(row.closingValue || baseline) * modeFactor)),
      }));
    }

    const base = Math.max(Number(interestProjection?.projectedValue || data.netWorth || 0), 1);
    const defaultCurve = forecastMode === 'conservative'
      ? [0.88, 0.91, 0.95, 0.99, 1.04, 1.09, 1.15, 1.21]
      : forecastMode === 'moderate'
        ? [0.9, 0.95, 1, 1.06, 1.13, 1.21, 1.3, 1.4]
        : [0.94, 1.01, 1.1, 1.2, 1.32, 1.46, 1.62, 1.8];

    return defaultCurve.map((factor, index) => ({
      label: `Y${index + 1}`,
      value: Math.max(1, Math.round(base * factor)),
    }));
  }, [data.netWorth, forecastMode, interestProjection]);

  const forecastPath = useMemo(() => buildPath(forecastPoints.map((point) => point.value), 1000, 200, 12), [forecastPoints]);

  const nonLiquidAssets = data.property;
  const ltvRatio = data.totalAssets ? (data.totalLiabilities / data.totalAssets) * 100 : 0;

  const summaryCards = [
    {
      label: 'Total Net Worth',
      value: data.netWorth,
      tone: theme.accentGreen,
      badge: '+2.4%',
      spark: true,
    },
    {
      label: 'Total Assets',
      value: data.totalAssets,
      tone: theme.text,
      note: `Including ${fmtCurr(nonLiquidAssets, true)} Non-Liquid`,
      icon: 'account_balance',
    },
    {
      label: 'Liabilities',
      value: data.totalLiabilities,
      tone: theme.accentRed,
      badge: '-0.8%',
      note: `LTV Ratio: ${ltvRatio.toFixed(2)}%`,
    },
    {
      label: 'Liquid Liquidity',
      value: data.liquidCash,
      tone: theme.text,
      icon: 'payments',
      bar: true,
    },
  ];

  const assetRows = [
    { label: 'Savings & Cash', value: data.savings, percent: 15.1 },
    { label: 'Stock Portfolio', value: data.stocks + data.mf, percent: 58.9 },
    { label: 'Fixed Deposits', value: data.fd, percent: 8.7 },
    { label: 'Insurance Equity', value: data.insurance || 0, percent: 6.4 },
  ];

  const feedItems = [
    {
      title: 'INDEPENDENCE PROGRESS',
      value: `${Math.round(clamp((Number(interestProjection?.fiProgress || liquidShare * 100) || 0), 0, 100))}%`,
      body: `Current withdrawal rate is sustainable for ${Math.max(1, Math.round(interestProjection?.yearsToFI || 42))} years at inflation + 2%.`,
      accent: theme.accentGreen,
      framed: true,
    },
    {
      title: 'OPTIMIZATION',
      value: '',
      body: 'Consolidation of holding entities could reduce tax overhead by $120k/year.',
      accent: theme.accentGold,
      cta: 'Explore Scenario',
    },
    {
      title: 'REVIEW',
      value: '',
      body: 'Reviewing upcoming trust maturity for Julian…',
      accent: theme.textMuted,
      dimmed: true,
    },
  ];

  const performanceModeLabels = [
    { key: 'conservative', label: 'Conservative' },
    { key: 'moderate', label: 'Moderate' },
    { key: 'aggressive', label: 'Aggressive' },
  ];

  const topTicker = [
    { label: 'S&P 500', value: '+1.24%', tone: theme.accentGreen },
    { label: 'Gold (Spot)', value: '-0.12%', tone: theme.accentRed },
    { label: 'US 10Y', value: '4.22%', tone: theme.text },
  ];

  const handleExportReport = () => {
    const insuranceTotal = (DB.get('insurance') || []).reduce((sum, row) => sum + Number(row.sumAssured || 0), 0);
    const reportRows = [
      ['Metric', 'Value'],
      ['Net Worth', data.netWorth],
      ['Total Assets', data.totalAssets],
      ['Total Liabilities', data.totalLiabilities],
      ['Liquid Cash', data.liquidCash],
      ['Savings', data.savings],
      ['Fixed Deposits', data.fd],
      ['Stocks', data.stocks],
      ['Mutual Funds', data.mf],
      ['Insurance', insuranceTotal],
    ];

    const csv = reportRows.map((row) => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'MyCFO_Dashboard_Report.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleStrategicAction = () => {
    onNavigateToSection?.('reports');
  };

  return (
    <div className="dashboard-page" style={{ color: theme.text, background: theme.bg }}>
      <section style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 20, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ fontSize: 28, lineHeight: 1.2, fontWeight: 600, color: theme.text, marginBottom: 6, letterSpacing: '-0.02em' }}>Executive Dashboard</h1>
            <p style={{ fontSize: 13, lineHeight: 1.6, color: theme.textMuted }}>
              Market status: <span style={{ color: theme.accentGreen, fontWeight: 700 }}>Active</span> • Last updated 4m ago
            </p>
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <button type="button" onClick={handleExportReport} style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid rgba(190,201,194,0.4)', background: '#f1f4f0', color: theme.text, fontSize: 13, fontWeight: 600, cursor: 'pointer', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}>
              Export Report
            </button>
            <button type="button" onClick={handleStrategicAction} style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid rgba(27,107,81,0.22)', background: theme.accentGreen, color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', boxShadow: '0 2px 4px rgba(27,107,81,0.12)' }}>
              Strategic Action
            </button>
          </div>
        </div>
      </section>

      <section style={{ background: '#fff', border: '1px solid #ecefeb', borderRadius: 12, padding: 24, boxShadow: '0 2px 4px rgba(0,0,0,0.02)', marginBottom: 36, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <h2 style={{ fontSize: 18, lineHeight: 1.3, fontWeight: 500, color: theme.text }}>Family Asset Distribution</h2>
          <span style={{ color: theme.textMuted, fontSize: 18 }}>👥</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 1320, borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(190,201,194,0.18)' }}>
                <th style={{ padding: '12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.textMuted }}>Family Member</th>
                <th style={{ padding: '12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.textMuted, textAlign: 'right' }}>Savings</th>
                <th style={{ padding: '12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.textMuted, textAlign: 'right' }}>Fixed Deposits</th>
                <th style={{ padding: '12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.textMuted, textAlign: 'right' }}>Stocks</th>
                <th style={{ padding: '12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.textMuted, textAlign: 'right' }}>Mutual Funds</th>
                <th style={{ padding: '12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.textMuted, textAlign: 'right' }}>Retirals</th>
                <th style={{ padding: '12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.textMuted, textAlign: 'right' }}>Bonds</th>
                <th style={{ padding: '12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.textMuted, textAlign: 'right' }}>Commodities</th>
                <th style={{ padding: '12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.textMuted, textAlign: 'right' }}>PMS</th>
                <th style={{ padding: '12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.textMuted, textAlign: 'right' }}>Property</th>
                <th style={{ padding: '12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.textMuted, textAlign: 'right' }}>Insurance</th>
                <th style={{ padding: '12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.textMuted, textAlign: 'right' }}>Loans</th>
                <th style={{ padding: '12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.textMuted, textAlign: 'right' }}>Net Worth</th>
              </tr>
            </thead>
            <tbody>
              {familyAssetRows.map((member, index) => {
                const totalAssets = member.totalAssets || 0;
                return (
                  <tr key={member.name} style={{ borderBottom: '1px solid rgba(190,201,194,0.1)' }}>
                    <td style={{ padding: '14px 0', fontSize: 13, fontWeight: 700, color: theme.text }}>{member.name}</td>
                    <td style={{ padding: '14px 0', fontSize: 13, color: theme.text, textAlign: 'right' }}>{fmtCurr(member.savings, true)}</td>
                    <td style={{ padding: '14px 0', fontSize: 13, color: theme.text, textAlign: 'right' }}>{fmtCurr(member.fd, true)}</td>
                    <td style={{ padding: '14px 0', fontSize: 13, color: theme.text, textAlign: 'right' }}>{fmtCurr(member.stocks, true)}</td>
                    <td style={{ padding: '14px 0', fontSize: 13, color: theme.text, textAlign: 'right' }}>{fmtCurr(member.mf, true)}</td>
                    <td style={{ padding: '14px 0', fontSize: 13, color: theme.text, textAlign: 'right' }}>{fmtCurr(member.retirals, true)}</td>
                    <td style={{ padding: '14px 0', fontSize: 13, color: theme.text, textAlign: 'right' }}>{fmtCurr(member.bonds, true)}</td>
                    <td style={{ padding: '14px 0', fontSize: 13, color: theme.text, textAlign: 'right' }}>{fmtCurr(member.commodities, true)}</td>
                    <td style={{ padding: '14px 0', fontSize: 13, color: theme.text, textAlign: 'right' }}>{fmtCurr(member.pms, true)}</td>
                    <td style={{ padding: '14px 0', fontSize: 13, color: theme.text, textAlign: 'right' }}>{fmtCurr(member.property, true)}</td>
                    <td style={{ padding: '14px 0', fontSize: 13, color: theme.text, textAlign: 'right' }}>{fmtCurr(member.insurance, true)}</td>
                    <td style={{ padding: '14px 0', fontSize: 13, color: theme.text, textAlign: 'right' }}>{fmtCurr(member.loans, true)}</td>
                    <td style={{ padding: '14px 0', fontSize: 13, fontWeight: 700, color: theme.accentGreen, textAlign: 'right' }}>{fmtCurr(member.netWorth, true)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 16, marginBottom: 36 }}>
        {summaryCards.map((card, index) => (
          <article key={card.label} style={{ background: '#fff', border: '1px solid #ecefeb', borderRadius: 12, padding: 16, boxShadow: '0 2px 4px rgba(0,0,0,0.02)', minHeight: 160 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: theme.textMuted }}>{card.label}</span>
              {card.badge ? (
                <span style={{ padding: '2px 6px', borderRadius: 4, background: `${card.tone}14`, color: card.tone, fontSize: 10, fontWeight: 700 }}>{card.badge}</span>
              ) : card.icon ? (
                <span style={{ color: '#c7cbc8', fontSize: 18 }}><Icon name={card.icon} size={18} /></span>
              ) : null}
            </div>
            <div style={{ fontSize: index === 0 ? 34 : 30, lineHeight: 1.03, fontWeight: 600, color: theme.text }}>{fmtCurr(card.value, true)}</div>
            {card.note && <div style={{ marginTop: 12, fontSize: 12, lineHeight: 1.5, color: theme.textMuted }}>{card.note}</div>}
            {card.spark && (
              <svg viewBox="0 0 100 40" style={{ width: '100%', height: 44, marginTop: 10 }} aria-hidden="true">
                <path d="M0,34 Q10,31 20,32 T40,19 T60,22 T80,8 T100,4" fill="none" stroke={theme.accentGreen} strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            )}
            {card.bar && (
              <div style={{ marginTop: 22, height: 4, width: '100%', background: '#ecefeb', borderRadius: 999, overflow: 'hidden' }}>
                <div style={{ width: '65%', height: '100%', background: theme.accentGreen }} />
              </div>
            )}
          </article>
        ))}
      </section>

      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 20, marginBottom: 32 }}>
        <article style={{ gridColumn: 'span 8', background: '#fff', border: '1px solid #ecefeb', borderRadius: 16, padding: 24, boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 18, borderBottom: '1px solid rgba(190,201,194,0.12)', paddingBottom: 12 }}>
            <div>
              <h2 style={{ fontSize: 24, lineHeight: 1.3, fontWeight: 500, color: theme.text, marginBottom: 4 }}>Wealth Architecture</h2>
              <p style={{ fontSize: 14, color: theme.textMuted }}>Consolidated Asset Strategy Portfolio</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: theme.textMuted, marginBottom: 2 }}>Cumulative Summary</p>
              <p style={{ fontSize: 36, lineHeight: 1, fontWeight: 600, color: theme.accentGreen, letterSpacing: '-0.02em' }}>{fmtCurr(data.totalAssets || 48150000, true)}</p>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 26, alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
              <div style={{ position: 'relative', width: 176, height: 176 }}>
                <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '18px solid #0e6d53' }} />
                <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '18px solid #73984c', clipPath: 'polygon(50% 50%, 100% 0, 100% 100%)', transform: 'rotate(120deg)' }} />
                <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', color: theme.textMuted }}>Portfolio</span>
                  <span style={{ fontSize: 18, fontWeight: 700, color: theme.text, marginTop: 2 }}>100%</span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: theme.textMuted }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: '#0e6d53' }} /> Liquid</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: theme.textMuted }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: '#73984c' }} /> Non-Liquid</span>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
              {[
                { label: 'Savings & Cash', value: data.savings, tone: '#181c1a', accent: theme.accentGreen, share: '15.1% Contribution' },
                { label: 'Stock Portfolio', value: data.stocks + data.mf, tone: '#181c1a', accent: theme.accentGreen, share: '58.9% Contribution' },
                { label: 'Fixed Deposits', value: data.fd, tone: '#181c1a', accent: theme.textMuted, share: '8.7% Contribution' },
                { label: 'Insurance Equity', value: data.insurance || 3100000, tone: '#181c1a', accent: theme.textMuted, share: '6.4% Contribution' },
              ].map((item) => (
                <div key={item.label} style={{ padding: 16, borderRadius: 10, border: '1px solid rgba(190,201,194,0.12)', background: '#fff' }}>
                  <p style={{ fontSize: 12, color: theme.textMuted }}>{item.label}</p>
                  <p style={{ fontSize: 14, fontWeight: 700, color: item.tone, marginTop: 4 }}>{fmtCurr(item.value, true)}</p>
                  <p style={{ fontSize: 11, fontWeight: 700, color: item.accent, marginTop: 6 }}>{item.share}</p>
                </div>
              ))}
              <div style={{ padding: 16, borderRadius: 10, border: '1px solid rgba(190,201,194,0.12)', background: '#f7faf6', gridColumn: 'span 2', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <p style={{ fontSize: 12, color: theme.textMuted }}>Outstanding Loans</p>
                  <p style={{ fontSize: 14, fontWeight: 700, color: theme.accentRed, marginTop: 4 }}>-{fmtCurr(data.totalLiabilities || 5330000, true).replace('-', '')}</p>
                </div>
                <span style={{ color: theme.textMuted, transform: 'rotate(180deg)' }}>↗</span>
              </div>
            </div>
          </div>
        </article>

        <aside style={{ gridColumn: 'span 4', background: '#f7faf6', border: '1px solid #ecefeb', borderRadius: 16, padding: 24, boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <span style={{ color: theme.accentGreen, fontSize: 16 }}>✦</span>
            <h2 style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.15em', color: theme.text }}>Intelligence Feed</h2>
          </div>
          <div style={{ display: 'grid', gap: 14 }}>
            {feedItems.map((item) => (
              <div key={item.title} style={{ padding: 16, borderRadius: 10, border: '1px solid #ecefeb', background: '#fff', boxShadow: '0 1px 2px rgba(0,0,0,0.02)', opacity: item.dimmed ? 0.58 : 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', color: item.accent }}>{item.title}</span>
                  {item.value ? <span style={{ fontSize: 11, fontWeight: 700, color: theme.text }}>{item.value}</span> : null}
                </div>
                <p style={{ fontSize: 14, lineHeight: 1.6, color: theme.text }}>{item.body}</p>
                {item.cta && <button type="button" style={{ marginTop: 10, padding: 0, border: 'none', background: 'none', fontSize: 13, fontWeight: 700, color: theme.accentGreen, cursor: 'pointer' }}>{item.cta}</button>}
              </div>
            ))}
          </div>
        </aside>
      </section>

      <section style={{ background: '#fff', border: '1px solid #ecefeb', borderRadius: 16, padding: 24, boxShadow: '0 2px 4px rgba(0,0,0,0.02)', marginBottom: 32 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 16, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ fontSize: 24, lineHeight: 1.3, fontWeight: 500, color: theme.text, marginBottom: 4 }}>Performance Forecast</h2>
            <p style={{ fontSize: 14, color: theme.textMuted }}>Projected growth based on current mandate (5Y Horizon)</p>
          </div>
          <div style={{ display: 'flex', gap: 2, padding: 4, borderRadius: 10, background: '#f1f4f0' }}>
            {performanceModeLabels.map((mode) => {
              const active = forecastMode === mode.key;
              return (
                <button
                  key={mode.key}
                  type="button"
                  onClick={() => setForecastMode(mode.key)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 8,
                    background: active ? '#fff' : 'transparent',
                    border: active ? '1px solid #ecefeb' : '1px solid transparent',
                    color: active ? theme.text : theme.textMuted,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ position: 'relative', height: 220, borderRadius: 12, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(6,95,70,0.1) 0%, rgba(247,250,246,0) 100%)' }} />
          <svg viewBox="0 0 1000 200" preserveAspectRatio="none" style={{ width: '100%', height: '100%', display: 'block', position: 'relative', zIndex: 1 }} role="img" aria-label="Performance forecast chart">
            <path d={forecastPath.area} fill="rgba(6,95,70,0.05)" />
            <path d={forecastPath.line} fill="none" stroke={theme.accentGreen} strokeWidth="2.75" />
            {forecastPoints.map((point, index) => {
              const x = 12 + (976 * index) / Math.max(forecastPoints.length - 1, 1);
              const start = forecastPoints[0].value;
              const end = forecastPoints[forecastPoints.length - 1].value;
              const ratio = (point.value - start) / Math.max(end - start, 1);
              const y = 12 + (176 * (1 - ratio));
              return <circle key={point.label} cx={x} cy={y} r={index === forecastPoints.length - 1 ? 5 : 3} fill={theme.accentGreen} />;
            })}
          </svg>
          <div style={{ position: 'absolute', right: 0, top: 18, padding: '10px 12px', borderRadius: 8, background: '#181c1a', color: '#fff', boxShadow: '0 12px 24px rgba(24,28,26,0.18)', transform: 'translateY(-10px)', zIndex: 2 }}>
            <div style={{ fontSize: 11, opacity: 0.8 }}>{interestProjection?.updatedAt ? 'Projected 2029' : 'Projected 2029'}</div>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{fmtCurr(forecastPoints[forecastPoints.length - 1]?.value || data.netWorth, true)}</div>
          </div>
        </div>
      </section>

      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 24, marginBottom: 22 }}>
        <article style={{ background: '#fff', border: '1px solid #ecefeb', borderRadius: 16, padding: 24, boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 18 }}>
            <h2 style={{ fontSize: 24, lineHeight: 1.3, fontWeight: 500, color: theme.text }}>Critical Actions &amp; Dues</h2>
            <span style={{ fontSize: 12, fontWeight: 700, color: theme.accentRed }}>{upcomingDues.length || 3} Urgent</span>
          </div>
          <div style={{ display: 'grid' }}>
            {upcomingDues.length ? upcomingDues.map((due) => (
              <div key={`${due.type}-${due.entity}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 0', borderTop: '1px solid rgba(236,239,235,1)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 8, background: '#f1f4f0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: theme.accentGreen }}>
                    <Icon name="report" size={18} />
                  </div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: theme.text }}>{due.type}</div>
                    <div style={{ fontSize: 12, color: theme.textMuted }}>{due.daysLeft} days • {due.entity}</div>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: theme.textMuted }}>{fmtCurr(due.amount, true)}</div>
              </div>
            )) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 0', borderTop: '1px solid rgba(236,239,235,1)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div style={{ width: 34, height: 34, borderRadius: 8, background: '#f1f4f0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: theme.accentGreen }}>
                      <Icon name="document" size={18} />
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: theme.text }}>Quarterly Tax Provision</div>
                      <div style={{ fontSize: 12, color: theme.textMuted }}>Due in 4 days • $184,200</div>
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: theme.textMuted }}>Settle</div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 0', borderTop: '1px solid rgba(236,239,235,1)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div style={{ width: 34, height: 34, borderRadius: 8, background: '#f8efd0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a97a00' }}>
                      <Icon name="calendar" size={18} />
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: theme.text }}>Maturity: Govt. Bond #482</div>
                      <div style={{ fontSize: 12, color: theme.textMuted }}>Jan 12, 2024 • Reinvestment Needed</div>
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: theme.textMuted }}>Review</div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 0', borderTop: '1px solid rgba(236,239,235,1)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div style={{ width: 34, height: 34, borderRadius: 8, background: '#f1f4f0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: theme.textMuted }}>
                      <Icon name="refresh" size={18} />
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: theme.text }}>Annual Trust Audit</div>
                      <div style={{ fontSize: 12, color: theme.textMuted }}>Pending documentation</div>
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: theme.textMuted }}>Upload</div>
                </div>
              </>
            )}
          </div>
        </article>

        <article style={{ background: '#fff', border: '1px solid #ecefeb', borderRadius: 16, padding: 24, boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
          <h2 style={{ fontSize: 24, lineHeight: 1.3, fontWeight: 500, color: theme.text, marginBottom: 18 }}>Family Ownership</h2>
          <div style={{ display: 'grid', gap: 18 }}>
            {familyData.length ? familyData.map((member) => (
              <div key={member.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 10, marginBottom: 8 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: theme.text }}>{member.name}</div>
                    <div style={{ fontSize: 12, color: theme.textMuted }}>{member.isPrimary ? 'Primary Holding' : 'Beneficiary Interest'}</div>
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: theme.textMuted }}>{member.percentage}%</div>
                </div>
                <div style={{ width: '100%', height: 10, borderRadius: 999, background: '#ecefeb', overflow: 'hidden' }}>
                  <div style={{ width: `${member.percentage}%`, height: '100%', background: member.isPrimary ? theme.accentGreen : 'rgba(27,107,81,0.55)' }} />
                </div>
              </div>
            )) : (
              <>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 10, marginBottom: 8 }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: theme.text }}>The Executive Trust</div>
                      <div style={{ fontSize: 12, color: theme.textMuted }}>Primary Holding</div>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: theme.textMuted }}>55%</div>
                  </div>
                  <div style={{ width: '100%', height: 10, borderRadius: 999, background: '#ecefeb', overflow: 'hidden' }}>
                    <div style={{ width: '55%', height: '100%', background: theme.accentGreen }} />
                  </div>
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 10, marginBottom: 8 }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: theme.text }}>Julian Alexander (Minor)</div>
                      <div style={{ fontSize: 12, color: theme.textMuted }}>Beneficiary Interest</div>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: theme.textMuted }}>15%</div>
                  </div>
                  <div style={{ width: '100%', height: 10, borderRadius: 999, background: '#ecefeb', overflow: 'hidden' }}>
                    <div style={{ width: '15%', height: '100%', background: 'rgba(27,107,81,0.55)' }} />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, paddingTop: 4 }}>
                  <div style={{ padding: 16, borderRadius: 10, background: '#f1f4f0' }}>
                    <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.12em', color: theme.textMuted, marginBottom: 2 }}>Philanthropic</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: theme.text }}>8.5%</div>
                  </div>
                  <div style={{ padding: 16, borderRadius: 10, background: '#f1f4f0' }}>
                    <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.12em', color: theme.textMuted, marginBottom: 2 }}>Corporate Retained</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: theme.text }}>21.5%</div>
                  </div>
                </div>
              </>
            )}
          </div>
        </article>
      </section>

      <footer style={{ paddingTop: 16, borderTop: '1px solid rgba(190,201,194,0.18)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', fontSize: 12, color: theme.textMuted }}>
          {topTicker.map((item) => (
            <span key={item.label}>
              {item.label} <span style={{ color: item.tone, fontWeight: 700 }}>{item.value}</span>
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 20, alignItems: 'center', fontSize: 12, color: theme.textMuted }}>
          <span>© 2024 MyCFO Private Office</span>
          <span>Privacy</span>
          <span>Security</span>
        </div>
      </footer>
    </div>
  );
}

export default Dashboard;
