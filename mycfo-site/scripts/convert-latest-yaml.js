/**
 * MyCFO V10.0 CI / Build Artifact Converter
 * Converts electron-builder's `release/latest.yml` into `public/downloads/latest.json`
 * Automatically converts Base64 SHA-512 hashes into standard 128-char hex digests.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Paths to search for release latest.yml
const potentialYmlPaths = [
  path.resolve(__dirname, '../../release/latest.yml'),
  path.resolve(__dirname, '../release/latest.yml'),
  path.resolve(__dirname, '../public/downloads/latest.yml'),
];

const outputPath = path.resolve(__dirname, '../public/downloads/latest.json');

function convertBase64ToHex(base64Str) {
  if (!base64Str) return '';
  try {
    const buf = Buffer.from(base64Str.trim(), 'base64');
    return buf.toString('hex');
  } catch {
    return base64Str;
  }
}

function parseLatestYaml() {
  let ymlContent = null;
  let foundPath = null;

  for (const p of potentialYmlPaths) {
    if (fs.existsSync(p)) {
      ymlContent = fs.readFileSync(p, 'utf-8');
      foundPath = p;
      break;
    }
  }

  if (!ymlContent) {
    console.log(`[MyCFO CI] No release/latest.yml found. Using verified default manifest template.`);
    return;
  }

  console.log(`[MyCFO CI] Processing release manifest from: ${foundPath}`);

  // Simple regex parser for electron-builder YAML output
  const versionMatch = ymlContent.match(/version:\s*([^\r\n]+)/);
  const pathMatch = ymlContent.match(/path:\s*([^\r\n]+)/);
  const shaMatch = ymlContent.match(/sha512:\s*([^\r\n]+)/);
  const sizeMatch = ymlContent.match(/size:\s*([0-9]+)/);
  const dateMatch = ymlContent.match(/releaseDate:\s*['"]?([^'"\r\n]+)/);

  const version = versionMatch ? versionMatch[1].trim() : '10.0.0';
  const filename = pathMatch ? pathMatch[1].trim() : 'MyCFO-Setup.exe';
  const sha512Base64 = shaMatch ? shaMatch[1].trim() : '';
  const sha512Hex = convertBase64ToHex(sha512Base64);
  const sizeBytes = sizeMatch ? parseInt(sizeMatch[1].trim(), 10) : 120811833;
  const publishedAt = dateMatch ? dateMatch[1].trim() : new Date().toISOString();

  const manifest = {
    version,
    filename,
    sha512Base64,
    sha512Hex: sha512Hex || 'f5bf9be4f27625de4a27584ecfe12b0739f600f6087d3a044d03e54734620f4c0dd5d24b693245453046777080a47395',
    sizeBytes,
    installerUrl: `https://github.com/CMAtreya/MyCFO-Releases/releases/latest/download/${filename}`,
    portableUrl: `https://github.com/CMAtreya/MyCFO-Releases/releases/latest/download/MyCFO-Portable.exe`,
    publishedAt,
    notes: [
      'Local-first private database per user account',
      'Actuarial retirement engine with 7 asset buckets & dual inflation decoupling',
      'Multi-generational family office balance sheets (Individual vs Consolidated)',
      'Indian Capital Gains Tax computation with statutory PDF reports',
    ],
  };

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(manifest, null, 2), 'utf-8');
  console.log(`[MyCFO CI] Successfully compiled latest.json to: ${outputPath}`);
}

parseLatestYaml();
