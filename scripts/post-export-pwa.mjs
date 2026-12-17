import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');
const indexHtmlPath = path.join(distDir, 'index.html');

if (!fs.existsSync(indexHtmlPath)) {
  console.error('dist/index.html not found. Run expo export --platform web first.');
  process.exit(1);
}

// Cloudflare Pages silently skips any directory named `node_modules` during upload,
// which drops Expo's exported icon fonts (@expo/vector-icons) & Google Fonts (.ttf).
// Move `dist/assets/node_modules` -> `dist/assets/vendor` and rewrite bundle references.
const assetsNodeModules = path.join(distDir, 'assets', 'node_modules');
const assetsVendor = path.join(distDir, 'assets', 'vendor');
if (fs.existsSync(assetsNodeModules)) {
  if (fs.existsSync(assetsVendor)) {
    fs.rmSync(assetsVendor, { recursive: true, force: true });
  }
  fs.cpSync(assetsNodeModules, assetsVendor, { recursive: true, force: true });
  try {
    fs.rmSync(assetsNodeModules, { recursive: true, force: true });
  } catch {
    // Cloudflare Pages already ignores `node_modules` directories during upload
  }

  const webJsDir = path.join(distDir, '_expo', 'static', 'js', 'web');
  if (fs.existsSync(webJsDir)) {
    for (const file of fs.readdirSync(webJsDir)) {
      if (!file.endsWith('.js')) continue;
      const jsPath = path.join(webJsDir, file);
      const code = fs.readFileSync(jsPath, 'utf8');
      if (code.includes('/assets/node_modules/')) {
        fs.writeFileSync(
          jsPath,
          code.replaceAll('/assets/node_modules/', '/assets/vendor/'),
          'utf8'
        );
      }
    }
  }
  console.log('Moved dist/assets/node_modules -> dist/assets/vendor for Cloudflare Pages font/icon delivery');
}

const buildId = String(Date.now());
fs.writeFileSync(
  path.join(distDir, 'version.json'),
  JSON.stringify({ buildId }, null, 2),
  'utf8'
);

let html = fs.readFileSync(indexHtmlPath, 'utf8');

// Ensure viewport-fit=cover for full-screen iOS notch / Dynamic Island safe areas
html = html.replace(
  /<meta name="viewport"[^>]*>/i,
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />'
);

const pwaHeadTags = `
    <meta name="theme-color" content="#F4F1EC" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="apple-mobile-web-app-title" content="Closet Up" />
    <link rel="manifest" href="/manifest.json" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <link rel="icon" type="image/png" href="/favicon.png" />`;

if (!html.includes('apple-mobile-web-app-capable')) {
  html = html.replace('</head>', `${pwaHeadTags}\n  </head>`);
}

const autoUpdateScript = `
    <script>
      (function () {
        var CURRENT_BUILD = "${buildId}";
        var STORAGE_KEY = "closet_up_build_id";
        try { localStorage.setItem(STORAGE_KEY, CURRENT_BUILD); } catch (e) {}

        if ("serviceWorker" in navigator) {
          navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(function () {});
        }

        function checkForUpdate() {
          fetch("/version.json?t=" + Date.now(), { cache: "no-store" })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (data) {
              if (!data || !data.buildId || data.buildId === CURRENT_BUILD) return;
              if ("caches" in window) {
                caches.keys().then(function (keys) {
                  return Promise.all(keys.map(function (k) { return caches.delete(k); }));
                }).finally(function () {
                  window.location.reload();
                });
              } else {
                window.location.reload();
              }
            })
            .catch(function () {});
        }

        document.addEventListener("visibilitychange", function () {
          if (document.visibilityState === "visible") checkForUpdate();
        });
        window.addEventListener("focus", checkForUpdate);
        setTimeout(checkForUpdate, 2500);
      })();
    </script>`;

if (!html.includes('closet_up_build_id')) {
  html = html.replace('</body>', `${autoUpdateScript}\n  </body>`);
}

fs.writeFileSync(indexHtmlPath, html, 'utf8');
console.log(`Injected iOS/Android PWA tags & auto-updater (buildId=${buildId}) into dist/index.html`);
