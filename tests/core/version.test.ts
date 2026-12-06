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

  it('never offers a prerelease to a stable install of the same version', () => {
    // `2.3.0` is not installable yet, so telling somebody on `2.2.0` about
    // `2.3.0-rc.1` would send them somewhere with nothing to get.
    expect(isNewerVersion('2.2.0-rc.1', '2.2.0')).toBe(false);
    expect(isNewerVersion('2.3.0-rc.1', '2.2.0')).toBe(true);
  });

  it('orders prereleases among themselves', () => {
    expect(isNewerVersion('2.2.0-rc.2', '2.2.0-rc.1')).toBe(true);
    expect(isNewerVersion('2.2.0-rc.1', '2.2.0-rc.2')).toBe(false);
    expect(isNewerVersion('2.2.0-beta.1', '2.2.0-alpha.9')).toBe(true);
    // Numeric identifiers sort below alphanumeric ones, per semver §11.
    expect(isNewerVersion('2.2.0-1', '2.2.0-alpha')).toBe(false);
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
