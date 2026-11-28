// Token Radar entry point.
//
// A sealed DefiLlama snapshot goes in; a ranked board, the dashboard's data,
// the dashboard and its screenshots, and the dossier the judge reads come out.
//
//   node main.ts [--input <snapshot.json | dir/snapshot.json>] [--output <dir>]
//
// --input defaults to /input. --output defaults to $MAKEFUN_OUTPUT_DIR, then /output.
// The snapshot must exist (exit 2 when it does not); a board that fails validation,
// too few screenshots, or a bad screenshot name stops the run with exit 1.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  boardIssue,
  buildRadar,
  dataScript,
  parseSnapshot,
} from './lib/model.ts';
import type { Snapshot } from './lib/model.ts';
import {
  buildDossier,
} from './vendor/makefun-board.ts';

/** A screenshot name the dossier accepts: a letter, digit or _ first, then up to 127 of letters, digits, . _ and -. */
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** Write an error to stderr and stop the run with the given exit code. */
function die(message: string, code: number): never {
  process.stderr.write(`token-radar: ${message}\n`);
  process.exit(code);
}

/** The value of a `--name value` or `--name=value` flag, or undefined when it is absent. */
function flagValue(argv: string[], name: string): string | undefined {
  const bare = `--${name}`;
  const glued = `${bare}=`;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === bare) return argv[i + 1];
    if (arg !== undefined && arg.startsWith(glued)) return arg.slice(glued.length);
  }
  return undefined;
}

/** Copy every non-dot regular file under `from` into `to`, keeping subdirectories, and count the files. */
function copyFiles(from: string, to: string): number {
  if (!existsSync(from)) die(`source directory ${from} is missing`, 1);
  mkdirSync(to, { recursive: true });
  let copied = 0;
  const walk = (srcDir: string, dstDir: string): void => {
    for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const srcPath = join(srcDir, entry.name);
      const dstPath = join(dstDir, entry.name);
      if (entry.isDirectory()) {
        mkdirSync(dstPath, { recursive: true });
        walk(srcPath, dstPath);
      } else if (entry.isFile()) {
        copyFileSync(srcPath, dstPath);
        copied += 1;
      }
    }
  };
  walk(from, to);
  return copied;
}

function main(): void {
  const args = process.argv.slice(2);
  const here = dirname(fileURLToPath(import.meta.url));

  const inputGiven = flagValue(args, 'input') ?? '/input';
  const snapshotFile = inputGiven.endsWith('.json') ? inputGiven : join(inputGiven, 'snapshot.json');
  if (!existsSync(snapshotFile)) {
    die(`no snapshot file at ${snapshotFile}; pass --input <snapshot.json> or a directory holding snapshot.json`, 2);
  }

  const outDir = resolve(flagValue(args, 'output') ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

  let snapshot: Snapshot;
  try {
    snapshot = parseSnapshot(readFileSync(snapshotFile, 'utf8'));
  } catch (err) {
    die(`cannot parse ${snapshotFile}: ${err instanceof Error ? err.message : String(err)}`, 1);
  }

  const { board, radar } = buildRadar(snapshot);
  const problem = boardIssue(board, snapshot);
  if (problem !== null) die(`board failed validation: ${problem}`, 1);

  mkdirSync(outDir, { recursive: true });

  const boardFile = join(outDir, 'board.json');
  writeFileSync(boardFile, `${JSON.stringify({ rows: board })}\n`, 'utf8');

  const scriptFile = join(outDir, 'data.js');
  writeFileSync(scriptFile, dataScript(radar), 'utf8');

  const dashDir = join(outDir, 'dashboard');
  const dashFiles = copyFiles(join(here, 'dashboard'), dashDir);

  const shotsDir = join(outDir, 'screenshots');
  const shotFiles = copyFiles(join(here, 'screenshots'), shotsDir);
  if (shotFiles < 3) die(`only ${shotFiles} screenshot(s) copied, need at least 3`, 1);
  for (const name of readdirSync(shotsDir)) {
    if (!SHOT_NAME.test(name)) die(`screenshot name ${name} is not allowed`, 1);
  }

  const dossierFile = join(outDir, 'dossier.json');
  writeFileSync(
    dossierFile,
    buildDossier(outDir, {
      text_max_bytes: 65536,
      screenshots: { max: 4, max_bytes: 524288 },
      dashboard: { max_files: 400, max_bytes: 4194304 },
    }),
  );

  console.log(
    `Snapshot holds ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist; ` +
      `scored ${board.length} rows (${radar.early_size} early rows, ${radar.live_size} live-token rows set aside).`,
  );
  console.log(
    `Wrote ${boardFile}, ${scriptFile}, ${dashDir} (${dashFiles} files), ${shotsDir} (${shotFiles} images), ${dossierFile}.`,
  );
}

main();
