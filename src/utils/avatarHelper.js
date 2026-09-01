// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Universal Avatar & Family Members Management Helper
// ═══════════════════════════════════════════════════════════════════════════════

import { DB } from './db';

export const DEFAULT_AVATARS = {
  female: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBUJbD8qiXYFDCdcW5nOAo93BY8Sa2lQ94I-8xRPtK9xh7QJKhc7xepsAkanl4tUvOgf_Bd3hKqqZzHmjAO_4iWdW2dZ9gQF-xwimpn5iHx30ABV-wdZ9hekYvbtNys5twN7eVfizMbcKb3gQjYl9vporkCriNo6_dYMMdujabId2fEJnU5XHRRTeG3Wbu0DS_H0PijlgH7atGvkHqhwU9TR33ZoBxx7Bto2PAlhNzASQk51NeJXwObLnFTBQVFWWLsLZ9Q69_thZVR',
  child: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCDGhE1Tn2RykUWcxXElYXkx4bhao-IV7pudIeepbG51xDUfsYqjApFj4rFg0gUcTiZxNyiR4m36knHAfeeS4-QWSYWx6_6B_-i99i4kSItyM97NieepL0Q7qerMKzGoAM-FBLJ_k6JxOPgaJj1o44UW0k7gOnmS7Mhr_QdG9OBCg-MmPGK8cPhQ5zpdNYQnGOkYw5hn1kosvs4KKUT5RDYtEw0jzjzYO-sh-aW66H_cGvlj5pxywUQflUUfJdm_wnOlbUTAxsGR_vC',
  male: 'https://lh3.googleusercontent.com/aida-public/AB6AXuD83rQxVvuyTDT1GdfA8FWPVO2-ivIByWZRp3glN0R8tisQDQYSi8iTS8ymplT2SU6nHJaEEIkjTX9F-LBfnKSqys3mbggquevdbnaFsqZIn9uph0MgkOX2lWbcRtzr-52Jjq5Kam0lGLHWWA2YGm3-mV3SJJdzt_Y6_gZcZXV80ilC1XDjX8qm-zB3c-863_rTF9JwpNp5laK5VCD_m4KWpc3tXIcVpUlvIyQeKSszTm7lPoNim-9OWz4ViZlfvTwX3wq6QUr_iD6A',
  huf: 'https://lh3.googleusercontent.com/aida-public/AB6AXuA-K50Ak3YEIfjdwjVCwp1_FVojQc7me30qlnTNLvD4-0WNiKpGOyoK_kLdLtd4z5q7WqvyLpLjhKBt_WfTXxlvTa_yPFbeZifC0HinZ3gzz0ooxPGJHuLHeS-4fMXAuA8mJ5KAulJeqiQECYGqIoC_OIwrv-3C8yN8oYAOaX7atv1hWisRPnuMYS7kb3ZxDimMRoiUdrinRBhlAIyBt_QRIi-uCRbwJymBw8602FIDGL5S03Yu1-Dw8Pp1YnZBmmR6uK0YJeYiMaf8'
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
    age: 8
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

/**
 * Universal Avatar Resolver that checks:
 * 1. Explicit photo / avatar on the member object
 * 2. Owner record in DB matching member ID or Name
 * 3. Relationship & name heuristic fallback
 */
export const getFamilyAvatar = (memberOrIdOrName) => {
  const dbOwners = (typeof DB !== 'undefined' && DB.get) ? (DB.get('owners') || []) : [];
  const primaryOwner = dbOwners.find(o => o.is_primary) || dbOwners[0] || null;

  // If nothing passed or empty, resolve to primary user / profile
  if (!memberOrIdOrName) {
    if (primaryOwner?.photo) return primaryOwner.photo;
    if (primaryOwner?.avatar) return primaryOwner.avatar;
    if (primaryOwner?.profileImage) return primaryOwner.profileImage;
    
    // Check family_office_profile
    const officeProfile = (typeof DB !== 'undefined' && DB.get) ? (DB.get('family_office_profile') || []) : [];
    const prof = Array.isArray(officeProfile) ? officeProfile[0] : officeProfile;
    if (prof?.photo) return prof.photo;
    if (prof?.avatar) return prof.avatar;

    return DEFAULT_AVATARS.male;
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
    }

    // If marked primary or self
    if (memberOrIdOrName.is_primary || (memberOrIdOrName.relationship || '').toLowerCase() === 'self') {
      if (primaryOwner?.photo) return primaryOwner.photo;
      if (primaryOwner?.avatar && !Object.values(DEFAULT_AVATARS).includes(primaryOwner.avatar)) return primaryOwner.avatar;
      if (primaryOwner?.profileImage) return primaryOwner.profileImage;
    }

    if (memberOrIdOrName.avatar) return memberOrIdOrName.avatar;

    const rel = (memberOrIdOrName.relationship || '').toLowerCase();
    const name = targetName;

    if (rel.includes('huf') || name.includes('huf')) return DEFAULT_AVATARS.huf;
    if (rel.includes('spouse') || rel.includes('wife') || name.includes('sunita') || name.includes('sarah') || name.includes('anita') || name.includes('priya') || name.includes('mother') || name.includes('mom')) {
      return DEFAULT_AVATARS.female;
    }
    if (rel.includes('child') || rel.includes('son') || rel.includes('daughter') || rel.includes('kid') || name.includes('aarav') || name.includes('rahul')) {
      return DEFAULT_AVATARS.child;
    }
    return DEFAULT_AVATARS.male;
  }

  // If passed a string ID, Name, or Role
  const str = String(memberOrIdOrName).trim();
  const lower = str.toLowerCase();

  // If "primary", "self", "me", "main", "user", "profile", "admin", "head"
  if (['primary', 'self', 'me', 'main', 'user', 'profile', 'admin', 'head'].includes(lower)) {
    if (primaryOwner?.photo) return primaryOwner.photo;
    if (primaryOwner?.avatar) return primaryOwner.avatar;
    if (primaryOwner?.profileImage) return primaryOwner.profileImage;
  }
  
  // Try match by ID
  const byId = dbOwners.find(o => String(o.id).toLowerCase() === lower);
  if (byId?.photo) return byId.photo;
  if (byId?.avatar) return byId.avatar;
  if (byId?.profileImage) return byId.profileImage;

  // Try exact match by name
  const byName = dbOwners.find(o => (o.name || '').toLowerCase().trim() === lower);
  if (byName?.photo) return byName.photo;
  if (byName?.avatar) return byName.avatar;
  if (byName?.profileImage) return byName.profileImage;

  // Try first name / prefix match by name
  const firstName = lower.split(' ')[0];
  const byFirstName = dbOwners.find(o => {
    const oName = (o.name || '').toLowerCase().trim();
    return oName === firstName || oName.startsWith(firstName + ' ') || (firstName.length > 3 && oName.includes(firstName));
  });
  if (byFirstName?.photo) return byFirstName.photo;
  if (byFirstName?.avatar) return byFirstName.avatar;
  if (byFirstName?.profileImage) return byFirstName.profileImage;

  if (lower.includes('huf')) return DEFAULT_AVATARS.huf;
  if (lower.includes('spouse') || lower.includes('wife') || lower.includes('sunita') || lower.includes('sarah') || lower.includes('anita') || lower.includes('priya') || lower.includes('mother') || lower.includes('mom')) {
    return DEFAULT_AVATARS.female;
  }
  if (lower.includes('child') || lower.includes('son') || lower.includes('daughter') || lower.includes('kid') || lower.includes('aarav') || lower.includes('rahul')) {
    return DEFAULT_AVATARS.child;
  }
  return DEFAULT_AVATARS.male;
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
