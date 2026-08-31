import { DB } from '../src/utils/db.js';
import { getRetirementSummaryForDashboard, calculateSuccessProbability, calculateRetirementHealthScore } from '../src/utils/retirementEngine.js';
import { calculateInsuranceCoverage } from '../src/utils/financeEngines.js';

const summary = getRetirementSummaryForDashboard(DB.get.bind(DB));
console.log("Dashboard Summary:", {
  healthScore: summary.healthScore,
  successProbability: summary.successProbability,
  status: summary.status
});
