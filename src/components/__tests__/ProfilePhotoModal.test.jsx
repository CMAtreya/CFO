import { describe, it, expect, beforeEach } from 'vitest';
import { DB } from '../../utils/db';
import { getFamilyAvatar } from '../../utils/avatarHelper';

// Node environment localStorage polyfill for vitest
if (typeof globalThis.localStorage === 'undefined') {
  let store = {};
  globalThis.localStorage = {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { store = {}; }
  };
}

describe('Profile Photo and Avatar Engine', () => {
  beforeEach(() => {
    globalThis.localStorage.clear();
    DB.clearMemoryCache();
  });

  it('returns default avatar URL when no custom photo is provided', () => {
    const memberSelf = { id: 'o1', name: 'Chinmaya', relationship: 'Self' };
    const avatar = getFamilyAvatar(memberSelf);
    expect(avatar).toContain('http');

    const memberSpouse = { id: 'o2', name: 'Anita', relationship: 'Spouse' };
    const avatarSpouse = getFamilyAvatar(memberSpouse);
    expect(avatarSpouse).toContain('http');
  });

  it('prioritizes custom uploaded / camera captured photo over defaults', () => {
    const customPhoto = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD...';
    const member = {
      id: 'o1',
      name: 'Chinmaya',
      relationship: 'Self',
      photo: customPhoto
    };
    expect(getFamilyAvatar(member)).toBe(customPhoto);

    const memberWithAvatar = {
      id: 'o2',
      name: 'Spouse',
      relationship: 'Spouse',
      avatar: customPhoto
    };
    expect(getFamilyAvatar(memberWithAvatar)).toBe(customPhoto);
  });

  it('persists and updates member photo in DB owners collection', async () => {
    const initialOwners = [
      { id: 'owner_1', name: 'Chinmaya', relationship: 'Self', is_primary: true, photo: '' },
      { id: 'owner_2', name: 'Sarah', relationship: 'Spouse', is_primary: false, photo: '' }
    ];
    await DB.set('owners', initialOwners);

    const newPhoto = 'data:image/jpeg;base64,camera_snapshot_base64_payload';
    const updated = initialOwners.map(o => o.id === 'owner_1' ? { ...o, photo: newPhoto, avatar: newPhoto } : o);
    await DB.set('owners', updated);

    const loaded = DB.get('owners');
    expect(loaded[0].photo).toBe(newPhoto);
    expect(getFamilyAvatar(loaded[0])).toBe(newPhoto);
    expect(loaded[1].photo).toBe('');
  });

  it('preserves chosen profile picture across memory cache clears and app reloads until changed', async () => {
    DB.setCurrentUser('chinmaya_user');
    const memberPhoto = 'data:image/jpeg;base64,persistent_avatar_base64_string';
    const ownersData = [
      { id: 'owner_cm', name: 'Chinmaya Atreya', relationship: 'Self', is_primary: 1, photo: memberPhoto, avatar: memberPhoto }
    ];
    await DB.set('owners', ownersData);

    // Simulate page refresh / restart (cache cleared)
    DB.clearMemoryCache();
    DB.setCurrentUser('chinmaya_user');

    const reloadedOwners = DB.get('owners');
    expect(reloadedOwners).toHaveLength(1);
    expect(reloadedOwners[0].photo).toBe(memberPhoto);
    expect(reloadedOwners[0].avatar).toBe(memberPhoto);
    expect(getFamilyAvatar(reloadedOwners[0])).toBe(memberPhoto);
    expect(getFamilyAvatar(null)).toBe(memberPhoto); // Resolves primary profile photo
  });
});
