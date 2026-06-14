import { useEffect, useMemo, useRef, useState } from 'react';
import { DB } from '../utils/db';
import { fmtCurr } from '../utils/formatters';
import { theme } from '../utils/constants';

const avatarPalette = ['#e9c349', '#3ce36a', '#c9c6c5', '#7db7ff', '#ff8a80', '#b388ff'];

const getInitials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'FM';

const hashToPaletteIndex = (value = '') => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  return hash % avatarPalette.length;
};

const MemberAvatar = ({ member, size = 88 }) => {
  const initials = getInitials(member.name);
  const fallbackColor = avatarPalette[hashToPaletteIndex(member.name || member.id || '')];

  return member.photo ? (
    <img
      src={member.photo}
      alt={member.name}
      style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', border: '2px solid rgba(255,255,255,0.1)' }}
    />
  ) : (
    <div style={{
      width: size,
      height: size,
      borderRadius: '50%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: `linear-gradient(135deg, ${fallbackColor}33, ${fallbackColor}88)`,
      color: '#fff',
      fontWeight: 800,
      fontSize: Math.max(16, Math.round(size / 3.6)),
      border: '1px solid rgba(255,255,255,0.08)',
      boxShadow: '0 16px 40px rgba(0,0,0,0.25)',
    }}>
      {initials}
    </div>
  );
};

