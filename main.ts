// Beetle Dash GP entry (Node 22, standard library only): the packaging entrypoint. It copies game/ and, if
// present, screenshots/ from beside this file into the output directory (/output, overridable through the
// MAKEFUN_OUTPUT_DIR environment variable), creating that directory when it is missing, and then has the
// vendored make.fun library build dossier.json from them. When the dossier's rules refuse the entry, it does
// not crash quietly: it walks those same rules itself, reports every refusal it finds, one line each, and
// exits 1.

import {
  closeSync,
  cpSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  rmSync,
  writeFileSync,
  type Stats,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildDossier,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// The bounty's gate caps: 160 KiB of dossier text, at most 4 screenshots of 256 KiB each, at most 993 entries
// and 48 MiB in game/ (the grader's /output holds 1000 entries and the screenshots, their directory and the
// dossier take the rest), and game paths of at most 1000 UTF-8 bytes.
const TEXT_MAX_BYTES = 163840;
const SCREENSHOTS_MAX = 4;
const SCREENSHOT_MAX_BYTES = 262144;
const GAME_MAX_FILES = 993;
const GAME_MAX_BYTES = 50331648;

const CAPS: DossierCaps = {
  text_max_bytes: TEXT_MAX_BYTES,
  screenshots: { max: SCREENSHOTS_MAX, max_bytes: SCREENSHOT_MAX_BYTES },
  game_max_files: GAME_MAX_FILES,
  game_max_bytes: GAME_MAX_BYTES,
  game_path_max_bytes: GAME_PATH_MAX_BYTES,
};

// Code-unit order, the same on every machine (localeCompare is not).
const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

// The image names and the two image formats a dossier holds.
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];

const opensWith = (bytes: Uint8Array, magic: readonly number[]): boolean =>
  bytes.length >= magic.length && magic.every((b, i) => bytes[i] === b);

const hexOf = (bytes: Uint8Array): string => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join(' ');

/** lstat that answers null instead of throwing, for walks that collect refusals as they go. */
function lstatSafe(file: string): Stats | null {
  try {
    return lstatSync(file);
  } catch {
    return null;
  }
}

/** Copies `src` (recursively) over `dest`, whatever stood there; false when no directory at `src` stands to copy. */
function copyTree(src: string, dest: string): boolean {
  if (path.resolve(src) === path.resolve(dest)) return lstatSafe(src)?.isDirectory() ?? false;
  rmSync(dest, { recursive: true, force: true });
  const st = lstatSafe(src);
  if (st === null || !st.isDirectory()) return false;
  cpSync(src, dest, { recursive: true });
  return true;
}

/** The first `count` bytes of a file, read and closed; fewer when the file is shorter. */
function firstBytes(file: string, count: number): Uint8Array {
  const buffer = Buffer.alloc(count);
  const fd = openSync(file, 'r');
  try {
    let read = 0;
    while (read < count) {
      const got = readSync(fd, buffer, read, count - read, read);
      if (got === 0) break;
      read += got;
    }
    return buffer.subarray(0, read);
  } finally {
    closeSync(fd);
  }
}

// ---------------------------------------------------------------- the refusal report

/**
 * Every refusal the dossier's game/ rules would make: a missing or non-directory game/, a symbolic link or
 * other special file anywhere in it, a path over game_path_max_bytes (measured relative to game/, as the
 * dossier stores it), more than game_max_files entries (files and directories counted alike), more than
 * game_max_bytes in its files, and an index.html that is missing, a directory, or over INDEX_HTML_MAX_BYTES.
 * The walk never stops to throw, so one run names every refusal, not only the first.
 */
