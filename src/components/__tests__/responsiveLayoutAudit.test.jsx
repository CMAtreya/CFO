import { describe, it, expect } from 'vitest';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import fs from 'fs';
import path from 'path';

import { Header } from '../Layout';
import InterestCalculator from '../InterestCalculator';
import SharedComponents, { ImportCASModal } from '../SharedComponents';
import RetirementSection from '../RetirementSection';
import AssetWorkspace from '../AssetWorkspace';
import ProfilePage from '../ProfilePage';

describe('Responsive Layout & Screen Ratios Audit (Mobile, Tablet, Laptop, Ultrawide)', () => {
  const cssPath = path.resolve('src/styles/mobile.css');
  const cssContent = fs.readFileSync(cssPath, 'utf8');

  it('contains mobile viewport rules (< 768px and <= 380px)', () => {
    expect(cssContent).toContain('@media (max-width: 768px)');
    expect(cssContent).toContain('@media (max-width: 380px)');
    expect(cssContent).toContain('.mobile-bottom-nav');
    expect(cssContent).toContain('calc(100dvh - 24px)');
  });

  it('contains dedicated tablet & iPad breakpoint rules (769px – 1150px)', () => {
    expect(cssContent).toContain('@media (min-width: 769px) and (max-width: 1150px)');
    expect(cssContent).toContain('.app-header-nav');
    expect(cssContent).toContain('scrollbar-width: none');
    expect(cssContent).toContain('.header-logout-btn');
    expect(cssContent).toContain('.header-profile-name');
  });

  it('contains laptop breakpoint rules (1151px – 1440px)', () => {
    expect(cssContent).toContain('@media (min-width: 1151px) and (max-width: 1440px)');
    expect(cssContent).toContain('.app-main-content-scroll');
  });

  it('contains desktop & ultrawide rules (> 1920px) preventing container distortion', () => {
    expect(cssContent).toContain('@media (min-width: 1920px)');
    expect(cssContent).toContain('1720px');
  });

  it('renders Header with responsive nav and profile classes intact', () => {
    const html = ReactDOMServer.renderToString(
      <Header
        sidebarWidth={0}
        activeSection="dashboard"
        activeTopTab="portfolio"
        onLogout={() => {}}
      />
    );
    expect(html).toContain('app-header');
    expect(html).toContain('app-header-nav');
    expect(html).toContain('app-header-logo-text');
    expect(html).toContain('header-logout-btn');
    expect(html).toContain('header-profile-name');
  });

  it('InterestCalculator schedule table has overflow-x-auto container with minimum width', () => {
    const html = ReactDOMServer.renderToString(<InterestCalculator />);
    expect(html).toContain('overflow-x-auto');
    expect(html).toContain('min-width:560px');
  });

  it('RetirementSection upcoming major events table has responsive overflow wrapper', () => {
    const mockOwners = [{ id: 'owner_1', name: 'Chinmaya M', relationship: 'Self', is_primary: 1, age: 35 }];
    const fs = require('fs');
    const path = require('path');
    const retSectionCode = fs.readFileSync(path.resolve('src/components/RetirementSection.jsx'), 'utf8');
    expect(retSectionCode).toContain('<div className="overflow-x-auto w-full">');
    expect(retSectionCode).toContain('<table className="w-full min-w-[340px] text-left text-sm">');
  });

  it('ProfilePage wealth matrix and nominee succession tables have dedicated overflow containers', () => {
    const mockOwners = [{ id: 'owner_1', name: 'Chinmaya M', relationship: 'Self', is_primary: 1, age: 35 }];
    const html = ReactDOMServer.renderToString(
      <ProfilePage owners={mockOwners} showToast={() => {}} />
    );
    expect(html).toContain('overflow-x-auto');
  });
});
