import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';

export function buildPortfolioTimeline(holdings) {
  const sorted = [...holdings].sort((a, b) =>
    new Date(a.purchaseDate) - new Date(b.purchaseDate)
  );

  let cumInvested = 0;
  let cumCurrent = 0;

  return sorted.map(stock => {
    const invested = (Number(stock.qty) || 0) * (Number(stock.avgCost) || 0);
    const current = (Number(stock.qty) || 0) * (Number(stock.cmp || stock.avgCost) || 0);
    cumInvested += invested;
    cumCurrent += current;

    return {
      label: stock.companyName || stock.symbol,
      ticker: stock.symbol,
      cumulativeInvested: Math.round(cumInvested * 100) / 100,
      cumulativeCurrent: Math.round(cumCurrent * 100) / 100,
      gain: Math.round((cumCurrent - cumInvested) * 100) / 100
    };
  });
}

export default function PortfolioValueChart({ holdings }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const timeline = buildPortfolioTimeline(holdings);
    const labels = timeline.map(t => t.label);
    const investedLine = timeline.map(t => t.cumulativeInvested);
    const currentLine = timeline.map(t => t.cumulativeCurrent);

    const isDark = document.documentElement.classList.contains('dark');
    const muted = '#898781';
    const grid = isDark ? '#2c2c2a' : '#e1e0d9';

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    chartRef.current = new Chart(canvasRef.current, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Invested',
            data: investedLine,
            borderColor: '#898781',
            borderWidth: 2,
            pointRadius: 3,
            pointBackgroundColor: '#898781',
            fill: false,
            tension: 0.3
          },
          {
            label: 'Current value',
            data: currentLine,
            borderColor: '#1baf7a',
            borderWidth: 2,
            pointRadius: 4,
            pointBackgroundColor: '#1baf7a',
            pointBorderColor: isDark ? '#1a1a19' : '#fcfcfb',
            pointBorderWidth: 2,
            fill: '-1',
            backgroundColor: 'rgba(27,175,122,0.10)',
            tension: 0.3
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const idx = ctx.dataIndex;
                const point = timeline[idx];
                if (ctx.datasetIndex === 0) {
                  return 'Invested: ₹' + point.cumulativeInvested.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                }
                const gainSign = point.gain >= 0 ? '+' : '−';
                return [
                  'Current: ₹' + point.cumulativeCurrent.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                  'Gain: ' + gainSign + '₹' + Math.abs(point.gain).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                ];
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: muted, font: { size: 11 } }
          },
          y: {
            grid: { color: grid },
            border: { display: false },
            ticks: {
              color: muted,
              font: { size: 11 },
              callback: (v) => {
                const absV = Math.abs(v);
                if (absV >= 1e7) return '₹' + (v / 1e7).toFixed(2) + ' Cr';
                if (absV >= 1e5) return '₹' + (v / 1e5).toFixed(2) + ' L';
                return '₹' + Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
              }
            }
          }
        }
      }
    });

    return () => {
      if (chartRef.current) chartRef.current.destroy();
    };
  }, [holdings]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '280px' }}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Line chart comparing cumulative invested amount versus current portfolio value across stock holdings, ordered by purchase date"
      />
    </div>
  );
}
