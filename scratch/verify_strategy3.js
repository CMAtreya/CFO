const text = `
Folio No: 1234567/89
Scheme: SBI Bluechip Fund - Direct Growth
ISIN: INF200K01UV4
Registrar: CAMS
10/04/2026 SIP Purchase 5,000.00 @ 120.456 Units: 41.502
10/05/2026 SIP Purchase 5,000.00 @ 125.678 Units: 39.784
Closing Balance Units: 81.286 NAV: 123.0220 Value: 10,000.00 Cost Value: 10,000.00
`;

const section = text;

// Clean section
const sectionLines = section.split(/\r?\n/);
const summaryLines = sectionLines.filter(line => {
  const hasDate = line.match(/\b\d{1,2}[\/\-](?:\d{1,2}|[A-Za-z]{3})[\/\-]\d{2,4}\b/);
  if (hasDate) {
    if (line.match(/\bNAV\b/i)) return true;
    return false;
  }
  return true;
});
const cleanSection = summaryLines.join('\n');
console.log("CLEANED SECTION:");
console.log(cleanSection);

const isin = 'INF200K01UV4';
const afterISIN = cleanSection.substring(cleanSection.indexOf(isin) + isin.length);

let units = 0;
let nav = 0;
let marketValue = 0;
let costValue = 0;

// Strategy 3: Label-based regexes on cleanSection
// Units from summary line
const unitsMatches = [
  cleanSection.match(/(?:Closing|Balance|Units?|Qty|Quantity|Volume)\s*(?:Balance|Units?)?\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d+|\d+\.\d{3,4})\b/i),
  cleanSection.match(/\b(\d{1,3}(?:,\d{2,3})*\.\d{3,4})\b/i)
];
for (const m of unitsMatches) {
  if (m) {
    units = parseFloat(m[1].replace(/,/g, ''));
    console.log(`Strategy 3: matched units: ${units} from "${m[0]}"`);
    break;
  }
}

// NAV from summary line
const navMatches = [
  cleanSection.match(/NAV\s*(?:\([^\)]+\))?\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d+)\b/i),
  cleanSection.match(/\bNAV\b\s*:?\s*(\d+\.\d+)/i)
];
for (const m of navMatches) {
  if (m) {
    nav = parseFloat(m[1].replace(/,/g, ''));
    console.log(`Strategy 3: matched NAV: ${nav} from "${m[0]}"`);
    break;
  }
}

// Market Value from summary line
const mvMatches = [
  cleanSection.match(/(?:Current|Market|Valuation)?\s*Value\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d{2})\b/i),
  cleanSection.match(/(?:Current\s+Value|Market\s+Value|Valuation)\s*:?\s*([\d,]+\.\d+)/i)
];
for (const m of mvMatches) {
  if (m) {
    marketValue = parseFloat(m[1].replace(/,/g, ''));
    console.log(`Strategy 3: matched marketValue: ${marketValue} from "${m[0]}"`);
    break;
  }
}

// Cost Value from summary line
const cvMatches = [
  cleanSection.match(/Cost\s+Value\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d{2})\b/i),
  cleanSection.match(/(?:Cost\s+Value|Invested\s+Value|Amount\s+Invested)\s*:?\s*([\d,]+\.\d+)/i)
];
for (const m of cvMatches) {
  if (m) {
    costValue = parseFloat(m[1].replace(/,/g, ''));
    console.log(`Strategy 3: matched costValue: ${costValue} from "${m[0]}"`);
    break;
  }
}
