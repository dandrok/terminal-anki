# Changelog

## Unreleased

### Added

- **`anki update`, and a notice when a newer version exists.** The command asks the
  registry, infers how this copy was installed from the path the running file came from
  (npm, pnpm, yarn, bun, a one-off `npx` run, a git checkout) and runs the matching command;
  `--dry-run` prints it instead. The main menu shows a muted `[update]` line, and
  `--version` mentions one on **stderr** so stdout stays a bare version number. The answer
  is cached in `update.json` with a 24h TTL, the check starts after the first frame and
  never blocks anything, and every failure — offline, a 500, a timeout, a body that is not
  the documented shape — is silence rather than a complaint nobody can act on. Off in
  tests, in CI, and under `NO_UPDATE_NOTIFIER` / `TERMINAL_ANKI_NO_UPDATE_CHECK`.

- **`--cli` and `--tui`, and an `interface` setting behind them.** One Ink interface drawn
  two ways: `cli` renders inline and leaves the scrollback alone, `tui` renders on the
  alternate screen and restores the terminal on exit. The flag applies to one run and is
  **never written back** — the default lives in `config.json` as `"interface": "cli" |
  "tui"` and in **Settings → Interface**. `cli` is the default because it is what every
  earlier version did, so upgrading cannot change what somebody's terminal does. Asking for
  both flags is an error rather than last-one-wins. What `cli` means here is *inline*, not
  the line-oriented scriptable sense of the word: `docs/BACKLOG.md` records that distinction,
  the naming problem it leaves behind, and what a real CLI front end would take.

### Fixed

- **`anki --dry-run import deck.csv` was rejected as an unknown option.** A subcommand was
  only recognised at `argv[0]`, so any leading flag hid it and its arguments were then
  reported as unknown. Subcommands are now the first *bare* word — an exact match only, so a
  deck named `export.csv` still behaves as a file.

### Release automation

A merge to `main` can now cut a release on its own. **Version** reads the Conventional Commit
subjects since the last tag and picks the bump — `feat!:` major, `feat:` minor, `fix:` / `perf:`
/ `revert:` patch, everything else nothing — then bumps `package.json`, commits `release:
X.Y.Z`, tags, pushes, and dispatches **Release** at the tag. `node scripts/release-bump.ts`
prints what the next merge would do. Nothing is released for a `docs:`, `chore:` or `ci:` commit,
which is the point: a version nobody can observe is not worth minting.

The dispatch path is unchanged and still there for the changes the prefixes do not describe — a
dependency refresh, a version cut early.

### Changed

- **Releases are no longer gated on a hand-written changelog heading.** The GitHub release body
  is generated from the merged pull requests and attributed to `github-actions[bot]`, so a
  version can no longer be blocked — or quietly forgotten — because `CHANGELOG.md` lacked a
  matching `## X.Y.Z` section. This file is still where prose belongs; it is just no longer
  something a release can trip over. `scripts/release-notes.ts` stays, for printing a section on
  demand rather than as a gate.
- Workflow inputs reach the shell through `env:` rather than being interpolated into `run:`
  blocks.

## 2.1.2

### Changed

- **Ink 7 → 8, and the hand-rolled resize hook with it.** Ink 8 types `stdout` as a plain
  `WritableStream` — `render()` now accepts any sink, not only a TTY — so `columns` and `rows`
  are no longer guaranteed. Ink supplies `useWindowSize`, which measures the terminal and falls
  back to 80x24 for a pipe, so `useTerminalSize` is now a threshold over it rather than its own
  `resize` subscription. No screen had to change.
- Remaining dependencies refreshed to their current releases: React 19.3, TypeScript 6.0 (not 7
  — its native compiler has no API for `typescript-eslint` to type-check against), Vitest 5,
  ESLint 10.16, Prettier 3.10. `string-width` stays on 8.x deliberately: that is the copy Ink 8
  itself measures with, and two copies could disagree about a glyph's width and push a row out
  of alignment.
- `npm audit` reports no vulnerabilities; it previously reported `cross-spawn` and `zod` in the
  lint toolchain.
- `@types/node` tracks the 24.x line rather than 26.x. The declared engine floor is Node 24, and
  typing against a newer runtime is how a Node 26-only API type-checks cleanly and then throws
  for everyone on the floor.

