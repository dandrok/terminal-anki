# Terminal Anki

Flashcards with spaced repetition, in your terminal. Two keystrokes per card.

[![npm](https://img.shields.io/npm/v/terminal-anki?style=flat-square)](https://www.npmjs.com/package/terminal-anki)
[![CI](https://github.com/dandrok/terminal-anki/actions/workflows/ci.yml/badge.svg)](https://github.com/dandrok/terminal-anki/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-%3E%3D24-339933?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)

![Terminal Anki: the menu, a four-card study session, the activity grid and the settings preview](https://raw.githubusercontent.com/dandrok/terminal-anki/main/docs/demo.gif)

Install or test with `npx`

```bash
npx terminal-anki
```

```bash
npm install -g terminal-anki
anki
```

---

## Contents

- [What v2 changed](#what-v2-changed)
- [Keys](#keys)
- [Screens](#screens)
  - [The activity grid](#the-activity-grid)
- [Images on cards](#images-on-cards)
- [Settings](#settings)
- [CLI](#cli)
  - [Choosing the interface](#choosing-the-interface)
  - [Updating](#updating)
  - [Importing a shared deck](#importing-a-shared-deck)
  - [Text files](#text-files)
- [Your data](#your-data)
  - [How writes are handled](#how-writes-are-handled)
  - [Batched writes](#batched-writes)
- [Upgrading from 1.x](#upgrading-from-1x)
- [Using it as a library](#using-it-as-a-library)
- [Development](#development)
  - [Structure](#structure)
  - [Testing](#testing)
  - [Hooks and CI](#hooks-and-ci)
  - [Recording the demo](#recording-the-demo)
- [Credits](#credits)
- [License](#license)

---

## What v2 changed

v2 is a rewrite of everything above the learning rules. **Your data carries over untouched** —
the file format is unchanged and 1.x collections load as they are.

|                  | 1.x                                  | 2.x                                               |
| ---------------- | ------------------------------------ | ------------------------------------------------- |
| Grading a card   | 4 keystrokes, positions move         | **2 fixed keystrokes**                            |
| Screen           | `console.log`, summaries scroll away | Persistent frame that stays put                   |
| Editing a card   | not possible                         | `e` in the browser                                |
| Undo             | none                                 | `u` — grades, edits and deletes                   |
| History          | a list of numbers                    | Activity heatmap, per-day accuracy, tag breakdown |
| Themes           | none                                 | Four, previewed live before you commit            |
| Writes per grade | full file rewrite, every time        | Batched; ~1s exposure on a hard kill              |

Under the hood: Ink 8 and React 19, no classes anywhere, `core/` is pure and framework-free.
See [Upgrading from 1.x](#upgrading-from-1x) for the two behaviour changes worth knowing.

[↑ Contents](#contents)

---

## Keys

The whole point of v2. Grading is two fixed keystrokes and the digits never move, unlike a
menu whose positions depend on what happens to be listed.

```text
space            reveal the answer
1 2 3 4 5        Again · Hard · Good · Easy · Perfect
u                undo the last grade
s                skip without grading
```

Everywhere else:

```text
↑↓ or j k        move
←→ or h l        change the highlighted value
⏎                select / confirm / save
?                what does every key on this screen do
q or esc         leave whatever you are in
```

There is exactly one navigation rule: **`q` and `esc` leave whatever you are currently in.**
On a sub-screen that means going back a step; on the menu, which is the outermost thing, it
means quitting. Ctrl+C quits from anywhere and flushes on the way out.

Every screen ends its footer with the same two entries, so moving between screens never moves
the navigation keys. The one exception is announced rather than hidden: while a text field has
focus, `q` and `?` type characters, so those footers show `[esc] back` alone instead of naming
keys that do something else.

[↑ Contents](#contents)

---

## Screens

| Screen           | What it is for                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------- |
| **Study**        | The core loop. Progress bar and running accuracy in the footer.                                   |
| **Custom study** | Filter by scope, tags, difficulty, count and order before you start.                              |
| **Browse**       | Cards with due state and difficulty. `/` filters as you type, `e` edits, `d` deletes, `u` undoes. |
| **Add / Edit**   | Front, back and tags. `^s` saves from any field.                                                  |
| **Achievements** | Eight of them, with progress on the locked ones.                                                  |
| **Analytics**    | Three panes on `←→`: activity heatmap, session history, tag breakdown.                            |
| **Quick stats**  | Counts, due today, and the new/learning/young/mature split.                                       |
| **Settings**     | Theme, images, daily goal, history span, session size, card order.                                |

### The activity grid

A GitHub-style contribution grid, Monday-first, ending with the current week.

```text
     May   Jun       Jul     Aug
 Mon · · · · · · █ ▒ · ▓ █ · ▓ █ ·
     · · · · · █ ░ · ▓ █ · █ ▓ · ▒
 Wed · · · · · ░ · ▓ █ · █ ▓ · ▒ █
     · · · · · · ▓ █ · █ ▓ · ░ █ ·
 Fri · · · · · ▒ ▓ · █ ▓ · ░ █ · █
     · · · · · ▓ · █ ▒ · █ █ · █ ░
 Sun · · · · █ · █ ▒ · █ █ · ▓ █

 less · ░ ▒ ▓ █ more · full cell = 20 cards/day
```

Shade is the ratio to your **daily goal**, not to your busiest day. Scaling to the maximum
darkens the whole grid the moment you have one unusually heavy day, so a steady habit ends up
looking like it fell apart. The glyph ramp doubles the colour ramp, so the grid still reads
with colour off. Day totals are bucketed by your **local** calendar, not UTC.

[↑ Contents](#contents)

---

## Images on cards

A card with a picture shows it, in whichever form the terminal can actually draw:

| Terminal                                                              | What you get                         |
| --------------------------------------------------------------------- | ------------------------------------ |
| **kitty**, **ghostty**, **WezTerm**                                   | The real picture, at full resolution |
| Anything else, with [`chafa`](https://hpjansson.org/chafa/) on `PATH` | Coloured block art                   |
| Anything else                                                         | `[image: diagram.png]`               |

There is no image decoder here and no new dependency: the encoded file goes straight to the
terminal. Only the dimensions are read, from the header, so pictures keep their shape against
terminal cells that are twice as tall as they are wide.

The drawing uses kitty's **unicode placeholders** rather than a graphics escape, which is the
only thing that works inside a laid-out frame: Ink measures every string to position it, and a
graphics escape is not a sequence it knows to skip — a short one measures as twenty visible
columns and takes the layout with it. Placeholders measure as one cell each.

The **Images** setting overrides detection, which matters most under tmux: graphics escapes are
only forwarded there with `allow-passthrough on`, so the protocol is off by default inside a
multiplexer rather than risk painting escape sequences across the screen as text.

[↑ Contents](#contents)

---

## Settings

`anki` → **Settings**. Changes are staged and only written when you press `⏎`; `q` or `esc`
discards them. The theme is previewed on the real frame as you cycle through — header, footer
and rows all recolour, so you are looking at the actual result rather than a swatch.

| Setting      | Default       | What it affects                                         |
| ------------ | ------------- | ------------------------------------------------------- |
| Theme        | Default       | Every screen. Also: Forest, Monochrome, Dracula.        |
| Images       | automatic     | How pictures are drawn: kitty, blocks, or filenames.    |
| Daily goal   | 20 cards      | What fills a square on the activity grid.               |
| History span | 15 weeks      | How far back the grid reaches.                          |
| Session size | all due cards | Which row is preselected when you start studying.       |
| Card order   | shuffled      | Whether a session takes its cards in order or shuffled. |
| Interface    | cli · inline  | Inline, or fullscreen on the alternate buffer.          |

`Interface` is the one setting here that only takes effect on the next launch: a running
frame cannot move itself onto the alternate screen. The `--cli` / `--tui` flags below
override it for a single run and are never saved.

Themes use Ink colour **names**, not hex, so your terminal's own colour scheme still applies.

[↑ Contents](#contents)

---

## CLI

```bash
anki                      # interactive, inline
anki --study              # jump straight into due cards
anki --tui                # take over the whole terminal, this run only
anki --cli                # draw inline, this run only
anki update               # install the latest published version
anki update --dry-run     # show the command, run nothing
anki import deck.apkg     # import a deck downloaded from AnkiWeb
anki import deck.csv      # import an Anki text export
anki export deck.csv      # export your cards for Anki
anki --version
anki --help
```

### Choosing the interface

There is one interface, drawn two ways:

| Flag    | Screen                                                                  |
| ------- | ----------------------------------------------------------------------- |
| `--cli` | Inline. The frame is part of the normal flow and your scrollback stays. |
| `--tui` | Alternate screen. The app owns the terminal and restores it on exit.    |

They are not two programs, and neither unlocks anything: every screen and every key is
identical. `--cli` is what the app has always done, so it is the default and an upgrade
never changes what your terminal does.

**A flag applies to this run and is never saved.** To make one the default, use
**Settings → Interface**, or edit `config.json`:

```json
{ "interface": "tui" }
```

`--cli` and `--tui` cannot be combined. Asking for both is an error rather than
last-one-wins, because the point of the flag is knowing which one you got.

### Updating

`anki update` asks the npm registry for the published version, works out how this copy
was installed — npm, pnpm, yarn, bun, a one-off `npx` run, or a git checkout — and runs
the matching command. `--dry-run` prints it instead of running it.

The main menu also shows a quiet `[update]` line when a newer version is published, and
`anki --version` mentions one on **stderr**, so anything parsing stdout still gets a bare
version number and nothing else. Both read a cached answer; `--version` makes no request.

None of it is required. The check is skipped in CI and behind `NO_UPDATE_NOTIFIER` or
`TERMINAL_ANKI_NO_UPDATE_CHECK`, and when the registry cannot be reached it says nothing
at all rather than reporting a failure you cannot act on.

### Importing a shared deck

```bash
anki import ~/Downloads/ultimate-geography.apkg
```

Reads **`.apkg` packages straight from AnkiWeb**, both the modern zstd format and the older
one, with no dependencies — Node's own `sqlite` and `zlib` do the work. Cards keep their
**scheduling**, so a deck you have already been studying arrives with its intervals intact
rather than resetting to new. Deck names become tags, per card, so a package holding a deck
tree does not label everything with one name. Images are stored and referenced in the card.

Notes it cannot represent are counted and reported rather than silently mangled:

```text
Read 7 notes.
5 added.
1 cloze notes skipped — cloze cards are not supported.
1 notes had a reverse card that was not created.
1 notes skipped for having no front or no back.
1 audio references dropped — audio is not supported.
1 media files referenced.
```

### Text files

The other format is **Anki's own tab-separated text export**, so one file works in both
applications — export here and import in Anki desktop, or the reverse, with no converter.

```bash
anki import deck.csv --dry-run          # report what would happen, write nothing
anki import deck.csv --tag spanish      # tag everything it brings in
anki import deck.csv --front 2 --back 3 # when the columns are not 1 and 2
```

Import reads the `#separator`, `#html`, `#tags column` and `#guid column` headers Anki writes,
converts HTML fields to plain text, and prints the first few cards so a wrong column mapping is
obvious _before_ three thousand of them land in your collection. `--dry-run` runs exactly the
same code and writes nothing.

Re-importing the same deck does not duplicate it. A deck carrying Anki's note GUIDs is matched
on those, so an updated deck refreshes the text of cards you are already studying **while
keeping their scheduling**. Without GUIDs, cards are matched on their question text and left
alone. An import is a single undo step, however many cards it brought in.

Notes it cannot represent are counted and reported rather than silently mangled: **cloze
deletions** (`{{c1::…}}`) are skipped, **reverse cards** are not generated (the forward card
still imports), and **audio** references are dropped.

`--help` and `--version` never load Ink or React — they return in about **30ms**, and a test
walks the static import graph to keep it that way. The interactive launch reaches its first
frame in roughly **350ms** warm, of which about 240ms is `import('ink')` alone; the project's
own 90 modules account for around 26ms of it. A cold first launch is roughly twice that, while
the page cache fills.

That split is why this ships as plain `tsc` output rather than a bundle: bundling would be
optimising the 7% of startup that is ours.

[↑ Contents](#contents)

---

## Your data

Three files, in one directory:

| File              | Holds                                            |
| ----------------- | ------------------------------------------------ |
| `flashcards.json` | Cards, session history, streaks, achievements    |
| `config.json`     | Theme, daily goal, session defaults, interface   |
| `update.json`     | Last known published version, checked once a day |

Separate on purpose: they have different write cadence and different blast radius. A settings
file mangled by hand must never be able to take the collection down with it. `update.json` is
not a setting at all — it is a machine-written cache with a one-day lifetime, kept apart so a
settings save can never race the update check.

The directory is resolved in this order:

| Location                       | When                                     |
| ------------------------------ | ---------------------------------------- |
| `$TERMINAL_ANKI_DATA_DIR`      | Whenever the variable is set             |
| `$XDG_DATA_HOME/terminal-anki` | When `XDG_DATA_HOME` is an absolute path |
| `~/.terminal-anki`             | Default                                  |

```bash
# Point the app at a different collection
TERMINAL_ANKI_DATA_DIR=~/decks/spanish anki
```

### How writes are handled

Both files are written to a sibling and renamed, so an interrupted write leaves the previous
version intact rather than half a file.

The two files fail differently, on purpose:

- **`flashcards.json` that cannot be parsed** is copied aside as
  `flashcards.json.corrupt-<timestamp>.bak` and never overwritten. If it cannot even be copied,
  saving is disabled for the run so the file is left completely alone. Your deck may be the
  only copy in existence.
- **`config.json` that cannot be parsed** is moved aside and replaced with defaults. Settings
  are fifteen seconds of work; locking the application into a read-only run over a colour
  scheme would be absurd.

Out-of-range settings are clamped rather than rejected, so a hand-edited file still starts.

### Batched writes

Grades are held in memory and flushed after **1s idle**. Everything structural — adding,
editing or deleting a card, ending a session, undo, quitting, `SIGINT`, `SIGTERM` — is written
through immediately.

**The accepted trade-off, stated plainly:** a hard kill (`SIGKILL`, power loss) can lose up to
about 1s of grading, realistically one or two cards' scheduling. v1 rewrote the entire file on
every single grade, which at ~1KB/card meant a 100-card session over a 5,000-card deck did
around 500MB of writes for 100 logical updates.

[↑ Contents](#contents)

---

## Upgrading from 1.x

**Nothing to do.** The schema is unchanged (`"version": 2`), so 1.x collections — cards,
scheduling state, session history, streaks and achievements — load exactly as they are.

Two behaviour changes worth knowing:

1. **Grading keys moved.** v1 used the raw SM-2 quality values on a menu; v2 uses Anki's
   `1`-`5`. The quality values written to disk are identical, so your existing intervals are
   untouched — only the keys you press changed.
2. **`q` no longer quits from inside a session.** It ends the session and shows you the
   summary. Ctrl+C still quits outright.

Session history is now capped at 500 records rather than 100, so the activity grid has
something to draw. Older entries beyond that are dropped as before.

### Coming from 1.2.0 or earlier?

Those versions stored data inside the installed package directory, where a global `npm update`
would wipe it. The first run copies that file to the proper location automatically and leaves
the original in place as a safety net.

[↑ Contents](#contents)

---

## Using it as a library

The learning rules are pure functions and storage is behind a factory, so the package can be
driven programmatically or pointed at a different backing store.

```typescript
import { createStore, selectors, sm2, filters } from 'terminal-anki';

const store = createStore({ dataFile: '/tmp/deck.json' });

store.dispatch({
  type: 'card/add',
  front: 'TypeScript',
  back: 'A typed superset of JavaScript',
  tags: ['programming'],
  now: new Date()
});

const state = store.getSnapshot();

// Schedule a review without touching disk
const next = sm2.schedule(selectors.selectCards(state)[0], 4);

// Select cards with the same rules the CLI uses
const session = filters.applyFilters(selectors.selectCards(state), {
  dueOnly: true,
  tags: ['programming'],
  limit: 20,
  randomOrder: true
});

store.flush(); // deferred writes are yours to commit
store.dispose();
```

`createStore` returns a plain object — `getSnapshot`, `subscribe`, `dispatch`, `flush`,
`dispose` — which is what the UI subscribes to through `useSyncExternalStore`. There are no
classes in this codebase.

> **Breaking in 2.0:** `FlashcardManager` and `FlashcardRepository` are gone. Use `createStore`
> and `createRepository`. The `sm2`, `filters`, `stats`, `streaks` and `achievements` namespace
> exports are unchanged. `sm2.reviewCard()` was removed — it mutated its argument in place;
> use the pure `sm2.schedule()`.

[↑ Contents](#contents)

---

## Development

```bash
git clone https://github.com/dandrok/terminal-anki.git
cd terminal-anki
npm install          # also installs the git hooks
npm run build
npm link             # makes `anki` point at your working copy
```

| Command                 | What it does                                            |
| ----------------------- | ------------------------------------------------------- |
| `npm run dev`           | Run from source with tsx                                |
| `npm run build`         | Compile to `dist/` and restore the bin's executable bit |
| `npm test`              | Vitest, once                                            |
| `npm run test:watch`    | Re-run on change                                        |
| `npm run test:coverage` | With a v8 coverage report                               |
| `npm run check`         | lint + type-check + format:check + test                 |
| `npm run demo`          | Rebuild and re-record `docs/demo.gif` (needs VHS)       |

### Structure

Each layer only depends on the ones below it, so the learning rules can be tested without a
terminal or a filesystem.

```text
src/
├── core/          Pure domain logic — no I/O, no React, no Ink
│   ├── sm2.ts             SM-2 scheduling
│   ├── grading.ts         Key → quality bindings
│   ├── filters.ts         Selection, search, shuffle
│   ├── stats.ts           Card and session statistics
│   ├── rollups.ts         Session log → per-day totals
│   ├── streaks.ts         Consecutive-day rules
│   ├── achievements.ts    Definitions and evaluation
│   ├── dates.ts           Local-calendar helpers
│   └── ids.ts             Card and session ids
├── state/         Reducer, store, selectors, write policy
├── storage/       Paths, serialization, atomic repository, config store
├── config/        Settings schema, defaults and clamping
├── update/        Update check, install-method detection
├── ui/            Ink components, screens, hooks, charts, theme
├── cli/           Argument parsing and the executable entry point
├── types/         Shared type definitions
├── version.ts     The published version, read from package.json
└── index.ts       Public library exports
```

| Layer      | May import                                               | Must not import         |
| ---------- | -------------------------------------------------------- | ----------------------- |
| `core/`    | `types/`                                                 | anything else           |
| `state/`   | `core/`, `storage/`, `types/`                            | `ui/`, `cli/`           |
| `storage/` | `core/`, `config/`, `types/`                             | `ui/`, `cli/`           |
| `config/`  | `types/`, and the theme and chart defaults it configures | `state/`, `storage/`    |
| `update/`  | `core/`, `storage/`                                      | `state/`, `ui/`, `cli/` |
| `ui/`      | everything except `cli/`                                 | `cli/`                  |
| `cli/`     | everything                                               | —                       |

`core/` imports nothing from this project but itself and `types/`, and never touches the
filesystem. If one of its test files ever needs editing during a UI change, something has leaked
into the pure layer. `tests/architecture.test.ts` enforces the whole table, plus "no classes"
and "no import cycles".

### Testing

1190 tests, ~96% statement coverage on the non-presentational code.

- **Pure functions** — `core/`, `config/` and `ui/charts/` are tested directly.
- **The store** is driven with no renderer at all: batching, write-through, undo depth.
- **Screens** are rendered with `ink-testing-library` and driven by keystrokes. Note that
  `press()` must be awaited — `stdin.write` only queues the key, so reading the frame
  synchronously returns the previous render.
- **`tests/ui/footer.test.tsx`** renders every screen and mode and asserts the navigation tail,
  that no key is bound twice, and that every key in the strip is explained in the help overlay.
  A rendering inventory rather than a hand-written list of expected controls, which would drift
  silently.
- **`tests/cli/startup-budget.test.ts`** walks the static import graph and fails if Ink ever
  becomes reachable from `--help`.
- Colour cannot be asserted from a test frame — Ink renders without a TTY there, so chalk
  strips the escape codes. Anything colour-dependent is verified by driving the built CLI
  under a pty instead.

### Hooks and CI

`simple-git-hooks` installs on `npm install`:

| Hook         | Runs                    |
| ------------ | ----------------------- |
| `pre-commit` | `lint` + `format:check` |
| `pre-push`   | `check` + `build`       |

`.github/workflows/ci.yml` runs three jobs on Node 24 — `verify` (lint, types, format, tests
with coverage), `build` (compile, smoke-test the CLI, check the packed contents and the bin's
executable bit) and `audit`. Ubuntu only; macOS and Windows are not covered.

Releases are cut by the **Version** workflow: pick patch, minor or major, and it runs the same
`npm run check` suite, bumps `package.json`, commits, tags and pushes — then dispatches
**Release**, which
verifies the tag, publishes to npm with provenance, and writes the GitHub release from
`CHANGELOG.md`. See [RELEASING.md](RELEASING.md) — including the one-time npm trusted-publisher
setup. What changed in each release is in [CHANGELOG.md](CHANGELOG.md).

### Recording the demo

`docs/demo.gif` is generated, not hand-captured. `npm run demo` builds the CLI, writes a
deterministic demo collection into `.demo/` with four cards due, and records `docs/demo.tape`
through [VHS](https://github.com/charmbracelet/vhs):

```bash
npm run demo
```

The tape and the seed script are the source of truth — edit those, not the GIF. Both are
excluded from the published package; the recording needs VHS, ttyd, ffmpeg and a font that has
the geometric glyphs the menu uses.

[↑ Contents](#contents)

---

## Credits

The SM-2 algorithm comes from **SuperMemo** (1985); the grading keys and the two-keystroke loop
come from **Anki**.

## License

MIT — see [LICENSE](LICENSE).
