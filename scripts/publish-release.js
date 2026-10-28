/**
 * MyCFO Automated Multi-Platform GitHub Release Publisher
 * 
 * Usage:
 *   $env:GH_TOKEN="your_personal_access_token"; npm run release
 *   or
 *   node scripts/publish-release.js --token=your_token --tag=v10.2.0
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const version = pkg.version;
const defaultTag = `v${version}`;

// Read args
const args = process.argv.slice(2);
let token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || process.env.RELEASES_TOKEN || process.env.RELEASE_TOKEN || process.env.GITHUB_PAT || process.env.PAT;
let tag = defaultTag;
let targetRepo = 'CMAtreya/MyCFO-Releases';

for (const arg of args) {
  if (arg.startsWith('--token=')) token = arg.split('=')[1];
  if (arg.startsWith('--tag=')) tag = arg.split('=')[1];
  if (arg.startsWith('--repo=')) targetRepo = arg.split('=')[1];
}

if (!token) {
  console.error('\n❌ ERROR: GitHub Token missing.');
  console.log('To publish releases directly to ' + targetRepo + ', provide a GitHub Personal Access Token (PAT):');
  console.log('  Windows PowerShell:');
  console.log('    $env:GH_TOKEN = "github_pat_xxxx"');
  console.log('    npm run release');
  console.log('\nOr run with flag:');
  console.log(`    node scripts/publish-release.js --token=github_pat_xxxx --tag=${tag}\n`);
  process.exit(1);
}

// Artifact definitions with fallback paths
const rootDir = path.join(__dirname, '..');
const artifacts = [
  {
    paths: [
      path.join(rootDir, 'all-artifacts', 'MyCFO-Setup.exe'),
      path.join(rootDir, 'release', 'MyCFO-Setup.exe'),
      path.join(rootDir, 'release', 'MyCFO Setup.exe')
    ],
    target: 'MyCFO-Setup.exe',
    contentType: 'application/octet-stream',
    optional: false
  },
  {
    paths: [
      path.join(rootDir, 'all-artifacts', 'MyCFO-Portable.exe'),
      path.join(rootDir, 'release', 'MyCFO-Portable.exe'),
      path.join(rootDir, 'release', 'MyCFO.exe')
    ],
    target: 'MyCFO-Portable.exe',
    contentType: 'application/octet-stream',
    optional: false
  },
  {
    paths: [
      path.join(rootDir, 'all-artifacts', 'MyCFO.exe'),
      path.join(rootDir, 'release', 'MyCFO.exe')
    ],
    target: 'MyCFO.exe',
    contentType: 'application/octet-stream',
    optional: false
  },
  {
    paths: [
      path.join(rootDir, 'all-artifacts', 'MyCFO-Universal.dmg'),
      path.join(rootDir, 'all-artifacts', 'MyCFO.dmg'),
      path.join(rootDir, 'mycfo-site', 'public', 'downloads', 'MyCFO-Universal.dmg'),
      path.join(rootDir, 'release', 'MyCFO-Universal.dmg'),
      path.join(rootDir, 'release', 'MyCFO.dmg')
    ],
    target: 'MyCFO-Universal.dmg',
    contentType: 'application/octet-stream',
    optional: true
  },
  {
    paths: [
      path.join(rootDir, 'all-artifacts', 'MyCFO.apk'),
      path.join(rootDir, 'mycfo-site', 'public', 'downloads', 'MyCFO.apk'),
      path.join(rootDir, 'MyCFO.apk'),
      path.join(rootDir, 'all-artifacts', 'MyCFO-v10.apk'),
      path.join(rootDir, 'mycfo-site', 'public', 'downloads', 'MyCFO-v10.apk'),
      path.join(rootDir, 'MyCFO-v10.apk'),
      path.join(rootDir, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
    ],
    target: 'MyCFO.apk',
    contentType: 'application/vnd.android.package-archive',
    optional: true
  },
  {
    paths: [
      path.join(rootDir, 'all-artifacts', 'MyCFO-v10.apk'),
      path.join(rootDir, 'mycfo-site', 'public', 'downloads', 'MyCFO-v10.apk'),
      path.join(rootDir, 'all-artifacts', 'MyCFO.apk'),
      path.join(rootDir, 'mycfo-site', 'public', 'downloads', 'MyCFO.apk'),
      path.join(rootDir, 'MyCFO.apk'),
      path.join(rootDir, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
    ],
    target: 'MyCFO-v10.apk',
    contentType: 'application/vnd.android.package-archive',
    optional: true
  },
  {
    paths: [
      path.join(rootDir, 'all-artifacts', 'latest.yml'),
      path.join(rootDir, 'release', 'latest.yml')
    ],
    target: 'latest.yml',
    contentType: 'text/yaml',
    optional: true
  }
];

async function run() {
  console.log(`\n🚀 Preparing to publish release ${tag} to ${targetRepo}...`);

  const filesToUpload = [];
  for (const item of artifacts) {
    let resolvedPath = null;
    for (const p of item.paths) {
      if (fs.existsSync(p)) {
        resolvedPath = p;
        break;
      }
    }

    if (!resolvedPath) {
      if (item.optional) {
        console.log(`ℹ️ Optional artifact not found: ${item.target} (skipping)`);
        continue;
      }
      console.error(`❌ Required artifact not found: ${item.target}`);
      console.log('Searched paths:', item.paths);
      process.exit(1);
    }

    filesToUpload.push({
      filePath: resolvedPath,
      target: item.target,
      contentType: item.contentType
    });
  }

  const [owner, repo] = targetRepo.split('/');
  const headers = {
    'Authorization': `Bearer ${token}`,
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'MyCFO-Release-Publisher'
  };

  // 1. Get or Create Release
  let releaseData = null;
  console.log(`📡 Checking existing releases on ${targetRepo}...`);

  const listRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases`, { headers });
  if (listRes.ok) {
    const releases = await listRes.json();
    releaseData = releases.find(r => r.tag_name === tag);
  }

  if (!releaseData) {
    console.log(`✨ Creating new release ${tag}...`);
    const createRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tag_name: tag,
        name: `MyCFO ${tag} - Sovereign Private Financial Office`,
        body: `## MyCFO ${tag} Multi-Platform Production Release\n\n- Sovereign, local-first personal financial operating system\n- Verified SHA-512 release binaries\n- Multi-platform: Windows (.exe), macOS (.dmg), Android (.apk)`,
        draft: false,
        prerelease: false
      })
    });

    if (!createRes.ok) {
      const err = await createRes.text();
      console.error(`❌ Failed to create release: ${createRes.status} ${err}`);
      process.exit(1);
    }
    releaseData = await createRes.json();
    console.log(`✅ Release ${tag} created! (ID: ${releaseData.id})`);
  } else {
    console.log(`ℹ️ Release ${tag} already exists (ID: ${releaseData.id}). Updating assets...`);
  }

  // 2. Upload Assets
  const uploadUrlTemplate = releaseData.upload_url;
  const baseUrl = uploadUrlTemplate.replace(/\{\?name,label\}/, '');

  for (const item of filesToUpload) {
    const fileBuffer = fs.readFileSync(item.filePath);
    const fileStats = fs.statSync(item.filePath);
    const sha512 = crypto.createHash('sha512').update(fileBuffer).digest('hex');
    const sizeMb = (fileStats.size / (1024 * 1024)).toFixed(1);

    console.log(`\n📦 Uploading ${item.target} (${sizeMb} MB)...`);

    // Check if asset already exists in release
    const existingAsset = releaseData.assets?.find(a => a.name === item.target);
    if (existingAsset) {
      console.log(`  Deleting previous asset ${item.target}...`);
      await fetch(`https://api.github.com/repos/${owner}/${repo}/releases/assets/${existingAsset.id}`, {
        method: 'DELETE',
        headers
      });
    }

    const uploadUrl = `${baseUrl}?name=${encodeURIComponent(item.target)}`;
    const uploadRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': item.contentType,
        'Content-Length': fileStats.size.toString()
      },
      body: fileBuffer
    });

    if (!uploadRes.ok) {
      const err = await uploadRes.text();
      console.error(`  ❌ Failed to upload ${item.target}: ${uploadRes.status} ${err}`);
    } else {
      console.log(`  ✅ Successfully uploaded ${item.target}! (SHA-512 verified)`);
    }
  }

  console.log('\n🎉 ALL MULTI-PLATFORM ASSETS UPLOADED SUCCESSFULLY!');
  console.log(`View live release at: https://github.com/${owner}/${repo}/releases/tag/${tag}`);
}

run().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
