// Headless boot test: stubs the DOM, imports the real game entry, pumps the frame loop, and
// drives it with synthetic key events — title, race start, mute, restart — plus the ?shot=
// scenes through a child probe, so the whole boot path runs without a browser.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { installDom } from './stub-dom.mjs';

const here = dirname(fileURLToPath(import.meta.url));

// ---- boot, interact, restart ----
const dom = installDom('');
await import('../game/src/main.js');

dom.pump(4);
assert.equal(window.__beetle.screen(), 'title', 'did not boot to the title');
assert.ok(dom.status.textContent.includes('Beetle Dash GP'), 'title was not announced');

// Enter starts the race: countdown, then GO
dom.key('Enter');
dom.pump(4);
assert.equal(window.__beetle.screen(), 'countdown', 'Enter did not start the race');
dom.pump(240); // ~4 s: countdown is 3.5 s
assert.equal(window.__beetle.phase(), 'racing', 'countdown never handed over to racing');

// driving: hold the throttle and the kart moves
const race = window.__beetle.race();
dom.fire(dom.listeners.window, 'keydown', { code: 'ArrowUp', repeat: false, preventDefault() {} });
const speedBefore = race.state.player.s;
dom.pump(30);
assert.ok(race.state.player.s > speedBefore + 100, 'throttle did nothing');

// M mutes
dom.key('KeyM');
dom.pump(2);
assert.equal(window.__beetle.muted(), true, 'M did not mute');
dom.key('KeyM');
dom.pump(2);
assert.equal(window.__beetle.muted(), false, 'M did not unmute');

// R restarts mid-race back to the countdown
dom.key('KeyR');
dom.pump(4);
assert.equal(window.__beetle.phase(), 'countdown', 'R did not restart');

// blur clears held keys without crashing
dom.fire(dom.listeners.window, 'blur', {});
dom.pump(3);

// ---- the ?shot= scenes through a child process (fresh query per boot) ----
const cases = [
  ['?shot=title&seed=1', 'title'],
  ['?shot=start&seed=1', 'title'],
  ['?shot=grid&seed=1', 'countdown'],
  ['?shot=race&seed=1', 'racing'],
  ['?shot=items&seed=1', 'racing'],
  ['?shot=play&seed=1', 'racing'],
  ['?shot=finish&seed=1', 'results'],
  ['?shot=end&seed=1', 'results'],
];
for (const [query, expected] of cases) {
  const out = execFileSync(process.execPath, [join(here, 'shot-probe.mjs'), query], { encoding: 'utf8' });
  const result = JSON.parse(out);
  assert.equal(result.ready, true, `${query}: __shotReady never set`);
  assert.equal(result.screen, expected, `${query}: expected screen ${expected}, got ${result.screen}`);
}

console.log('boot test OK');
