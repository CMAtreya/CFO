/**
 * Automatically syncs the built web app from root dist/ into mycfo-site/public/app/
 * Guarantees that the website's embedded /app/ PWA is always identical to the latest build.
 */
const fs = require('fs');
const path = require('path');

const rootDist = path.join(__dirname, '..', 'dist');
const siteApp = path.join(__dirname, '..', 'mycfo-site', 'public', 'app');

if (!fs.existsSync(rootDist)) {
  console.log('[Sync] dist directory not found, skipping sync.');
  process.exit(0);
}

const siteAssets = path.join(siteApp, 'assets');
const distAssets = path.join(rootDist, 'assets');

// Clean old site assets
if (fs.existsSync(siteAssets)) {
  fs.rmSync(siteAssets, { recursive: true, force: true });
}
fs.mkdirSync(siteAssets, { recursive: true });

// Copy new assets from dist/assets
if (fs.existsSync(distAssets)) {
  for (const file of fs.readdirSync(distAssets)) {
    fs.copyFileSync(path.join(distAssets, file), path.join(siteAssets, file));
  }
}

// Copy root dist files (mycfo-logo.png, icon.png, etc.)
for (const file of fs.readdirSync(rootDist)) {
  const full = path.join(rootDist, file);
  if (fs.statSync(full).isFile() && file !== 'index.html') {
    fs.copyFileSync(full, path.join(siteApp, file));
  }
}

// Inject service worker snippet into index.html for PWA support
let indexHtml = fs.readFileSync(path.join(rootDist, 'index.html'), 'utf8');
const swSnippet = `    <script>
      if ('serviceWorker' in navigator) {
        window.addEventListener('load', function() {
          navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function() {});
        });
      }
    </script>
`;
if (!indexHtml.includes("navigator.serviceWorker.register('/sw.js'")) {
  indexHtml = indexHtml.replace('</body>', swSnippet + '  </body>');
}
fs.writeFileSync(path.join(siteApp, 'index.html'), indexHtml, 'utf8');

console.log('[Sync] Successfully synchronized dist/ into mycfo-site/public/app/ with PWA support.');

