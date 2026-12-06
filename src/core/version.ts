/**
 * Just enough semver to answer one question: is the published version newer
 * than the one running?
 *
 * No dependency, because the only thing needed is an ordering — nothing here
 * resolves ranges, and a resolution library would be several times the size of
 * the rest of the update path put together.
 */
export interface Semver {
  major: number;
  minor: number;
  patch: number;
  /** Everything after `-`, still unsplit. Undefined means a stable release. */
  prerelease: string | undefined;
}

const SEMVER_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const DIGITS = /^\d+$/;

export function parseSemver(raw: string): Semver | null {
  const match = SEMVER_PATTERN.exec(raw.trim());
  if (match === null) {
    return null;
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4]
  };
}

/**
 * Order two prerelease identifiers, as semver §11 does.
 *
 * Numeric identifiers compare numerically and sort below alphanumeric ones;
 * both are compared segment by segment, and a shorter run of equal segments
 * sorts first.
 */
function comparePrerelease(left: string, right: string): number {
  const leftParts = left.split('.');
  const rightParts = right.split('.');
  const shared = Math.min(leftParts.length, rightParts.length);

  for (let index = 0; index < shared; index++) {
    const a = leftParts[index];
    const b = rightParts[index];
    if (a === b) {
      continue;
    }
    const aIsNumeric = DIGITS.test(a);
    const bIsNumeric = DIGITS.test(b);
    if (aIsNumeric && bIsNumeric) {
      // Numeric identifiers carry no leading zeros (semver §9), so the longer
      // one is the larger and equal lengths compare digit by digit. Not
      // `Number(a) - Number(b)`: an identifier past 2^53 would round, and
      // `rc.2` versus `rc.10` is exactly the case that must stay ordered.
      if (a.length !== b.length) {
        return a.length - b.length;
      }
      return a < b ? -1 : 1;
    }
    if (aIsNumeric !== bIsNumeric) {
      return aIsNumeric ? -1 : 1;
    }
    return a < b ? -1 : 1;
  }

  return leftParts.length - rightParts.length;
}

/**
 * Whether `latest` is strictly ahead of `current`.
 *
 * Deliberately conservative in two ways. An unparseable version on either side
 * is never "newer". And a **stable install is never pointed at a prerelease**,
 * whatever the triplet: the registry's `latest` tag does not point at one, so
 * announcing `2.3.0-rc.1` to somebody on `2.2.0` would send them to a command
 * that hands them `2.2.0` again. An install already on a prerelease still hears
 * about newer prereleases and about newer stable releases.
 */
export function isNewerVersion(latest: string, current: string): boolean {
  const next = parseSemver(latest);
  const now = parseSemver(current);
  if (next === null || now === null) {
    return false;
  }

  // Checked before the triplet, so it holds for `2.3.0-rc.1` against `2.2.0`
  // exactly as it does for `2.2.0-rc.1` against `2.2.0`.
  if (now.prerelease === undefined && next.prerelease !== undefined) {
    return false;
  }

  if (next.major !== now.major) {
    return next.major > now.major;
  }
  if (next.minor !== now.minor) {
    return next.minor > now.minor;
  }
  if (next.patch !== now.patch) {
    return next.patch > now.patch;
  }

  // Same triplet: stable beats its own prerelease and equals another stable.
  if (next.prerelease === undefined) {
    return now.prerelease !== undefined;
  }
  if (now.prerelease === undefined) {
    // Unreachable while the guard above stands; kept so the types narrow
    // without a non-null assertion.
    return false;
  }
  return comparePrerelease(next.prerelease, now.prerelease) > 0;
}
