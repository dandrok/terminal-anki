import { describe, expect, it, vi } from 'vitest';
import {
  REGISTRY_URL,
  UPDATE_CHECK_TTL_MS,
  checkForUpdate,
  fetchLatestVersion,
  isCheckStale,
  knownUpdate,
  shouldCheckForUpdates
} from '../../src/update/check.js';
import type { UpdateRecord } from '../../src/storage/update-cache.js';

const DAY = UPDATE_CHECK_TTL_MS;
const NOW = 1_700_000_000_000;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

/** A `fetch` stand-in that answers with one prepared body. */
function fetcherAnswering(body: unknown, status = 200): () => Promise<Response> {
  return () => Promise.resolve(jsonResponse(body, status));
}

describe('shouldCheckForUpdates', () => {
  it('checks when nothing says otherwise', () => {
    expect(shouldCheckForUpdates({}, false)).toBe(true);
  });

  it('never checks in the test suite', () => {
    // Otherwise the suite would depend on the network and on what happens to
    // be published at the moment it runs.
    expect(shouldCheckForUpdates({}, true)).toBe(false);
  });

  it.each(['1', 'true', 'yes', 'on', ' truthy '])('honours NO_UPDATE_NOTIFIER=%j', value => {
    expect(shouldCheckForUpdates({ NO_UPDATE_NOTIFIER: value }, false)).toBe(false);
  });

  it.each(['1', 'true'])('honours TERMINAL_ANKI_NO_UPDATE_CHECK=%j', value => {
    expect(shouldCheckForUpdates({ TERMINAL_ANKI_NO_UPDATE_CHECK: value }, false)).toBe(false);
  });

  it.each(['1', 'true'])('never checks in CI', value => {
    expect(shouldCheckForUpdates({ CI: value }, false)).toBe(false);
  });

  it.each(['0', 'false', 'no', 'off', '', '   '])(
    'treats %j as "not set", not as "disabled"',
    value => {
      // The no-* convention is that a variable being present is not enough;
      // `=0` must mean the check still happens.
      expect(shouldCheckForUpdates({ NO_UPDATE_NOTIFIER: value }, false)).toBe(true);
      expect(shouldCheckForUpdates({ TERMINAL_ANKI_NO_UPDATE_CHECK: value }, false)).toBe(true);
      expect(shouldCheckForUpdates({ CI: value }, false)).toBe(true);
    }
  );
});

describe('isCheckStale', () => {
  const record: UpdateRecord = { lastCheckedAt: NOW, latestVersion: '2.2.0' };

  it('is stale when nothing has been recorded', () => {
    expect(isCheckStale(undefined, NOW)).toBe(true);
  });

  it('is fresh inside the window', () => {
    expect(isCheckStale(record, NOW + DAY - 1)).toBe(false);
  });

  it('is stale exactly at the boundary', () => {
    expect(isCheckStale(record, NOW + DAY)).toBe(true);
  });

  it('is stale when the clock moved backwards', () => {
    // Otherwise the check would be suppressed until the future arrives.
    expect(isCheckStale(record, NOW - 1)).toBe(true);
  });

  it('is stale when the timestamp is not a number', () => {
    expect(isCheckStale({ lastCheckedAt: Number.NaN, latestVersion: '2.2.0' }, NOW)).toBe(true);
  });
});

describe('knownUpdate', () => {
  it('reports nothing without a record', () => {
    expect(knownUpdate(undefined, '2.1.2')).toBeNull();
  });

  it('reports nothing when the record is not newer', () => {
    expect(knownUpdate({ lastCheckedAt: NOW, latestVersion: '2.1.2' }, '2.1.2')).toBeNull();
    expect(knownUpdate({ lastCheckedAt: NOW, latestVersion: '2.0.0' }, '2.1.2')).toBeNull();
  });

  it('reports both versions when the record is newer', () => {
    expect(knownUpdate({ lastCheckedAt: NOW, latestVersion: '2.2.0' }, '2.1.2')).toEqual({
      currentVersion: '2.1.2',
      latestVersion: '2.2.0'
    });
  });
});

