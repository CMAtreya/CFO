const costs = [2200, 1400, 1350, 3100, 420, 2800, 5500, 220];
const currents = [2850, 1720, 1890, 4050, 540, 2950, 7200, 440];
const symbols = ["RELIANCE", "HDFCBANK", "INFY", "TCS", "WIPRO", "ASIANPAINT", "BAJFINANCE", "ITC"];
const excelQtys = [50, 100, 75, 30, 200, 40, 20, 500];

const neededCost = 1547000 - 860250;
const neededCurrent = 2089500 - 1167750;

console.log('Needed Cost:', neededCost);
console.log('Needed Current:', neededCurrent);

// We can pre-calculate min/max ratio of current/cost for remaining elements
const gains = currents.map((curr, idx) => curr - costs[idx]);
const neededGain = neededCurrent - neededCost;
console.log('Needed Gain:', neededGain);

let found = false;

function search(idx, costSum, gainSum, path) {
  if (costSum === neededCost && gainSum === neededGain) {
    console.log('Found Solution!');
    console.log('Extra quantities:', path);
    const totalQtys = excelQtys.map((eq, i) => eq + (path[i] || 0));
    console.log('Total quantities:', totalQtys);
    found = true;
    return;
  }
  
  if (idx === costs.length) return;
  if (costSum > neededCost || gainSum > neededGain) return;
  
  // Pruning: check if maximum possible gain/cost ratio or min possible can reach target
  // remaining max cost we can get
  let maxRemainingCost = 0;
  for (let i = idx; i < costs.length; i++) {
    maxRemainingCost += 2000 * costs[i]; // arbitrary high limit
  }
  if (costSum + maxRemainingCost < neededCost) return;
  
  // Let's iterate through possible values of x_idx
  // Max value of x_idx is limited by neededCost and neededGain
  const maxQ = Math.min(
    Math.floor((neededCost - costSum) / costs[idx]),
    Math.floor((neededGain - gainSum) / gains[idx])
  );
  
  for (let q = maxQ; q >= 0; q--) {
    path.push(q);
    search(idx + 1, costSum + q * costs[idx], gainSum + q * gains[idx], path);
    path.pop();
    if (found) return;
  }
}

search(0, 0, 0, []);
if (!found) {
  console.log('No solution found.');
}
