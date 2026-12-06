import type { InterfaceMode } from '../config/interface.js';

export type Command = 'interactive' | 'study' | 'help' | 'version' | 'import' | 'export' | 'update';

export interface ParsedArgs {
  command: Command;
  /** File to read or write, for import and export. */
  file?: string;
  /** 1-based column or field for the question, as the user typed it. */
  front?: number;
  back?: number;
  /** Extra tag applied to everything imported. */
  tag?: string;
  /** Report what would happen and write nothing. */
  dryRun: boolean;
  /**
   * Interface asked for on this launch, if any.
   *
   * Undefined means "whatever the config says". This is a one-shot override and
   * is deliberately never written back to `config.json` — see
   * `resolveInterfaceMode` for why the direction of that matters.
   */
  interface?: InterfaceMode;
  /** Set when the command line contradicts itself, e.g. `--tui --cli`. */
  error?: string;
  unknown: string[];
}

/**
 * Read the value belonging to an option.
 *
 * A value that is missing or starts with a dash is refused rather than
 * consumed: `--front --dry-run` used to swallow the flag that followed, so the
 * dry run silently did not happen and the import wrote for real.
 */
function optionValue(argv: readonly string[], index: number): string | undefined {
  const value = argv[index];
  return value === undefined || value.startsWith('-') ? undefined : value;
}

/**
 * Record a requested interface, refusing a contradictory pair.
 *
 * Refused rather than resolved last-wins: which one won would depend on the
 * order two flags happened to be typed in, and the whole point of these two is
 * that the user can tell which one is running.
 */
function applyInterfaceFlag(result: ParsedArgs, arg: string): void {
  const requested: InterfaceMode = arg === '--tui' ? 'tui' : 'cli';
  if (result.interface !== undefined && result.interface !== requested) {
    result.error = '--tui and --cli cannot be used together';
    return;
  }
  result.interface = requested;
}

/**
 * Parse the command line.
 *
 * Subcommands rather than more flags, because `import` and `export` take a file
 * and do something once and exit — they are a different mode of operation from
 * the interactive session, not a variation on it.
 */
export function parseArgs(argv: readonly string[]): ParsedArgs {
  const unknown: string[] = [];
  const result: ParsedArgs = { command: 'interactive', dryRun: false, unknown };

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];

    switch (arg) {
      case '--help':
      case '-h':
        return { ...result, command: 'help', unknown: [], error: undefined };
      case '--version':
      case '-v':
        return { ...result, command: 'version', unknown: [], error: undefined };
      case '--study':
      case '-s':
        result.command = 'study';
        continue;
      case '--dry-run':
        result.dryRun = true;
        continue;
      case '--cli':
      case '--tui':
        applyInterfaceFlag(result, arg);
        continue;
      case 'import':
      case 'export':
      case 'update':
        // The first *bare* word, rather than `argv[0]`, so a leading flag such
        // as `--tui` does not hide the subcommand from the parser. Only an
        // exact match counts, so a deck named "export.csv" is still just a
        // file — it reaches the bare-word branch below and never this one.
        if (result.command === 'interactive') {
          result.command = arg;
          continue;
        }
        break;
      case '--front':
      case '--back': {
        const value = optionValue(argv, index + 1);
        // Plain decimal digits only. parseInt reads "2.5" as 2, "2e2" as 2 and
        // "0x10" as 16, so a typo'd column silently became a different one.
        const column = /^[0-9]+$/.test(value ?? '') ? Number.parseInt(value ?? '', 10) : Number.NaN;
        // Reported rather than ignored: silently falling back would import the
        // wrong field because of one typo, and nothing would say so.
        if (value === undefined || !Number.isFinite(column) || column < 1) {
          unknown.push(`${arg} needs a column number from 1`);
        } else if (arg === '--front') {
          result.front = column;
        } else {
          result.back = column;
        }
        if (value !== undefined) {
          index++;
        }
        continue;
      }
      case '--tag': {
        const value = optionValue(argv, index + 1);
        if (value === undefined) {
          unknown.push('--tag needs a name');
        } else {
          result.tag = value;
          index++;
        }
        continue;
      }
      default:
        break;
    }

    if (arg.startsWith('-')) {
      unknown.push(arg);
      continue;
    }
    // Only the two file subcommands take a bare word. `anki update extra` is a
    // mistake worth reporting rather than a file called "extra".
    if (result.file === undefined && (result.command === 'import' || result.command === 'export')) {
      result.file = arg;
      continue;
    }
    unknown.push(arg);
  }

  return result;
}

export function helpText(version: string): string {
  return `
Terminal Anki v${version} - flashcards with spaced repetition, in your terminal

Usage:
  anki                       Start interactive mode
  anki --study, -s           Start directly in study mode
  anki --cli                 Draw inline, keeping your scrollback (default)
  anki --tui                 Take over the whole terminal, restore it on exit
  anki update                Install the latest published version
  anki import <file>         Import an Anki deck (.apkg) or text file (.csv/.txt)
  anki export <file>         Export your cards as an Anki-compatible text file
  anki --version, -v         Print the version
  anki --help, -h            Show this help message

Interface:
  --cli and --tui apply to this run only and are never written to config.json.
  To make one the default, use the settings screen or set "interface" there.
  The two flags cannot be combined.

Update options:
  --dry-run                  Print the command instead of running it

Import options:
  --front <n>                1-based field holding the question (default 1)
  --back <n>                 1-based field holding the answer (default 2)
  --tag <name>               Tag every imported card
  --dry-run                  Report what would happen without writing

Keys:
  Two keystrokes per card: space reveals the answer, then 1-5 grades it
  (Again / Hard / Good / Easy / Perfect). u undoes the last grade.
  q or esc leaves whatever you are in; ? shows every key on the screen.

Environment:
  TERMINAL_ANKI_DATA_DIR     Directory for flashcards.json and config.json
  XDG_DATA_HOME              Used when the override is unset
  TERMINAL_ANKI_NO_UPDATE_CHECK  Skip the update check

Data:
  flashcards.json   Cards, session history, streaks, achievements
  config.json       Theme, daily goal, session defaults, interface
  update.json       Last known published version, checked once a day
`;
}
