import { describe, expect, it } from 'vitest';
import { detectInstallMethod } from '../../src/update/install.js';

/** Detection with the filesystem probe and realpath both stubbed out. */
function detect(entryPath: string, env: NodeJS.ProcessEnv = {}) {
  return detectInstallMethod({
    entryPath,
    env,
    resolve: target => target,
    isCheckout: () => false
  });
}

describe('detectInstallMethod', () => {
  it('recognises a working copy instead of an install', () => {
    const method = detectInstallMethod({
      entryPath: '/home/dev/terminal-anki/dist/cli/main.js',
      env: {},
      resolve: target => target,
      isCheckout: () => true
    });

    expect(method).toMatchObject({ kind: 'source' });
    expect(method.display).toContain('git pull');
  });

  it('recognises running from the TypeScript entry point as a working copy', () => {
    // No injected probe: this is what `npm run dev` looks like.
    const method = detectInstallMethod({
      entryPath: '/tmp/terminal-anki/src/cli/main.ts',
      env: {}
    });
    expect(method.kind).toBe('source');
  });

  it.each([
    ['/home/me/.npm/_npx/abc123/node_modules/terminal-anki/dist/cli/main.js', 'npx'],
    ['/home/me/.local/share/pnpm/pnpm-dlx/abc/node_modules/terminal-anki/dist/cli/main.js', 'npx'],
    // pnpm v10 unpacks `pnpm dlx` into the cache instead, and that path also
    // contains `/pnpm/` — so it read as a pnpm *global* install and was
    // replaced by one.
    ['/home/me/.cache/pnpm/dlx/abc/node_modules/terminal-anki/dist/cli/main.js', 'npx'],
    ['/home/me/.bun/install/cache/bunx-abc/node_modules/terminal-anki/dist/cli/main.js', 'npx']
  ])('treats %s as a one-off run', (entryPath, kind) => {
    const method = detect(entryPath);
    expect(method.kind).toBe(kind);
    expect(method.display).toContain('terminal-anki@latest');
  });

  it('does not treat any directory named dlx as the pnpm cache', () => {
    // Only the `pnpm/dlx` pair is a cache layout. A project that happens to
    // live under ~/dlx is an ordinary install and must stay upgradable.
    const method = detect('/home/me/dlx/terminal-anki/node_modules/terminal-anki/dist/cli/main.js');
    expect(method.kind).toBe('npm');
  });

  it('still classifies a bun global install under a directory named dlx as bun', () => {
    // The configured root is a statement of fact, so it is consulted before the
    // path heuristics — otherwise this install would only ever be described to
    // the user instead of updated.
    const method = detect('/home/me/dlx/bun/bin/anki', {
      BUN_INSTALL_GLOBAL_DIR: '/home/me/dlx/bun'
    });
    expect(method.kind).toBe('bun');
  });

  it('does not confuse a bun one-off with a bun global install', () => {
    // Both live under .bun/; only the cache is throwaway.
    expect(
      detect('/home/me/.bun/install/global/node_modules/terminal-anki/dist/cli/main.js').kind
    ).toBe('bun');
  });

  it('treats npm exec as a one-off run even from a global path', () => {
    expect(
      detect('/usr/lib/node_modules/terminal-anki/dist/cli/main.js', { npm_command: 'exec' }).kind
    ).toBe('npx');
  });

  it.each([
    ['/home/me/.bun/install/global/node_modules/terminal-anki/dist/cli/main.js', 'bun'],
    ['/home/me/.local/share/pnpm/global/5/node_modules/terminal-anki/dist/cli/main.js', 'pnpm'],
    ['/home/me/.yarn/global/node_modules/terminal-anki/dist/cli/main.js', 'yarn'],
    ['/usr/lib/node_modules/terminal-anki/dist/cli/main.js', 'npm'],
    ['/opt/homebrew/lib/node_modules/terminal-anki/dist/cli/main.js', 'npm']
  ])('reads %s as a %s install', (entryPath, kind) => {
    expect(detect(entryPath).kind).toBe(kind);
  });

  it('honours an explicit bun global directory', () => {
    // Some setups put the global prefix somewhere with no /.bun/ in the path.
    const method = detect('/srv/bun-global/bin/anki', {
      BUN_INSTALL_GLOBAL_DIR: '/srv/bun-global'
    });
    expect(method.kind).toBe('bun');
  });

  it('lets the configured bun directory outrank a path marker', () => {
    // The configured directory is a statement of fact; the markers are an
    // inference from a path that may contain /pnpm/ by coincidence.
    const method = detect('/srv/pnpm/global-bun/bin/anki', {
      BUN_INSTALL_GLOBAL_DIR: '/srv/pnpm/global-bun'
    });
    expect(method.kind).toBe('bun');
  });

  it('normalises windows separators before matching', () => {
    const method = detect(
      'C:\\Users\\me\\AppData\\Roaming\\npm\\node_modules\\terminal-anki\\main.js'
    );
    expect(method.kind).toBe('npm');
  });

  it.each([
    ['bun/1.2.0 npm/? node/v24.0.0 linux x64', 'bun'],
    ['pnpm/10.0.0 npm/? node/v24.0.0 linux x64', 'pnpm'],
    ['yarn/4.1.0 npm/? node/v24.0.0 linux x64', 'yarn']
  ])('falls back to the user agent %j', (userAgent, kind) => {
    expect(detect('', { npm_config_user_agent: userAgent }).kind).toBe(kind);
  });

  it('prefers the install path over an inherited user agent', () => {
    // A bun-managed global install launched from an npm script must still be
    // upgraded with bun, or a second copy appears on PATH.
    const method = detect('/home/me/.bun/install/global/bin/anki', {
      npm_config_user_agent: 'npm/10.0.0 node/v24.0.0'
    });
    expect(method.kind).toBe('bun');
  });

  it('assumes npm when nothing is recognisable', () => {
    const method = detect('');
    expect(method.kind).toBe('npm');
  });

  it('names the command it would run', () => {
    expect(detect('/usr/lib/node_modules/terminal-anki/main.js').display).toBe(
      'npm install -g terminal-anki@latest'
    );
  });
});
