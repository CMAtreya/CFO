function xirr(cashflows) {
  if (cashflows.length < 2) return 0;
  const sorted = [...cashflows].sort((a, b) => a.date - b.date);
  const t0 = sorted[0].date.getTime();
  
  const getF = (r) => {
    let f_val = 0;
    let f_prime = 0;
    for (let i = 0; i < sorted.length; i++) {
      const { amount, date } = sorted[i];
      const t = (date.getTime() - t0) / (1000 * 60 * 60 * 24 * 365.25);
      const discount = Math.pow(Math.max(1 + r, 0.0001), t);
      f_val += amount / discount;
      f_prime -= (t * amount) / (discount * Math.max(1 + r, 0.0001));
    }
    return { f_val, f_prime };
  };

  let r = 0.1;
  const maxIterations = 100;
  const epsilon = 1e-6;

  for (let iter = 0; iter < maxIterations; iter++) {
    const { f_val, f_prime } = getF(r);
    if (Math.abs(f_prime) < 1e-12) break;
    const next_r = r - f_val / f_prime;
    if (Math.abs(next_r - r) < epsilon) {
      return next_r;
    }
    r = next_r;
  }
  return r;
}

// 8 stocks with Excel dates:
const holdings = [
  {"symbol": "RELIANCE", "qty": 333, "avgCost": 2200, "cmp": 2850, "purchaseDate": "2021-01-15"},
  {"symbol": "HDFCBANK", "qty": 102, "avgCost": 1400, "cmp": 1720, "purchaseDate": "2021-03-20"},
  {"symbol": "INFY", "qty": 84, "avgCost": 1350, "cmp": 1890, "purchaseDate": "2020-06-10"},
  {"symbol": "TCS", "qty": 31, "avgCost": 3100, "cmp": 4050, "purchaseDate": "2021-02-05"},
  {"symbol": "WIPRO", "qty": 205, "avgCost": 420, "cmp": 540, "purchaseDate": "2022-08-01"},
  {"symbol": "ASIANPAINT", "qty": 40, "avgCost": 2800, "cmp": 2950, "purchaseDate": "2021-09-12"},
  {"symbol": "BAJFINANCE", "qty": 20, "avgCost": 5500, "cmp": 7200, "purchaseDate": "2020-10-18"},
  {"symbol": "ITC", "qty": 700, "avgCost": 220, "cmp": 440, "purchaseDate": "2020-08-14"} // or 2021-01-01
];

function calculateXIRR(holdings) {
  const cashflows = [];
  holdings.forEach(stock => {
    cashflows.push({
      amount: -(stock.qty * stock.avgCost),
      date: new Date(stock.purchaseDate)
    });
  });
  const totalCurrentValue = holdings.reduce((sum, s) => sum + (s.qty * s.cmp), 0);
  cashflows.push({
    amount: totalCurrentValue,
    date: new Date()
  });
  return xirr(cashflows) * 100;
}

function calculatePortfolioCAGR(holdings) {
  const today = new Date();
  let weightedCAGR = 0;
  let totalInvested = 0;

  holdings.forEach(stock => {
    const invested = stock.qty * stock.avgCost;
    const currentValue = stock.qty * stock.cmp;
    const purchaseDate = new Date(stock.purchaseDate);
    const yearsHeld = (today - purchaseDate) / (1000 * 60 * 60 * 24 * 365.25);
    
    if (yearsHeld > 0) {
      const cagr = Math.pow(currentValue / invested, 1 / yearsHeld) - 1;
      weightedCAGR += cagr * invested;
      totalInvested += invested;
    }
  });

  return (weightedCAGR / totalInvested) * 100;
}

console.log('Calculated XIRR with correct Excel dates:', calculateXIRR(holdings).toFixed(2) + '%');
console.log('Calculated CAGR with correct Excel dates:', calculatePortfolioCAGR(holdings).toFixed(2) + '%');
