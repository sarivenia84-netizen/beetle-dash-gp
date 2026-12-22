// Capture ?shot= scenes from a locally served game/ into screenshots/ (JPEG, fits judge caps).
// Usage: node capture.mjs <gameURL> outDir
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const url = process.argv[2] ?? 'http://127.0.0.1:8080/';
const outDir = process.argv[3] ?? '/root/makefun/kart-1222/repo-stage/screenshots';
mkdirSync(outDir, { recursive: true });

const scenes = JSON.parse(readFileSync('/root/makefun/escape-1222/repo/shots.json', 'utf8'));

const exe = '/root/.cache/ms-playwright/chromium-1208/chrome-linux64/chrome';
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--force-device-scale-factor=1'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

for (const s of scenes) {
  const target = url.replace(/\/$/, '/') + s.query.replace(/^\?/, '?');
  await page.goto(target, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500); // let the scene settle / render
  await page.screenshot({ path: join(outDir, s.name), type: 'jpeg', quality: 88 });
  console.log('captured', s.name);
}
await browser.close();