## 2.1.1

### Added

- `docs/demo.gif`, recorded with [VHS](https://github.com/charmbracelet/vhs) from a generated
  demo collection, so the README opens with the application rather than a description of it.
  `npm run demo` rebuilds it from `docs/demo.tape` and `scripts/seed-demo.mjs`; both are the
  source of truth.
- The **Version** workflow bumps `package.json`, tags and pushes from the Actions tab, after
  running the full check suite and refusing to tag a version that has no `CHANGELOG.md`
  section. **Release** now writes the GitHub release from that section.

### Fixed

- The menu icon column mixed two fonts. `⚙`, `◑`, `◰`, `◐` and `❖` are absent from
  JetBrainsMono Nerd Font — the face most of these terminals run — so those rows were drawn by a
  fallback font at a different size and baseline and never lined up with their neighbours. The
  menu, the screen titles and the achievement icons now use glyphs those fonts actually contain
  and that `string-width` measures as one cell (`✓`, `◶`, `≡`, `⏻`, `▸`). The tag toggles are
  plain ASCII `[x]` / `[ ]` for the same reason: three cells by construction, and every font has
  them. List hints are also padded by terminal width rather than string length, so a wide label
  in any future list lines up too.

## 2.1.0

### Images on cards

A card with a picture now shows it. In **kitty**, **ghostty** and **WezTerm** that is the real
image at full resolution; elsewhere, if [`chafa`](https://hpjansson.org/chafa/) is on `PATH`,
coloured block art; otherwise `[image: diagram.png]` as before.

This costs no dependencies and contains no image decoder. The encoded file is handed straight to
the terminal, and only the dimensions are read — from the header — so pictures keep their shape
against terminal cells that are twice as tall as they are wide.

The drawing uses kitty's **unicode placeholders** rather than a graphics escape, which is the
only thing that works inside a laid-out frame: Ink measures every string to position it, and a
graphics escape is not a sequence it knows to skip — a short one measures as twenty visible
columns and takes the layout with it. Placeholders measure as one cell each.

A new **Images** setting overrides the detection, which matters most under tmux: graphics
escapes are only forwarded there with `allow-passthrough on`, so the protocol is off by default
inside a multiplexer rather than risk painting escape sequences across the screen as text.

### Import a deck from AnkiWeb

`anki import deck.apkg` reads Anki packages directly — both the modern zstd format every
current deck uses and the older one — with **no new dependencies**. Node's built-in `sqlite`
reads the collection and `zlib` handles the zip and the zstd.

- **Scheduling comes across.** A deck you have already studied arrives with its intervals,
  ease factors and review counts intact rather than resetting to new. Cards still in learning
  arrive as new, since their interval is in seconds and means nothing here.
- **Deck names become tags, per card.** A package holds a deck tree, so tagging every note
  with one name would label cards that were nowhere near it. The "Default" deck is ignored.
- **Images are stored** under `media/` in your data directory, named by a hash of their
  contents so two decks shipping a different `heart.png` cannot overwrite each other, and drawn
  on the card in terminals that can show them.
- Re-importing is idempotent across formats: the same deck as `.apkg` and `.csv`, or as legacy
  and modern packages, updates rather than duplicates.

Note types are never parsed, which is why this is small: field values come from the note, cloze
is visible in the text, and a reverse card is a count over the note's cards.

### Import and export

`anki import deck.csv` and `anki export deck.csv`, using **Anki's own tab-separated text
format** so one file works in both applications with no converter in between.

Import reads the `#separator`, `#html`, `#tags column` and `#guid column` headers Anki writes,
converts HTML fields to plain text — Anki's editor writes `<div>` per line, so without this a
real deck imports as tag soup — and prints the first few cards so a wrong column mapping is
obvious before thousands of them land in your collection.

- `--dry-run` reports exactly what would happen and writes nothing, running the same code path
  as a real import.
- `--front` / `--back` override the columns, `--tag` labels everything it brings in.
- Re-importing does not duplicate. A deck with Anki's note GUIDs is matched on those, so an
  updated deck refreshes cards you are already studying **while keeping their scheduling**.
  Without GUIDs, cards are matched on question text and left alone.
- A whole import is one undo step, however many cards it brought in.
- Cloze notes, reverse cards and audio are counted and reported rather than silently mangled.

### Also fixed

- **Exporting and re-importing your own deck destroyed its pictures.** The
  readable `[image: x.png]` came back as literal text, and because the note guid
  still matched it *overwrote* the good card rather than being spotted as a
  duplicate. A deck with pictures now exports as HTML with `<img>` tags, which
  survive the trip in both directions; a deck without them stays plain text,
  where a card containing a `<` is safe.

- **Accented characters imported as raw entities.** `caf&eacute;` and `ni&ntilde;o` came
  through literally, which affected every French, Spanish and German deck — the most shared
  kind there is. The full Latin-1 entity set now decodes.
- **A tag containing a space became two tags** after an export/import round trip, because both
  Anki and our text format separate tags with spaces. Internal whitespace now becomes a hyphen.
  Existing tags with spaces are converted on the next load.
- `<img data-src="placeholder.png" src="real.png">` imported the placeholder.

## 2.0.0

A rewrite of everything above the learning rules. **Your data carries over untouched** — the
file format is unchanged (`"version": 2`), so 1.x collections load exactly as they are, with
their scheduling, session history, streaks and achievements intact.

Requires Node 24 or newer, same as 1.3.0.

### Grading a card takes two keystrokes instead of four

This is the headline. In 1.x, grading meant pressing Enter on a menu to reveal the answer, then
arrowing down to the grade you wanted and pressing Enter again — four keystrokes, and their
positions depended on what was listed, so you had to read the menu every single time.

```text
space            reveal the answer
1 2 3 4 5        Again · Hard · Good · Easy · Perfect
```

Two fixed keystrokes, and the digits never move. Over a 100-card session that is roughly 200
keystrokes instead of 400, with muscle memory that actually transfers.

**The quality values written to disk are identical to 1.x**, so upgrading does not shift a
single one of your intervals. Only the keys you press changed.

### Undo

New, and everywhere it makes sense:

- `u` during a session undoes the last grade and puts the card back in front of you
- `u` in the card browser undoes the last edit or delete

Undo history lives in memory for the run and is not persisted.

### You can finally edit a card

1.x could add and delete cards but never change one. Press `e` in the browser.

### The screen stays put

1.x printed everything with `console.log`, so a session summary scrolled away the moment the
menu redrew. v2 has a persistent frame: header, body, footer. Session summaries stay until you
dismiss them, and the footer carries a live progress bar and running accuracy while you study.

### History worth looking at

The Analytics screen is now three panes you move between with `←→`:

- **Activity** — a GitHub-style contribution heatmap, Monday-first, 15 weeks by default
- **Sessions** — recent sessions with per-session accuracy, and an accuracy sparkline
- **Tags** — how your deck splits across tags, as a stacked bar

Heatmap shade is the ratio to a **daily goal** you set, not to your busiest day — scaling to the
maximum darkens the whole grid after one heavy day, so a steady habit ends up looking like it
fell apart. Day totals are bucketed by your local calendar, not UTC.

To give the grid something to draw, stored session history now keeps **500 records instead of
100**. At three sessions a day, 100 covered barely a month.

### Settings, and four themes

A new Settings screen, and a `config.json` alongside your cards:

| Setting | Default | Affects |
| --- | --- | --- |
| Theme | Default | Every screen. Also Forest, Monochrome, Dracula. |
| Daily goal | 20 cards | What fills a square on the activity grid |
| History span | 15 weeks | How far back the grid reaches |
| Session size | all due | Which row is preselected when you start studying |
| Card order | shuffled | Whether a session shuffles or takes cards in order |

Changes are staged and only written when you press `⏎`; `q` or `esc` discards them. The theme is
previewed on the real frame as you cycle through it, so you see the actual result rather than a
swatch. Themes use your terminal's own colour names, so your colour scheme still applies.

Settings live in a separate file from your cards on purpose: a settings file mangled by hand
must never be able to take your collection down with it. Out-of-range values are clamped rather
than rejected, and an unreadable `config.json` is moved aside and replaced with defaults — while
an unreadable `flashcards.json` is still never overwritten.

### One navigation scheme, everywhere

In 1.x, `q` variously quit the application, went back a screen, and ended a session. Now there
is exactly one rule:

**`q` and `esc` leave whatever you are currently in.** On a sub-screen that means going back a
step; on the menu, which is the outermost thing, it means quitting. Ctrl+C quits from anywhere
and saves on the way out.

Every screen ends its footer with the same entries, and `?` shows what every key on the current
screen does. The one exception is announced rather than hidden: while you are typing into a
field, `q` and `?` are characters, so those footers show `[esc] back` alone instead of naming
keys that would do something else.

Elsewhere: `↑↓` or `j k` to move, `←→` or `h l` to change a value, `/` to filter a list as you
type.

### Menu changes

"List all cards" and "Delete card" are gone as separate entries — both live in **Browse cards**
now, along with editing, filtering and undo. Deleting asks for confirmation first, and is
undoable. **Settings** is new.

### Fixes

- **Average session length was overstated.** It divided the minutes from *all* sessions by the
  count of *completed* ones, so quitting sessions early inflated the figure.
- **Sessions no longer end when you press `q`.** It ends the session and shows you the summary,
  which is what you wanted; Ctrl+C still quits outright.
- **Far fewer disk writes.** 1.x rewrote the entire data file on every single grade — at ~1KB per
  card, a 100-card session over a 5,000-card deck meant around 500MB of writes for 100 logical
  updates. Grades are now batched and flushed after 1s idle. Anything structural — adding,
  editing or deleting a card, ending a session, undo, quitting, Ctrl+C — is still written
  through immediately. **The trade-off, stated plainly:** a hard kill or power loss can lose up
  to about 1s of grading, realistically one or two cards' scheduling.

### Breaking changes

Only two things a user can notice, and one for anyone importing the package:

1. **Grading keys moved** from the raw SM-2 values on a menu to Anki's `1`–`5`. Your stored
   intervals are untouched.
2. **`q` no longer quits from inside a session** — it ends it and shows the summary.
3. **Library API:** `FlashcardManager` and `FlashcardRepository` are gone; use `createStore` and
   `createRepository`. `sm2.reviewCard()` was removed — it mutated its argument in place, so use
   the pure `sm2.schedule()`. The `sm2`, `filters`, `stats`, `streaks` and `achievements`
   namespace exports are unchanged.

### Under the hood

Built on **Ink 7 and React 19**. There are no classes anywhere in the codebase — the three that
existed were replaced by closure factories over a pure reducer and an external store.
`@clack/prompts`, `chalk` and `ora` are gone; the runtime dependencies are now `ink` and `react`.

584 tests, ~96% statement coverage on the non-presentational code, with the layering, the absence
of classes and the absence of import cycles all enforced by a test rather than by convention.

`--help` and `--version` still return in about 50ms because they never load the renderer — a test
walks the import graph to keep it that way. The interactive launch reaches its first frame in
roughly 730ms, of which about 450ms is loading Ink itself.

### Upgrading

Nothing to do. Install and run.

```bash
npm install -g terminal-anki
anki
```

If you are coming from **1.2.0 or earlier**, those versions stored data inside the installed
package directory, where a global `npm update` would wipe it. The first run copies that file to
its proper location automatically and leaves the original in place as a safety net.

---

## 1.3.0

Fixed a set of correctness bugs, moved data out of the package directory, and added CI.

- **Card IDs could collide.** IDs were derived from the card count, so deleting a card and adding
  another could produce an ID that already existed. Now `crypto.randomUUID()`.
- **Study dates were recorded a day early** anywhere east of Greenwich, because dates were
  formatted through UTC. Streaks were affected. Now formatted from the local calendar.
- **A data file that could not be parsed was overwritten** with sample cards, destroying the
  collection on a single bad parse. It is now copied aside as
  `flashcards.json.corrupt-<timestamp>.bak` and never overwritten.
- **Data moved out of the install directory** to `$XDG_DATA_HOME/terminal-anki` (or
  `~/.terminal-anki`), with `TERMINAL_ANKI_DATA_DIR` to override. Existing data is migrated on
  first run.
- Writes are atomic.
- Custom study honours the due-cards scope, instead of quietly studying the whole deck.
- Full TypeScript, ESLint and Prettier, a Vitest suite, pre-commit and pre-push hooks, GitHub
  Actions CI, and npm publishing via trusted publishing (OIDC).
