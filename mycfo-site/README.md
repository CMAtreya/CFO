# MyCFO V10.0 — Sovereign 3D Landing Experience

> **Awwwards Site-of-the-Day / Site-of-the-Year Caliber WebGL & 3D Interactive Platform**  
> Built for **MyCFO V10.0**: A local-first private family-office financial intelligence OS for Indian HNIs and family offices (Windows Installer & Portable USB Edition).

---

## 🏛️ Benchmark Reference DNA

This site borrows structure and craft from the following reference benchmarks:

* **[endurosat.com/space-service](https://www.endurosat.com/space-service/)**:
  * "Two Steps" narrative (01 Local Statement Import → 02 Understand & Stress-Test).
  * Interactive Lifecycle Strip (`Import` → `Organise` → `Project` → `Protect`).
  * 12-Module Chip Selectors with real-time active counter (`Modules active n / 12`).
  * Verified facts count-up metrics (12 asset modules, 1,000 scenarios, 5 pillars, 100-point FinScore).
* **[belgradearbor.rs/en](https://belgradearbor.rs/en)**:
  * Wireframe percentage loader (`000` to `100`).
  * Hero reveal where the subject is unveiled by 3 depth planes of translucent glass foliage parting on scroll.
  * Dedicated **"Explore in 3D ↗"** full-screen free-orbit route (`/explore`).
  * Numbered Roman chapters (`I` to `IX`) on a persistent chapter rail.
* **[second-ride.de/en/fahrzeuge](https://second-ride.de/en/fahrzeuge)**:
  * Product standing on an architectural floor with soft contact shadow.
  * Exploded view with leader-line annotated callouts and punchy captions.
  * Real-time Finish Switcher (`Pearl` / `Emerald` / `Obsidian`) dynamically re-tinting the 3D vault and page tokens.
  * Fluid object placement and smooth scroll choreography.
* **[persepolis.getty.edu](https://persepolis.getty.edu/)**:
  * Cinematic guided camera path along a `CatmullRomCurve3` synchronized with chapters, accompanied by free 3D exploration.
* **Awwwards Sites of the Year (Igloo Inc, Lusion v3)**:
  * Single persistent 3D world, handcrafted procedural lighting, restraint, and an ambient loader that belongs to the story.

---

## 💎 Design System & Craft Rules

* **Dynamic Light Theme**: Luminous alabaster/pearl canvas (`#F8FAFC` to `#FFFFFF`) with a 1-2% subtle film grain overlay.
* **Sovereign Emerald Palette**: Obsidian emerald (`#004532`), deep institutional emerald (`#00674E`), and radiant mint glow (`#10B981`, `#34D399`).
* **Glassmorphic Precision**: `backdrop-filter: blur(24px) saturate(140%)`, 1px specular white border, iridescent conic-gradient stroke via mask-composite, and selective bloom restricted to emissive mint cores.
* **100% Procedural 3D Geometry**: Every 3D object is built in code with zero external 3D asset dependencies (`RoundedBox`, `MeshTransmissionMaterial`, `TorusGeometry`, procedural silicon dies, tube geometry curves, and GPU curl-noise particles).
* **Zero Third-Party CDNs or Analytics**: Fonts are self-hosted via `@fontsource-variable/outfit` and `@fontsource-variable/jetbrains-mono`. The site itself exemplifies absolute sovereign privacy.
* **Web Audio Procedural Sound**: Soft metallic bolt clicks and resonant vault hums synthesized purely with the Web Audio API (default OFF with sound toggle).

---

## 🛠️ Technology Stack & Installed Versions

| Package | Version | Role |
| :--- | :--- | :--- |
| `react` / `react-dom` | `^19.3.1` | UI runtime |
| `react-router-dom` | `^7.1.5` | Client-side routing (`/` and `/explore`) |
| `vite` | `^8.3.4` | Build tool & bundler |
| `three` | `^0.186.1` | WebGL 3D engine |
| `@react-three/fiber` | `^9.8.2` | React 19 declarative 3D canvas |
| `@react-three/drei` | `^10.7.9` | R3F helpers (`MeshTransmissionMaterial`, `Text`, `PerformanceMonitor`, `OrbitControls`) |
| `@react-three/postprocessing` | `^3.2.0` | Light-theme selective bloom & chromatic aberration |
| `postprocessing` | `^6.39.5` | Post-processing engine |
| `maath` | `^0.10.8` | Mathematical damping (`damp3`, `dampE`) |
| `gsap` / `@gsap/react` | `^3.15.0` | ScrollTrigger, ticker, and timeline animation |
| `lenis` | `^1.3.27` | Synchronized smooth scrolling |
| `motion` | `^14.4.0` | UI spring micro-interactions |
| `zustand` | `^5.0.15` | Global reactive state store |
| `@fontsource-variable/outfit` | `^5.3.0` | Self-hosted display typography |
| `@fontsource-variable/jetbrains-mono` | `^5.3.0` | Self-hosted monospace metrics typography |
| `vite-plugin-glsl` | `^1.6.2` | GLSL shader import pipeline |

---

## 🚀 Quickstart & Development

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Locally
```bash
npm run dev
```
Starts development server at `http://localhost:5174/`.

### 3. Production Build
```bash
npm run build
```
Builds an optimized static bundle into `dist/`. Initial entry bundle is **~91 kB gzip**, and all 3D chunks are code-split and lazy-loaded.

---

## 📦 How to Publish Releases & Auto-Update the EXE Link

The website's floating Key Card dock dynamically resolves download metadata through a **3-tier resolution engine** ([src/lib/release.ts](file:///c:/Users/CHINMAYA%20M/Downloads/MyCFO/mycfo-site/src/lib/release.ts)):

1. **Tier 1 (Local Manifest)**: Checks `public/downloads/latest.json`.
2. **Tier 2 (GitHub Releases API)**: Queries `https://api.github.com/repos/{OWNER}/{REPO}/releases/latest` for assets ending in `.exe`.
3. **Tier 3 (Static Fallback)**: Points directly to `https://github.com/{OWNER}/{REPO}/releases/latest/download/MyCFO-Setup.exe` (Installer) or `MyCFO-Portable.exe` (USB Edition).

### Converting `latest.yml` to `latest.json` in CI:
Run the included build script:
```bash
node scripts/convert-latest-yaml.js
```
This automatically parses Electron builder's `release/latest.yml`, converts the Base64 SHA-512 into a standard 128-character hexadecimal digest, and writes [public/downloads/latest.json](file:///c:/Users/CHINMAYA%20M/Downloads/MyCFO/mycfo-site/public/downloads/latest.json).

### ⚠️ Windows SmartScreen & Code Signing Note
* Unsigned `.exe` binaries downloaded from the internet will prompt Windows SmartScreen ("Windows protected your PC").
* **Recommended for launch**: Obtain an EV (Extended Validation) or Standard Code Signing Certificate and sign `MyCFO-Setup.exe` with `signtool.exe` before publishing.
* The site provides a copyable PowerShell checksum verification command (`Get-FileHash .\MyCFO-Setup.exe -Algorithm SHA512`) in the "Verify" dialog so security-conscious users can verify byte-for-byte binary integrity before launching.

---

## 🔒 Claims Policy & Pre-Launch Verification Checklist

All marketing claims live in [src/content/claims.ts](file:///c:/Users/CHINMAYA%20M/Downloads/MyCFO/mycfo-site/src/content/claims.ts) classified as `verified`, `needs-verification`, or `forbidden`.  
**The UI strictly renders ONLY `verified` claims.**

### Pre-Launch Verification Checklist:
Verify the following items before elevating any claim from `needs-verification` to `verified`:

- [ ] **"Zero telemetry"**: Inspect the Electron desktop binary outbound network activity in Wireshark or developer network tools during execution to confirm zero outbound analytics or telemetry calls.
- [ ] **"No third-party analytics"**: Audit the Electron production bundle dependencies to ensure Google Analytics, Mixpanel, Sentry, or third-party tracking scripts are completely absent.
- [ ] **"Encrypted at rest"**: Confirm that the SQLite database engine uses SQLCipher or file-system-level key derivation on disk.
- [ ] **"AES-256"**: Confirm the cipher suite configuration in the Better-SQLite3 wrapper before advertising the specific algorithm name.

### Forbidden Claims (Permanently Blocked from UI Copy):
* ❌ `"Air-gapped"`
* ❌ `"Zero Cloud"`
* ❌ `"Zero-hallucination"`
* ❌ `"Certified"`
* ❌ `"CFA/Actuarial Society standardized"`

---

## ⚙️ Configuration & Environment Variables

Edit [src/config.ts](file:///c:/Users/CHINMAYA%20M/Downloads/MyCFO/mycfo-site/src/config.ts) or create a `.env` file in the root of `mycfo-site`:

```env
VITE_APP_VERSION=10.0.0
VITE_RELEASE_TAG=v10.0.0
VITE_GITHUB_OWNER=CMAtreya
VITE_GITHUB_REPO=MyCFO
VITE_MANIFEST_URL=/downloads/latest.json
```
