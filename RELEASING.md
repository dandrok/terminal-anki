# Releasing

A merge to `main` releases, or does not, entirely on its own. The **Version** workflow reads the
Conventional Commit subjects since the last tag and decides the bump; the **Release** workflow it
dispatches verifies the tag, publishes to npm and writes the GitHub release. Nothing is published
from a laptop, and a change no user can observe mints no version.

## Once, on npmjs.com

Publishing uses **npm trusted publishing (OIDC)**. There is no `NPM_TOKEN`, no repository
secret, and no credential to rotate: npm trusts the workflow directly, GitHub mints a
short-lived token for each run, and provenance is attested automatically.

Configure it under the package's **Trusted Publisher** settings:

| Field                | Value                                     |
| -------------------- | ----------------------------------------- |
| Organization or user | `dandrok`                                 |
| Repository           | `terminal-anki`                           |
| Workflow filename    | `release.yml` (filename only, not a path) |
| Allowed actions      | `npm publish`                             |
| Environment name     | `npm-publish`                             |

The environment name must match the `environment:` key on the workflow's `publish` job. Renaming
`release.yml` breaks trusted publishing silently, which is the failure to suspect first if
publishing starts refusing for no visible reason.

## Once, on GitHub

Create the `npm-publish` environment under **Settings → Environments**.

Adding yourself as a **required reviewer** turns that environment into a second pair of eyes: the
`publish` job then pauses and waits for an approval before npm receives anything. That is the
right setting for a repository where a release is a decision.

**For a fully unattended release, leave the environment without required reviewers.** The
environment must still exist — trusted publishing is configured against its name — but a
reviewer turns every automatic release into a job that sits paused until someone notices.

## What is released automatically

The bump is derived from the commits since the last `v*` tag. There is no label to remember and
no button to press:

| Commit subject since the last tag                | Released as |
| ------------------------------------------------ | ----------- |
| `feat!:` `fix(api)!:` `chore(deps)!:` — any `!:` | major       |
| `feat:` `feat(ui):`                              | minor       |
| `fix:` `perf:` `revert:`                         | patch       |
| `docs:` `chore:` `ci:` `test:` `refactor:`       | nothing     |

Two rules make this work, and both are enforced by tests rather than by convention:

- **The colon is what makes it a type.** `fix: blank frame` is a fix; `fix the readme` is a
  sentence, and releases nothing.
- **One release is cumulative.** A `fix:` and a `feat:` landing together ship as one minor, not
  as a patch followed by a minor. The highest bump in the range wins.

```bash
# What would the next merge release? Same function the workflow calls.
node scripts/release-bump.ts        # major | minor | patch | none
```

The rule lives in [`scripts/release-bump.ts`](scripts/release-bump.ts) so it is one tested
function instead of a shell pipeline nobody re-reads.

> A dependency refresh merged as `chore(deps): …` releases **nothing**. That is the rule doing
> its job — a dependency bump is not observable through this package's own API — but it does
> mean dependency work is the case that most often wants the manual path below. Naming it
> `fix(deps): …` makes it auto-release instead.

## Cutting a version the prefixes do not describe

Run **Version** by hand: Actions → **Version** → _Run workflow_ → pick `patch`, `minor` or
`major`. It does everything the automatic path does, with your bump instead of a derived one, and
respects the same safety checks: if `HEAD` is already tagged, it stops rather than bumping twice.

Both triggers run `npm run check` first. Tagging is what publishes, so a tag should never be the
first time the suite sees a commit.

There is a `dry-run` switch: it computes and reports the version without committing or tagging.

## What each workflow does

| Workflow      | Trigger                   | Jobs                                                                                 |
| ------------- | ------------------------- | ------------------------------------------------------------------------------------ |
| `version.yml` | push to `main`, or manual | `bump`: check, derive the bump, commit, tag, push, dispatch `release.yml` at the tag |
| `release.yml` | a `v*.*.*` tag, or manual | `verify`: check + build + tag/version agreement                                      |
|               |                           | `publish`: `npm ci`, build, `npm publish` with provenance                            |
|               |                           | `announce`: GitHub release, notes generated from the merged pull requests            |

`Version` dispatches `Release` explicitly instead of relying on the tag: a tag pushed with
`GITHUB_TOKEN` does not emit an event GitHub acts on, so `Release` would sit idle forever.

