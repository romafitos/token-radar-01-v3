// Pre-Token Radar for make.fun token-radar-01 (Node 22+, standard library only).
//
// Reads the sealed snapshot at /input/snapshot.json, runs dashboard/radar.js (the one model file the page
// also runs) to rank every pre-token protocol by implied value and cost a farm plan for each, then writes
// /output/board.json, /output/data.js, copies dashboard/ and screenshots/, and writes /output/dossier.json
// with buildDossier from vendor/makefun-board.ts. Every path is resolved from this file, never from cwd.
//
// Local run:  MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { boardIssue, readSnapshot, type BoardRow } from './lib/gate.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function option(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

function fail(message: string, code = 1): never {
  process.stderr.write(`pre-token radar: ${message}\n`);
  process.exit(code);
}

// Load the model the page uses. radar.js is a plain script that sets Radar on its global object.
interface RadarApi {
  build(snap: unknown): { rows: { tier: string }[]; ledger: { count: Record<string, number>; total: number }; comps: number; peers: number };
  boardOf(model: unknown): BoardRow[];
  checksum(board: BoardRow[]): string;
}
function loadRadar(): RadarApi {
  const sandbox: { Radar?: RadarApi } = {};
  createContext(sandbox);
  runInContext(readFileSync(join(here, 'dashboard', 'radar.js'), 'utf8'), sandbox, { filename: 'dashboard/radar.js' });
  if (!sandbox.Radar) fail('dashboard/radar.js did not define Radar');
  return sandbox.Radar;
}

function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const names: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    names.push(name);
  }
  return names;
}

const inputArg = option('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) fail(`no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount /input`, 2);
const out = option('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const text = readFileSync(inputFile, 'utf8');
const snapshot = readSnapshot(text);
const radar = loadRadar();
const model = radar.build(snapshot);
const board = radar.boardOf(model);
const issue = boardIssue(board, snapshot);
if (issue !== null) fail(`the board would fail the gate: ${issue}`);

const total = board.reduce((s, r) => s + r.implied_value_usd, 0);
const check = { rows: board.length, total, checksum: radar.checksum(board) };

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ as_of: snapshot.as_of, model: 'dashboard/radar.js', check, rows: board })}\n`);
// The page reads the raw snapshot and refits the model itself; BOARD_CHECK lets it prove it got the same board.
writeFileSync(join(out, 'data.js'), `window.SNAPSHOT = ${JSON.stringify(snapshot)};\nwindow.BOARD_CHECK = ${JSON.stringify(check)};\n`);

const pages = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3 || shots.length > 4) fail(`screenshots/ holds ${shots.length} images; hand in 3 or 4`);
for (const name of shots) if (!IMAGE_NAME.test(name)) fail(`screenshots/${name}: names are letters, digits and . _ -`);

// Written last: the scorer rebuilds the dossier from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

const c = model.ledger.count;
process.stdout.write(
  `pre-token radar: ${model.ledger.total} protocols; ${board.length} ranked (watchlist ${c.watchlist ?? 0}/${snapshot.watchlist.length}, ` +
    `off-list ${c.offlist ?? 0}, early ${c.early ?? 0}); ${c.priced ?? 0} traded tokens, ${model.comps} in scope priced as comps; checksum ${check.checksum}\n` +
    `pre-token radar: wrote board.json, data.js, dashboard/ (${pages.length} files), screenshots/ (${shots.length}) and dossier.json to ${out}\n`,
);
