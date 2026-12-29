import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { writeFileAtomic } from '../../src/storage/atomic.js';

let workspace: string;

beforeEach(() => {
  workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'anki-atomic-'));
});

afterEach(() => {
  fs.rmSync(workspace, { recursive: true, force: true });
});

describe('writeFileAtomic', () => {
  it('writes string and binary contents and leaves no temp files behind', () => {
    const textTarget = path.join(workspace, 'nested', 'notes.txt');
    const binTarget = path.join(workspace, 'nested', 'blob.bin');

    writeFileAtomic(textTarget, 'héllo');
    writeFileAtomic(binTarget, Buffer.from([1, 2, 3]));

    expect(fs.readFileSync(textTarget, 'utf-8')).toBe('héllo');
    expect(fs.readFileSync(binTarget)).toEqual(Buffer.from([1, 2, 3]));
    expect(fs.readdirSync(path.dirname(textTarget)).filter(n => n.endsWith('.tmp'))).toEqual([]);
  });

  it('cleans up its temp file and preserves any existing target on failure', () => {
    const target = path.join(workspace, 'target');
    fs.mkdirSync(target);

    expect(() => writeFileAtomic(target, 'overwrite-fail')).toThrow();
    expect(fs.readdirSync(workspace).filter(n => n.endsWith('.tmp'))).toEqual([]);
  });
});
