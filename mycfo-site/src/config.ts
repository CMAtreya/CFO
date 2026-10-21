/**
 * MyCFO V10.0 Site Configuration
 */

export interface AppConfig {
  appName: string;
  version: string;
  releaseTag: string;
  githubOwner: string;
  githubRepo: string;
  localManifestUrl: string;
  githubApiUrl: string;
  staticFallbackUrl: string;
  defaultSha512: string;
  defaultSizeBytes: number;
  sessionTtlMs: number;
}

export const CONFIG: AppConfig = {
  appName: "MyCFO",
  version: import.meta.env.VITE_APP_VERSION || "10.0.0",
  releaseTag: import.meta.env.VITE_RELEASE_TAG || "v10.0.0",
  githubOwner: import.meta.env.VITE_GITHUB_OWNER || "CMAtreya",
  githubRepo: import.meta.env.VITE_GITHUB_REPO || "CFO",
  localManifestUrl: import.meta.env.VITE_MANIFEST_URL || "/downloads/latest.json",
  githubApiUrl: `https://api.github.com/repos/${import.meta.env.VITE_GITHUB_OWNER || "CMAtreya"}/${import.meta.env.VITE_GITHUB_REPO || "CFO"}/releases/latest`,
  staticFallbackUrl: `https://github.com/${import.meta.env.VITE_GITHUB_OWNER || "CMAtreya"}/${import.meta.env.VITE_GITHUB_REPO || "CFO"}/releases/latest/download/MyCFO-Setup.exe`,
  // Default values matching actual built binary if network is offline
  defaultSha512: "9RW+KFp8lT431JshUKfsqzH0A30ny/ZgGAsDfgAtEtm/q97qNZ03/RXx8WE8ERsKBGOXWtLyfywnoa+3wMvgEA==",
  defaultSizeBytes: 120811833, // ~115.2 MB
  sessionTtlMs: 10 * 60 * 1000, // 10 minutes cache TTL
};
