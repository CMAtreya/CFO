/**
 * MyCFO V10.0 Sovereign Glass Pill Badges
 */

import React from 'react';

interface GlassPillProps {
  label: string;
  metric?: string;
  variant?: 'default' | 'emerald' | 'amber';
  icon?: React.ReactNode;
}

export const GlassPill: React.FC<GlassPillProps> = ({
  label,
  metric,
  variant = 'default',
  icon,
}) => {
  const isEmerald = variant === 'emerald';

  return (
    <div
      className={`glass-pill ${isEmerald ? 'glass-pill-emerald' : ''} interactive-target`}
      style={{
        transition: 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.25s ease',
      }}
    >
      <span className="glass-pill-dot" />
      {icon && <span style={{ display: 'inline-flex', marginRight: 4 }}>{icon}</span>}
      <span style={{ fontWeight: 600 }}>{label}</span>
      {metric && (
        <span
          style={{
            color: 'var(--color-brand-mint)',
            fontWeight: 700,
            paddingLeft: '0.25rem',
            borderLeft: '1px solid rgba(0, 69, 50, 0.15)',
          }}
        >
          {metric}
        </span>
      )}
    </div>
  );
};
