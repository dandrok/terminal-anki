#!/usr/bin/env node
import { helpText, parseArgs, type ParsedArgs } from './args.js';
import { showError } from '../ui/messages.js';
import { APP_VERSION as version } from '../version.js';
import type { InterfaceMode } from '../config/interface.js';

/**
 * Interactive mode only.
 *
 * Ink and React are reached through a dynamic import so `--help` and
 * `--version` never load them: they cost roughly 200ms (~53ms without, ~260ms
 * with). `tests/cli/startup-budget.test.ts` fails if a static import creeps in.
 */
async function runInteractive(
  studyOnly: boolean,
  requested: InterfaceMode | undefined
): Promise<number> {
  if (!process.stdin.isTTY) {
    showError('Terminal Anki needs an interactive terminal. Try `anki --help`.');
    return 1;
  }

  const [{ createStore }, { start }] = await Promise.all([
    import('../state/store.js'),
    import('../ui/start.js')
  ]);

  const store = createStore();

  // Deferred writes must not be lost when the process is interrupted.
  installFlushOnSignal(store);

  try {
    // The requested interface travels in, not through the config file: `start`
    // resolves it against the stored preference and decides the screen mode,
    // but nothing on this path ever writes settings.
    await start(store, studyOnly ? 'study' : 'menu', { interface: requested });
  } finally {
    store.dispose();
  }
  return 0;
}

/**
 * Flush deferred writes when the process is interrupted.
 *
 * Both the parent and the child hold a store with pending grades, and Ctrl+C
 * reaches every process in the foreground group — so the child needs this just
 * as much as the parent, or a session interrupted mid-study loses its grades.
 */
function installFlushOnSignal(store: { flush: () => void }): void {
  const flushAndExit = (code: number) => () => {
    try {
      store.flush();
    } catch (error) {
      showError(
        `Could not save before exiting: ${error instanceof Error ? error.message : String(error)}`
      );
    }
    process.exit(code);
  };
  process.once('SIGINT', flushAndExit(130));
  process.once('SIGTERM', flushAndExit(143));
}

/**
 * Run a one-shot file command.
 *
 * Loaded on demand so neither the import machinery nor `node:sqlite` is
 * reachable from `--help`, which `tests/cli/startup-budget.test.ts` enforces.
 */
async function runTransfer(args: ParsedArgs): Promise<number> {
  const { runExport, runImport } = await import('./transfer.js');
  const result = args.command === 'import' ? runImport(args) : runExport(args);
  for (const line of result.lines) {
    if (result.code === 0) {
      console.log(line);
    } else {
      showError(line);
    }
  }
  return result.code;
}

/**
 * Run the self-update command.
 *
 * Loaded on demand like `transfer`, so `--help` never pays for the registry
 * client or `node:child_process`.
 */
async function runSelfUpdate(args: ParsedArgs): Promise<number> {
  const { runUpdate } = await import('./update.js');
  const { code } = await runUpdate(args, { currentVersion: version });
  return code;
}

/**
 * Mention a newer version on `--version`, if one is already known.
 *
 * Reads the cache and nothing else: no request, so this stays as fast as
 * printing a number and still works offline. Written to stderr, so anything
 * parsing stdout still gets exactly one version string and nothing else.
 */
async function reportKnownUpdate(currentVersion: string): Promise<void> {
  try {
    const [{ createUpdateCache }, { knownUpdate, shouldCheckForUpdates }] = await Promise.all([
      import('../storage/update-cache.js'),
      import('../update/check.js')
    ]);
    if (!shouldCheckForUpdates()) {
      return;
    }
    const update = knownUpdate(createUpdateCache().read(), currentVersion);
    if (update !== null) {
      process.stderr.write(`Update available: ${update.latestVersion} (run \`anki update\`)\n`);
    }
  } catch {
    // A hint about an update is never worth failing `--version` over.
  }
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  const { command, unknown } = args;

  if (unknown.length > 0) {
    showError(`Unknown option(s): ${unknown.join(', ')}`);
    console.log(helpText(version));
    return 1;
  }

  // A contradictory command line is reported before anything runs, so it can
  // never be mistaken for "one of them quietly won".
  if (args.error !== undefined) {
    showError(args.error);
    console.log(helpText(version));
    return 1;
  }

  switch (command) {
    case 'help':
      console.log(helpText(version));
      return 0;
    case 'version':
      console.log(version);
      await reportKnownUpdate(version);
      return 0;
    case 'study':
      return runInteractive(true, args.interface);
    case 'import':
    case 'export':
      return runTransfer(args);
    case 'update':
      return runSelfUpdate(args);
    case 'interactive':
      return runInteractive(false, args.interface);
  }
}

main()
  .then(code => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    // A failure must not exit 0: scripts and CI need to see it.
    showError(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