export default function ProfilePage({ owners = [], setOwners, onNavigateToSection }) {
  const fileInputRefs = useRef({});
  const [editingId, setEditingId] = useState(null);

  const primaryMember = useMemo(() => owners.find((owner) => owner.is_primary) || owners[0] || null, [owners]);
  const relationshipCounts = useMemo(() => {
    const counts = new Map();
    owners.forEach((owner) => counts.set(owner.relationship || 'Other', (counts.get(owner.relationship || 'Other') || 0) + 1));
    return [...counts.entries()].map(([label, value]) => ({ label, value }));
  }, [owners]);

  const photoCoverage = owners.length
    ? Math.round((owners.filter((owner) => owner.photo).length / owners.length) * 100)
    : 0;

  const updateOwner = (ownerId, patch) => {
    const updated = owners.map((owner) => (owner.id === ownerId ? { ...owner, ...patch } : owner));
    DB.set('owners', updated);
    setOwners(updated);
  };

  const handlePhotoUpload = (ownerId, file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateOwner(ownerId, { photo: String(reader.result || '') });
      setEditingId(null);
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!editingId) return;
    fileInputRefs.current[editingId]?.click();
  }, [editingId]);

  const ringGradient = `linear-gradient(135deg, ${theme.accent} 0%, ${theme.accentGreen} 100%)`;

  return (
    <div style={{ display: 'grid', gap: 24, paddingBottom: 40 }}>
      <section style={{
        background: 'linear-gradient(135deg, rgba(36,43,45,0.95) 0%, rgba(22,29,31,0.96) 100%)',
        border: '1px solid rgba(142,145,146,0.15)',
        borderRadius: 24,
        padding: 24,
        boxShadow: '0 30px 80px rgba(0,0,0,0.28)',
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1.5fr) minmax(320px, 0.9fr)',
        gap: 24,
        alignItems: 'center',
      }}>
        <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', padding: 8, borderRadius: '50%', background: ringGradient }}>
            <div style={{ padding: 6, borderRadius: '50%', background: theme.bg }}>
              <MemberAvatar member={primaryMember || { name: 'Family Profile' }} size={112} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.18em', color: theme.textMuted, fontWeight: 700, marginBottom: 8 }}>
              Family Profile
            </div>
            <h1 className="page-title" style={{ fontSize: 34, marginBottom: 10 }}>
              {primaryMember?.name || 'Family members will appear here'}
            </h1>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              {primaryMember && <span className="badge badge-gold">Primary member</span>}
              {primaryMember && <span className="badge badge-blue">{primaryMember.relationship || 'Other'}</span>}
              <span className="badge" style={{ background: `${theme.accentGreen}22`, color: theme.accentGreen }}>Auto-filled from members data</span>
            </div>
            <p style={{ maxWidth: 640, color: theme.textMuted, fontSize: 14, lineHeight: 1.8 }}>
              This page is driven by your family members list. Names, relationships, and primary ownership are pulled automatically, while profile photos can be added per member without manual re-entry.
            </p>
            <div style={{ display: 'flex', gap: 12, marginTop: 18, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={() => onNavigateToSection?.('dashboard')}>Back to dashboard</button>
              <button className="btn btn-secondary" onClick={() => document.getElementById('profile-members')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                View members
              </button>
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          {[
            { label: 'Family members', value: owners.length || 0 },
            { label: 'Primary holders', value: owners.filter((owner) => owner.is_primary).length || 0 },
            { label: 'Photos added', value: owners.filter((owner) => owner.photo).length || 0 },
            { label: 'Photo coverage', value: `${photoCoverage}%` },
          ].map((item) => (
            <div key={item.label} style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 18, padding: 16 }}>
              <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.1em', color: theme.textMuted, marginBottom: 8 }}>{item.label}</div>
              <div className="syne" style={{ fontSize: 22, color: theme.text, fontWeight: 700 }}>{item.value}</div>
            </div>
          ))}
        </div>
      </section>

      <section style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.1fr) minmax(320px, 0.8fr)', gap: 24 }}>
        <div id="profile-members" style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 20, padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
            <div>
              <h2 className="page-card-title" style={{ marginBottom: 4 }}>Family members</h2>
              <p className="page-subtitle">Photos, relationship labels, and primary status are kept in sync with the members table.</p>
            </div>
            <button className="btn btn-secondary" onClick={() => onNavigateToSection?.('owners')}>Open members editor</button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
            {owners.map((owner) => (
              <article key={owner.id} style={{
                background: 'linear-gradient(180deg, rgba(26,33,35,0.95), rgba(18,23,25,0.95))',
                border: `1px solid ${owner.is_primary ? theme.accentGold : theme.border}`,
                borderRadius: 18,
                padding: 18,
                position: 'relative',
                overflow: 'hidden',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                  <MemberAvatar member={owner} size={72} />
                  <div style={{ textAlign: 'right' }}>
                    {!!owner.is_primary && <span className="badge badge-gold">Primary</span>}
                  </div>
                </div>
                <h3 className="page-card-title" style={{ marginBottom: 6 }}>{owner.name || 'Unnamed member'}</h3>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                  <span className="badge badge-blue">{owner.relationship || 'Other'}</span>
                  <span className="badge" style={{ background: `${theme.accent}18`, color: theme.accent }}>Family-linked</span>
                </div>
                <div style={{ fontSize: 13, color: theme.textMuted, lineHeight: 1.7, marginBottom: 14 }}>
                  Auto-generated member profile. Add a photo to personalize this card without retyping any member details.
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => setEditingId(owner.id)}>Upload photo</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => updateOwner(owner.id, { is_primary: owner.is_primary ? 0 : 1 })}>
                    {owner.is_primary ? 'Unset primary' : 'Set primary'}
                  </button>
                </div>
                <input
                  ref={(node) => {
                    if (node) fileInputRefs.current[owner.id] = node;
                  }}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(event) => handlePhotoUpload(owner.id, event.target.files?.[0])}
                />
              </article>
            ))}
            {!owners.length && (
              <div className="empty-state" style={{ gridColumn: '1 / -1' }}>
                <div className="empty-icon">👤</div>
                <div className="empty-text">Family members will show up here automatically</div>
                <div className="empty-sub">Add members in the Members section and their profile cards will appear here.</div>
              </div>
            )}
          </div>
        </div>

        <aside style={{ display: 'grid', gap: 16 }}>
          <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 20, padding: 20 }}>
            <h3 className="page-card-title" style={{ marginBottom: 14 }}>Relationship mix</h3>
            <div style={{ display: 'grid', gap: 12 }}>
              {relationshipCounts.length ? relationshipCounts.map((item) => (
                <div key={item.label}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 8 }}>
                    <span style={{ color: theme.text }}>{item.label}</span>
                    <span style={{ color: theme.textMuted }}>{item.value}</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: theme.surfaceAlt, overflow: 'hidden' }}>
                    <div style={{ width: `${Math.max(12, (item.value / owners.length) * 100)}%`, height: '100%', borderRadius: 999, background: theme.accent }} />
                  </div>
                </div>
              )) : <div style={{ color: theme.textMuted, fontSize: 13 }}>No relationship data yet.</div>}
            </div>
          </div>

          <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 20, padding: 20 }}>
            <h3 className="page-card-title" style={{ marginBottom: 12 }}>Dynamic profile notes</h3>
            <ul style={{ marginLeft: 18, color: theme.textMuted, lineHeight: 1.8, fontSize: 13 }}>
              <li>Profile content comes from the family members table automatically.</li>
              <li>Photo uploads are optional and can be added per member when available.</li>
              <li>Primary member status is shown prominently and can be toggled inline.</li>
              <li>The page is designed to reduce repeated manual entry while keeping the data editable.</li>
            </ul>
          </div>
        </aside>
      </section>
    </div>
  );
}