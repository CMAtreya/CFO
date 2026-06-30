import { describe, test, expect } from 'vitest';
import { buildPortfolioTimeline } from '../../components/PortfolioValueChart';

describe('buildPortfolioTimeline', () => {
    test('computes chronological cumulative invested, current, and gain correctly', () => {
        const holdings = [
            { symbol: 'INFY', qty: 10, avgCost: 1500, cmp: 1600, purchaseDate: '2023-05-10', companyName: 'Infosys' },
            { symbol: 'RELIANCE', qty: 5, avgCost: 2000, cmp: 2500, purchaseDate: '2022-01-15', companyName: 'Reliance' },
            { symbol: 'TCS', qty: 2, avgCost: 3000, cmp: 3200, purchaseDate: '2024-02-20', companyName: 'TCS' }
        ];

        const timeline = buildPortfolioTimeline(holdings);

        expect(timeline).toHaveLength(3);
        
        // Chronological order: Reliance (2022), Infosys (2023), TCS (2024)
        expect(timeline[0].ticker).toBe('RELIANCE');
        expect(timeline[0].cumulativeInvested).toBe(10000);
        expect(timeline[0].cumulativeCurrent).toBe(12500);
        expect(timeline[0].gain).toBe(2500);

        expect(timeline[1].ticker).toBe('INFY');
        expect(timeline[1].cumulativeInvested).toBe(25000);
        expect(timeline[1].cumulativeCurrent).toBe(28500);
        expect(timeline[1].gain).toBe(3500);

        expect(timeline[2].ticker).toBe('TCS');
        expect(timeline[2].cumulativeInvested).toBe(31000);
        expect(timeline[2].cumulativeCurrent).toBe(34900);
        expect(timeline[2].gain).toBe(3900);
    });
});