describe('fetchLatestVersion', () => {
  it('asks the registry for the latest tag', async () => {
    const fetcher = vi.fn((_input: string | URL | Request) =>
      Promise.resolve(jsonResponse({ version: '2.2.0' }))
    );
    await fetchLatestVersion(fetcher);

    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0][0]).toBe(REGISTRY_URL);
  });

  it('returns the published version', async () => {
    expect(await fetchLatestVersion(fetcherAnswering({ version: '2.2.0' }))).toBe('2.2.0');
  });

  it('drops a leading v, so comparisons get a plain semver', async () => {
    expect(await fetchLatestVersion(fetcherAnswering({ version: 'v2.2.0' }))).toBe('2.2.0');
  });

  it.each([
    ['a body that is not a version', { version: 'latest' }],
    ['an empty object', {}],
    ['null', null],
    ['a string body', '2.2.0']
  ])('answers null for %s', async (_label, body) => {
    expect(await fetchLatestVersion(fetcherAnswering(body))).toBeNull();
  });

  it('answers null for a failed response', async () => {
    expect(await fetchLatestVersion(fetcherAnswering({ version: '2.2.0' }, 503))).toBeNull();
  });

  it('answers null when the request throws', async () => {
    expect(await fetchLatestVersion(() => Promise.reject(new Error('offline')))).toBeNull();
  });
});

describe('checkForUpdate', () => {
  const fresh: UpdateRecord = { lastCheckedAt: NOW, latestVersion: '2.2.0' };
  const stale: UpdateRecord = { lastCheckedAt: NOW - DAY, latestVersion: '2.1.9' };

  it('answers from a fresh cache without asking the network', async () => {
    const fetchLatest = vi.fn(() => Promise.resolve('2.2.0'));
    const save = vi.fn();

    const update = await checkForUpdate({
      currentVersion: '2.1.2',
      cache: fresh,
      now: NOW,
      fetchLatest,
      save
    });

    expect(fetchLatest).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(update).toEqual({ currentVersion: '2.1.2', latestVersion: '2.2.0' });
  });

  it('refreshes a stale cache and remembers the answer', async () => {
    const save = vi.fn();

    const update = await checkForUpdate({
      currentVersion: '2.1.2',
      cache: stale,
      now: NOW,
      fetchLatest: () => Promise.resolve('2.2.0'),
      save
    });

    expect(save).toHaveBeenCalledWith({ lastCheckedAt: NOW, latestVersion: '2.2.0' });
    expect(update).toEqual({ currentVersion: '2.1.2', latestVersion: '2.2.0' });
  });

  it('records the answer even when there is nothing newer to report', async () => {
    // Otherwise an up-to-date install would re-ask on every single launch.
    const save = vi.fn();

    const update = await checkForUpdate({
      currentVersion: '2.1.2',
      now: NOW,
      fetchLatest: () => Promise.resolve('2.1.2'),
      save
    });

    expect(save).toHaveBeenCalledWith({ lastCheckedAt: NOW, latestVersion: '2.1.2' });
    expect(update).toBeNull();
  });

  it('falls back to the stale answer when the registry cannot be reached', async () => {
    // A version that was new yesterday is almost certainly still new, and
    // withholding it would make an offline machine permanently unaware.
    const save = vi.fn();

    const update = await checkForUpdate({
      currentVersion: '2.1.2',
      cache: stale,
      now: NOW,
      fetchLatest: () => Promise.resolve(null),
      save
    });

    expect(save).not.toHaveBeenCalled();
    expect(update).toEqual({ currentVersion: '2.1.2', latestVersion: '2.1.9' });
  });

  it('says nothing at all when there is no cache and no network', async () => {
    expect(
      await checkForUpdate({
        currentVersion: '2.1.2',
        now: NOW,
        fetchLatest: () => Promise.resolve(null)
      })
    ).toBeNull();
  });
});
