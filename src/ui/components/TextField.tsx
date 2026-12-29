import { Text } from 'ink';
import stringWidth from 'string-width';
import { useTheme } from '../hooks/useTheme.js';
import { takeHeadWidth, takeTailWidth } from '../format.js';

export interface TextFieldProps {
  value: string;
  placeholder?: string;
  /** Draw the caret and highlight, i.e. this field has focus. */
  isActive?: boolean;
  width?: number;
}

const BACKSPACE = String.fromCharCode(8);
const DELETE = String.fromCharCode(127);

/** True when `stroke` contains any C0, DEL, or C1 control codepoint. */
function hasControlChar(stroke: string): boolean {
  for (const ch of stroke) {
    const code = ch.codePointAt(0);
    if (code === undefined || code <= 0x1f || (code >= 0x7f && code <= 0x9f)) {
      return true;
    }
  }
  return false;
}

/**
 * Any non-empty printable text delivered by the terminal, including accented
 * Latin, non-Latin scripts, and multi-codepoint emoji/graphemes.
 */
export function isPrintable(stroke: string): boolean {
  return stroke.length > 0 && !hasControlChar(stroke);
}

function dropLastCodepoint(value: string): string {
  const chars = Array.from(value);
  return chars.length <= 1 ? '' : chars.slice(0, -1).join('');
}

function dropLastWord(value: string): string {
  return value.replace(/\S*\s*$/, '');
}

function clipCodepoints(value: string, maxLength: number): string {
  const chars = Array.from(value);
  return chars.length <= maxLength ? value : chars.slice(0, maxLength).join('');
}

/**
 * Apply one keystroke to a text value.
 *
 * Pure, so the editing rules are testable without rendering anything. Returns
 * the value unchanged for keys it does not handle, letting the caller tell
 * whether the stroke was consumed.
 */
export function applyStroke(value: string, stroke: string, maxLength: number): string {
  if (stroke === BACKSPACE || stroke === DELETE) {
    return dropLastCodepoint(value);
  }
  if (isPrintable(stroke)) {
    return clipCodepoints(value + stroke, maxLength);
  }
  return value;
}

export const DEFAULT_MAX_LENGTH = 500;

/**
 * Apply a keystroke, given Ink's key flags.
 *
 * Ink reports backspace and delete as flags with an empty `input`, so a screen
 * cannot just forward the character.
 */
export function applyKey(
  value: string,
  stroke: string,
  key: { backspace?: boolean; delete?: boolean; ctrl?: boolean; meta?: boolean },
  maxLength: number = DEFAULT_MAX_LENGTH
): string {
  if (key.backspace || key.delete) {
    return dropLastCodepoint(value);
  }
  // Common terminal line-editing chords; other ctrl/meta chords are ignored so
  // e.g. Ctrl+D doesn't type "d" into the field.
  if (key.ctrl && !key.meta) {
    if (stroke === 'u') {
      return '';
    }
    if (stroke === 'w') {
      return dropLastWord(value);
    }
    return value;
  }
  if (key.meta) {
    return value;
  }
  return applyStroke(value, stroke, maxLength);
}

/**
 * A single-line text input.
 *
 * Hand-rolled rather than adding `ink-text-input`: the editing rules are small,
 * and keeping them here means they can be unit-tested as a pure function
 * instead of through a third-party component.
 */
export function TextField({ value, placeholder, isActive = false, width = 40 }: TextFieldProps) {
  const theme = useTheme();
  const showPlaceholder = value.length === 0 && placeholder !== undefined;

  // The focused field scrolls to its tail so the caret stays visible; an
  // unfocused one keeps its head, because showing the end of a value with no
  // caret just looks like the text was chopped off at the front.
  const visible =
    stringWidth(value) <= width
      ? value
      : isActive
        ? takeTailWidth(value, width)
        : `${takeHeadWidth(value, Math.max(0, width - 1))}…`;

  if (showPlaceholder) {
    return (
      <Text color={theme.muted} italic={!isActive}>
        {isActive ? '▏' : ''}
        {placeholder}
      </Text>
    );
  }

  return (
    <Text color={isActive ? theme.text : theme.muted}>
      {visible}
      {isActive ? <Text color={theme.primary}>▏</Text> : null}
    </Text>
  );
}
