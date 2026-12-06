import type { AppConfig } from './schema.js';

/**
 * How the application draws itself.
 *
 * Both values are the *same* interface — every screen, every key. The
 * difference is screen discipline, which is the distinction vim and htop make
 * with the alternate screen buffer:
 *
 * - `cli` renders inline. The frame is drawn into the normal flow, so whatever
 *   was on screen before it stays above it, and whatever you do next starts
 *   below it.
 * - `tui` renders on the alternate screen. The application owns the whole
 *   terminal and the scrollback is hidden until it exits, at which point the
 *   previous screen is restored exactly as it was.
 *
 * The names are the ones people reach for, but they are worth reading as
 * "inline" and "fullscreen": neither is a separate front end, and neither is
 * more scriptable than the other.
 */
export const INTERFACE_MODES = ['cli', 'tui'] as const;

export type InterfaceMode = (typeof INTERFACE_MODES)[number];

/**
 * Today's behaviour, and so the one an upgrade must not change.
 *
 * Nobody's terminal should start being taken over because they updated a
 * flashcard app.
 */
export const DEFAULT_INTERFACE: InterfaceMode = 'cli';

/**
 * Decide which interface this run uses.
 *
 * The command line wins, the stored preference is the fallback. The direction
 * matters: a flag describes *this launch* and is deliberately never written
 * back, so `anki --cli` cannot quietly turn a `tui` preference into a `cli`
 * one. Only the settings screen and `config.json` express a default.
 */
export function resolveInterfaceMode(
  flag: InterfaceMode | undefined,
  config: Pick<AppConfig, 'interface'>
): InterfaceMode {
  return flag ?? config.interface;
}

/** Whether a value read from a config file or a flag is one we understand. */
export function isInterfaceMode(value: unknown): value is InterfaceMode {
  return typeof value === 'string' && (INTERFACE_MODES as readonly string[]).includes(value);
}
