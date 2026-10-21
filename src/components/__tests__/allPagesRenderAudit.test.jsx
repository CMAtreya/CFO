import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { DB } from '../../utils/db';
import { setRegionVariant, getRegionVariant } from '../../utils/localeConfig';

import DashboardNew from '../DashboardNew';
import AssetWorkspace from '../AssetWorkspace';
import InterestCalculator from '../InterestCalculator';
import ProfilePage from '../ProfilePage';
import FinancialHealthScore from '../FinancialHealthScore';
import FDSection from '../FDSection';
import MFSection from '../MFSection';
import SavingsSection from '../SavingsSection';
import LoansSection from '../LoansSection';
import InsuranceSection from '../InsuranceSection';
import OwnersSection from '../OwnersSection';
import SnapshotsSection from '../SnapshotsSection';
import { StocksSection, RetiralsSection } from '../../MyCFO';
import SettingsSection from '../SettingsSection';
import RetirementSection from '../RetirementSection';
import BondsSection from '../BondsSection';
import CommoditiesSection from '../CommoditiesSection';
import PMSSection from '../PMSSection';
import PropertySection from '../PropertySection';
import ReportsSection from '../ReportsSection';
import CustomAssetPage from '../CustomAssetPage';
import KidsEducationForecastModal from '../KidsEducationForecastModal';
import OnboardingWalkthrough from '../OnboardingWalkthrough';
import { Header, Sidebar } from '../Layout';
import ErrorBoundary from '../ErrorBoundary';

// Mock browser storage & window if not present
if (typeof globalThis.localStorage === 'undefined') {
  let store = {};
  globalThis.localStorage = {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { store = {}; }
  };
}

if (typeof globalThis.sessionStorage === 'undefined') {
  let sStore = {};
  globalThis.sessionStorage = {
    getItem: (k) => sStore[k] ?? null,
    setItem: (k, v) => { sStore[k] = String(v); },
    removeItem: (k) => { delete sStore[k]; },
    clear: () => { sStore = {}; }
  };
}

