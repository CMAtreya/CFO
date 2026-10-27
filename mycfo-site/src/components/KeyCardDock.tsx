/**
 * MyCFO V10.0 Key Card CTA Dock
 * Glass Key Card (85.6 x 54 credit card ratio) with EMV chip and holographic strip.
 * Features 700ms slide-into-vault GSAP insertion animation, Windows Installer & Portable USB editions.
 */

import React, { useEffect, useState, useRef } from 'react';
import gsap from 'gsap';
import { useAppStore } from '../state/store';
import {
  fetchLatestRelease,
  isWindowsOS,
  formatBytes,
  generatePowerShellVerification,
} from '../lib/release';
import { SYSTEM_REQUIREMENTS, getVerifiedClaims } from '../content/claims';
import { playBoltClick } from '../lib/audio';

export const KeyCardDock: React.FC = () => {
  const isLoaded = useAppStore((state) => state.isLoaded);
  const releaseData = useAppStore((state) => state.releaseData);
  const setReleaseData = useAppStore((state) => state.setReleaseData);
  const isPopoverOpen = useAppStore((state) => state.isPopoverOpen);
  const setIsPopoverOpen = useAppStore((state) => state.setIsPopoverOpen);
  const soundEnabled = useAppStore((state) => state.soundEnabled);
  const reducedMotion = useAppStore((state) => state.reducedMotion);

  const [isWindows, setIsWindows] = useState(true);
  const [downloadType, setDownloadType] = useState<'installer' | 'portable'>('installer');
  const [showDropdown, setShowDropdown] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const cardRef = useRef<HTMLDivElement>(null);
  const [isInserting, setIsInserting] = useState(false);
  const [isDockHovered, setIsDockHovered] = useState(false);

  useEffect(() => {
    setIsWindows(isWindowsOS());
    fetchLatestRelease().then((data) => {
      setReleaseData(data);
    });
  }, [setReleaseData]);

  if (!isLoaded) return null;

  const version = releaseData?.version || '10.1.0';
  const sizeFormatted = releaseData ? formatBytes(releaseData.sizeBytes) : '120.8 MB';
  const installerUrl = releaseData?.installerUrl || releaseData?.url || 'https://github.com/CMAtreya/MyCFO-Releases/releases/latest/download/MyCFO-Setup.exe';
  const portableUrl = releaseData?.portableUrl || 'https://github.com/CMAtreya/MyCFO-Releases/releases/latest/download/MyCFO-Portable.exe';
  const activeDownloadUrl = downloadType === 'installer' ? installerUrl : portableUrl;
  const sha512Hex = releaseData?.sha512Hex || releaseData?.sha512 || '';
  const psCommand = generatePowerShellVerification(downloadType === 'installer' ? 'MyCFO-Setup.exe' : 'MyCFO-Portable.exe');

  // Key Card slide-into-vault animation sequence
  const handleDownloadClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (reducedMotion || isInserting) return;

    e.preventDefault();
    setIsInserting(true);
    playBoltClick(soundEnabled);

    const card = cardRef.current;
    if (card) {
      const tl = gsap.timeline({
        onComplete: () => {
          // Trigger actual download after 700ms vault insertion
          const link = document.createElement('a');
          link.href = activeDownloadUrl;
          link.download = downloadType === 'installer' ? 'MyCFO-Setup.exe' : 'MyCFO-Portable.exe';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);

          setTimeout(() => {
            gsap.to(card, { y: 0, opacity: 1, scale: 1, duration: 0.4, ease: 'power2.out' });
            setIsInserting(false);
          }, 600);
        },
      });

      tl.to(card, {
        y: -35,
        scale: 0.88,
        rotateX: 25,
        duration: 0.35,
        ease: 'power2.in',
      }).to(card, {
        y: -120,
        opacity: 0,
        scale: 0.5,
        duration: 0.35,
        ease: 'power3.in',
      });
    }
  };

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
      {/* Floating Bottom Center Dock */}
      <div
        onMouseEnter={() => setIsDockHovered(true)}
        onMouseLeave={() => setIsDockHovered(false)}
        style={{
          position: 'fixed',
          bottom: '1.25rem',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 42,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          pointerEvents: 'none',
        }}
      >
        {/* =====================================================================
            THE KEY CARD (85.6 x 54 Credit Card Ratio) - Slides up on hover
            ===================================================================== */}
        <div
          ref={cardRef}
          aria-hidden="true"
          style={{
            width: 171, // 85.6 * 2
            height: 108, // 54 * 2
            borderRadius: '10px',
            background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.95) 0%, rgba(240, 253, 244, 0.85) 100%)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 255, 255, 0.95)',
            boxShadow: '0 20px 40px -10px rgba(0, 69, 50, 0.22), 0 0 0 1px rgba(16, 185, 129, 0.3)',
            padding: '0.65rem 0.85rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            marginBottom: '-1.25rem',
            transformOrigin: 'bottom center',
            transform: isDockHovered ? 'translateY(-14px) scale(1.02)' : 'translateY(95px) scale(0.85)',
            opacity: isDockHovered ? 1 : 0,
            transition: 'transform 0.35s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s ease',
            pointerEvents: isDockHovered ? 'auto' : 'none',
            cursor: 'pointer',
          }}
        >
          {/* Card Header: Golden EMV Chip & Holographic Strip */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            {/* EMV Microchip Graphic */}
            <div
              style={{
                width: 26,
                height: 20,
                borderRadius: 4,
                background: 'linear-gradient(135deg, #FCD34D, #D97706)',
                border: '1px solid rgba(255, 255, 255, 0.8)',
                boxShadow: '0 2px 5px rgba(0,0,0,0.1)',
              }}
            />
            {/* Holo Strip */}
            <div
              style={{
                height: 12,
                width: 48,
                borderRadius: 3,
                background: 'linear-gradient(90deg, #34D399, #60A5FA, #C084FC, #34D399)',
                opacity: 0.85,
              }}
            />
          </div>

          {/* Card Body & Monospace Version */}
          <div>
            <div style={{ fontFamily: 'var(--font-family-display)', fontWeight: 800, fontSize: '0.78rem', color: '#004532' }}>
              MyCFO SOVEREIGN
            </div>
            <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: '0.62rem', color: '#10B981', letterSpacing: '0.08em' }}>
              V{version} • LOCAL KEY
            </div>
          </div>
        </div>

        {/* =====================================================================
            AERODYNAMIC DOCK CONTROLS
            ===================================================================== */}
        <nav
          aria-label="Download dock"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-sm)',
            padding: '0.55rem 0.75rem 0.55rem 1.1rem',
            background: 'rgba(255, 255, 255, 0.92)',
            backdropFilter: 'blur(28px) saturate(150%)',
            WebkitBackdropFilter: 'blur(28px) saturate(150%)',
            border: '1px solid rgba(255, 255, 255, 0.95)',
            borderRadius: 'var(--radius-full)',
            boxShadow: 'var(--shadow-dock)',
            maxWidth: '94vw',
            pointerEvents: 'auto',
          }}
        >
          {/* Metadata Pill */}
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

          {/* Verify Button */}
          <button
            type="button"
            onClick={() => setIsPopoverOpen(!isPopoverOpen)}
            aria-expanded={isPopoverOpen}
            aria-label="View system verification and checksum"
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
            }}
          >
            Verify
          </button>

          {/* Primary Action Button Group */}
          <div style={{ display: 'flex', alignItems: 'center', position: 'relative' }}>
            <a
              href={activeDownloadUrl}
              download
              onClick={handleDownloadClick}
              className="cta-gradient-button interactive-target"
              style={{
                padding: '0.65rem 1.45rem',
                fontSize: 'var(--font-size-sm)',
                borderTopRightRadius: 0,
                borderBottomRightRadius: 0,
              }}
            >
              {downloadType === 'installer' ? 'Download for Windows' : 'Download Portable (USB)'}
            </a>

            {/* Edition Dropdown Chevron */}
            <button
              onClick={() => setShowDropdown(!showDropdown)}
              aria-label="Toggle installer vs portable USB edition"
              className="cta-gradient-button"
              style={{
                padding: '0.65rem 0.65rem',
                borderLeft: '1px solid rgba(255, 255, 255, 0.25)',
                borderTopLeftRadius: 0,
                borderBottomLeftRadius: 0,
              }}
            >
              ▾
            </button>

            {/* Edition Switcher Popover */}
            {showDropdown && (
              <div
                style={{
                  position: 'absolute',
                  bottom: '120%',
                  right: 0,
                  background: 'rgba(255, 255, 255, 0.95)',
                  backdropFilter: 'blur(20px)',
                  border: '1px solid rgba(0, 69, 50, 0.15)',
                  borderRadius: 'var(--radius-md)',
                  boxShadow: 'var(--shadow-elevated)',
                  padding: '0.5rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.35rem',
                  width: '230px',
                  zIndex: 50,
                }}
              >
                <button
                  onClick={() => {
                    setDownloadType('installer');
                    setShowDropdown(false);
                  }}
                  style={{
                    padding: '0.5rem 0.75rem',
                    textAlign: 'left',
                    background: downloadType === 'installer' ? 'rgba(16, 185, 129, 0.12)' : 'transparent',
                    border: 'none',
                    borderRadius: 'var(--radius-sm)',
                    fontFamily: 'var(--font-family-display)',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    color: 'var(--color-brand-obsidian)',
                    cursor: 'pointer',
                  }}
                >
                  <div>Windows Installer (.exe)</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--color-ink-muted)', fontWeight: 400 }}>
                    Standard setup with desktop shortcut
                  </div>
                </button>

                <button
                  onClick={() => {
                    setDownloadType('portable');
                    setShowDropdown(false);
                  }}
                  style={{
                    padding: '0.5rem 0.75rem',
                    textAlign: 'left',
                    background: downloadType === 'portable' ? 'rgba(16, 185, 129, 0.12)' : 'transparent',
                    border: 'none',
                    borderRadius: 'var(--radius-sm)',
                    fontFamily: 'var(--font-family-display)',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    color: 'var(--color-brand-obsidian)',
                    cursor: 'pointer',
                  }}
                >
                  <div>Portable USB Edition (.exe)</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--color-ink-muted)', fontWeight: 400 }}>
                    Run directly from USB drive with zero install
                  </div>
                </button>
              </div>
            )}
          </div>
        </nav>
      </div>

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

      {/* Verification & System Requirements Popover Modal */}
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

          {/* Verified Claims Policy Note */}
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
            {getVerifiedClaims()[1]?.text || 'Your balance sheet lives on your machine, not on our servers.'}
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

          {/* Cryptographic SHA-512 Hex Digest */}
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
              }}
            >
              {sha512Hex}
            </div>
            <button
              onClick={() => copyToClipboard(sha512Hex, 'hash')}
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

          {/* Copyable PowerShell Snippet */}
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
    </>
  );
};
