# Backlog

Ideas that are understood well enough to be written down, but deliberately not built yet.

---

## A real CLI, and a real TUI

### What shipped in 2.2.0

`anki --cli` and `anki --tui` currently choose **one Ink interface, two screen
disciplines**:

| Flag    | What it does                                                                |
| ------- | --------------------------------------------------------------------------- |
| `--cli` | Renders inline. The frame sits in the normal flow; scrollback is preserved. |
| `--tui` | Renders on the alternate screen. Owns the terminal; restores it on exit.    |

Same screens, same keys, same data. Only `render(<App/>, { alternateScreen })` differs.

The persistent default lives in `config.json` as `"interface": "cli" | "tui"`, set from
**Settings → Interface** or by hand. `--cli` / `--tui` are one-shot and are _never_
written back — a flag describes one launch, the setting describes a default.

### The naming problem, recorded honestly

"CLI" conventionally means _line-oriented and scriptable_: stdin in, stdout out, no
React, composable with pipes. What `--cli` does here is what is normally called
**inline** or **non-fullscreen** rendering. The names were chosen because they are the
two words users reach for, and the settings row disambiguates them in the UI
(`cli · inline`, `tui · fullscreen`).

If the distinction below is ever built, the honest names would be
`--inline` / `--fullscreen` for the rendering choice, freeing `--cli` / `--tui` for the
front ends. Both can coexist: `--inline` / `--fullscreen` would be aliases, so nothing
that works today needs to break.

### What a "real CLI" would be

A genuinely separate front end, not a rendering option:

- **One-shot, composable commands.** `anki due --json`, `anki stats --plain`,
  `anki study --non-interactive < answers.txt`, `anki browse | grep subjunctive`.
  Non-zero exit codes that mean something; nothing interactive unless asked for.
- **No Ink on that path at all.** Ink needs a TTY, a frame loop and an alternate-or-inline
  decision; a pipe has none of those. Today `anki` refuses to start without a TTY, which
  is correct for the Ink interface and would be wrong for a CLI.
- **Reuses everything below `ui/`.** `core/`, `state/`, `storage/` are already
  Ink-free and filesystem-light by test — the layering rules exist precisely so this is
  possible. The work is a renderer and a command surface, not a rewrite.
- **Layering.** Would live in `src/cli/` (or `src/cli/plain/`), which may import `ui/`
  today but must not be imported _by_ it. `tests/architecture.test.ts` already enforces
  the direction.

Open questions before starting:

1. **Does grading belong in a CLI?** SM-2 needs an answer per card, which makes a
   pipe-friendly study command awkward. Probably `anki due --json` plus a separate
   answer step, rather than a text quiz.
2. **What is the JSON shape?** Once `--json` exists it is an API and needs a version
   and a stability promise, which is a bigger commitment than it looks.
3. **How much duplication is acceptable?** Selectors are shared, so the numbers would
   match; formatting would not. That is probably fine, and probably worth stating.

### What a "real TUI" would be

The current `--tui` already takes over the terminal, so the gap here is smaller and less
interesting. A fuller TUI would mean the things that need the whole screen and a
redrawing frame:

- Mouse support (`SGR 1006`), which Ink does not expose.
- Scrollable panes and real viewport clipping for the card browser and analytics.
- Sticky headers and per-pane focus, rather than one screen at a time.
- Resize behaviour that reflows rather than recomputes a width constant.

None of this is blocked by `--tui` existing; it would be additive.

### Suggested order, if it is ever picked up

1. `--json` on the read-only commands (`stats`, `due`, `browse`) behind a stable schema.
   Small, useful on its own, and forces the API question early.
2. `--inline` / `--fullscreen` aliases, then rename the config value.
3. A separate `src/cli/plain/` front end for those commands.
4. Only then consider `--cli` meaning "the plain front end", with `--ink` or similar for
   the current one — accepting a breaking flag change.