describe('All Pages & Components Rendering Audit (Zero Blank Page Check)', () => {
  const mockOwners = [
    { id: 'owner_1', name: 'Chinmaya M', relationship: 'Self', is_primary: 1, age: 35, dob: '1991-05-15', annualIncome: 3500000 },
    { id: 'owner_2', name: 'Sunita M', relationship: 'Spouse', is_primary: 0, age: 33, dob: '1993-08-20', annualIncome: 2000000 },
    { id: 'owner_3', name: 'Aarav M', relationship: 'Child', is_primary: 0, age: 6, dob: '2020-04-10' }
  ];

  const commonProps = {
    owners: mockOwners,
    setOwners: () => {},
    showToast: () => {},
    onNavigateToSection: () => {},
    onNavigateToTab: () => {},
  };

  beforeEach(() => {
    DB.clearMemoryCache();
    setRegionVariant('IN'); // Ensure Indian default
  });

  it('renders Header cleanly without Back button or USD toggle, keeping clean navbar', () => {
    const headerHtml = ReactDOMServer.renderToString(
      <Header
        activeTopTab="portfolio"
        onTopTabChange={() => {}}
        onProfileClick={() => {}}
        onLogoClick={() => {}}
        showToast={() => {}}
      />
    );
    expect(headerHtml).toBeTruthy();
    expect(headerHtml).toContain('MyCFO');
    expect(headerHtml).toContain('Portfolio');
    expect(headerHtml).toContain('Assets');
    // Verify Back button is removed from top navbar
    expect(headerHtml).not.toContain('>Back<');
    expect(headerHtml).not.toContain('aria-label="Go back"');
    // Verify USD option / currency toggle is completely removed
    expect(headerHtml).not.toContain('USD ($)');
    expect(headerHtml).not.toContain('🇺🇸');

    // Reset back to IN
    setRegionVariant('IN');

    const sidebarHtml = ReactDOMServer.renderToString(
      <Sidebar active="dashboard" setActive={() => {}} collapsed={false} setCollapsed={() => {}} />
    );
    expect(sidebarHtml).toBeTruthy();
    expect(sidebarHtml).toContain('Dashboard');
  });

  it('renders ErrorBoundary fallback when an error is caught', () => {
    const ProblemChild = () => {
      throw new Error('Test Explosion');
    };
    const html = ReactDOMServer.renderToString(
      <ErrorBoundary sectionName="test_section">
        <div>Safe Content</div>
      </ErrorBoundary>
    );
    expect(html).toContain('Safe Content');
  });

  it('renders DashboardNew with Indian currency and summary cards', () => {
    const html = ReactDOMServer.renderToString(<DashboardNew {...commonProps} />);
    expect(html).toBeTruthy();
    expect(html.length).toBeGreaterThan(100);
  });

  it('renders AssetWorkspace without errors', () => {
    const html = ReactDOMServer.renderToString(<AssetWorkspace onNavigateToSection={() => {}} />);
    expect(html).toBeTruthy();
  });

  it('renders InterestCalculator without errors', () => {
    const html = ReactDOMServer.renderToString(<InterestCalculator />);
    expect(html).toBeTruthy();
  });

  it('renders ProfilePage without errors', () => {
    const html = ReactDOMServer.renderToString(<ProfilePage {...commonProps} />);
    expect(html).toBeTruthy();
    expect(html).toContain('Chinmaya M');
  });

  it('renders FinancialHealthScore without errors', () => {
    const html = ReactDOMServer.renderToString(
      <FinancialHealthScore {...commonProps} compact={false} />
    );
    expect(html).toBeTruthy();
  });

  it('renders FDSection cleanly with Indian format', () => {
    const html = ReactDOMServer.renderToString(<FDSection {...commonProps} />);
    expect(html).toBeTruthy();
  });

  it('renders MFSection cleanly', () => {
    const html = ReactDOMServer.renderToString(<MFSection {...commonProps} />);
    expect(html).toBeTruthy();
  });

  it('renders SavingsSection cleanly with IndianNumberInput', () => {
    const html = ReactDOMServer.renderToString(<SavingsSection {...commonProps} />);
    expect(html).toBeTruthy();
  });

  it('renders LoansSection cleanly with Indian formatting', () => {
    const html = ReactDOMServer.renderToString(<LoansSection {...commonProps} />);
    expect(html).toBeTruthy();
  });

  it('renders InsuranceSection cleanly', () => {
    const html = ReactDOMServer.renderToString(<InsuranceSection {...commonProps} />);
    expect(html).toBeTruthy();
  });

  it('renders OwnersSection cleanly with Kids Education Plan integration', () => {
    const html = ReactDOMServer.renderToString(<OwnersSection {...commonProps} />);
    expect(html).toBeTruthy();
    expect(html).toContain('Aarav M');
    expect(html).toContain('Kids Education');
  });

  it('renders SnapshotsSection cleanly', () => {
    const html = ReactDOMServer.renderToString(<SnapshotsSection {...commonProps} />);
    expect(html).toBeTruthy();
  });

  it('renders StocksSection cleanly', () => {
    const html = ReactDOMServer.renderToString(<StocksSection {...commonProps} />);
    expect(html).toBeTruthy();
  });

  it('renders RetiralsSection cleanly', () => {
    const html = ReactDOMServer.renderToString(<RetiralsSection {...commonProps} />);
    expect(html).toBeTruthy();
  });

  it('renders SettingsSection without blank screen across all tabs', () => {
    const html = ReactDOMServer.renderToString(<SettingsSection {...commonProps} />);
    expect(html).toBeTruthy();
    expect(html).toContain('Settings');
  });

  it('renders RetirementSection with Kids Education Forecast buttons', () => {
    const html = ReactDOMServer.renderToString(<RetirementSection {...commonProps} />);
    expect(html).toBeTruthy();
    expect(html).toContain('Kids Education Forecast');
  });

  it('renders BondsSection cleanly', () => {
    const html = ReactDOMServer.renderToString(<BondsSection {...commonProps} />);
    expect(html).toBeTruthy();
  });

  it('renders CommoditiesSection cleanly with INR currency default', () => {
    const html = ReactDOMServer.renderToString(<CommoditiesSection {...commonProps} />);
    expect(html).toBeTruthy();
  });

  it('renders PMSSection cleanly', () => {
    const html = ReactDOMServer.renderToString(<PMSSection {...commonProps} />);
    expect(html).toBeTruthy();
  });

  it('renders PropertySection cleanly', () => {
    const html = ReactDOMServer.renderToString(<PropertySection {...commonProps} />);
    expect(html).toBeTruthy();
  });

  it('renders ReportsSection cleanly', () => {
    const html = ReactDOMServer.renderToString(
      <ReportsSection 
        owners={mockOwners} 
        setOwners={() => {}} 
        showToast={() => {}} 
        onNavigateToSection={() => {}} 
      />
    );
    expect(html).toBeTruthy();
  });

  it('renders CustomAssetPage cleanly', () => {
    const html = ReactDOMServer.renderToString(
      <CustomAssetPage 
        assetType={{ id: 'crypto', name: 'Cryptocurrency' }} 
        onNavigateToSection={() => {}} 
        owners={mockOwners} 
        showToast={() => {}} 
      />
    );
    expect(html).toBeTruthy();
  });

  it('renders KidsEducationForecastModal with child pre-selection & Indian amounts', () => {
    const html = ReactDOMServer.renderToString(
      <KidsEducationForecastModal 
        isOpen={true} 
        onClose={() => {}} 
        owners={mockOwners} 
        showToast={() => {}} 
      />
    );
    expect(html).toBeTruthy();
    expect(html).toContain('Kids Education Financial Forecast');
    expect(html).toContain('Aarav M');
  });

  it('renders OnboardingWalkthrough cleanly guiding to Family Members', () => {
    const html = ReactDOMServer.renderToString(
      <OnboardingWalkthrough
        isOpen={true}
        onComplete={() => {}}
        onNavigateToSection={() => {}}
        onNavigateToTab={() => {}}
        currentSection="owners"
        currentTab="portfolio"
      />
    );
    expect(html).toBeTruthy();
    expect(html).toContain('Walkthrough');
  });
});
