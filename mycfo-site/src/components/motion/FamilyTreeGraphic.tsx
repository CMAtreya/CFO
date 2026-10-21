/**
 * MyCFO V10.0 Motion Graphic: Multi-Generational Family Vault Tree
 * SVG genealogical node tree showing physical SQLite enclave isolation per family member.
 */

import React, { useState } from 'react';

export const FamilyTreeGraphic: React.FC = () => {
  const [selectedNode, setSelectedNode] = useState<string>('patriarch');

  const nodes = [
    { id: 'patriarch', title: 'Gen 1: Patriarch & Matriarch', role: 'Master Consolidated Vault', netWorth: '₹ 18.42 Cr', color: '#004532' },
    { id: 'sibling1', title: 'Gen 2: Executive (Child 1)', role: 'Isolated SQLite Enclave', netWorth: '₹ 4.80 Cr', color: '#00674E' },
    { id: 'sibling2', title: 'Gen 2: Doctor (Child 2)', role: 'Isolated SQLite Enclave', netWorth: '₹ 3.25 Cr', color: '#00674E' },
    { id: 'trust', title: 'Gen 3: Minor Education Escrow', role: 'Conditional Trust Release', netWorth: '₹ 1.50 Cr', color: '#10B981' },
  ];

  return (
    <div
      className="glass-panel iridescent-border golden-card"
      style={{
        width: '100%',
        position: 'relative',
        overflow: 'hidden',
        background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.95), rgba(240, 253, 244, 0.9))',
        boxShadow: 'var(--shadow-elevated)',
        padding: 'var(--space-md)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
          <span className="text-mono-xs" style={{ fontWeight: 700, color: '#004532' }}>
            MULTI-GENERATIONAL VAULT ENCLAVES
          </span>
        </div>
        <span
          style={{
            fontFamily: 'var(--font-family-mono)',
            fontSize: '0.68rem',
            padding: '0.2rem 0.55rem',
            background: 'rgba(0, 69, 50, 0.08)',
            borderRadius: 'var(--radius-full)',
            color: '#00674E',
            fontWeight: 600,
          }}
        >
          SEPARATE SQLITE DIRS
        </span>
      </div>

      {/* SVG Tree Graph */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', margin: 'auto 0' }}>
        {nodes.map((node) => {
          const isSelected = selectedNode === node.id;
          return (
            <div
              key={node.id}
              onClick={() => setSelectedNode(node.id)}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0.5rem 0.85rem',
                borderRadius: 'var(--radius-sm)',
                background: isSelected ? 'rgba(0, 69, 50, 0.92)' : 'rgba(255, 255, 255, 0.85)',
                color: isSelected ? '#FFFFFF' : 'var(--color-ink-primary)',
                border: isSelected ? '1px solid #10B981' : '1px solid rgba(0, 69, 50, 0.08)',
                cursor: 'pointer',
                transform: isSelected ? 'scale(1.02)' : 'scale(1)',
                transition: 'all 0.25s ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: isSelected ? '#34D399' : '#00674E',
                    boxShadow: isSelected ? '0 0 8px #34D399' : 'none',
                  }}
                />
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, fontFamily: 'var(--font-family-mono)' }}>
                    {node.title}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: isSelected ? '#A7F3D0' : 'var(--color-ink-muted)' }}>
                    {node.role}
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span
                  style={{
                    fontFamily: 'var(--font-family-mono)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: isSelected ? '#34D399' : '#004532',
                  }}
                >
                  {node.netWorth}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Audit Pill */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(0, 69, 50, 0.1)', paddingTop: '0.45rem' }}>
        <span className="text-mono-xs" style={{ color: '#00674E', fontWeight: 600 }}>
          ZERO CROSS-USER LEAKAGE
        </span>
        <span className="text-mono-xs" style={{ color: '#10B981', fontWeight: 700 }}>
          LOCAL ENCLAVE ISOLATION
        </span>
      </div>
    </div>
  );
};
