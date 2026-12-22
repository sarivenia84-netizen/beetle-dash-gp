// Boots the real game with a ?shot= query against DOM stubs and prints the result as JSON:
// whether the scene staged, painted twice and set window.__shotReady, and which screen is up.
import assert from 'node:assert/strict';
import { installDom } from './stub-dom.mjs';

const query = process.argv[2] ?? '';
const dom = installDom(query);
await import('../game/src/main.js');
dom.pump(8);
console.log(JSON.stringify({
  ready: window.__shotReady === true,
  screen: window.__beetle ? window.__beetle.screen() : 'none',
  phase: window.__beetle ? window.__beetle.phase() : 'none',
}));
