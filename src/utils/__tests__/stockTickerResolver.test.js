import { describe, test, expect } from 'vitest';
import {
  ICICI_TO_NSE_MAP,
  ISIN_TO_STOCK_MAP,
  guessStockFromRow,
  normalizeCompanyText
} from '../stockTickerResolver';

describe('Stock Ticker & Broker Code Resolver', () => {
  describe('ICICI Direct Code Translations', () => {
    test('Translates prominent ICICI codes to official NSE symbols', () => {
      expect(ICICI_TO_NSE_MAP['INFTEC']).toBe('INFY');
      expect(ICICI_TO_NSE_MAP['HDFBAN']).toBe('HDFCBANK');
      expect(ICICI_TO_NSE_MAP['RELIND']).toBe('RELIANCE');
      expect(ICICI_TO_NSE_MAP['STABAN']).toBe('SBIN');
      expect(ICICI_TO_NSE_MAP['LARTOU']).toBe('LT');
      expect(ICICI_TO_NSE_MAP['ICIBAN']).toBe('ICICIBANK');
      expect(ICICI_TO_NSE_MAP['AXIBAN']).toBe('AXISBANK');
      expect(ICICI_TO_NSE_MAP['KOTMAH']).toBe('KOTAKBANK');
      expect(ICICI_TO_NSE_MAP['TATMOT']).toBe('TATAMOTORS');
      expect(ICICI_TO_NSE_MAP['TATSTE']).toBe('TATASTEEL');
      expect(ICICI_TO_NSE_MAP['TATCNS']).toBe('TCS');
      expect(ICICI_TO_NSE_MAP['TATCON']).toBe('TCS');
      expect(ICICI_TO_NSE_MAP['BHAAIR']).toBe('BHARTIARTL');
      expect(ICICI_TO_NSE_MAP['HINLEV']).toBe('HINDUNILVR');
      expect(ICICI_TO_NSE_MAP['ASIPAI']).toBe('ASIANPAINT');
      expect(ICICI_TO_NSE_MAP['BAJFIN']).toBe('BAJFINANCE');
      expect(ICICI_TO_NSE_MAP['BAFINS']).toBe('BAJAJFINSV');
      expect(ICICI_TO_NSE_MAP['MAHMAH']).toBe('M&M');
      expect(ICICI_TO_NSE_MAP['POWGRI']).toBe('POWERGRID');
      expect(ICICI_TO_NSE_MAP['COALIN']).toBe('COALINDIA');
      expect(ICICI_TO_NSE_MAP['ULTCEM']).toBe('ULTRACEMCO');
      expect(ICICI_TO_NSE_MAP['NESIND']).toBe('NESTLEIND');
      expect(ICICI_TO_NSE_MAP['GRAIND']).toBe('GRASIM');
      expect(ICICI_TO_NSE_MAP['ADAPOR']).toBe('ADANIPORTS');
      expect(ICICI_TO_NSE_MAP['ADAENT']).toBe('ADANIENT');
    });
  });

  describe('guessStockFromRow - Row-level Intelligent Guessing', () => {
    test('Resolves when Stock Code is an ICICI code', () => {
      const row = {
        'Stock Code': 'INFTEC',
        'Company Name': 'Infosys Limited',
        'Quantity': 100,
        'Average Cost Price': 1500
      };
      const res = guessStockFromRow(row);
      expect(res.symbol).toBe('INFY');
      expect(res.wasAutoResolved).toBe(true);
      expect(res.resolvedFrom).toBe('broker_code_map');
    });

    test('Resolves when ISIN is provided', () => {
      const row = {
        'Stock Code': 'UNKNOWN',
        'Company Name': 'Random Security',
        'ISIN': 'INE002A01018'
      };
      const res = guessStockFromRow(row);
      expect(res.symbol).toBe('RELIANCE');
      expect(res.wasAutoResolved).toBe(true);
      expect(res.resolvedFrom).toBe('isin');
    });

    test('Resolves when Ticker Symbol is blank but Company Name contains known entity', () => {
      const row = {
        'Ticker Symbol': '',
        'Company Name': 'Tata Consultancy Services Ltd'
      };
      const res = guessStockFromRow(row);
      expect(res.symbol).toBe('TCS');
      expect(res.wasAutoResolved).toBe(true);
      expect(res.resolvedFrom).toBe('company_name_match');
    });

    test('Resolves when user typed informal abbreviation like SBI or L&T', () => {
      const row1 = { 'Ticker Symbol': 'SBI', 'Company Name': 'State Bank of India' };
      const res1 = guessStockFromRow(row1);
      expect(res1.symbol).toBe('SBIN');

      const row2 = { 'Ticker Symbol': 'L&T', 'Company Name': 'Larsen and Toubro Limited' };
      const res2 = guessStockFromRow(row2);
      expect(res2.symbol).toBe('LT');
    });

    test('Handles Procter & Gamble Hygiene (PGHH)', () => {
      const row = {
        'Ticker Symbol': 'PGHH',
        'Company Name': 'Procter & Gamble Hygiene and Health Care Limited'
      };
      const res = guessStockFromRow(row);
      expect(res.symbol).toBe('PGHH');
    });

    test('Normalizes company text removing corporate legal entities', () => {
      expect(normalizeCompanyText('Reliance Industries Limited')).toBe('reliance');
      expect(normalizeCompanyText('Infosys Ltd.')).toBe('infosys');
      expect(normalizeCompanyText('HDFC Bank Pvt Ltd')).toBe('hdfc bank');
    });
  });
});
