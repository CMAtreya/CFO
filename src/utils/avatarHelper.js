// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Universal Avatar & Family Members Management Helper
// ═══════════════════════════════════════════════════════════════════════════════

import { DB } from './db';

/**
 * Creates an inline vector SVG Data URI avatar with rich gradient and clean icon/initials.
 * 100% offline-ready, zero network latency, sharp on all retina screens.
 */
export const generateInitialsAvatarSvg = (name = 'User', relationship = 'Self') => {
  const initials = (name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p[0]?.toUpperCase())
    .join('') || 'U';

  const rel = (relationship || '').toLowerCase();
  let bg1 = '#002d1f';
  let bg2 = '#004532';

  if (rel.includes('spouse') || rel.includes('wife') || rel.includes('mother')) {
    bg1 = '#0f766e';
    bg2 = '#115e59';
  } else if (rel.includes('child') || rel.includes('son') || rel.includes('daughter')) {
    bg1 = '#1e3a5f';
    bg2 = '#0f172a';
  } else if (rel.includes('huf')) {
    bg1 = '#725c00';
    bg2 = '#544300';
  } else if (rel.includes('parent')) {
    bg1 = '#581c87';
    bg2 = '#3b0764';
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
    <defs>
      <linearGradient id="g_${initials}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="128" height="128" rx="36" fill="url(#g_${initials})"/>
    <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="44" font-weight="900" fill="#ffffff" letter-spacing="-1">${initials}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export const DEFAULT_AVATARS = {
  male: `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
      <defs>
        <linearGradient id="g_male" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#002d1f"/>
          <stop offset="100%" stop-color="#004532"/>
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="36" fill="url(#g_male)"/>
      <circle cx="64" cy="48" r="22" fill="#dcfce7"/>
      <path d="M28 108 C28 84, 44 76, 64 76 C84 76, 100 84, 100 108 Z" fill="#dcfce7"/>
    </svg>
  `)}`,
  female: `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
      <defs>
        <linearGradient id="g_female" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0f766e"/>
          <stop offset="100%" stop-color="#115e59"/>
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="36" fill="url(#g_female)"/>
      <circle cx="64" cy="48" r="22" fill="#ccfbf1"/>
      <path d="M28 108 C28 84, 44 76, 64 76 C84 76, 100 84, 100 108 Z" fill="#ccfbf1"/>
    </svg>
  `)}`,
  child: `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
      <defs>
        <linearGradient id="g_child" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1e3a5f"/>
          <stop offset="100%" stop-color="#0f172a"/>
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="36" fill="url(#g_child)"/>
      <circle cx="64" cy="50" r="18" fill="#e0f2fe"/>
      <path d="M34 108 C34 88, 48 80, 64 80 C80 80, 94 88, 94 108 Z" fill="#e0f2fe"/>
    </svg>
  `)}`,
  huf: `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
      <defs>
        <linearGradient id="g_huf" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#725c00"/>
          <stop offset="100%" stop-color="#544300"/>
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="36" fill="url(#g_huf)"/>
      <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="34" font-weight="900" fill="#fef08a" letter-spacing="-0.5">HUF</text>
    </svg>
  `)}`
};

export const DEFAULT_FAMILY_MEMBERS = [
  {
    id: 'owner_cm',
    name: 'Chinmaya Atreya',
    relationship: 'Self',
    is_primary: 1,
    age: 35,
    pan: 'ABCDE1234F',
    email: 'chinmaya@mycfo.app',
    phone: '+91 98765 43210'
  },
  {
    id: 'owner_sunita',
    name: 'Sunita Atreya',
    relationship: 'Spouse',
    is_primary: 0,
    age: 33,
    pan: 'FGHIJ5678K',
    email: 'sunita@mycfo.app',
    phone: '+91 98765 43211'
  },
  {
    id: 'owner_aarav',
    name: 'Aarav Atreya',
    relationship: 'Child',
    is_primary: 0,
    age: 8,
    occupation: 'Student / Minor',
    riskProfile: 'Growth / Aggressive',
    taxRegime: 'Clubbed with Parent (Sec 64(1A))'
  },
  {
    id: 'owner_anita',
    name: 'Anita Atreya',
    relationship: 'Parent',
    is_primary: 0,
    age: 62,
    pan: 'KLMNO9012P'
  },
  {
    id: 'owner_huf',
    name: 'Atreya Family HUF',
    relationship: 'HUF',
    is_primary: 0,
    pan: 'AABCA1234H'
  }
];

