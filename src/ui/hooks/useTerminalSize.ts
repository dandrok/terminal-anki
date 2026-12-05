import { useWindowSize } from 'ink';

/** Below this width, the footer drops its labels and columns stack. */
export const NARROW_COLUMNS = 72;

export interface TerminalSize {
  columns: number;
  rows: number;
  isNarrow: boolean;
}

/**
 * Live terminal dimensions, plus the layout decision derived from them.
 *
 * Ink 8 supplies the measurement itself (`useWindowSize` subscribes to
 * `stdout`'s resize event and falls back to 80x24 when stdout is a pipe), so
 * the only thing left to own here is the narrow-width threshold. Keeping the
 * threshold in one place is what stops the frame and the analytics charts from
 * disagreeing about when the terminal counts as narrow.
 */
export function useTerminalSize(): TerminalSize {
  const { columns, rows } = useWindowSize();
  return { columns, rows, isNarrow: columns < NARROW_COLUMNS };
}