The `publish` job is gated on a `v*` tag ref, so **running Release manually from a branch only
runs `verify` and cannot publish.** A green Release run on a branch means nothing was released —
check the run's ref column, not its colour. The way to re-run a publish that failed is to
dispatch Release _at the tag_.

`announce` needs `publish`, so a failed publish never leaves a release page pointing at a version
nobody can install.

The `publish` job holds `id-token: write`, so it deliberately runs **without** a dependency
cache: a poisoned cache entry would execute in the one place a publish can be triggered.
`package-manager-cache` defaults to true on `setup-node`, so it is disabled explicitly —
omitting `cache:` alone still caches.

## Release notes

The release body is generated by GitHub from the pull requests merged since the previous tag, and
the release is attributed to `github-actions[bot]` because it is created with `GITHUB_TOKEN`.

That makes the notes a list of PR titles, which is only as good as the titles. `CHANGELOG.md` is
still where prose belongs, and is worth writing for a minor or a major; it is no longer a
condition for publishing, so a release can no longer be blocked — or forgotten — because a
heading was missing.

```bash
# Print one changelog section, for pasting somewhere.
node scripts/release-notes.ts 2.1.1
```

## If a release goes wrong

- **A merge published when it should not have.** npm versions are immutable: do not unpublish.
  Cut a patch that reverts, with a subject that says why. Fix the trigger by rewording the
  offending commit prefix in future, or hold the change behind the manual path.
- **The Version workflow stops with “Nothing releasable since …”.** Working as intended: none of
  the commits since the last tag was a `feat:`/`fix:`/`perf:`/`revert:`/breaking subject. Use the
  manual dispatch if the change should ship anyway.
- **The Version workflow stops because HEAD is already tagged.** Also intended: that is the push
  of the `release:` commit it just made, or a re-run. Nothing to bump.
- **Tag pushed with the wrong version.** `verify` fails before `publish` runs. Delete the tag
  (`git push --delete origin vX.Y.Z`), fix, tag again.
- **Published something broken.** Do not unpublish; npm blocks republishing the same version.
  Cut a patch. `npm deprecate terminal-anki@X.Y.Z "reason"` warns people off in the meantime.
- **The publish step fails on authentication.** Check that the workflow filename, environment
  name and allowed actions on npmjs.com still match the workflow file exactly.

## Doing it by hand

The workflows listen for a tag, not for the bot, so a release can also be started by pushing the
tag yourself:

```bash
npm version patch          # writes package.json, commits, tags
git push origin main --follow-tags
```

A tag pushed by a person emits a real push event, so `Release` runs exactly as it does after the
Version workflow: the same `verify` job, the same provenance-attested publish. This path skips
only the bump decision and the automatic dispatch that starts it.

If Actions itself is unavailable, none of that runs and pushing the tag publishes nothing. The
only remaining route is `npm publish` from a machine with credentials, which skips the
verification job and the provenance attestation — a last resort, after which the tag and the
`package.json` bump still have to be pushed by hand so that the repository and npm agree.

That tag then has a delayed cost. When Actions recovers the tag starts a `Release` run that
passes `verify` and **fails at `publish`**, because npm already has that version, and `announce`
is skipped with it. No GitHub release appears, so create it by hand:

```bash
gh release create vX.Y.Z --generate-notes
```

### When a release is interrupted

`Version` pushes main and the tag atomically, so a rejected push leaves neither behind. Re-run
it: the same version is recomputed from the same commits. If a tag exists but nothing was
published, dispatch `Release` **at that tag** rather than re-running `Version`, which will stop
because `HEAD` is already tagged.

**Untick `dry-run` when you do.** That input defaults to `true`, because a manual dispatch is
usually someone looking rather than someone publishing. Left checked, the run verifies, reports
success and publishes nothing — a green run and no release, which is the one failure mode this
workflow can produce without saying so.

## Checklist before a major

- [ ] `npm run check` and `npm run build` green locally
- [ ] `CHANGELOG.md` describes what actually shipped, in prose
- [ ] The README describes what the release actually does
- [ ] Breaking changes to `src/index.ts` are listed in the README's library section
- [ ] The on-disk schema version is either unchanged or has a migration path
- [ ] The CLI has been driven by hand — menu, study, undo, browse, settings, exit
- [ ] `docs/demo.gif` still matches the UI (`npm run demo` if it does not)
- [ ] The breaking commit carries `!` in its subject, or the major is cut by hand
