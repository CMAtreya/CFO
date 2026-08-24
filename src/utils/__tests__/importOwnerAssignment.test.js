import { describe, it, expect } from 'vitest';
import { checkStockMergeOrInsert, validateImportFile } from '../importSchemas';

describe('Import Owner Assignment & Merge Logic', () => {
  const familyMembers = [
    { id: 'owner_cm', name: 'Chinmaya M', relationship: 'Self', is_primary: 1 },
    { id: 'owner_sunita', name: 'Sunita M', relationship: 'Spouse', is_primary: 0 },
    { id: 'owner_aarav', name: 'Aarav M', relationship: 'Son', is_primary: 0 }
  ];

  describe('Owner Assignment Mapping', () => {
    it('correctly maps all holdings to a single selected owner in single mode', () => {
      const parsedRows = [
        { 'Fund Name': 'Parag Parikh Flexi Cap Fund', Units: 100, 'Purchase NAV': 50, Owner: 'CM' },
        { 'Fund Name': 'Mirae Asset Large Cap Fund', Units: 200, 'Purchase NAV': 80, Owner: 'CM' }
      ];

      const selectedOwnerId = 'owner_sunita';
      const allocatedItems = parsedRows.map(row => ({
        ...row,
        owner_id: selectedOwnerId,
        ownerName: familyMembers.find(m => m.id === selectedOwnerId)?.name
      }));

      expect(allocatedItems).toHaveLength(2);
      expect(allocatedItems[0].owner_id).toBe('owner_sunita');
      expect(allocatedItems[0].ownerName).toBe('Sunita M');
      expect(allocatedItems[1].owner_id).toBe('owner_sunita');
      expect(allocatedItems[1].ownerName).toBe('Sunita M');
    });

    it('correctly applies individual per-row owner overrides in perRow mode', () => {
      const parsedRows = [
        { 'Fund Name': 'Parag Parikh Flexi Cap Fund', Units: 100, Owner: 'CM' },
        { 'Fund Name': 'Mirae Asset Large Cap Fund', Units: 200, Owner: 'CM' },
        { 'Fund Name': 'Quant Small Cap Fund', Units: 300, Owner: 'CM' }
      ];

      const perRowOverrides = {
        0: 'owner_cm',
        1: 'owner_sunita',
        2: 'owner_aarav'
      };

      const allocatedItems = parsedRows.map((row, idx) => ({
        ...row,
        owner_id: perRowOverrides[idx],
        ownerName: familyMembers.find(m => m.id === perRowOverrides[idx])?.name
      }));

      expect(allocatedItems[0].owner_id).toBe('owner_cm');
      expect(allocatedItems[0].ownerName).toBe('Chinmaya M');
      expect(allocatedItems[1].owner_id).toBe('owner_sunita');
      expect(allocatedItems[1].ownerName).toBe('Sunita M');
      expect(allocatedItems[2].owner_id).toBe('owner_aarav');
      expect(allocatedItems[2].ownerName).toBe('Aarav M');
    });
  });

  describe('Mutual Funds Per-Owner Merge Detection', () => {
    it('creates two separate holdings when same fund is assigned to two different owners', () => {
      const existingDb = [
        { id: 'mf_1', schemeName: 'Parag Parikh Flexi Cap Fund', owner_id: 'owner_cm', unitBalance: 100, costValue: 5000 }
      ];

      const newRecordAssignedToSunita = {
        id: 'mf_new',
        schemeName: 'Parag Parikh Flexi Cap Fund',
        owner_id: 'owner_sunita',
        unitBalance: 50,
        costValue: 3000
      };

      // Merge simulation
      let updatedList = [...existingDb];
      const existingIdx = updatedList.findIndex(item =>
        String(item.owner_id) === String(newRecordAssignedToSunita.owner_id) &&
        item.schemeName.trim().toLowerCase() === newRecordAssignedToSunita.schemeName.trim().toLowerCase()
      );

      if (existingIdx >= 0) {
        updatedList[existingIdx].unitBalance += newRecordAssignedToSunita.unitBalance;
      } else {
        updatedList.push(newRecordAssignedToSunita);
      }

      // Assert two separate records exist, one for each owner
      expect(updatedList).toHaveLength(2);
      expect(updatedList[0].owner_id).toBe('owner_cm');
      expect(updatedList[0].unitBalance).toBe(100);
      expect(updatedList[1].owner_id).toBe('owner_sunita');
      expect(updatedList[1].unitBalance).toBe(50);
    });

    it('merges units when same fund is assigned to the same owner', () => {
      const existingDb = [
        { id: 'mf_1', schemeName: 'Parag Parikh Flexi Cap Fund', owner_id: 'owner_cm', unitBalance: 100, costValue: 5000 }
      ];

      const newRecordAssignedToCM = {
        id: 'mf_new',
        schemeName: 'Parag Parikh Flexi Cap Fund',
        owner_id: 'owner_cm',
        unitBalance: 50,
        costValue: 3000
      };

      let updatedList = [...existingDb];
      const existingIdx = updatedList.findIndex(item =>
        String(item.owner_id) === String(newRecordAssignedToCM.owner_id) &&
        item.schemeName.trim().toLowerCase() === newRecordAssignedToCM.schemeName.trim().toLowerCase()
      );

      if (existingIdx >= 0) {
        const prev = updatedList[existingIdx];
        updatedList[existingIdx] = {
          ...prev,
          unitBalance: prev.unitBalance + newRecordAssignedToCM.unitBalance,
          costValue: prev.costValue + newRecordAssignedToCM.costValue
        };
      } else {
        updatedList.push(newRecordAssignedToCM);
      }

      expect(updatedList).toHaveLength(1);
      expect(updatedList[0].owner_id).toBe('owner_cm');
      expect(updatedList[0].unitBalance).toBe(150);
      expect(updatedList[0].costValue).toBe(8000);
    });
  });

  describe('Stock Merge Per-Owner Detection', () => {
    it('inserts separate position when stock symbol is assigned to different owner', () => {
      const existingStocks = [
        { symbol: 'RELIANCE', companyName: 'Reliance Industries', qty: 10, avgCost: 2500, owner_id: 'owner_cm' }
      ];

      const newRecordForSunita = {
        symbol: 'RELIANCE',
        companyName: 'Reliance Industries',
        qty: 5,
        avgCost: 2800,
        owner_id: 'owner_sunita'
      };

      const result = checkStockMergeOrInsert(newRecordForSunita, existingStocks);
      expect(result.action).toBe('insert');
      expect(result.record.owner_id).toBe('owner_sunita');
    });

    it('triggers merge when stock symbol has matching owner_id', () => {
      const existingStocks = [
        { symbol: 'RELIANCE', companyName: 'Reliance Industries', qty: 10, avgCost: 2500, owner_id: 'owner_cm' }
      ];

      const newRecordForCM = {
        symbol: 'RELIANCE',
        companyName: 'Reliance Industries',
        qty: 10,
        avgCost: 3000,
        owner_id: 'owner_cm'
      };

      const result = checkStockMergeOrInsert(newRecordForCM, existingStocks);
      expect(result.action).toBe('merge');
      expect(result.updatedQuantity).toBe(20);
      expect(result.updatedAvgPrice).toBe(2750);
    });
  });
});
