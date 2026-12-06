import fs from 'node:fs';
import path from 'node:path';
import { PACKAGE_NAME } from './check.js';

/**
 * How this binary was installed, and therefore how to replace it.
 *
 * Guessing wrong here is not cosmetic: `npm install -g` over a pnpm install
 * leaves two copies on PATH, and the older one may be the one that runs. So the
 * detection reads the path the running file actually came from first, and only
 * falls back to the environment when the path says nothing.
 */
export type InstallMethod =
  | {
      /** Upgradable in place, with one command. */
      kind: 'npm' | 'pnpm' | 'yarn' | 'bun';
      command: string;
      args: string[];
      display: string;
    }
  | {
      /**
       * Not ours to overwrite. Running the displayed command is the user's
       * call, so these are printed rather than executed.
       */
      kind: 'npx' | 'source';
      display: string;
      reason: string;
    };

type GlobalManager = Extract<InstallMethod['kind'], 'npm' | 'pnpm' | 'yarn' | 'bun'>;

const LATEST = `${PACKAGE_NAME}@latest`;

const INSTALL_ARGS: Record<GlobalManager, string[]> = {
  npm: ['install', '-g', LATEST],
  pnpm: ['add', '-g', LATEST],
  yarn: ['global', 'add', LATEST],
  bun: ['add', '-g', LATEST]
};

function globalAdd(manager: GlobalManager): InstallMethod {
  return {
    kind: manager,
    command: manager,
    args: INSTALL_ARGS[manager],
    display: `${manager} ${INSTALL_ARGS[manager].join(' ')}`
  };
}

/**
 * Path fragments that identify an install location, most specific first.
 *
 * Read off the entry point rather than the environment, because the environment
 * is inherited: a `bun`-managed global install launched from an npm script must
 * still be upgraded with bun.
 */
const INSTALL_PATH_MARKERS: readonly { fragment: string; manager: GlobalManager }[] = [
  { fragment: '/.bun/', manager: 'bun' },
  { fragment: '/.local/share/pnpm/', manager: 'pnpm' },
  { fragment: '/pnpm/', manager: 'pnpm' },
  { fragment: '/.yarn/', manager: 'yarn' },
  { fragment: '/yarn/', manager: 'yarn' }
];

function realpath(target: string): string {
  try {
    return fs.realpathSync(target);
  } catch {
    return target;
  }
}

/**
 * Whether the entry point came from a working copy rather than an install.
 *
 * Recognised by running a source file at all, or by the package root still
 * holding the TypeScript entry point the build came from.
 */
function isSourceCheckout(resolvedEntry: string): boolean {
  const normalized = resolvedEntry.replaceAll('\\', '/');
  if (normalized.endsWith('.ts') || normalized.endsWith('.tsx')) {
    return true;
  }
  const packageRoot = path.resolve(path.dirname(resolvedEntry), '..', '..');
  return fs.existsSync(path.join(packageRoot, 'src', 'cli', 'main.ts'));
}

/** A throwaway run — npx and friends install nothing of their own to upgrade. */
function isEphemeralRun(resolved: string, env: NodeJS.ProcessEnv): boolean {
  return (
    resolved.includes('/_npx/') ||
    resolved.includes('/pnpm-dlx/') ||
    // pnpm v10 unpacks `pnpm dlx` into `<cacheDir>/dlx/<hash>` instead of the
    // older `pnpm-dlx` directory, and that cache sits under `pnpm/` — so
    // without this it reads as a pnpm *global* install and gets replaced by
    // one, turning a one-off run into a permanent install. Matched as the
    // `pnpm/dlx` pair, not a bare `/dlx/`: that would also swallow a perfectly
    // ordinary install living under a directory somebody named `dlx`.
    resolved.includes('/pnpm/dlx/') ||
    resolved.includes('/bunx/') ||
    // `bunx` unpacks into bun's own cache rather than a bunx-named directory,
    // for the same reason as above.
    resolved.includes('/.bun/install/cache/') ||
    env.npm_command === 'exec'
  );
}

/**
 * Whether the entry point sits inside the configured Bun global root.
 *
 * Checked before every path heuristic, because it is a statement of fact where
 * those are inference: a Bun root is wherever the user pointed it, and may
 * legitimately live under a directory called `dlx` or somewhere the markers
 * would read as `/pnpm/`.
 */
function isInsideBunGlobalDir(
  resolved: string,
  env: NodeJS.ProcessEnv,
  resolve: (target: string) => string
): boolean {
  const bunGlobal = env.BUN_INSTALL_GLOBAL_DIR?.trim();
  if (bunGlobal === undefined || bunGlobal === '') {
    return false;
  }
  return resolved.startsWith(`${resolve(bunGlobal).replace(/\/+$/, '')}/`);
}

function byInstallPath(resolved: string): GlobalManager | undefined {
  const marker = INSTALL_PATH_MARKERS.find(entry => resolved.includes(entry.fragment));
  if (marker !== undefined) {
    return marker.manager;
  }

  // Any ordinary node_modules path belongs to npm, and testing it before the
  // user agent is what keeps an inherited runner environment from redirecting
  // the upgrade elsewhere.
  return resolved.includes('/node_modules/') ? 'npm' : undefined;
}

function byUserAgent(userAgent: string): GlobalManager | undefined {
  const managers: readonly GlobalManager[] = ['bun', 'pnpm', 'yarn'];
  return managers.find(manager => userAgent.startsWith(`${manager}/`));
}

export interface DetectOptions {
  entryPath?: string | undefined;
  env?: NodeJS.ProcessEnv;
  /** Injected for tests; defaults to `fs.realpathSync` with a fallback. */
  resolve?: (target: string) => string;
  /** Injected for tests; defaults to the filesystem probe above. */
  isCheckout?: (resolvedEntry: string) => boolean;
}

export function detectInstallMethod(options: DetectOptions = {}): InstallMethod {
  const env = options.env ?? process.env;
  const entry = options.entryPath ?? process.argv[1];
  const resolve = options.resolve ?? realpath;
  const isCheckout = options.isCheckout ?? isSourceCheckout;

  const resolved = (entry === undefined ? '' : resolve(entry)).replaceAll('\\', '/');

  if (resolved !== '' && isCheckout(resolved)) {
    return {
      kind: 'source',
      display: 'git pull && npm install && npm run build',
      reason: 'this is a working copy, not an installed package'
    };
  }

  // Before the heuristics: a Bun global root that happens to sit under a
  // directory named `dlx`, or inside something the markers read as `/pnpm/`,
  // is still a real install and has to be updated rather than merely described.
  if (isInsideBunGlobalDir(resolved, env, resolve)) {
    return globalAdd('bun');
  }

  if (isEphemeralRun(resolved, env)) {
    return {
      kind: 'npx',
      display: `npx ${LATEST}`,
      reason: 'a one-off run has nothing installed to upgrade'
    };
  }

  const detected = byInstallPath(resolved) ?? byUserAgent(env.npm_config_user_agent ?? '') ?? 'npm';
  return globalAdd(detected);
}
