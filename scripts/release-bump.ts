#!/usr/bin/env node
/**
 * Decide which version bump the commits since the last release call for.
 *
 *   node scripts/release-bump.ts        # major | minor | patch | none
 *
 * Conventional Commits, read from the **subject line only**. That is the whole
 * rule, and it is deliberately this small: the alternative — asking a script to
 * parse every body for a `BREAKING CHANGE:` footer — makes the bump depend on
 * prose, and prose is what people edit last. A breaking change is declared in
 * the subject with `!` instead, where it cannot be missed.
 *
 * A subject that matches nothing releases nothing. `docs:`, `chore:`, `ci:`,
 * `test:` and `refactor:` are real changes but not ones a user of the package
 * can observe, so merging them must not mint a version. Anything that
 * genuinely needs a release without the matching prefix can still be cut by
 * dispatching the Version workflow by hand.
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export type ReleaseBump = 'major' | 'minor' | 'patch';

/** For comparing two bumps: a breaking change outranks a feature outranks a fix. */
const RANK: Record<ReleaseBump, number> = { patch: 1, minor: 2, major: 3 };

/** `feat!:`, `fix(api)!:`, `chore(deps)!:` — the breaking marker. */
const BREAKING = /^[a-z]+(?:\([^)]+\))?!:/;

/** `feat:` and `feat(ui):`. Anchored, so `chore: fix feat docs` matches nothing. */
const FEATURE = /^feat(?:\([^)]+\))?:/;

/** `fix:`, `perf(loop):`, `revert:`. The colon is required: prose is not a type. */
const FIX = /^(?:fix|perf|revert)(?:\([^)]+\))?:/;

/** The bump one subject asks for, or `null` when it asks for none. */
export function bumpForSubject(subject: string): ReleaseBump | null {
  if (BREAKING.test(subject)) {
    return 'major';
  }
  if (FEATURE.test(subject)) {
    return 'minor';
  }
  if (FIX.test(subject)) {
    return 'patch';
  }
  return null;
}

/**
 * The single bump a set of subjects calls for: the highest one present, or
 * `null` when none of them is releasable.
 *
 * Highest rather than latest because a release is cumulative — a `fix:` and a
 * `feat:` shipped together go out as one minor, not a patch and a minor.
 */
export function bumpForCommits(subjects: readonly string[]): ReleaseBump | null {
  let highest: ReleaseBump | null = null;

  for (const subject of subjects) {
    const bump = bumpForSubject(subject);
    if (bump === null) {
      continue;
    }
    if (highest === null || RANK[bump] > RANK[highest]) {
      highest = bump;
    }
  }

  return highest;
}

function git(args: readonly string[]): string {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

/** The most recent `vX.Y.Z` tag, or `null` in a repository that has none yet. */
function lastTag(): string | null {
  try {
    return git(['describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*']);
  } catch {
    return null;
  }
}

/** Every commit subject since `tag`, or every subject when there is no tag. */
function subjectsSince(tag: string | null): string[] {
  const range = tag === null ? 'HEAD' : `${tag}..HEAD`;
  const subjects = git(['log', '--format=%s', range]);
  return subjects === '' ? [] : subjects.split('\n');
}

/** True when this file was run as a script, false when a test imported it. */
function isMain(): boolean {
  const entry = process.argv[1];
  return entry !== undefined && fileURLToPath(import.meta.url) === entry;
}

if (isMain()) {
  try {
    console.log(bumpForCommits(subjectsSince(lastTag())) ?? 'none');
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
