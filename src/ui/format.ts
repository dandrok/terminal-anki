import stringWidth from 'string-width';

const GRAPHEME_SEGMENTER = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * Slice `text` from the start so its rendered terminal width fits within `maxWidth`.
 *
 * Iterates by grapheme cluster (`Intl.Segmenter`) so combining sequences,
 * ZWJ emoji, and surrogate pairs are never split mid-cluster or over-counted.
 */
export function takeHeadWidth(text: string, maxWidth: number): string {
  if (maxWidth <= 0) {
    return '';
  }
  let result = '';
  let width = 0;
  for (const { segment } of GRAPHEME_SEGMENTER.segment(text)) {
    const w = stringWidth(segment);
    if (width + w > maxWidth) {
      break;
    }
    result += segment;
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
  const segments = Array.from(GRAPHEME_SEGMENTER.segment(text), entry => entry.segment);
  let width = 0;
  let start = segments.length;
  for (let i = segments.length - 1; i >= 0; i--) {
    const w = stringWidth(segments[i]);
    if (width + w > maxWidth) {
      break;
    }
    width += w;
    start = i;
  }
  return segments.slice(start).join('');
}

/** Shorten a string for single-line rendering, measuring terminal cell width. */
export function truncate(text: string, max: number): string {
  if (max <= 0) {
    return '';
  }
  if (stringWidth(text) <= max) {
    return text;
  }
  return `${takeHeadWidth(text, max - 1)}…`;
}

/** Wrap `text` into display lines no wider than `maxWidth` terminal cells. */
export function wrapLines(text: string, maxWidth: number): string[] {
  const limit = Math.max(1, maxWidth);
  const lines: string[] = [];

  for (const paragraph of text.split(/\r?\n/)) {
    if (paragraph.length === 0) {
      lines.push('');
      continue;
    }

    let current = '';
    let width = 0;
    for (const { segment } of GRAPHEME_SEGMENTER.segment(paragraph)) {
      const w = stringWidth(segment);
      if (width + w > limit && current.length > 0) {
        lines.push(current);
        current = segment;
        width = w;
      } else {
        current += segment;
        width += w;
      }
    }
    if (current.length > 0) {
      lines.push(current);
    }
  }

  return lines.length > 0 ? lines : [''];
}

/** Join `lines`, clipping at `maxLines` with an ellipsis if truncated. */
export function clipLines(lines: readonly string[], maxLines: number, maxWidth: number): string {
  if (maxLines <= 0) {
    return '';
  }
  if (lines.length <= maxLines) {
    return lines.join('\n');
  }
  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1] ?? '';
  kept[maxLines - 1] =
    stringWidth(last) < maxWidth
      ? `${last}…`
      : `${takeHeadWidth(last, Math.max(0, maxWidth - 1))}…`;
  return kept.join('\n');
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
