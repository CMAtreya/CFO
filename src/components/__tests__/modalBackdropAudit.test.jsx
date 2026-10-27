import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Modal & Drawer Uniform Background Blur Audit', () => {
  const componentFiles = [
    'src/components/CompareBankFdModal.jsx',
    'src/components/RetirementSection.jsx',
    'src/components/KidsEducationForecastModal.jsx',
    'src/components/FDSection.jsx',
    'src/components/MFSection.jsx',
    'src/components/SavingsSection.jsx',
    'src/components/LoansSection.jsx',
    'src/components/InsuranceSection.jsx',
    'src/components/BondsSection.jsx',
    'src/components/CommoditiesSection.jsx',
    'src/components/PMSSection.jsx',
    'src/components/PropertySection.jsx',
    'src/components/OwnersSection.jsx',
    'src/components/ProfilePage.jsx',
    'src/components/SettingsSection.jsx',
    'src/components/SnapshotsSection.jsx',
    'src/components/ReportsSection.jsx',
    'src/components/CustomAssetPage.jsx',
    'src/components/AssetWorkspace.jsx',
    'src/components/FinancialHealthScore.jsx',
    'src/components/SharedComponents.jsx',
    'src/components/ChooseBackupModal.jsx',
    'src/components/MigrationRestoreModal.jsx',
    'src/components/DeleteAccountConfirmModal.jsx',
    'src/components/DeleteOwnerConfirmModal.jsx',
    'src/components/ImportCASModal.jsx',
    'src/components/ImportConfirmModal.jsx',
    'src/components/AssetImportAllocationModal.jsx',
    'src/components/ProfilePhotoModal.jsx',
    'src/components/StockMergeModal.jsx',
    'src/components/IosPwaInstallPrompt.jsx',
    'src/components/MobileBottomNav.jsx',
    'src/MyCFO.jsx'
  ];

  it('verifies that all modal and drawer overlays match the reference background blur (rgba(0, 31, 21, 0.72) + blur(12px))', () => {
    const targetBg = 'rgba(0, 31, 21, 0.72)';
    const targetBlur = 'blur(12px)';

    componentFiles.forEach(fileRelPath => {
      const fullPath = path.resolve(process.cwd(), fileRelPath);
      expect(fs.existsSync(fullPath), `File ${fileRelPath} should exist`).toBe(true);
      const content = fs.readFileSync(fullPath, 'utf8');

      // Check if file contains modal/drawer overlay
      const hasOverlay = content.includes('fixed inset-0') || content.includes('modal-overlay');
      if (hasOverlay) {
        expect(
          content.includes(targetBg) || content.includes('mycfo-modal-overlay'),
          `${fileRelPath} must include benchmark background color ${targetBg}`
        ).toBe(true);

        expect(
          content.includes(targetBlur) || content.includes('mycfo-modal-overlay'),
          `${fileRelPath} must include benchmark blur effect ${targetBlur}`
        ).toBe(true);

        expect(
          content.includes('WebkitBackdropFilter') || content.includes('mycfo-modal-overlay'),
          `${fileRelPath} must include WebkitBackdropFilter for cross-browser Safari/WebKit support`
        ).toBe(true);
      }
    });
  });

  it('verifies that all modals and drawers use maximum z-index z-[9999] so they never get obscured', () => {
    componentFiles.forEach(fileRelPath => {
      const fullPath = path.resolve(process.cwd(), fileRelPath);
      const content = fs.readFileSync(fullPath, 'utf8');

      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        // If line is an outer modal/drawer fixed container
        if (
          line.includes('fixed inset-0') &&
          !line.includes('group-hover') &&
          !line.includes('transition-opacity') && // ignore inner backdrop div
          !line.includes('z-40') // ignore transparent clickaway backdrop for dropdown menus
        ) {
          const hasZ9999 = line.includes('z-[9999]') || line.includes('z-[99999]') || content.includes('zIndex: 9999');
          expect(
            hasZ9999,
            `${fileRelPath}:${idx + 1} should have z-[9999] or zIndex: 9999. Found: ${line.trim()}`
          ).toBe(true);
        }
      });
    });
  });

  it('verifies that the reference Year-by-Year Schedule popup in RetirementSection has the exact canonical backdrop specifications', () => {
    const retirementPath = path.resolve(process.cwd(), 'src/components/RetirementSection.jsx');
    const content = fs.readFileSync(retirementPath, 'utf8');

    // Canonical reference specifications
    expect(content).toContain("activeModal === 'schedule'");
    expect(content).toContain("backdropFilter: 'blur(12px)'");
    expect(content).toContain("WebkitBackdropFilter: 'blur(12px)'");
    expect(content).toContain("backgroundColor: 'rgba(0, 31, 21, 0.72)'");
    expect(content).toContain("fixed inset-0 z-[9999]");
  });

  it('verifies that no modal overlay container fades in the blur (no animate-fadeIn on fixed inset-0)', () => {
    componentFiles.forEach(fileRelPath => {
      const fullPath = path.resolve(process.cwd(), fileRelPath);
      const content = fs.readFileSync(fullPath, 'utf8');
      const lines = content.split('\n');

      lines.forEach((line, idx) => {
        if (line.includes('fixed inset-0') && (line.includes('z-[9999]') || line.includes('zIndex: 9999'))) {
          expect(
            line.includes('animate-fadeIn') || line.includes('animate-fade-in'),
            `${fileRelPath}:${idx + 1} has animate-fadeIn on fixed backdrop overlay which varies blur intensity`
          ).toBe(false);
        }
      });
    });
  });

  it('verifies that all asset section drawers use the smooth slide-over animation matching Add Stock Position', () => {
    const assetDrawerFiles = [
      'src/components/FDSection.jsx',
      'src/components/MFSection.jsx',
      'src/components/SavingsSection.jsx',
      'src/components/LoansSection.jsx',
      'src/components/InsuranceSection.jsx',
      'src/components/PropertySection.jsx',
      'src/components/BondsSection.jsx',
      'src/components/CommoditiesSection.jsx',
      'src/components/PMSSection.jsx',
      'src/components/CustomAssetPage.jsx'
    ];

    assetDrawerFiles.forEach(fileRelPath => {
      const fullPath = path.resolve(process.cwd(), fileRelPath);
      const content = fs.readFileSync(fullPath, 'utf8');

      expect(content, `${fileRelPath} should have asset-drawer-panel`).toContain('asset-drawer-panel');
      expect(content, `${fileRelPath} should have translate-x-full off-screen state`).toContain('translate-x-full');
      expect(content, `${fileRelPath} should have translate-x-0 on-screen state`).toContain('translate-x-0');
      expect(content, `${fileRelPath} should have smooth transition-transform duration-300`).toContain('transition-transform duration-300 ease-in-out');
      expect(content, `${fileRelPath} should have smooth backdrop transition-opacity duration-300`).toContain('transition-opacity duration-300');
    });
  });

  it('verifies MobileBottomNav popups are portaled, scroll-locked, and constrained to screen boundaries', () => {
    const navPath = path.resolve(process.cwd(), 'src/components/MobileBottomNav.jsx');
    const content = fs.readFileSync(navPath, 'utf8');

    expect(content).toContain('createPortal');
    expect(content).toContain('useModalScrollLock(showAssetsPicker || showMoreDrawer)');
    expect(content).toContain("backgroundColor: 'rgba(0, 31, 21, 0.72)'");
    expect(content).toContain("backdropFilter: 'blur(12px)'");
    expect(content).toContain("WebkitBackdropFilter: 'blur(12px)'");
    expect(content).toContain("gridTemplateColumns: 'repeat(2, minmax(0, 1fr))'");
    expect(content).toContain("maxWidth: '560px'");
    expect(content).toContain("maxHeight: 'min(85vh, 85dvh)'");
  });

  it('verifies mobile.css modal styling keeps modals centered and does not force align-items: flex-end', () => {
    const mobileCssPath = path.resolve(process.cwd(), 'src/styles/mobile.css');
    const content = fs.readFileSync(mobileCssPath, 'utf8');

    expect(content).toContain('.modal-overlay');
    expect(content).toContain('align-items: center !important');
    expect(content).toContain('justify-content: center !important');
    expect(content).toContain('padding: 12px !important');
    expect(content).toContain('max-height: calc(100dvh - 24px) !important');
    expect(content).not.toContain('align-items: flex-end !important');
    expect(content).toContain('.asset-drawer-panel');
    expect(content).toContain('max-height: 100dvh !important');
  });

  it('verifies AssetWorkspace custom asset modal has responsive grid and unblocked touch navigation', () => {
    const workspacePath = path.resolve(process.cwd(), 'src/components/AssetWorkspace.jsx');
    const content = fs.readFileSync(workspacePath, 'utf8');

    // Section classification buttons stack on narrow mobile screens
    expect(content).toContain('grid grid-cols-1 sm:grid-cols-2 gap-2.5');
    // Footer action buttons do not block touch scrolling
    expect(content).not.toContain('onTouchMove={(e) => { e.preventDefault(); e.stopPropagation(); }}');
  });
});

