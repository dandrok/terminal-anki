import stringWidth from 'string-width';

/**
 * Slice `text` from the start so its rendered terminal width fits within `maxWidth`.
 *
 * Iterates by Unicode codepoint (`Array.from`) rather than UTF-16 `.slice()`
 * so surrogate pairs and double-width glyphs are never split mid-character.
 */
export function takeHeadWidth(text: string, maxWidth: number): string {
  if (maxWidth <= 0) {
    return '';
  }
  let result = '';
  let width = 0;
  for (const ch of text) {
    const w = stringWidth(ch);
    if (width + w > maxWidth) {
      break;
    }
    result += ch;
    width += w;
  }
  return result;
}

/**
 * Slice `text` from the end so its rendered terminal width fits within `maxWidth`.
 */
export function takeTailWidth(text: string, maxWidth: number): string {
  if (maxWidth <= 0) {
    return '';
  }
  const chars = Array.from(text);
  let width = 0;
  let start = chars.length;
  for (let i = chars.length - 1; i >= 0; i--) {
    const w = stringWidth(chars[i]);
    if (width + w > maxWidth) {
      break;
    }
    width += w;
    start = i;
  }
  return chars.slice(start).join('');
}

/** Shorten a string for single-line rendering, measuring terminal cell width. */
export function truncate(text: string, max: number): string {
  if (stringWidth(text) <= max) {
    return text;
  }
  return `${takeHeadWidth(text, Math.max(0, max - 1))}…`;
}

/** Pad `text` with trailing spaces out to `targetWidth` terminal cells. */
export function padEndWidth(text: string, targetWidth: number): string {
  return text + ' '.repeat(Math.max(0, targetWidth - stringWidth(text)));
}

/** Wrap `index + delta` into `[0, length)` cleanly. */
export function wrapIndex(index: number, delta: number, length: number): number {
  if (length <= 0) {
    return 0;
  }
  return (((index + delta) % length) + length) % length;
}

/** `n thing` / `n things`, without a library. */
export function plural(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
