import { describe, test, expect } from 'vitest';
import { parseCAMSTextDirect } from '../casparser';

describe('casParser - parseCAMSTextDirect', () => {
  test('accurately parses standard CAMS statement with transaction rows and summary', () => {
    const text = `
    Folio No: 1234567/89
    Scheme: SBI Bluechip Fund - Direct Growth
    ISIN: INF200K01UV4
    Registrar: CAMS
    10/04/2026 SIP Purchase 5,000.00 @ 120.456 Units: 41.502
    10/05/2026 SIP Purchase 5,000.00 @ 125.678 Units: 39.784
    Closing Balance Units: 81.286 NAV: 123.0220 Value: 10,000.00 Cost Value: 10,000.00
    `;

    const records = parseCAMSTextDirect(text);
    expect(records.length).toBe(1);
    
    const record = records[0];
    expect(record.schemeName).toBe('SBI Bluechip Fund - Direct Growth');
    expect(record.folioNo).toBe('1234567/89');
    expect(record.units).toBe(81.286);
    expect(record.nav).toBe(123.022);
    expect(record.marketValue).toBe(10000.00);
    expect(record.investedAmount).toBe(10000.00);
  });

  test('accurately parses statement with summary only and no transactions', () => {
    const text = `
    Folio No: 987654321
    Scheme: HDFC Mid-Cap Opportunities Fund - Growth
    ISIN: INF179K01990
    Registrar: KFintech
    Closing Unit Balance: 1,234.567  NAV (19-Mar-2026): 150.2500  Current Value: 1,85,493.70  Cost Value: 1,50,000.00
    `;

    const records = parseCAMSTextDirect(text);
    expect(records.length).toBe(1);
    
    const record = records[0];
    expect(record.units).toBe(1234.567);
    expect(record.nav).toBe(150.25);
    expect(record.marketValue).toBe(185493.70);
    expect(record.investedAmount).toBe(150000.00);
  });

  test('calculates accurate costValue from transaction list if not printed in summary', () => {
    const text = `
    Folio No: 1111111/22
    Scheme: Nippon India Small Cap Fund - Growth
    ISIN: INF251K01UV4
    Registrar: Nippon
    12/04/2026 SIP Purchase 5,000.00 @ 100.000 Units: 50.000
    12/05/2026 SIP Purchase 5,000.00 @ 125.000 Units: 40.000
    Closing Balance Units: 90.000 NAV: 150.0000 Value: 13,500.00
    `;

    const records = parseCAMSTextDirect(text);
    expect(records.length).toBe(1);
    
    const record = records[0];
    expect(record.units).toBe(90.000);
    expect(record.nav).toBe(150.0);
    expect(record.marketValue).toBe(13500.00);
    expect(record.investedAmount).toBe(10000.00);
  });

  test('accurately parses CAMS tabular statement with side-by-side cost and current value columns', () => {
    const text = `
    Folio No: 51065018052
    Scheme: quant Mid Cap Fund - Direct Plan - Growth
    ISIN: INF966K01234
    Registrar: CAMS
    quant Mid Cap Fund - Direct Plan - Growth 51065018052 3.541 239.4917 848.04 246.9814 874.56 26.52
    `;

    const records = parseCAMSTextDirect(text);
    expect(records.length).toBe(1);
    
    const record = records[0];
    expect(record.schemeName).toBe('quant Mid Cap Fund - Direct Plan - Growth');
    expect(record.folioNo).toBe('51065018052');
    expect(record.units).toBe(3.541);
    expect(record.nav).toBe(246.9814);
    expect(record.marketValue).toBe(874.56);
    expect(record.investedAmount).toBe(848.04);
  });

  test('accurately parses NSDL e-CAS tabular statement where folio number is after ISIN', () => {
    const text = `
    Mutual Fund Folios (F)
    ISIN Description Folio No. No. of Units Average Cost Per Units Total Cost Current NAV per unit Current Value Unrealised Profit/(Loss)
    INF966L01887
    120841
    quant Mid Cap Fund
    - Direct Plan -
    Growth
    51065018052 3.541 239.4917 848.04 246.9814 874.56 26.52
    `;

    const records = parseCAMSTextDirect(text);
    expect(records.length).toBe(1);
    
    const record = records[0];
    expect(record.schemeName).toBe('quant Mid Cap Fund - Direct Plan - Growth');
    expect(record.folioNo).toBe('51065018052');
    expect(record.units).toBe(3.541);
    expect(record.nav).toBe(246.9814);
    expect(record.marketValue).toBe(874.56);
    expect(record.investedAmount).toBe(848.04);
  });
});
