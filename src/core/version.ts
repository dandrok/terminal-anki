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
      return Number(a) - Number(b);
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
 * Deliberately conservative: an unparseable version on either side is never
 * "newer", and a prerelease never outranks a stable release of the same
 * version. Telling someone on `2.2.0` that `2.3.0-rc.1` is available, when
 * `2.2.0` is the newest thing they can actually install, is worse than saying
 * nothing.
 */
export function isNewerVersion(latest: string, current: string): boolean {
  const next = parseSemver(latest);
  const now = parseSemver(current);
  if (next === null || now === null) {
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

  if (next.prerelease === undefined) {
    // Same triplet: stable beats any prerelease, and equals another stable.
    return now.prerelease !== undefined;
  }
  if (now.prerelease === undefined) {
    return false;
  }
  return comparePrerelease(next.prerelease, now.prerelease) > 0;
}
