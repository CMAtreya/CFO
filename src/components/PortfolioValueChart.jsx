import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import { formatCurrencyLocalized } from '../utils/localeConfig';

export function buildPortfolioTimeline(holdings) {
  if (!Array.isArray(holdings) || holdings.length === 0) return [];

  const validHoldings = holdings.filter(h => h && (h.symbol || h.companyName));
  const sorted = [...validHoldings].sort((a, b) => {
    const dateA = a.purchaseDate ? new Date(a.purchaseDate).getTime() : 0;
    const dateB = b.purchaseDate ? new Date(b.purchaseDate).getTime() : 0;
    return (isNaN(dateA) ? 0 : dateA) - (isNaN(dateB) ? 0 : dateB);
  });

  let cumInvested = 0;
  let cumCurrent = 0;

  return sorted.map((stock, idx) => {
    const qty = Number(stock.qty) || 0;
    const avgCost = Number(stock.avgCost) || 0;
    const cmp = Number(stock.cmp ?? stock.avgCost) || avgCost;
    const invested = qty * avgCost;
    const current = qty * cmp;
    cumInvested += invested;
    cumCurrent += current;

    return {
      label: stock.companyName || stock.symbol || `Stock #${idx + 1}`,
      ticker: stock.symbol || '',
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
    const canvas = canvasRef.current;
    if (!canvas) return;

    // 1. Destroy any existing Chart.js instance registered on this canvas DOM node
    try {
      const registeredChart = Chart.getChart(canvas);
      if (registeredChart) {
        registeredChart.destroy();
      }
    } catch {}

    // 2. Destroy the ref instance if present
    if (chartRef.current) {
      try {
        chartRef.current.destroy();
      } catch {}
      chartRef.current = null;
    }

    if (!Array.isArray(holdings) || holdings.length === 0) {
      return;
    }

    const timeline = buildPortfolioTimeline(holdings);
    if (!timeline || timeline.length === 0) {
      return;
    }

    const labels = timeline.map(t => t.label);
    const investedLine = timeline.map(t => t.cumulativeInvested);
    const currentLine = timeline.map(t => t.cumulativeCurrent);

    const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
    const muted = '#898781';
    const grid = isDark ? '#2c2c2a' : '#e1e0d9';

    try {
      chartRef.current = new Chart(canvas, {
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
                  if (!point) return '';
                  if (ctx.datasetIndex === 0) {
                    return 'Invested: ' + formatCurrencyLocalized(point.cumulativeInvested, false, true);
                  }
                  const gainSign = point.gain >= 0 ? '+' : '−';
                  return [
                    'Current: ' + formatCurrencyLocalized(point.cumulativeCurrent, false, true),
                    'Gain: ' + gainSign + formatCurrencyLocalized(Math.abs(point.gain), false, true)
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
                callback: (v) => formatCurrencyLocalized(v, true)
              }
            }
          }
        }
      });
    } catch (err) {
      console.warn('PortfolioValueChart initialization skipped:', err);
    }

    return () => {
      if (canvas) {
        try {
          const registered = Chart.getChart(canvas);
          if (registered) registered.destroy();
        } catch {}
      }
      if (chartRef.current) {
        try {
          chartRef.current.destroy();
        } catch {}
        chartRef.current = null;
      }
    };
  }, [holdings]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '280px' }}>
      <canvas
        id="portfolio-value-timeline-canvas"
        ref={canvasRef}
        role="img"
        aria-label="Line chart comparing cumulative invested amount versus current portfolio value across stock holdings, ordered by purchase date"
      />
    </div>
  );
}
