import fs from 'node:fs';
import { writeFileAtomic } from './atomic.js';
import { resolveUpdateFile } from './paths.js';
import { isRecord } from '../core/guards.js';

/** What the last successful check learned. */
export interface UpdateRecord {
  /** Epoch milliseconds of the request that produced `latestVersion`. */
  lastCheckedAt: number;
  /** The `version` field the registry returned, verbatim. */
  latestVersion: string;
}

export interface UpdateCacheStore {
  readonly file: string;
  /** Never throws; anything unreadable is simply "no memory". */
  read: () => UpdateRecord | undefined;
  /** Never throws: failing to remember a version must not affect the app. */
  write: (record: UpdateRecord) => void;
}

export interface UpdateCacheOptions {
  file?: string;
}

function isUpdateRecord(value: unknown): value is UpdateRecord {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.lastCheckedAt === 'number' &&
    Number.isFinite(value.lastCheckedAt) &&
    value.lastCheckedAt > 0 &&
    typeof value.latestVersion === 'string' &&
    value.latestVersion.length > 0
  );
}

/**
 * The one-day memory behind the update notice.
 *
 * A cache that cannot be read is not an error worth reporting: the worst case
 * is one extra request, and the notice is decoration. So every failure here is
 * silent and degrades to "we do not know yet", never to a crash or a warning
 * printed into a running frame.
 */
export function createUpdateCache(options: UpdateCacheOptions = {}): UpdateCacheStore {
  const file = options.file ?? resolveUpdateFile();

  const read = (): UpdateRecord | undefined => {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf-8'));
      return isUpdateRecord(parsed) ? parsed : undefined;
    } catch {
      // Missing, unreadable, half-written or somebody else's JSON: none of it
      // is worth a word to the user.
      return undefined;
    }
  };

  const write = (record: UpdateRecord): void => {
    try {
      writeFileAtomic(file, JSON.stringify(record, null, 2));
    } catch {
      // Failing to remember a version must not affect the app.
    }
  };

  return { file, read, write };
}
