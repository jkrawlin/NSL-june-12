/* Copies asset folders that must be served publicly into app/public */
const fs = require('fs');
const path = require('path');

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src)) {
    const s = path.join(src, entry);
    const d = path.join(dest, entry);
    const stat = fs.statSync(s);
    if (stat.isDirectory()) {
      copyDir(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
}

try {
  const root = process.cwd();
  const srcReceipt = path.join(root, 'receipt media');
  const destReceipt = path.join(root, 'app', 'public', 'receipt media');

  copyDir(srcReceipt, destReceipt);
  console.log('[copyAssets] Copied receipt media to app/public/receipt media');
} catch (e) {
  console.warn('[copyAssets] Warning copying assets:', e.message);
}
