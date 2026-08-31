import { DB } from './db';

export const POPULAR_ASSET_TEMPLATES = {
  cryptocurrency: {
    label: 'Cryptocurrency & Web3',
    icon: 'currency_bitcoin',
    liquidityClass: 'Liquid',
    fields: [
      { key: 'assetName', label: 'Asset Class Name', type: 'text', required: true },
      { key: 'owner', label: 'Primary Owner', type: 'owner', required: true },
      { key: 'currentValue', label: 'Current Market Valuation', type: 'currency', required: true },
      { key: 'investedAmount', label: 'Total Invested / Acquisition Cost', type: 'currency', required: false },
      { key: 'walletExchange', label: 'Wallet / Exchange', type: 'text', required: false },
      { key: 'notes', label: 'Notes & Strategy', type: 'text', required: false }
    ]
  },
  foreignBank: {
    label: 'Foreign Bank Accounts',
    icon: 'payments',
    liquidityClass: 'Liquid',
    fields: [
      { key: 'assetName', label: 'Asset Class Name', type: 'text', required: true },
      { key: 'owner', label: 'Primary Owner', type: 'owner', required: true },
      { key: 'currentValue', label: 'Current Market Valuation', type: 'currency', required: true },
      { key: 'currency', label: 'Currency', type: 'text', required: false },
      { key: 'bankCountry', label: 'Bank / Country', type: 'text', required: false },
      { key: 'notes', label: 'Notes & Strategy', type: 'text', required: false }
    ]
  },
  p2pLending: {
    label: 'P2P Lending & Notes',
    icon: 'account_balance_wallet',
    liquidityClass: 'Liquid',
    fields: [
      { key: 'assetName', label: 'Asset Class Name', type: 'text', required: true },
      { key: 'owner', label: 'Primary Owner', type: 'owner', required: true },
      { key: 'currentValue', label: 'Current Market Valuation', type: 'currency', required: true },
      { key: 'investedAmount', label: 'Total Invested / Acquisition Cost', type: 'currency', required: false },
      { key: 'expectedYield', label: 'Expected Yield', type: 'percentage', required: false },
      { key: 'maturityDate', label: 'Maturity Date', type: 'date', required: false },
      { key: 'notes', label: 'Notes & Strategy', type: 'text', required: false }
    ]
  },
  cashInHand: {
    label: 'Cash In Hand & Vault',
    icon: 'savings',
    liquidityClass: 'Liquid',
    fields: [
      { key: 'assetName', label: 'Asset Class Name', type: 'text', required: true },
      { key: 'owner', label: 'Primary Owner', type: 'owner', required: true },
      { key: 'currentValue', label: 'Current Market Valuation', type: 'currency', required: true },
      { key: 'storageLocation', label: 'Storage Location', type: 'text', required: false },
      { key: 'notes', label: 'Notes & Strategy', type: 'text', required: false }
    ]
  },
  esop: {
    label: 'Employee Stock Options',
    icon: 'token',
    liquidityClass: 'Liquid',
    fields: [
      { key: 'assetName', label: 'Asset Class Name', type: 'text', required: true },
      { key: 'owner', label: 'Primary Owner', type: 'owner', required: true },
      { key: 'currentValue', label: 'Current Market Valuation', type: 'currency', required: true },
      { key: 'investedAmount', label: 'Total Invested / Acquisition Cost', type: 'currency', required: false },
      { key: 'vestingDate', label: 'Vesting Date', type: 'date', required: false },
      { key: 'strikePrice', label: 'Strike Price', type: 'currency', required: false },
      { key: 'notes', label: 'Notes & Strategy', type: 'text', required: false }
    ]
  },
  customLiquid: {
    label: 'Custom Liquid Asset',
    icon: 'category',
    liquidityClass: 'Liquid',
    fields: [
      { key: 'assetName', label: 'Asset Class Name', type: 'text', required: true },
      { key: 'owner', label: 'Primary Owner', type: 'owner', required: true },
      { key: 'currentValue', label: 'Current Market Valuation', type: 'currency', required: true },
      { key: 'investedAmount', label: 'Total Invested / Acquisition Cost', type: 'currency', required: false },
      { key: 'notes', label: 'Notes & Strategy', type: 'text', required: false }
    ]
  },
  vehicles: {
    label: 'Vehicles',
    icon: 'directions_car',
    liquidityClass: 'Non-Liquid',
    fields: [
      { key: 'assetName', label: 'Asset Class Name', type: 'text', required: true },
      { key: 'owner', label: 'Primary Owner', type: 'owner', required: true },
      { key: 'currentValue', label: 'Current Market Valuation', type: 'currency', required: true },
      { key: 'investedAmount', label: 'Total Invested / Acquisition Cost', type: 'currency', required: false },
      { key: 'registrationNumber', label: 'Registration Number', type: 'text', required: false },
      { key: 'purchaseDate', label: 'Purchase Date', type: 'date', required: false },
      { key: 'notes', label: 'Notes & Strategy', type: 'text', required: false }
    ]
  },
  art: {
    label: 'Art & Collectibles',
    icon: 'palette',
    liquidityClass: 'Non-Liquid',
    fields: [
      { key: 'assetName', label: 'Asset Class Name', type: 'text', required: true },
      { key: 'owner', label: 'Primary Owner', type: 'owner', required: true },
      { key: 'currentValue', label: 'Current Market Valuation', type: 'currency', required: true },
      { key: 'investedAmount', label: 'Total Invested / Acquisition Cost', type: 'currency', required: false },
      { key: 'artist', label: 'Artist / Maker', type: 'text', required: false },
      { key: 'storageLocation', label: 'Storage Location', type: 'text', required: false },
      { key: 'notes', label: 'Notes & Strategy', type: 'text', required: false }
    ]
  },
  privateEquity: {
    label: 'Private Equity & Land',
    icon: 'business_center',
    liquidityClass: 'Non-Liquid',
    fields: [
      { key: 'assetName', label: 'Asset Class Name', type: 'text', required: true },
      { key: 'owner', label: 'Primary Owner', type: 'owner', required: true },
      { key: 'currentValue', label: 'Current Market Valuation', type: 'currency', required: true },
      { key: 'investedAmount', label: 'Total Invested / Acquisition Cost', type: 'currency', required: false },
      { key: 'acquisitionDate', label: 'Acquisition Date', type: 'date', required: false },
      { key: 'notes', label: 'Notes & Strategy', type: 'text', required: false }
    ]
  },
  customNonLiquid: {
    label: 'Custom Non-Liquid Asset',
    icon: 'category',
    liquidityClass: 'Non-Liquid',
    fields: [
      { key: 'assetName', label: 'Asset Class Name', type: 'text', required: true },
      { key: 'owner', label: 'Primary Owner', type: 'owner', required: true },
      { key: 'currentValue', label: 'Current Market Valuation', type: 'currency', required: true },
      { key: 'investedAmount', label: 'Total Invested / Acquisition Cost', type: 'currency', required: false },
      { key: 'notes', label: 'Notes & Strategy', type: 'text', required: false }
    ]
  }
};

