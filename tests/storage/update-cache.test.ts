import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createUpdateCache } from '../../src/storage/update-cache.js';

let workspace: string;
let cacheFile: string;

beforeEach(() => {
  workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'anki-update-'));
  cacheFile = path.join(workspace, 'update.json');
});

afterEach(() => {
  fs.rmSync(workspace, { recursive: true, force: true });
});

describe('createUpdateCache', () => {
  it('remembers nothing before the first check', () => {
    expect(createUpdateCache({ file: cacheFile }).read()).toBeUndefined();
  });

  it('round-trips a record and creates the directory', () => {
    const nested = path.join(workspace, 'deeper', 'update.json');
    const record = { lastCheckedAt: 1_700_000_000_000, latestVersion: '2.2.0' };

    createUpdateCache({ file: nested }).write(record);

    expect(createUpdateCache({ file: nested }).read()).toEqual(record);
  });

  it('replaces the previous record rather than appending to it', () => {
    const cache = createUpdateCache({ file: cacheFile });
    cache.write({ lastCheckedAt: 1, latestVersion: '2.2.0' });
    cache.write({ lastCheckedAt: 2, latestVersion: '2.3.0' });

    expect(cache.read()).toEqual({ lastCheckedAt: 2, latestVersion: '2.3.0' });
  });

  it.each([
    ['not json at all', 'nope'],
    ['an empty file', ''],
    ['a json array', '[]'],
    ['null', 'null'],
    ['a string', '"2.2.0"'],
    ['a missing version', '{"lastCheckedAt":1700000000000}'],
    ['a version of the wrong type', '{"lastCheckedAt":1700000000000,"latestVersion":42}'],
    ['a missing timestamp', '{"latestVersion":"2.2.0"}'],
    ['an infinite timestamp', '{"lastCheckedAt":null,"latestVersion":"2.2.0"}'],
    ['a negative timestamp', '{"lastCheckedAt":-1,"latestVersion":"2.2.0"}'],
    ['an empty version', '{"lastCheckedAt":1700000000000,"latestVersion":""}']
  ])('treats %s as no memory rather than failing', (_label, contents) => {
    // Never an error: the worst case is one extra request, and this file is
    // written by the app itself and may be truncated by a power cut.
    fs.writeFileSync(cacheFile, contents, 'utf-8');
    expect(createUpdateCache({ file: cacheFile }).read()).toBeUndefined();
  });

  it('stays silent when the record cannot be written', () => {
    // A directory where the file should be: the rename cannot succeed.
    fs.mkdirSync(cacheFile, { recursive: true });

    expect(() =>
      createUpdateCache({ file: cacheFile }).write({
        lastCheckedAt: 1_700_000_000_000,
        latestVersion: '2.2.0'
      })
    ).not.toThrow();
    expect(createUpdateCache({ file: cacheFile }).read()).toBeUndefined();
  });
});
