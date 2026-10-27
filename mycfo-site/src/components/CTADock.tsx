/**
 * MyCFO V10.0 Floating CTA Dock
 * Aerodynamic floating glass pill with live release metadata, SHA-512 verification,
 * and system requirements popover.
 */

import React, { useEffect, useState } from 'react';
import { useAppStore } from '../state/store';
import {
  fetchLatestRelease,
  isWindowsOS,
  formatBytes,
  generatePowerShellVerification,
} from '../lib/release';
import { SYSTEM_REQUIREMENTS, CORE_CLAIMS } from '../content/claims';

export const CTADock: React.FC = () => {
  const isLoaded = useAppStore((state) => state.isLoaded);
  const releaseData = useAppStore((state) => state.releaseData);
  const setReleaseData = useAppStore((state) => state.setReleaseData);
  const isPopoverOpen = useAppStore((state) => state.isPopoverOpen);
  const setIsPopoverOpen = useAppStore((state) => state.setIsPopoverOpen);

  const [isWindows, setIsWindows] = useState(true);
  const [copiedHash, setCopiedHash] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    setIsWindows(isWindowsOS());

    fetchLatestRelease().then((data) => {
      setReleaseData(data);
    });
  }, [setReleaseData]);

  if (!isLoaded) return null;

  const version = releaseData?.version || '10.1.0';
  const sizeFormatted = releaseData ? formatBytes(releaseData.sizeBytes) : '120.8 MB';
  const downloadUrl = releaseData?.url || 'https://github.com/CMAtreya/MyCFO-Releases/releases/latest/download/MyCFO-Setup.exe';
  const sha512 = releaseData?.sha512 || '';
  const psCommand = generatePowerShellVerification(releaseData?.filename || 'MyCFO-Setup.exe');

  const copyToClipboard = (text: string, type: 'hash' | 'cmd') => {
    navigator.clipboard.writeText(text);
    if (type === 'hash') {
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    } else {
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2000);
    }
  };

  return (
    <>
      {/* Floating Aerodynamic Bottom Dock */}
      <nav
        aria-label="Download dock"
        style={{
          position: 'fixed',
          bottom: '1.75rem',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 40,
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-sm)',
          padding: '0.55rem 0.75rem 0.55rem 1.1rem',
          background: 'rgba(255, 255, 255, 0.88)',
          backdropFilter: 'blur(28px) saturate(150%)',
          WebkitBackdropFilter: 'blur(28px) saturate(150%)',
          border: '1px solid rgba(255, 255, 255, 0.95)',
          borderRadius: 'var(--radius-full)',
          boxShadow: 'var(--shadow-dock)',
          maxWidth: '92vw',
          pointerEvents: 'auto',
          animation: 'dockFloat 4s ease-in-out infinite',
        }}
      >
        {/* Real Release Metadata Pill */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            fontFamily: 'var(--font-family-mono)',
            fontSize: 'var(--font-size-mono-sm)',
            color: 'var(--color-ink-primary)',
          }}
        >
          <span className="glass-pill-dot" />
          <span style={{ fontWeight: 700 }}>V{version}</span>
          <span style={{ opacity: 0.35 }}>•</span>
          <span style={{ color: 'var(--color-ink-muted)' }}>SHA-512</span>
          <span style={{ opacity: 0.35 }}>•</span>
          <span>{sizeFormatted}</span>
        </div>

        {/* System Requirements Trigger Button */}
        <button
          type="button"
          onClick={() => setIsPopoverOpen(!isPopoverOpen)}
          aria-expanded={isPopoverOpen}
          aria-label="View system requirements and checksums"
          className="interactive-target"
          style={{
            background: isPopoverOpen ? 'rgba(0, 69, 50, 0.1)' : 'transparent',
            border: 'none',
            padding: '0.45rem 0.65rem',
            borderRadius: 'var(--radius-full)',
            cursor: 'pointer',
            fontSize: '0.75rem',
            fontFamily: 'var(--font-family-mono)',
            color: 'var(--color-brand-obsidian)',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem',
            transition: 'background-color 0.2s ease',
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
          Verify
        </button>

        {/* Primary Download Anchor (Plain a-tag, Zero Tracking) */}
        <a
          href={downloadUrl}
          download
          className="cta-gradient-button interactive-target"
          style={{
            padding: '0.65rem 1.45rem',
            fontSize: 'var(--font-size-sm)',
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          Download for Windows
        </a>
      </nav>

      {/* Non-Windows Notice if detected */}
      {!isWindows && (
        <div
          style={{
            position: 'fixed',
            bottom: '5.2rem',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(255, 251, 235, 0.95)',
            border: '1px solid #F59E0B',
            borderRadius: 'var(--radius-sm)',
            padding: '0.35rem 0.85rem',
            fontFamily: 'var(--font-family-mono)',
            fontSize: '0.725rem',
            color: '#B45309',
            zIndex: 40,
            pointerEvents: 'none',
          }}
        >
          Note: MyCFO is currently engineered specifically for Windows 10/11 x64 systems.
        </div>
      )}

      {/* Verification & System Requirements Popover */}
      {isPopoverOpen && (
        <div
          role="dialog"
          aria-label="System verification details"
          className="glass-panel-elevated iridescent-border"
          style={{
            position: 'fixed',
            bottom: '5.5rem',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '90vw',
            maxWidth: '560px',
            maxHeight: '75vh',
            overflowY: 'auto',
            padding: 'var(--space-xl)',
            zIndex: 50,
            pointerEvents: 'auto',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h4 style={{ color: 'var(--color-brand-obsidian)', fontSize: '1.15rem' }}>
              System Integrity & Verification
            </h4>
            <button
              onClick={() => setIsPopoverOpen(false)}
              aria-label="Close dialog"
              style={{
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                fontSize: '1.25rem',
                color: 'var(--color-ink-muted)',
              }}
            >
              ✕
            </button>
          </div>

          {/* Unobtrusive Claims Policy Note */}
          <div
            style={{
              padding: '0.65rem 0.85rem',
              background: 'rgba(16, 185, 129, 0.1)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid rgba(16, 185, 129, 0.25)',
              marginBottom: '1rem',
              fontSize: '0.8rem',
              color: 'var(--color-brand-obsidian)',
              fontWeight: 500,
            }}
          >
            {CORE_CLAIMS.updatePolicyNote}
          </div>

          {/* System Requirements Grid */}
          <div style={{ marginBottom: '1.25rem' }}>
            <div className="text-mono-xs" style={{ textTransform: 'uppercase', marginBottom: '0.45rem', fontWeight: 700 }}>
              Hardware & OS Blueprint
            </div>
            <ul style={{ listStyle: 'none', fontSize: '0.825rem', color: 'var(--color-ink-secondary)', display: 'grid', gap: '0.35rem' }}>
              <li><b>OS:</b> {SYSTEM_REQUIREMENTS.os}</li>
              <li><b>Processor:</b> {SYSTEM_REQUIREMENTS.architecture}</li>
              <li><b>Local Vault Engine:</b> {SYSTEM_REQUIREMENTS.databaseEngine}</li>
              <li><b>Network Dependency:</b> {SYSTEM_REQUIREMENTS.network}</li>
            </ul>
          </div>

          {/* SHA-512 Verification */}
          <div style={{ marginBottom: '1rem' }}>
            <div className="text-mono-xs" style={{ textTransform: 'uppercase', marginBottom: '0.4rem', fontWeight: 700 }}>
              SHA-512 Cryptographic Digest
            </div>
            <div
              style={{
                background: '#0B1F1A',
                color: '#34D399',
                fontFamily: 'var(--font-family-mono)',
                fontSize: '0.675rem',
                padding: '0.65rem',
                borderRadius: 'var(--radius-xs)',
                wordBreak: 'break-all',
                position: 'relative',
              }}
            >
              {sha512}
            </div>
            <button
              onClick={() => copyToClipboard(sha512, 'hash')}
              style={{
                marginTop: '0.45rem',
                background: 'transparent',
                border: '1px solid rgba(0, 69, 50, 0.2)',
                borderRadius: 'var(--radius-xs)',
                padding: '0.25rem 0.65rem',
                fontSize: '0.75rem',
                fontFamily: 'var(--font-family-mono)',
                cursor: 'pointer',
                color: 'var(--color-brand-obsidian)',
              }}
            >
              {copiedHash ? '✓ Hash Copied' : 'Copy Full SHA-512'}
            </button>
          </div>

          {/* PowerShell Verification Snippet */}
          <div>
            <div className="text-mono-xs" style={{ textTransform: 'uppercase', marginBottom: '0.4rem', fontWeight: 700 }}>
              PowerShell Verification Command
            </div>
            <div
              style={{
                background: '#F1F5F9',
                color: '#0F172A',
                fontFamily: 'var(--font-family-mono)',
                fontSize: '0.725rem',
                padding: '0.55rem',
                borderRadius: 'var(--radius-xs)',
                border: '1px solid #CBD5E1',
              }}
            >
              {psCommand}
            </div>
            <button
              onClick={() => copyToClipboard(psCommand, 'cmd')}
              style={{
                marginTop: '0.45rem',
                background: 'transparent',
                border: '1px solid rgba(0, 69, 50, 0.2)',
                borderRadius: 'var(--radius-xs)',
                padding: '0.25rem 0.65rem',
                fontSize: '0.75rem',
                fontFamily: 'var(--font-family-mono)',
                cursor: 'pointer',
                color: 'var(--color-brand-obsidian)',
              }}
            >
              {copiedCmd ? '✓ Command Copied' : 'Copy PowerShell Snippet'}
            </button>
          </div>
        </div>
      )}

      {/* Gentle Idle Dock Float Keyframe */}
      <style>{`
        @keyframes dockFloat {
          0%, 100% {
            transform: translate(-50%, 0);
          }
          50% {
            transform: translate(-50%, -4px);
          }
        }
      `}</style>
    </>
  );
};
