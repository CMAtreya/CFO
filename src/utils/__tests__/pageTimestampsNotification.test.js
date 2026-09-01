import { describe, it, expect, beforeEach } from 'vitest';
import { DB, TRACKED_PAGES } from '../db.js';

describe('Page Import Timestamps & Notification Audit', () => {
  beforeEach(() => {
    DB.clearMemoryCache();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
  });

  it('automatically sets timestamps on DB.set()', async () => {
    await DB.set('stocks', [{ id: 's1', symbol: 'INFY', qty: 10, cmp: 1500 }]);
    const timestamps = DB.getPageTimestamps();
    expect(timestamps.stocks).toBeDefined();
    expect(timestamps.stocks.lastUpdated).toBeDefined();
    expect(timestamps.stocks.count).toBe(1);

    const audit = DB.getPageAudit(30);
    const stockAudit = audit.allPages.find(p => p.id === 'stocks');
    expect(stockAudit).toBeDefined();
    expect(stockAudit.isOverdue).toBe(false);
    expect(stockAudit.status).toBe('CURRENT');
    expect(stockAudit.recordCount).toBe(1);
  });

  it('correctly marks empty or stale tables as needing update', async () => {
    // No data inserted yet
    const audit = DB.getPageAudit(30);
    expect(audit.isFullyUpToDate).toBe(false);
    expect(audit.totalOverdue).toBe(TRACKED_PAGES.length);
    expect(audit.needingUpdate.length).toBe(TRACKED_PAGES.length);

    // Insert 1 page
    await DB.set('mf', [{ id: 'mf_1', schemeName: 'HDFC Top 100', marketValue: 50000 }]);
    const updatedAudit = DB.getPageAudit(30);
    expect(updatedAudit.totalOverdue).toBe(TRACKED_PAGES.length - 1);
    expect(updatedAudit.upToDate.find(p => p.id === 'mf')).toBeDefined();
  });

  it('marks all pages updated today with markAllPagesUpdatedToday()', () => {
    DB.markAllPagesUpdatedToday();
    const timestamps = DB.getPageTimestamps();
    TRACKED_PAGES.forEach(page => {
      expect(timestamps[page.table]).toBeDefined();
      expect(timestamps[page.table].lastUpdated).toBeDefined();
    });

    const audit = DB.getPageAudit(30);
    // Since some tables are empty in fresh DB, let's verify markPageUpdatedToday
    expect(audit.allPages.every(p => p.lastUpdated !== null)).toBe(true);
  });
});
