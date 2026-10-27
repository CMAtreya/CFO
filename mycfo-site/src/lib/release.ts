/**
 * MyCFO V10.0 Release & Download Resolution Engine
 * Pure TypeScript, zero external dependencies.
 */

import { CONFIG } from '../config';

export interface ReleaseManifest {
  version: string;
  sha512: string;
  sha512Hex?: string;
  sizeBytes: number;
  url: string;
  installerUrl?: string;
  portableUrl?: string;
  publishedAt: string;
  filename: string;
  notes?: string[];
  source: 'manifest' | 'github-api' | 'fallback';
}

export type PlatformType = 'windows' | 'macos' | 'android' | 'ios';

export interface PlatformDownloadInfo {
  id: PlatformType;
  name: string;
  badge: string;
  filename: string;
  url: string;
  directDownload: boolean;
  size: string;
  minOS: string;
  secondaryUrl?: string;
  secondaryLabel?: string;
  verifyCommand?: string;
}

export const PLATFORM_DOWNLOADS: Record<PlatformType, PlatformDownloadInfo> = {
  windows: {
    id: 'windows',
    name: 'Windows',
    badge: 'NATIVE x64 • PRODUCTION',
    filename: 'MyCFO-Setup.exe',
    url: 'https://github.com/CMAtreya/MyCFO-Releases/releases/latest/download/MyCFO-Setup.exe',
    directDownload: true,
    size: '120.8 MB',
    minOS: 'Windows 10 / 11 (x64)',
    secondaryUrl: 'https://github.com/CMAtreya/MyCFO-Releases/releases/latest/download/MyCFO-Portable.exe',
    secondaryLabel: 'Portable USB Edition (.exe)',
    verifyCommand: 'Get-FileHash .\\MyCFO-Setup.exe -Algorithm SHA512',
  },
  macos: {
    id: 'macos',
    name: 'macOS',
    badge: 'UNIVERSAL BINARY',
    filename: 'MyCFO-Universal.dmg',
    url: 'https://github.com/CMAtreya/MyCFO-Releases/releases/latest/download/MyCFO-Universal.dmg',
    directDownload: true,
    size: '5.2 MB',
    minOS: 'macOS 12+ (Apple Silicon & Intel)',
    secondaryUrl: 'https://github.com/CMAtreya/MyCFO-Releases/releases',
    secondaryLabel: 'GitHub Releases',
    verifyCommand: 'shasum -a 512 MyCFO-Universal.dmg',
  },
  android: {
    id: 'android',
    name: 'Android',
    badge: 'NATIVE GRADLE & CAPACITOR',
    filename: 'MyCFO-v10.apk',
    url: 'https://github.com/CMAtreya/MyCFO-Releases/releases/latest/download/MyCFO-v10.apk',
    directDownload: true,
    size: '3.1 MB',
    minOS: 'Android 10.0+ (ARM64 & x86_64)',
    secondaryUrl: '/downloads/MyCFO-Android-Project.zip',
    secondaryLabel: 'Android Studio Project (.zip)',
    verifyCommand: 'Get-FileHash .\\MyCFO-v10.apk -Algorithm SHA256',
  },
  ios: {
    id: 'ios',
    name: 'iOS / iPadOS',
    badge: 'SAFARI PWA & XCODE NATIVE',
    filename: 'MyCFO-iOS-Xcode.zip',
    url: '/downloads/MyCFO-iOS-Xcode.zip',
    directDownload: true,
    size: '5.52 MB',
    minOS: 'iOS 16.0+ (iPhone & iPad)',
    secondaryUrl: '#',
    secondaryLabel: 'Instant Safari PWA (Zero Install)',
    verifyCommand: 'Apple Mobile Sandboxed Environment',
  },
};

export function detectUserPlatform(): PlatformType {
  if (typeof window === 'undefined') return 'windows';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'macos';
  return 'windows';
}

const CACHE_KEY = 'mycfo_release_cache_v2';

export function isWindowsOS(): boolean {
  return detectUserPlatform() === 'windows';
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!bytes || bytes <= 0) return '115 MB';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

export function generatePowerShellVerification(filename = 'MyCFO-Setup.exe'): string {
  return `Get-FileHash .\\${filename} -Algorithm SHA512`;
}

interface CachedRelease {
  data: ReleaseManifest;
  timestamp: number;
}

