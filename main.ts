// Apex Tide GP — hand-in program (Node 22, standard library only).
//
// The game is the static files under game/ (game/index.html plus its ES
// modules, no library, no network request). This program copies game/ and
// screenshots/ from beside this file into /output and writes
// /output/dossier.json — the summary the judge reads — with the vendored
// make.fun library (vendor/makefun-game.ts, the kit's copy, unchanged).
//
// Serve the game locally with `node serve.ts`, then open
// http://localhost:8080. Outside the grader's container, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: game/ at most 993 files and 48 MiB, screenshots at
// most 4 files of 256 KiB each, and the dossier text capped at 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier.json written to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at the first refusal it meets; list every problem
  // found by a walk of our own so the fix is visible before submitting.
  for (const line of listRefusals(out)) console.error(`  ${line}`);
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}

/**
 * Every refusal buildDossier would make of the handed-in tree, one line
 * each. Reads directory listings and each screenshot's first 8 bytes only.
 */
function listRefusals(dir: string): string[] {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  let hasIndex = false;
  const walk = (path: string): void => {
    let items;
    try {
      items = readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${path} cannot be read`);
      return;
    }
    for (const item of items) {
      const full = join(path, item.name);
      entries++;
      if (item.isDirectory()) walk(full);
      else if (item.isFile()) {
        const size = lstatSync(full).size;
        bytes += size;
        if (full === join(gameDir, 'index.html')) {
          hasIndex = true;
          if (size > 1048576) found.push(`dossier cap: game/index.html is ${size} bytes (max 1048576)`);
        }
      } else {
        found.push(`dossier: game/${item.name} is a symbolic link or special file`);
      }
    }
  };
  try {
    walk(gameDir);
  } catch {
    found.push('dossier: game/ is missing or not a directory');
  }
  if (entries > 993) found.push(`dossier cap: game/ has ${entries} files and directories (max 993)`);
  if (bytes > 50331648) found.push(`dossier cap: game/'s files come to ${bytes} bytes (max 50331648)`);
  if (!hasIndex) found.push('dossier: game/index.html is missing');

  const shotsDir = join(dir, 'screenshots');
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
  } catch {
    found.push('dossier: screenshots/ is missing or not a directory');
  }
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
  if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const full = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
    }
    const size = lstatSync(full).size;
    if (size > 262144) found.push(`dossier cap: screenshots/${name} is ${size} bytes (max 262144)`);
    const head = readFileSync(full).subarray(0, 8);
    if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return found;
}
