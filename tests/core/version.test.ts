import { describe, expect, it } from 'vitest';
import { isNewerVersion, parseSemver } from '../../src/core/version.js';

describe('parseSemver', () => {
  it('reads a plain version', () => {
    expect(parseSemver('2.1.2')).toEqual({
      major: 2,
      minor: 1,
      patch: 2,
      prerelease: undefined
    });
  });

  it.each(['v2.1.2', ' 2.1.2 ', '2.1.2+build.5', 'v2.1.2+2024'])('reads %j', raw => {
    expect(parseSemver(raw)).toMatchObject({ major: 2, minor: 1, patch: 2 });
  });

  it('keeps the prerelease tail', () => {
    expect(parseSemver('2.3.0-rc.1')?.prerelease).toBe('rc.1');
  });

  it.each(['', '2', '2.1', 'two.one.two', '2.1.2.3', 'next', '2.1.2-'])('rejects %j', raw => {
    expect(parseSemver(raw)).toBeNull();
  });
});

describe('isNewerVersion', () => {
  it('orders each position', () => {
    expect(isNewerVersion('2.1.3', '2.1.2')).toBe(true);
    expect(isNewerVersion('2.2.0', '2.1.2')).toBe(true);
    expect(isNewerVersion('3.0.0', '2.9.9')).toBe(true);
  });

  it('does not call the same version newer', () => {
    expect(isNewerVersion('2.1.2', '2.1.2')).toBe(false);
    expect(isNewerVersion('v2.1.2', '2.1.2')).toBe(false);
  });

  it('does not call an older version newer', () => {
    expect(isNewerVersion('2.1.1', '2.1.2')).toBe(false);
    expect(isNewerVersion('1.9.9', '2.0.0')).toBe(false);
  });

  it('never offers a prerelease to a stable install, whatever the triplet', () => {
    // The registry's `latest` tag does not point at a prerelease, so a notice
    // about one would send the reader to a command that hands them the stable
    // release again. Same version or higher makes no difference.
    expect(isNewerVersion('2.2.0-rc.1', '2.2.0')).toBe(false);
    expect(isNewerVersion('2.3.0-rc.1', '2.2.0')).toBe(false);
    expect(isNewerVersion('3.0.0-beta.1', '2.2.0')).toBe(false);
  });

  it('still tells an install that is already on a prerelease about newer ones', () => {
    expect(isNewerVersion('2.2.0-rc.2', '2.2.0-rc.1')).toBe(true);
    expect(isNewerVersion('2.2.0', '2.2.0-rc.1')).toBe(true);
    expect(isNewerVersion('2.3.0-rc.1', '2.2.0-rc.1')).toBe(true);
    expect(isNewerVersion('2.2.0-rc.1', '2.2.0-rc.2')).toBe(false);
  });

  it('orders prereleases among themselves', () => {
    expect(isNewerVersion('2.2.0-rc.2', '2.2.0-rc.1')).toBe(true);
    expect(isNewerVersion('2.2.0-rc.1', '2.2.0-rc.2')).toBe(false);
    expect(isNewerVersion('2.2.0-beta.1', '2.2.0-alpha.9')).toBe(true);
    // Numeric identifiers sort below alphanumeric ones, per semver §11.
    expect(isNewerVersion('2.2.0-1', '2.2.0-alpha')).toBe(false);
  });

  it('orders numeric identifiers without converting them to Number', () => {
    // Digit length first, as §11 says: 2 before 10, not after it.
    expect(isNewerVersion('2.2.0-2', '2.2.0-10')).toBe(false);
    expect(isNewerVersion('2.2.0-10', '2.2.0-9')).toBe(true);
    expect(isNewerVersion('2.2.0-10000000000000000000000', '2.2.0-9999999999999999999999')).toBe(
      true
    );
    expect(isNewerVersion('2.2.0-9999999999999999999999', '2.2.0-10000000000000000000000')).toBe(
      false
    );
    // The same length, and Number() maps both to 9007199254740992 — so a
    // value comparison calls these equal and misses the newer one.
    expect(Number('9007199254740993')).toBe(Number('9007199254740992'));
    expect(isNewerVersion('2.2.0-9007199254740993', '2.2.0-9007199254740992')).toBe(true);
    expect(isNewerVersion('2.2.0-9007199254740992', '2.2.0-9007199254740993')).toBe(false);
  });

  it('treats a stable release as newer than its own prerelease', () => {
    expect(isNewerVersion('2.2.0', '2.2.0-rc.1')).toBe(true);
  });

  it('is never "newer" when either side cannot be parsed', () => {
    // Wrong, in the safe direction: silence beats a bogus upgrade prompt.
    expect(isNewerVersion('latest', '2.1.2')).toBe(false);
    expect(isNewerVersion('2.2.0', 'dev')).toBe(false);
  });
});
