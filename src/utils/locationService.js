// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Location & Currency Service for Localized Commodity Pricing
// ═══════════════════════════════════════════════════════════════════════════════

export const BULLION_HUBS = [
  // Major Indian Bullion Trading Centers
  { id: 'in_blr', city: 'Bengaluru', region: 'Karnataka', country: 'India', countryCode: 'IN', currency: 'INR', currencySymbol: '₹', spreadFactor: 1.000 },
  { id: 'in_bom', city: 'Mumbai', region: 'Maharashtra', country: 'India', countryCode: 'IN', currency: 'INR', currencySymbol: '₹', spreadFactor: 0.999 }, // Zaveri Bazaar benchmark
  { id: 'in_del', city: 'Delhi / NCR', region: 'Delhi', country: 'India', countryCode: 'IN', currency: 'INR', currencySymbol: '₹', spreadFactor: 1.001 },
  { id: 'in_maa', city: 'Chennai', region: 'Tamil Nadu', country: 'India', countryCode: 'IN', currency: 'INR', currencySymbol: '₹', spreadFactor: 1.002 },
  { id: 'in_hyd', city: 'Hyderabad', region: 'Telangana', country: 'India', countryCode: 'IN', currency: 'INR', currencySymbol: '₹', spreadFactor: 1.001 },
  { id: 'in_ccu', city: 'Kolkata', region: 'West Bengal', country: 'India', countryCode: 'IN', currency: 'INR', currencySymbol: '₹', spreadFactor: 1.001 },
  { id: 'in_amd', city: 'Ahmedabad', region: 'Gujarat', country: 'India', countryCode: 'IN', currency: 'INR', currencySymbol: '₹', spreadFactor: 1.000 },
  { id: 'in_cok', city: 'Kochi / Kerala', region: 'Kerala', country: 'India', countryCode: 'IN', currency: 'INR', currencySymbol: '₹', spreadFactor: 1.002 },
  { id: 'in_pnq', city: 'Pune', region: 'Maharashtra', country: 'India', countryCode: 'IN', currency: 'INR', currencySymbol: '₹', spreadFactor: 1.000 },
  { id: 'in_jai', city: 'Jaipur', region: 'Rajasthan', country: 'India', countryCode: 'IN', currency: 'INR', currencySymbol: '₹', spreadFactor: 1.001 },

  // Major International Bullion Hubs
  { id: 'ae_dxb', city: 'Dubai', region: 'Dubai', country: 'United Arab Emirates', countryCode: 'AE', currency: 'AED', currencySymbol: 'AED ', spreadFactor: 1.000 },
  { id: 'us_nyc', city: 'New York', region: 'New York', country: 'United States', countryCode: 'US', currency: 'USD', currencySymbol: '$', spreadFactor: 1.000 },
  { id: 'gb_lon', city: 'London', region: 'England', country: 'United Kingdom', countryCode: 'GB', currency: 'GBP', currencySymbol: '£', spreadFactor: 1.000 },
  { id: 'sg_sin', city: 'Singapore', region: 'Singapore', country: 'Singapore', countryCode: 'SG', currency: 'SGD', currencySymbol: 'S$', spreadFactor: 1.000 },
  { id: 'de_fra', city: 'Frankfurt', region: 'Hesse', country: 'Germany', countryCode: 'DE', currency: 'EUR', currencySymbol: '€', spreadFactor: 1.000 },
  { id: 'ca_tor', city: 'Toronto', region: 'Ontario', country: 'Canada', countryCode: 'CA', currency: 'CAD', currencySymbol: 'CA$', spreadFactor: 1.000 },
  { id: 'au_syd', city: 'Sydney', region: 'NSW', country: 'Australia', countryCode: 'AU', currency: 'AUD', currencySymbol: 'A$', spreadFactor: 1.000 },
];

export const DEFAULT_LOCATION = BULLION_HUBS[0]; // Bengaluru, India

export async function detectUserLocation() {
  // Check stored preference first
  const stored = localStorage.getItem('mycfo_user_location');
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (parsed && parsed.city) return parsed;
    } catch {}
  }

  // Try Electron IPC Geolocation lookup
  const api = (typeof window !== 'undefined') && (window.api || window.electronAPI);
  if (api && typeof api.getUserLocation === 'function') {
    try {
      const res = await api.getUserLocation();
      if (res && res.success) {
        return matchOrBuildLocation(res);
      }
    } catch (e) {
      console.warn('IPC getUserLocation error:', e);
    }
  }

  // Try Browser IP Geolocation API
  try {
    const res = await fetch('https://ipapi.co/json/');
    if (res.ok) {
      const data = await res.json();
      return matchOrBuildLocation({
        city: data.city,
        region: data.region,
        country: data.country_name,
        countryCode: data.country_code,
        currency: data.currency
      });
    }
  } catch (err) {
    console.warn('Direct ipapi fetch failed, falling back to timezone:', err);
  }

  // Timezone-based heuristic fallback
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('Kolkata') || tz.includes('Calcutta') || tz.includes('India')) {
      return DEFAULT_LOCATION;
    }
    if (tz.includes('Dubai')) {
      return BULLION_HUBS.find(h => h.id === 'ae_dxb') || DEFAULT_LOCATION;
    }
    if (tz.includes('London')) {
      return BULLION_HUBS.find(h => h.id === 'gb_lon') || DEFAULT_LOCATION;
    }
    if (tz.includes('New_York') || tz.includes('America')) {
      return BULLION_HUBS.find(h => h.id === 'us_nyc') || DEFAULT_LOCATION;
    }
    if (tz.includes('Singapore')) {
      return BULLION_HUBS.find(h => h.id === 'sg_sin') || DEFAULT_LOCATION;
    }
  } catch {}

  return DEFAULT_LOCATION;
}

function matchOrBuildLocation(data) {
  const cityLower = String(data.city || '').toLowerCase();
  const countryCode = String(data.countryCode || data.country_code || '').toUpperCase();

  const exact = BULLION_HUBS.find(h => h.city.toLowerCase() === cityLower);
  if (exact) return exact;

  const byCountry = BULLION_HUBS.find(h => h.countryCode === countryCode);
  if (byCountry) {
    return {
      ...byCountry,
      city: data.city || byCountry.city,
      region: data.region || byCountry.region
    };
  }

  const currency = data.currency || 'USD';
  const currencySymbol = currency === 'INR' ? '₹' : (currency === 'USD' ? '$' : (currency === 'EUR' ? '€' : (currency === 'GBP' ? '£' : (currency === 'AED' ? 'AED ' : currency))));

  return {
    id: `custom_${cityLower || 'loc'}`,
    city: data.city || 'Local',
    region: data.region || '',
    country: data.country || (countryCode === 'IN' ? 'India' : 'International'),
    countryCode: countryCode || 'IN',
    currency,
    currencySymbol,
    spreadFactor: 1.000
  };
}

export function saveUserLocation(location) {
  if (!location) return;
  localStorage.setItem('mycfo_user_location', JSON.stringify(location));
}
