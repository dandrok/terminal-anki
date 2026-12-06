import { spawn } from 'node:child_process';
import { isNewerVersion } from '../core/version.js';
import { createUpdateCache, type UpdateRecord } from '../storage/update-cache.js';
import { PACKAGE_NAME, fetchLatestVersion, type UpdateInfo } from '../update/check.js';
import { detectInstallMethod, type InstallMethod } from '../update/install.js';
import { showError } from '../ui/messages.js';
import type { ParsedArgs } from './args.js';

export interface UpdateResult {
  code: number;
}

type InPlaceMethod = Extract<InstallMethod, { command: string }>;

/**
 * Whether the detected install can be replaced by running one command.
 *
 * A user-defined guard rather than an inline `kind` comparison: the first
 * variant's discriminant is itself a union, and stating the narrowing once here
 * means every later use of `command` and `args` is checked against it.
 */
function isUpgradableInPlace(method: InstallMethod): method is InPlaceMethod {
  return method.kind !== 'npx' && method.kind !== 'source';
}

export interface UpdateDeps {
  currentVersion: string;
  /** Injected in tests; defaults to the real registry request. */
  fetchLatest?: () => Promise<string | null>;
  detect?: () => InstallMethod;
  save?: (record: UpdateRecord) => void;
  run?: (command: string, args: readonly string[]) => Promise<number>;
  write?: (line: string, isError?: boolean) => void;
}

/**
 * Build the single command line `cmd.exe` is given on Windows.
 *
 * Exported so the quoting can be asserted without a Windows machine. Only parts
 * containing whitespace or a quote are wrapped; every argument the update path
 * passes is a constant from `install.ts`, so this only has to survive an
 * install rooted at `C:\Program Files\...`.
 */
export function windowsCommandLine(command: string, args: readonly string[]): string {
  return [command, ...args]
    .map(part => (/[\s"]/.test(part) ? `"${part.replaceAll('"', '""')}"` : part))
    .join(' ');
}

/**
 * Run a package manager with the terminal attached.
 *
 * `stdio: 'inherit'` on purpose: an installer asks progress questions and
 * writes progress bars, and capturing that to print it afterwards would turn a
 * familiar `npm install` into a silent pause followed by a wall of text.
 */
function runCommand(command: string, args: readonly string[]): Promise<number> {
  return new Promise(resolve => {
    let settled = false;
    const settle = (code: number): void => {
      if (!settled) {
        settled = true;
        resolve(code);
      }
    };

    // Windows resolves `npm`, `pnpm`, `yarn` and `bun` to `.cmd` shims, and Node
    // refuses to spawn one without a shell. The shell is therefore asked for
    // outright, with one command line, rather than handing an argument array to
    // `shell: true` — which Node deprecates as DEP0190 precisely because it
    // concatenates the array without escaping it.
    const child =
      process.platform === 'win32'
        ? spawn(
            process.env.ComSpec ?? 'cmd.exe',
            ['/d', '/s', '/c', windowsCommandLine(command, args)],
            { stdio: 'inherit' }
          )
        : spawn(command, [...args], { stdio: 'inherit' });
    // ENOENT arrives here — the detected manager is named on PATH, not proven
    // to exist — and is reported as an ordinary failure rather than a crash.
    child.once('error', () => settle(1));
    child.once('close', code => settle(code ?? 1));
  });
}

/**
 * The `anki update` command.
 *
 * Prints as it goes rather than returning lines to be printed later, because it
 * hands the terminal to `npm` half way through: collecting the messages would
 * put the installer's own output above the line that announced it.
 *
 * The explicit command never trusts the cache. The user asked *now*, which is
 * exactly the case where a day-old answer is the wrong one.
 */
export async function runUpdate(args: ParsedArgs, deps: UpdateDeps): Promise<UpdateResult> {
  const write =
    deps.write ??
    ((line: string, isError = false): void => {
      if (isError) {
        showError(line);
      } else {
        console.log(line);
      }
    });
  const fetchLatest = deps.fetchLatest ?? fetchLatestVersion;
  const detect = deps.detect ?? detectInstallMethod;
  const cache = createUpdateCache();
  const save = deps.save ?? cache.write;
  const run = deps.run ?? runCommand;

  write(`Checking the npm registry for ${PACKAGE_NAME}…`);
  const latestVersion = await fetchLatest();

  if (latestVersion === null) {
    write(
      `Could not reach the npm registry, so nothing was changed. ${deps.currentVersion} is still installed.`,
      true
    );
    return { code: 1 };
  }

  save({ lastCheckedAt: Date.now(), latestVersion });

  if (!isNewerVersion(latestVersion, deps.currentVersion)) {
    write(`Already up to date (${deps.currentVersion}).`);
    return { code: 0 };
  }

  // Shown before anything runs, so a failure is read against the version it was
  // meant to reach.
  describe(deps.currentVersion, latestVersion, write);

  const method = detect();

  if (!isUpgradableInPlace(method)) {
    write(`Nothing here to upgrade — ${method.reason}. Run:`);
    write(`  ${method.display}`);
    return { code: 0 };
  }

  if (args.dryRun) {
    write('--dry-run: nothing was run. Would run:');
    write(`  ${method.display}`);
    return { code: 0 };
  }

  write(`Running \`${method.display}\`…`);
  const code = await run(method.command, method.args);

  if (code === 0) {
    write(`Updated to ${latestVersion}. Restart anki to use it.`);
  } else {
    write(
      `\`${method.display}\` exited ${code}, so ${deps.currentVersion} is still installed.`,
      true
    );
  }
  return { code };
}

function describe(
  currentVersion: string,
  latestVersion: string,
  write: (line: string, isError?: boolean) => void
): void {
  const update: UpdateInfo = { currentVersion, latestVersion };
  write(`${update.currentVersion} → ${update.latestVersion}`);
}