export async function fetchLatestRelease(): Promise<ReleaseManifest> {
  // Check sessionStorage cache first
  if (typeof window !== 'undefined') {
    try {
      const cachedStr = sessionStorage.getItem(CACHE_KEY);
      if (cachedStr) {
        const cached: CachedRelease = JSON.parse(cachedStr);
        if (Date.now() - cached.timestamp < CONFIG.sessionTtlMs) {
          return cached.data;
        }
      }
    } catch {
      // Ignore sessionStorage parsing or quota errors
    }
  }

  // Tier 1: Try local manifest (/downloads/latest.json)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2500);

    const res = await fetch(CONFIG.localManifestUrl, {
      signal: controller.signal,
      headers: { 'Accept': 'application/json' },
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const manifest = await res.json();
      if (manifest.version && (manifest.url || manifest.installerUrl)) {
        const result: ReleaseManifest = {
          version: manifest.version,
          sha512: manifest.sha512 || manifest.sha512Base64 || CONFIG.defaultSha512,
          sha512Hex: manifest.sha512Hex,
          sizeBytes: manifest.sizeBytes || CONFIG.defaultSizeBytes,
          url: manifest.installerUrl || manifest.url,
          installerUrl: manifest.installerUrl || manifest.url,
          portableUrl: manifest.portableUrl || `${CONFIG.staticFallbackUrl.replace('MyCFO-Setup.exe', 'MyCFO-Portable.exe')}`,
          publishedAt: manifest.publishedAt || new Date().toISOString(),
          filename: manifest.filename || 'MyCFO-Setup.exe',
          notes: manifest.notes || [],
          source: 'manifest',
        };
        cacheRelease(result);
        return result;
      }
    }
  } catch {
    // Local manifest not found or aborted, proceed to Tier 2
  }

  // Tier 2: Try GitHub API (public release endpoint)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);

    const res = await fetch(CONFIG.githubApiUrl, {
      signal: controller.signal,
      headers: { 'Accept': 'application/vnd.github.v3+json' },
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const release = await res.json();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const exeAsset = release.assets?.find((a: any) =>
        a.name?.endsWith('.exe') && (a.name?.includes('Setup') || a.name?.includes('MyCFO'))
      ) || release.assets?.find((a: any) => a.name?.endsWith('.exe'));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const portableAsset = release.assets?.find((a: any) =>
        a.name?.toLowerCase().includes('portable') && a.name?.endsWith('.exe')
      );

      if (exeAsset) {
        let sha512 = CONFIG.defaultSha512;
        const shaMatch = release.body?.match(/sha512:?\s*([A-Za-z0-9+/=]{64,})/i);
        if (shaMatch && shaMatch[1]) {
          sha512 = shaMatch[1];
        }

        const result: ReleaseManifest = {
          version: release.tag_name?.replace(/^v/i, '') || CONFIG.version,
          sha512,
          sizeBytes: exeAsset.size || CONFIG.defaultSizeBytes,
          url: exeAsset.browser_download_url,
          installerUrl: exeAsset.browser_download_url,
          portableUrl: portableAsset?.browser_download_url || `${CONFIG.staticFallbackUrl.replace('MyCFO-Setup.exe', 'MyCFO-Portable.exe')}`,
          publishedAt: release.published_at || new Date().toISOString(),
          filename: exeAsset.name || 'MyCFO-Setup.exe',
          source: 'github-api',
        };
        cacheRelease(result);
        return result;
      }
    }
  } catch {
    // GitHub API rate limited or unreachable, fallback to Tier 3
  }

  // Tier 3: Static fallback URL with local defaults
  const fallbackResult: ReleaseManifest = {
    version: CONFIG.version,
    sha512: CONFIG.defaultSha512,
    sha512Hex: 'f515be285a7c953e37d49b2150a7ecab31f4037d27cbf660180b037e002d12d9bfabdeea359d37fd15f1f1613c111b0a0463975ad2f27f2c27a1afb7c0cbe010',
    sizeBytes: CONFIG.defaultSizeBytes,
    url: CONFIG.staticFallbackUrl,
    installerUrl: CONFIG.staticFallbackUrl,
    portableUrl: `${CONFIG.staticFallbackUrl.replace('MyCFO-Setup.exe', 'MyCFO-Portable.exe')}`,
    publishedAt: '2026-10-13T03:15:14.412Z',
    filename: 'MyCFO-Setup.exe',
    source: 'fallback',
  };

  cacheRelease(fallbackResult);
  return fallbackResult;
}

function cacheRelease(data: ReleaseManifest): void {
  if (typeof window !== 'undefined') {
    try {
      const payload: CachedRelease = { data, timestamp: Date.now() };
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    } catch {
      // Storage quota or disabled
    }
  }
}
