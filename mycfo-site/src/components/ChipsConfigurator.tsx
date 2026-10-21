/**
 * MyCFO V10.0 Asset Module Chips Configurator (Chapter III)
 * Borrowing EnduroSat chip selectors and Second Ride interactive module toggling.
 */

import React from 'react';
import { useAppStore } from '../state/store';
import { ASSET_MODULES } from '../content/claims';
import { playBoltClick } from '../lib/audio';

export const ChipsConfigurator: React.FC = () => {
  const activeModules = useAppStore((state) => state.activeModules);
  const toggleModule = useAppStore((state) => state.toggleModule);
  const soundEnabled = useAppStore((state) => state.soundEnabled);

  const handleToggle = (id: string) => {
    playBoltClick(soundEnabled);
    toggleModule(id);
  };

  const countActive = activeModules.length;

  return (
    <div
      className="glass-panel iridescent-border interactive-content"
      style={{
        padding: 'var(--space-2xl) var(--space-xl)',
        marginTop: 'var(--space-xl)',
        maxWidth: '980px',
        marginInline: 'auto',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <span className="text-mono-xs" style={{ textTransform: 'uppercase', color: 'var(--color-brand-mint)', fontWeight: 700 }}>
            SOVEREIGN ASSET COVERAGE
          </span>
          <h3 style={{ fontSize: 'var(--font-size-h3)', color: 'var(--color-brand-obsidian)', marginTop: '0.25rem' }}>
            Configure What MyCFO Tracks
          </h3>
        </div>

        {/* Counter Badge */}
        <div
          style={{
            fontFamily: 'var(--font-family-mono)',
            fontSize: '0.85rem',
            padding: '0.45rem 1rem',
            borderRadius: 'var(--radius-full)',
            background: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            color: 'var(--color-brand-obsidian)',
            fontWeight: 700,
          }}
        >
          MODULES ACTIVE: <span style={{ color: 'var(--color-brand-mint)' }}>{countActive}</span> / 12
        </div>
      </div>

      {/* 12 Interactive Module Chips Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: '0.65rem',
        }}
      >
        {ASSET_MODULES.map((mod) => {
          const isActive = activeModules.includes(mod.id);
          return (
            <button
              key={mod.id}
              onClick={() => handleToggle(mod.id)}
              className="interactive-target"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.65rem 0.85rem',
                borderRadius: 'var(--radius-sm)',
                border: isActive ? '1.5px solid var(--color-brand-mint)' : '1px solid rgba(0, 69, 50, 0.12)',
                background: isActive ? 'rgba(240, 253, 244, 0.9)' : 'rgba(255, 255, 255, 0.65)',
                boxShadow: isActive ? '0 4px 15px -3px rgba(16, 185, 129, 0.2)' : 'none',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'all 0.2s ease',
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: 'var(--font-family-display)',
                    fontSize: '0.825rem',
                    fontWeight: 600,
                    color: isActive ? 'var(--color-brand-obsidian)' : 'var(--color-ink-muted)',
                  }}
                >
                  {mod.name}
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-family-mono)',
                    fontSize: '0.65rem',
                    color: 'var(--color-brand-mint)',
                  }}
                >
                  {mod.illustrativeValue}{' '}
                  <span style={{ fontSize: '0.55rem', opacity: 0.6 }}>(illustrative)</span>
                </div>
              </div>

              {/* Status Indicator Dot */}
              <div
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: isActive ? 'var(--color-brand-mint)' : '#CBD5E1',
                  boxShadow: isActive ? '0 0 8px var(--color-brand-mint)' : 'none',
                }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
};