export const customAssetsApi = {
  async createType({ typeName, liquidityClass, subCategory, icon, fieldSchema }) {
    if (typeof window !== 'undefined' && window.api?.isElectron && typeof window.api?.customAssets?.createType === 'function') {
      try {
        const res = await window.api.customAssets.createType({ typeName, liquidityClass, subCategory, icon, fieldSchema });
        if (res && res.success && res.assetType) {
          const normalized = {
            id: res.assetType.id,
            type_name: typeName,
            typeName: typeName,
            name: typeName,
            liquidity_class: liquidityClass,
            liquidityClass: liquidityClass,
            sub_category: subCategory || '',
            subCategory: subCategory || '',
            icon: icon || 'category',
            field_schema: JSON.stringify(fieldSchema || []),
            fieldSchema: fieldSchema || [],
            created_at: new Date().toISOString()
          };
          const localTypes = DB.get('custom_asset_types') || [];
          const exists = localTypes.some(t => String(t.id) === String(normalized.id));
          if (!exists) {
            await DB.set('custom_asset_types', [...localTypes, normalized]);
          }
          return { success: true, assetType: normalized };
        }
      } catch (err) {
        // Silent fallback to local DB
      }
    }

    const types = DB.get('custom_asset_types') || [];
    const newId = types.length > 0 ? Math.max(...types.map(t => Number(t.id) || 0)) + 1 : 1;
    const newType = {
      id: newId,
      type_name: typeName,
      typeName,
      name: typeName,
      liquidity_class: liquidityClass,
      liquidityClass,
      sub_category: subCategory || '',
      subCategory: subCategory || '',
      icon: icon || 'category',
      field_schema: JSON.stringify(fieldSchema || []),
      fieldSchema: fieldSchema || [],
      created_at: new Date().toISOString()
    };

    const updated = [...types, newType];
    await DB.set('custom_asset_types', updated);
    return { success: true, assetType: newType };
  },

  async getAllTypes() {
    let rawTypes = [];
    if (typeof window !== 'undefined' && window.api?.isElectron && typeof window.api?.customAssets?.getAllTypes === 'function') {
      try {
        const res = await window.api.customAssets.getAllTypes();
        if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
          rawTypes = res.data;
          await DB.set('custom_asset_types', res.data);
        }
      } catch (err) {
        // Fallback to local DB
      }
    }

    if (!rawTypes.length) {
      rawTypes = DB.get('custom_asset_types') || [];
    }

    const types = rawTypes.map(t => {
      const displayName = t.type_name || t.typeName || t.name || 'Custom Asset';
      return {
        ...t,
        type_name: displayName,
        typeName: displayName,
        name: displayName,
        liquidity_class: t.liquidity_class || t.liquidityClass || 'Liquid',
        liquidityClass: t.liquidity_class || t.liquidityClass || 'Liquid',
        sub_category: t.sub_category || t.subCategory || t.assetType || '',
        subCategory: t.sub_category || t.subCategory || t.assetType || '',
        icon: t.icon || 'category',
        fieldSchema: Array.isArray(t.fieldSchema) 
          ? t.fieldSchema 
          : (typeof t.field_schema === 'string' ? JSON.parse(t.field_schema || '[]') : (t.field_schema || []))
      };
    });
    return { success: true, data: types };
  },

  async getType(typeId) {
    const res = await this.getAllTypes();
    if (res.success && Array.isArray(res.data)) {
      const found = res.data.find(t => String(t.id) === String(typeId));
      if (found) return { success: true, data: found };
    }
    
    // Check legacy custom_assets as fallback
    const legacy = DB.get('custom_assets') || [];
    const foundLegacy = legacy.find(a => String(a.id) === String(typeId));
    if (foundLegacy) {
      const displayName = foundLegacy.name || 'Custom Asset';
      const isLiquid = foundLegacy.section === 'liquid' || foundLegacy.liquidityClass === 'Liquid';
      const normalizedLegacy = {
        id: foundLegacy.id,
        type_name: displayName,
        typeName: displayName,
        name: displayName,
        liquidity_class: isLiquid ? 'Liquid' : 'Non-Liquid',
        liquidityClass: isLiquid ? 'Liquid' : 'Non-Liquid',
        sub_category: foundLegacy.assetType || '',
        subCategory: foundLegacy.assetType || '',
        icon: foundLegacy.icon || 'category',
        fieldSchema: isLiquid ? POPULAR_ASSET_TEMPLATES.customLiquid.fields : POPULAR_ASSET_TEMPLATES.customNonLiquid.fields
      };
      return { success: true, data: normalizedLegacy };
    }
    return { success: false, error: 'Asset type not found' };
  },

  async deleteType(typeId) {
    if (typeof window !== 'undefined' && window.api?.isElectron && typeof window.api?.customAssets?.deleteType === 'function') {
      try {
        await window.api.customAssets.deleteType(typeId);
      } catch (err) {
        // Fallback to local DB
      }
    }

    const types = DB.get('custom_asset_types') || [];
    await DB.set('custom_asset_types', types.filter(t => String(t.id) !== String(typeId)));
    const holdings = DB.get('custom_asset_holdings') || [];
    await DB.set('custom_asset_holdings', holdings.filter(h => String(h.asset_type_id) !== String(typeId)));
    return { success: true };
  },

  async addHolding({ assetTypeId, owner, fieldValues }) {
    if (typeof window !== 'undefined' && window.api?.isElectron && typeof window.api?.customAssets?.addHolding === 'function') {
      try {
        const res = await window.api.customAssets.addHolding({ assetTypeId, owner, fieldValues });
        if (res && res.success && res.id) {
          const localHoldings = DB.get('custom_asset_holdings') || [];
          const newHolding = {
            id: res.id,
            asset_type_id: assetTypeId,
            owner: owner || '',
            field_values: JSON.stringify(fieldValues || {}),
            fieldValues: fieldValues || {},
            created_at: new Date().toISOString()
          };
          await DB.set('custom_asset_holdings', [newHolding, ...localHoldings]);
          return res;
        }
      } catch (err) {
        // Fallback to local DB
      }
    }

    const holdings = DB.get('custom_asset_holdings') || [];
    const newId = holdings.length > 0 ? Math.max(...holdings.map(h => Number(h.id) || 0)) + 1 : 1;
    const newHolding = {
      id: newId,
      asset_type_id: assetTypeId,
      owner: owner || '',
      field_values: JSON.stringify(fieldValues || {}),
      fieldValues: fieldValues || {},
      created_at: new Date().toISOString()
    };
    const updated = [newHolding, ...holdings];
    await DB.set('custom_asset_holdings', updated);
    return { success: true, id: newId };
  },

  async getHoldings(assetTypeId) {
    let electronHoldings = [];
    if (typeof window !== 'undefined' && window.api?.isElectron && typeof window.api?.customAssets?.getHoldings === 'function') {
      try {
        const res = await window.api.customAssets.getHoldings(assetTypeId);
        if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
          electronHoldings = res.data;
          const currentHoldings = DB.get('custom_asset_holdings') || [];
          const otherHoldings = assetTypeId ? currentHoldings.filter(h => String(h.asset_type_id) !== String(assetTypeId)) : [];
          await DB.set('custom_asset_holdings', [...res.data, ...otherHoldings]);
        }
      } catch (err) {
        // Fallback to local DB
      }
    }

    const allHoldings = electronHoldings.length > 0 ? electronHoldings : (DB.get('custom_asset_holdings') || []);
    const filtered = assetTypeId 
      ? allHoldings.filter(h => String(h.asset_type_id) === String(assetTypeId))
      : allHoldings;

    const data = filtered.map(h => ({
      ...h,
      fieldValues: typeof h.fieldValues === 'object' && h.fieldValues !== null
        ? h.fieldValues
        : (typeof h.field_values === 'string' ? JSON.parse(h.field_values || '{}') : (h.field_values || {}))
    }));
    return { success: true, data };
  },

  async updateHolding({ holdingId, fieldValues, owner }) {
    if (typeof window !== 'undefined' && window.api?.isElectron && typeof window.api?.customAssets?.updateHolding === 'function') {
      try {
        await window.api.customAssets.updateHolding({ holdingId, fieldValues, owner });
      } catch (err) {
        // Fallback to local DB
      }
    }

    const holdings = DB.get('custom_asset_holdings') || [];
    const updated = holdings.map(h => {
      if (String(h.id) === String(holdingId)) {
        return {
          ...h,
          owner: owner !== undefined ? owner : h.owner,
          field_values: JSON.stringify(fieldValues || {}),
          fieldValues: fieldValues || {},
          updated_at: new Date().toISOString()
        };
      }
      return h;
    });
    await DB.set('custom_asset_holdings', updated);
    return { success: true };
  },

  async deleteHolding(holdingId) {
    if (typeof window !== 'undefined' && window.api?.isElectron && typeof window.api?.customAssets?.deleteHolding === 'function') {
      try {
        await window.api.customAssets.deleteHolding(holdingId);
      } catch (err) {
        // Fallback to local DB
      }
    }

    const holdings = DB.get('custom_asset_holdings') || [];
    await DB.set('custom_asset_holdings', holdings.filter(h => String(h.id) !== String(holdingId)));
    return { success: true };
  }
};
