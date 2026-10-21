import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { DB } from '../db';
import {
  REGIONS,
  getRegionVariant,
  setRegionVariant,
  getActiveRegionInfo,
  formatDateLocalized,
  formatCurrencyLocalized
} from '../localeConfig';
import { formatIndianNumber, formatIndianCurrency } from '../numberFormat';
import { Header } from '../../components/Layout';
import KidsEducationForecastModal from '../../components/KidsEducationForecastModal';
import SettingsSection from '../../components/SettingsSection';
import CommoditiesSection from '../../components/CommoditiesSection';

describe('USD Removal and Strict INR Currency Audit', () => {
  beforeEach(() => {
    DB.clearMemoryCache();
    setRegionVariant('IN'); // Strictly India
  });

  it('provides region metadata with default INR settings', () => {
    expect(REGIONS.IN).toBeDefined();
    expect(REGIONS.IN.code).toBe('IN');
    expect(REGIONS.IN.currency).toBe('INR');
    expect(REGIONS.IN.currencySymbol).toBe('₹');
    expect(REGIONS.IN.denomination).toBe('indian');
    expect(REGIONS.IN.dateFormat).toBe('DD/MM/YYYY');
  });

  it('strictly enforces IN region and ignores/sanitizes attempts to switch to US', () => {
    expect(getRegionVariant()).toBe('IN');

    // Attempt switch to US should be sanitized/normalized to IN
    const resUS = setRegionVariant('US');
    expect(resUS).toBe('IN');
    expect(getRegionVariant()).toBe('IN');
    expect(getActiveRegionInfo().currency).toBe('INR');
    expect(getActiveRegionInfo().currencySymbol).toBe('₹');

    // Switch to IN remains IN
    const resIN = setRegionVariant('IN');
    expect(resIN).toBe('IN');
    expect(getRegionVariant()).toBe('IN');
    expect(getActiveRegionInfo().currency).toBe('INR');
    expect(getActiveRegionInfo().currencySymbol).toBe('₹');
  });

  it('formats dates consistently using Indian format (DD/MM/YYYY)', () => {
    const testDate = '2026-10-24';
    expect(formatDateLocalized(testDate, 'numeric')).toBe('24/10/2026');
    expect(formatDateLocalized(testDate, 'short')).toBe('24 Oct 2026');
  });

  it('formats currency strictly with ₹ and Indian denomination (Lakhs/Crores)', () => {
    expect(formatCurrencyLocalized(100000, true)).toBe('₹1.00 L');
    expect(formatCurrencyLocalized(10000000, true)).toBe('₹1.00 Cr');
    expect(formatCurrencyLocalized(50000)).toContain('₹');
    expect(formatCurrencyLocalized(50000)).not.toContain('$');
  });

  it('formats numeric inputs with Indian comma grouping (en-IN)', () => {
    expect(formatIndianNumber('1000000', 'IN')).toBe('10,00,000');
    expect(formatIndianCurrency('1000000', 'IN')).toBe('₹10,00,000');
  });

  it('renders Header without currency toggle pill and without back button', () => {
    const html = ReactDOMServer.renderToString(
      <Header
        activeTopTab="portfolio"
        onTopTabChange={() => {}}
        onProfileClick={() => {}}
        onLogoClick={() => {}}
        showToast={() => {}}
      />
    );
    // Currency toggle completely removed
    expect(html).not.toContain('USD ($)');
    expect(html).not.toContain('🇺🇸');
    expect(html).not.toContain('⇄');
    // Back button removed
    expect(html).not.toContain('arrow_back');
    expect(html).not.toContain('>Back<');
    expect(html).not.toContain('aria-label="Go back"');
  });

  it('renders KidsEducationForecastModal with Indian education presets', () => {
    const htmlIN = ReactDOMServer.renderToString(
      <KidsEducationForecastModal
        isOpen={true}
        onClose={() => {}}
        owners={[{ id: 'c1', name: 'Aarav', relationship: 'Child', age: 6 }]}
        showToast={() => {}}
      />
    );
    expect(htmlIN).toContain('Indian Tech / Engineering');
    expect(htmlIN).toContain('IIT/BITS/NIT');
  });

  it('renders SettingsSection without any USD currency options', () => {
    const html = ReactDOMServer.renderToString(
      <SettingsSection
        owners={[]}
        setOwners={() => {}}
        showToast={() => {}}
      />
    );
    expect(html).toContain('India (₹ INR)');
    expect(html).not.toContain('United States ($ USD)');
    expect(html).not.toContain('value="USD"');
    expect(html).toContain('value="INR"');
  });

  it('renders CommoditiesSection adapting strictly to INR', () => {
    const htmlIN = ReactDOMServer.renderToString(
      <CommoditiesSection
        owners={[]}
        showToast={() => {}}
      />
    );
    expect(htmlIN).toBeTruthy();
    expect(htmlIN).not.toContain('$');
  });
});