function gameRefusals(gameDir: string): string[] {
  const refusals: string[] = [];
  const root = lstatSafe(gameDir);
  if (root === null) {
    refusals.push('game/: no such directory (a game is a directory of static files, its index.html at its root)');
    return refusals;
  }
  if (!root.isDirectory()) {
    refusals.push('game/: not a directory (a game is a directory of static files)');
    return refusals;
  }

  let entries = 0;
  let totalBytes = 0;

  const walk = (rel: string): void => {
    let names: string[];
    try {
      names = readdirSync(rel === '' ? gameDir : path.join(gameDir, rel), { withFileTypes: true })
        .map((e) => e.name)
        .sort(byCodeUnit);
    } catch (err) {
      refusals.push(`game/${rel === '' ? '' : `${rel}/`}: cannot be read (${(err as Error).message})`);
      return;
    }
    for (const name of names) {
      const relPath = rel === '' ? name : `${rel}/${name}`;
      const shown = `game/${relPath}`;
      const pathBytes = Buffer.byteLength(relPath, 'utf8');
      if (pathBytes > GAME_PATH_MAX_BYTES) {
        refusals.push(`${shown}: a path of ${pathBytes} bytes, over the ${GAME_PATH_MAX_BYTES} allowed (game_path_max_bytes)`);
      }
      const st = lstatSafe(path.join(gameDir, relPath));
      if (st === null) {
        refusals.push(`${shown}: cannot be read`);
        continue;
      }
      entries += 1;
      if (st.isDirectory()) {
        walk(relPath);
      } else if (st.isFile()) {
        totalBytes += st.size;
      } else {
        refusals.push(`${shown}: a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
  };
  walk('');

  if (entries > GAME_MAX_FILES) {
    refusals.push(`game/: holds ${entries} files and directories, over the ${GAME_MAX_FILES} allowed (game_max_files)`);
  }
  if (totalBytes > GAME_MAX_BYTES) {
    refusals.push(`game/: its files come to ${totalBytes} bytes, over the ${GAME_MAX_BYTES} allowed (game_max_bytes)`);
  }

  const index = lstatSafe(path.join(gameDir, 'index.html'));
  if (index === null) {
    refusals.push('game/index.html: missing at the root of game/ (a game is a directory of static files, its index.html at its root)');
  } else if (index.isDirectory()) {
    refusals.push('game/index.html: a directory, not the page');
  } else if (index.isFile() && index.size > INDEX_HTML_MAX_BYTES) {
    refusals.push(`game/index.html: ${index.size} bytes, over the ${INDEX_HTML_MAX_BYTES} a page may be`);
  }

  return refusals;
}

/**
 * Every refusal the dossier's screenshots/ rules would make: a missing or non-directory screenshots/, no image
 * at all, more than SCREENSHOTS_MAX images, and, per image, a name outside letters, digits and . _ - (1 to 128
 * characters, not starting with . or -), more than SCREENSHOT_MAX_BYTES bytes, and bytes that open as neither a
 * PNG nor a JPEG. Only the first 8 bytes of an image are read for that. Dot files are not images, as in the
 * dossier itself.
 */
function screenshotsRefusals(shotsDir: string): string[] {
  const refusals: string[] = [];
  const root = lstatSafe(shotsDir);
  if (root === null) {
    refusals.push('screenshots/: no such directory (an entry hands in 3 or 4 renders of its game, the first by name the cover)');
    return refusals;
  }
  if (!root.isDirectory()) {
    refusals.push('screenshots/: not a directory (an entry hands in 3 or 4 renders of its game, the first by name the cover)');
    return refusals;
  }

  let names: string[];
  try {
    names = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort(byCodeUnit);
  } catch (err) {
    refusals.push(`screenshots/: cannot be read (${(err as Error).message})`);
    return refusals;
  }

  if (names.length === 0) {
    refusals.push('screenshots/: holds no image (the first by name is the cover)');
    return refusals;
  }
  if (names.length > SCREENSHOTS_MAX) {
    refusals.push(`screenshots/: holds ${names.length} image files, over the ${SCREENSHOTS_MAX} allowed (screenshots.max)`);
  }

  for (const name of names) {
    const shown = `screenshots/${name}`;
    const file = path.join(shotsDir, name);
    if (!IMAGE_NAME.test(name)) {
      refusals.push(`${shown}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const st = lstatSafe(file);
    if (st === null) {
      refusals.push(`${shown}: cannot be read`);
      continue;
    }
    if (st.size > SCREENSHOT_MAX_BYTES) {
      refusals.push(`${shown}: ${st.size} bytes, over the ${SCREENSHOT_MAX_BYTES} allowed (screenshots.max_bytes)`);
    }
    const magic = firstBytes(file, 8);
    if (!opensWith(magic, PNG_MAGIC) && !opensWith(magic, JPEG_MAGIC)) {
      refusals.push(`${shown}: neither a PNG nor a JPEG (first bytes ${hexOf(magic)})`);
    }
  }

  return refusals;
}

/** Every refusal the dossier's rules would make of the copied entry: game/ first, then screenshots/. */
function collectRefusals(outDir: string): string[] {
  return [...gameRefusals(path.join(outDir, 'game')), ...screenshotsRefusals(path.join(outDir, 'screenshots'))];
}

/**
 * Why no dossier.json stands: buildDossier stopped at the first refusal it met, so this walks the same rules
 * itself and reports every refusal it finds, one line each, ending with the refusal buildDossier itself met.
 * When the walk cannot finish, buildDossier's own message is all there is to say.
 */
function reportRefusal(err: DossierError, outDir: string): void {
  let reasons: string[] | null = null;
  try {
    reasons = collectRefusals(outDir);
  } catch {
    reasons = null;
  }
  if (reasons === null) {
    console.error(`main.ts: no dossier.json written: buildDossier refuses this entry: ${err.message}`);
    return;
  }
  console.error(`main.ts: no dossier.json written: buildDossier refuses this entry (${reasons.length} reasons):`);
  for (const reason of reasons) console.error(`  ${reason}`);
  console.error(`  (buildDossier stopped at the first refusal it met: ${JSON.stringify(err.message)})`);
}

// ---------------------------------------------------------------- the run

const entryDir = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

// The handed-in entry is what buildDossier reads: a fresh game/ inside the output directory.
mkdirSync(outDir, { recursive: true });
copyTree(path.join(entryDir, 'game'), path.join(outDir, 'game'));
// The garden ride as the recorded session captured it: 1-grid.jpg, 2-race.jpg, 3-items.jpg and 4-finish.jpg
// ride along as the dossier's images, the first by name the cover.
copyTree(path.join(entryDir, 'screenshots'), path.join(outDir, 'screenshots'));

try {
  const dossier = buildDossier(outDir, CAPS);
  const dossierPath = path.join(outDir, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  console.log(`main.ts: wrote ${dossierPath} (${dossier.byteLength} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    reportRefusal(err, outDir);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
