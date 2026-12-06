import { describe, expect, it, vi } from 'vitest';
import { runUpdate, windowsCommandLine } from '../../src/cli/update.js';
import type { ParsedArgs } from '../../src/cli/args.js';
import type { InstallMethod } from '../../src/update/install.js';

const NPM: InstallMethod = {
  kind: 'npm',
  command: 'npm',
  args: ['install', '-g', 'terminal-anki@latest'],
  display: 'npm install -g terminal-anki@latest'
};

const NPX: InstallMethod = {
  kind: 'npx',
  display: 'npx terminal-anki@latest',
  reason: 'a one-off run has nothing installed to upgrade'
};

function args(overrides: Partial<ParsedArgs> = {}): ParsedArgs {
  return { command: 'update', dryRun: false, unknown: [], ...overrides };
}

/** Collect everything the command said, and whether it was flagged as an error. */
function harness(options: { latest: string | null; method?: InstallMethod; exit?: number }) {
  const lines: { text: string; isError: boolean }[] = [];
  const run = vi.fn(() => Promise.resolve(options.exit ?? 0));
  const save = vi.fn();
  const detect = vi.fn(() => options.method ?? NPM);

  return {
    lines,
    run,
    save,
    detect,
    deps: {
      currentVersion: '2.1.2',
      fetchLatest: () => Promise.resolve(options.latest),
      detect,
      save,
      run,
      write: (text: string, isError = false) => {
        lines.push({ text, isError });
      }
    }
  };
}

const said = (lines: { text: string }[]): string => lines.map(line => line.text).join('\n');

/**
 * On Windows the managers are `.cmd` shims, so `runCommand` asks `cmd.exe` for a
 * shell with one command line instead of handing an argument array to
 * `shell: true` — which Node deprecates as DEP0190 because it concatenates
 * without escaping.
 */
describe('windowsCommandLine', () => {
  it('joins a command and its arguments into one line', () => {
    expect(windowsCommandLine('npm', ['install', '-g', 'terminal-anki@latest'])).toBe(
      'npm install -g terminal-anki@latest'
    );
  });

  it('quotes a part containing whitespace', () => {
    // An install rooted at `C:\Program Files\...` is the case that breaks
    // without quoting, and is why this is not a plain join.
    expect(windowsCommandLine('C:\\Program Files\\nodejs\\npm.cmd', ['install', '-g'])).toBe(
      '"C:\\Program Files\\nodejs\\npm.cmd" install -g'
    );
  });

  it('doubles a quote inside a quoted part', () => {
    // cmd's own escape; no argument we pass contains one, but the helper must
    // not silently produce a command that means something else.
    expect(windowsCommandLine('npm', ['a"b'])).toBe('npm "a""b"');
  });
});

describe('runUpdate', () => {
  it('says so and does nothing when the version is current', async () => {
    const { lines, run, detect, deps } = harness({ latest: '2.1.2' });

    const result = await runUpdate(args(), deps);

    expect(result.code).toBe(0);
    expect(said(lines)).toContain('Already up to date (2.1.2).');
    expect(run).not.toHaveBeenCalled();
    // Nothing to upgrade means there is no reason to work out how.
    expect(detect).not.toHaveBeenCalled();
  });

  it('runs the detected command for a newer version', async () => {
    const { lines, run, save, deps } = harness({ latest: '2.2.0' });

    const result = await runUpdate(args(), deps);

    expect(result.code).toBe(0);
    expect(said(lines)).toContain('2.1.2 → 2.2.0');
    expect(run).toHaveBeenCalledWith('npm', ['install', '-g', 'terminal-anki@latest']);
    expect(said(lines)).toContain('Updated to 2.2.0');
    // The cache is refreshed either way, so the menu does not nag about a
    // version that has just been installed.
    expect(save).toHaveBeenCalledWith({
      lastCheckedAt: expect.any(Number),
      latestVersion: '2.2.0'
    });
  });

  it('prints the command instead of running it with --dry-run', async () => {
    const { lines, run, deps } = harness({ latest: '2.2.0' });

    const result = await runUpdate(args({ dryRun: true }), deps);

    expect(result.code).toBe(0);
    expect(run).not.toHaveBeenCalled();
    expect(said(lines)).toContain('--dry-run');
    expect(said(lines)).toContain('npm install -g terminal-anki@latest');
  });

  it('prints instructions rather than running when the install is not ours', async () => {
    const { lines, run, deps } = harness({ latest: '2.2.0', method: NPX });

    const result = await runUpdate(args(), deps);

    expect(result.code).toBe(0);
    expect(run).not.toHaveBeenCalled();
    expect(said(lines)).toContain('npx terminal-anki@latest');
    expect(said(lines)).toContain('nothing installed to upgrade');
  });

  it('fails without doing anything when the registry cannot be reached', async () => {
    const { lines, run, save, deps } = harness({ latest: null });

    const result = await runUpdate(args(), deps);

    expect(result.code).toBe(1);
    expect(run).not.toHaveBeenCalled();
    // Not recorded: a failed request teaches us nothing about the latest
    // version, and pretending otherwise would suppress the next attempt.
    expect(save).not.toHaveBeenCalled();
    const failure = lines.find(line => line.isError);
    expect(failure?.text).toContain('Could not reach the npm registry');
  });

  it('passes the installer exit code through and says the old version stands', async () => {
    const { lines, deps } = harness({ latest: '2.2.0', exit: 3 });

    const result = await runUpdate(args(), deps);

    expect(result.code).toBe(3);
    const failure = lines.find(line => line.isError);
    expect(failure?.text).toContain('exited 3');
    expect(failure?.text).toContain('2.1.2 is still installed');
  });

  it('never trusts the cached version for an explicit update', async () => {
    // The user asked now; a day-old answer is exactly what they do not want.
    const fetchLatest = vi.fn(() => Promise.resolve('2.2.0'));
    const { deps } = harness({ latest: '2.2.0' });

    await runUpdate(args(), { ...deps, fetchLatest });

    expect(fetchLatest).toHaveBeenCalledOnce();
  });
});
