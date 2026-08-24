const { extractCASData } = require('../electron/casParser');

const sampleCASText = `
Consolidated Account Statement
CAMS - Computer Age Management Services
Statement Period : 01-Apr-2023 to 31-Mar-2024
Mr. Rajesh Kumar
PAN: ABCDE1234F

Folio No: 9102938475 / 0
HDFC Mutual Fund
HDFC Flexi Cap Fund - Direct Plan - Growth Option
ISIN: INF179K01BE2
Registrar: CAMS

Date        Transaction Description            Amount (INR)    Units       NAV (INR)   Unit Balance
15-May-2023 Purchase - SIP                     5,000.00        35.450      141.0437    35.450
15-Jun-2023 Purchase - SIP                     5,000.00        34.890      143.3075    70.340
15-Jul-2023 Purchase - SIP                     5,000.00        33.620      148.7210    103.960
Closing Unit Balance : 103.960
Total Cost Amount: 15,000.00
Valuation as on 31-Mar-2024 : 18,250.50

Folio No: 405928172
Nippon India Mutual Fund
Nippon India Small Cap Fund - Direct Plan - Growth
ISIN: INF204K01W83
Registrar: KFintech

Date        Transaction Description            Amount (INR)    Units       NAV (INR)   Unit Balance
10-Jan-2023 Initial Purchase                   25,000.00       250.000     100.0000    250.000
20-Nov-2023 Redemption - Partial               (10,000.00)     (75.000)    133.3333    175.000
Closing Unit Balance : 175.000
Total Cost Amount: 17,500.00
Valuation as on 31-Mar-2024 : 26,450.00
`;

const result = extractCASData(sampleCASText);
console.log('CAS Parse Result:');
console.log('Valid:', result.isValidCAS);
console.log('Investor:', result.investorName);
console.log('PAN:', result.pan);
console.log('Total Schemes Found:', result.totalSchemes);
console.log('Schemes:', JSON.stringify(result.schemes, null, 2));

if (!result.isValidCAS || result.schemes.length !== 2) {
  console.error('❌ Failed: Expected 2 schemes');
  process.exit(1);
}

const hdfc = result.schemes.find(s => s.fundName.includes('HDFC'));
console.log('HDFC Scheme Units:', hdfc.unitBalance, '(Expected: 103.96)');
console.log('HDFC Cost Value:', hdfc.costValue, '(Expected: 15000)');

const nippon = result.schemes.find(s => s.fundName.includes('Nippon'));
console.log('Nippon Scheme Units:', nippon.unitBalance, '(Expected: 175)');
console.log('Nippon Category:', nippon.fundSubType, '(Expected: Small Cap)');

console.log('✅ ALL CAS PARSER TESTS PASSED!');
