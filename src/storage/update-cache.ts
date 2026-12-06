import fs from 'node:fs';
import path from 'node:path';
import { resolveUpdateFile } from './paths.js';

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

function isRecord(value: unknown): value is UpdateRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.lastCheckedAt === 'number' &&
    Number.isFinite(candidate.lastCheckedAt) &&
    candidate.lastCheckedAt > 0 &&
    typeof candidate.latestVersion === 'string' &&
    candidate.latestVersion.length > 0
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
      return isRecord(parsed) ? parsed : undefined;
    } catch {
      // Missing, unreadable, half-written or somebody else's JSON: none of it
      // is worth a word to the user.
      return undefined;
    }
  };

  const write = (record: UpdateRecord): void => {
    const directory = path.dirname(file);
    const temporary = path.join(directory, `.${path.basename(file)}.${process.pid}.tmp`);
    try {
      fs.mkdirSync(directory, { recursive: true });
      // Sibling plus rename, as everywhere else: an interrupted write must
      // leave the previous record rather than a truncated one.
      fs.writeFileSync(temporary, JSON.stringify(record, null, 2), 'utf-8');
      fs.renameSync(temporary, file);
    } catch {
      try {
        fs.rmSync(temporary, { force: true });
      } catch {
        // A leftover temp file is a smaller problem than a crash.
      }
    }
  };

  return { file, read, write };
}