const getStoredGooglePicture = () => {
  try {
    if (typeof localStorage !== 'undefined') {
      const profileStr = localStorage.getItem('mycfo_google_user_profile') || localStorage.getItem('mycfo_active_google_profile');
      if (profileStr) {
        const parsed = JSON.parse(profileStr);
        if (parsed?.picture) return parsed.picture;
      }
    }
  } catch {}
  return null;
};

/**
 * Universal Avatar Resolver that checks:
 * 1. Explicit photo / avatar on the member object
 * 2. Owner record in DB matching member ID or Name
 * 3. Google OAuth profile picture for primary user
 * 4. Relationship & name heuristic fallback
 */
export const getFamilyAvatar = (memberOrIdOrName) => {
  const dbOwners = (typeof DB !== 'undefined' && DB.get) ? (DB.get('owners') || []) : [];
  const primaryOwner = dbOwners.find(o => o.is_primary) || dbOwners[0] || null;
  const googlePic = getStoredGooglePicture();

  // If nothing passed or empty, resolve to primary user / profile
  if (!memberOrIdOrName) {
    if (primaryOwner?.photo) return primaryOwner.photo;
    if (primaryOwner?.avatar && !Object.values(DEFAULT_AVATARS).includes(primaryOwner.avatar)) return primaryOwner.avatar;
    if (primaryOwner?.profileImage) return primaryOwner.profileImage;
    if (googlePic) return googlePic;
    
    // Check family_office_profile
    const officeProfile = (typeof DB !== 'undefined' && DB.get) ? (DB.get('family_office_profile') || []) : [];
    const prof = Array.isArray(officeProfile) ? officeProfile[0] : officeProfile;
    if (prof?.photo) return prof.photo;
    if (prof?.avatar && !Object.values(DEFAULT_AVATARS).includes(prof.avatar)) return prof.avatar;

    const primaryName = primaryOwner?.name || DB.getCurrentUser() || 'CFO Executive';
    return generateInitialsAvatarSvg(primaryName, 'Self');
  }

  // If passed an object
  if (typeof memberOrIdOrName === 'object') {
    if (memberOrIdOrName.photo) return memberOrIdOrName.photo;

    // Check by ID in DB owners first before falling back to default/stale avatar
    const matchId = memberOrIdOrName.id || memberOrIdOrName.owner_id || memberOrIdOrName.ownerId;
    if (matchId) {
      const found = dbOwners.find(o => String(o.id).toLowerCase() === String(matchId).toLowerCase());
      if (found?.photo) return found.photo;
      if (found?.avatar && !Object.values(DEFAULT_AVATARS).includes(found.avatar)) return found.avatar;
      if (found?.profileImage) return found.profileImage;
      if (found?.is_primary && googlePic) return googlePic;
    }

    if (memberOrIdOrName.avatar && !Object.values(DEFAULT_AVATARS).includes(memberOrIdOrName.avatar)) {
      return memberOrIdOrName.avatar;
    }
    if (memberOrIdOrName.profileImage) return memberOrIdOrName.profileImage;

    // If nested owner object
    if (memberOrIdOrName.owner && typeof memberOrIdOrName.owner === 'object') {
      const nested = getFamilyAvatar(memberOrIdOrName.owner);
      if (nested) return nested;
    }

    // Check by name or ownerName in DB owners
    const targetName = (memberOrIdOrName.name || memberOrIdOrName.ownerName || '').toLowerCase().trim();
    if (targetName) {
      // 1. Exact match
      let found = dbOwners.find(o => (o.name || '').toLowerCase().trim() === targetName);
      if (!found) {
        // 2. Partial / First name match
        const firstName = targetName.split(' ')[0];
        found = dbOwners.find(o => {
          const oName = (o.name || '').toLowerCase().trim();
          return oName === firstName || oName.startsWith(firstName + ' ') || firstName.startsWith(oName);
        });
      }
      if (found?.photo) return found.photo;
      if (found?.avatar && !Object.values(DEFAULT_AVATARS).includes(found.avatar)) return found.avatar;
      if (found?.profileImage) return found.profileImage;
      if (found?.is_primary && googlePic) return googlePic;
    }

    // If marked primary or self
    if (memberOrIdOrName.is_primary || (memberOrIdOrName.relationship || '').toLowerCase() === 'self') {
      if (primaryOwner?.photo) return primaryOwner.photo;
      if (primaryOwner?.avatar && !Object.values(DEFAULT_AVATARS).includes(primaryOwner.avatar)) return primaryOwner.avatar;
      if (primaryOwner?.profileImage) return primaryOwner.profileImage;
      if (googlePic) return googlePic;
    }

    const rel = (memberOrIdOrName.relationship || '').toLowerCase();
    const name = memberOrIdOrName.name || targetName;

    if (name) {
      return generateInitialsAvatarSvg(name, rel || 'Member');
    }

    if (rel.includes('huf')) return DEFAULT_AVATARS.huf;
    if (rel.includes('spouse') || rel.includes('wife') || rel.includes('mother')) return DEFAULT_AVATARS.female;
    if (rel.includes('child') || rel.includes('son') || rel.includes('daughter')) return DEFAULT_AVATARS.child;
    return DEFAULT_AVATARS.male;
  }

  // If passed a string ID, Name, or Role
  const str = String(memberOrIdOrName).trim();
  const lower = str.toLowerCase();

  // If "primary", "self", "me", "main", "user", "profile", "admin", "head"
  if (['primary', 'self', 'me', 'main', 'user', 'profile', 'admin', 'head'].includes(lower)) {
    if (primaryOwner?.photo) return primaryOwner.photo;
    if (primaryOwner?.avatar && !Object.values(DEFAULT_AVATARS).includes(primaryOwner.avatar)) return primaryOwner.avatar;
    if (primaryOwner?.profileImage) return primaryOwner.profileImage;
    if (googlePic) return googlePic;
  }
  
  // Try match by ID
  const byId = dbOwners.find(o => String(o.id).toLowerCase() === lower);
  if (byId?.photo) return byId.photo;
  if (byId?.avatar && !Object.values(DEFAULT_AVATARS).includes(byId.avatar)) return byId.avatar;
  if (byId?.profileImage) return byId.profileImage;
  if (byId?.is_primary && googlePic) return googlePic;

  // Try exact match by name
  const byName = dbOwners.find(o => (o.name || '').toLowerCase().trim() === lower);
  if (byName?.photo) return byName.photo;
  if (byName?.avatar && !Object.values(DEFAULT_AVATARS).includes(byName.avatar)) return byName.avatar;
  if (byName?.profileImage) return byName.profileImage;
  if (byName?.is_primary && googlePic) return googlePic;

  // Try first name / prefix match by name
  const firstName = lower.split(' ')[0];
  const byFirstName = dbOwners.find(o => {
    const oName = (o.name || '').toLowerCase().trim();
    return oName === firstName || oName.startsWith(firstName + ' ') || (firstName.length > 3 && oName.includes(firstName));
  });
  if (byFirstName?.photo) return byFirstName.photo;
  if (byFirstName?.avatar && !Object.values(DEFAULT_AVATARS).includes(byFirstName.avatar)) return byFirstName.avatar;
  if (byFirstName?.profileImage) return byFirstName.profileImage;
  if (byFirstName?.is_primary && googlePic) return googlePic;

  return generateInitialsAvatarSvg(str, lower.includes('huf') ? 'HUF' : 'Member');
};

/**
 * Restore or Seed all 5 family members into the database
 */
export const restoreAllFamilyMembers = async () => {
  const currentOwners = (typeof DB !== 'undefined' && DB.get) ? (DB.get('owners') || []) : [];
  
  // Preserve existing photos or details if any
  const merged = DEFAULT_FAMILY_MEMBERS.map(def => {
    const existing = currentOwners.find(o => 
      String(o.id) === String(def.id) || 
      (o.name && o.name.toLowerCase().trim() === def.name.toLowerCase().trim()) ||
      (def.is_primary && o.is_primary)
    );
    if (existing) {
      return {
        ...def,
        ...existing,
        id: existing.id || def.id,
        name: existing.name || def.name,
        photo: existing.photo || existing.avatar || def.photo || '',
        avatar: existing.avatar || existing.photo || def.avatar || ''
      };
    }
    return def;
  });

  // Also retain any extra custom members user created
  currentOwners.forEach(o => {
    if (!merged.some(m => String(m.id) === String(o.id) || (m.name && m.name.toLowerCase().trim() === (o.name || '').toLowerCase().trim()))) {
      merged.push(o);
    }
  });

  await DB.set('owners', merged);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mycfo:owners-updated', { detail: merged }));
    window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
  }
  return merged;
};

