import { isNewerVersion, parseSemver } from '../core/version.js';
import type { UpdateRecord } from '../storage/update-cache.js';

/** The published package this binary came from. */
export const PACKAGE_NAME = 'terminal-anki';

export const REGISTRY_URL = `https://registry.npmjs.org/${PACKAGE_NAME}/latest`;

/**
 * How long a successful check is trusted.
 *
 * A day is the point where "there is a new version" is still news, and short
 * enough that the notice appears before somebody has to go looking.
 */
export const UPDATE_CHECK_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * How long to wait for the registry before giving up.
 *
 * Short on purpose. Nothing waits on this — it runs after the first frame — so
 * the only cost of a slow registry is nothing, and the only cost of a slow
 * *user-facing* wait would be the thing we are trying to avoid.
 */
export const UPDATE_FETCH_TIMEOUT_MS = 2000;

/** A newer version exists, and what it is. */
export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
}

const FALSY = /^(0|false|no|off)$/i;

function isTruthyEnv(value: string | undefined): boolean {
  if (value === undefined) {
    return false;
  }
  const trimmed = value.trim();
  return trimmed !== '' && !FALSY.test(trimmed);
}

/**
 * Whether this run should talk to the registry at all.
 *
 * Off by default in tests, so the suite never depends on the network or on
 * what is currently published. `NO_UPDATE_NOTIFIER` is honoured because it is
 * the convention other tools already respect and people set it once.
 */
export function shouldCheckForUpdates(
  env: NodeJS.ProcessEnv = process.env,
  isTest: boolean = env.VITEST !== undefined || env.NODE_ENV === 'test'
): boolean {
  if (isTest) {
    return false;
  }
  return (
    !isTruthyEnv(env.NO_UPDATE_NOTIFIER) &&
    !isTruthyEnv(env.TERMINAL_ANKI_NO_UPDATE_CHECK) &&
    !isTruthyEnv(env.CI)
  );
}

/**
 * Whether the memory is old enough to be worth refreshing.
 *
 * A `lastCheckedAt` in the future means the clock moved, which is exactly when
 * the arithmetic would stop working — so that counts as stale and is refetched.
 */
export function isCheckStale(record: UpdateRecord | undefined, now: number = Date.now()): boolean {
  if (record === undefined || !Number.isFinite(record.lastCheckedAt)) {
    return true;
  }
  if (now < record.lastCheckedAt) {
    return true;
  }
  return now - record.lastCheckedAt >= UPDATE_CHECK_TTL_MS;
}

/** The update a record implies for a given running version, if any. */
export function knownUpdate(
  record: UpdateRecord | undefined,
  currentVersion: string
): UpdateInfo | null {
  if (record === undefined) {
    return null;
  }
  return isNewerVersion(record.latestVersion, currentVersion)
    ? { currentVersion, latestVersion: record.latestVersion }
    : null;
}

/**
 * Ask the registry for the published version.
 *
 * Every failure — offline, DNS, a 500, a body that is not the shape npm
 * documents, a timeout — is the same answer: we do not know, so say nothing.
 * There is nothing a user could do about any of them and nothing to report.
 */
export async function fetchLatestVersion(
  fetcher: typeof fetch = fetch,
  timeoutMs: number = UPDATE_FETCH_TIMEOUT_MS
): Promise<string | null> {
  try {
    const response = await fetcher(REGISTRY_URL, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!response.ok) {
      return null;
    }
    const payload: unknown = await response.json();
    if (typeof payload !== 'object' || payload === null) {
      return null;
    }
    const version = (payload as { version?: unknown }).version;
    // A published version we cannot parse is not a version we can compare, and
    // the registry's `latest` tag is not guaranteed to be well-formed.
    if (typeof version !== 'string' || parseSemver(version) === null) {
      return null;
    }
    return version.trim().replace(/^v/, '');
  } catch {
    return null;
  }
}

export interface CheckOptions {
  currentVersion: string;
  /** The record already on disk, if the caller has it. */
  cache?: UpdateRecord | undefined;
  now?: number;
  fetchLatest?: () => Promise<string | null>;
  save?: (record: UpdateRecord) => void;
}

/** A caller that only wants the answer has nothing worth remembering. */
function noop(): void {
  // Nothing to persist.
}

/**
 * Refresh the cached record when it is stale, and report what it says.
 *
 * The cached answer is returned immediately when it is still fresh, so a run
 * started twice in an afternoon makes one request in total. When the refresh
 * fails the *stale* answer is still returned: a version that was new yesterday
 * is almost certainly still new, and withholding it would make an offline
 * machine permanently unaware instead of merely out of date.
 */
export async function checkForUpdate(options: CheckOptions): Promise<UpdateInfo | null> {
  const {
    currentVersion,
    now = Date.now(),
    fetchLatest = fetchLatestVersion,
    save = noop
  } = options;
  const cache = options.cache;

  if (!isCheckStale(cache, now)) {
    return knownUpdate(cache, currentVersion);
  }

  const latestVersion = await fetchLatest();
  if (latestVersion === null) {
    return knownUpdate(cache, currentVersion);
  }

  save({ lastCheckedAt: now, latestVersion });
  return knownUpdate({ lastCheckedAt: now, latestVersion }, currentVersion);
}
