import { describe, expect, it } from 'vitest';
import stringWidth from 'string-width';
import {
  clipLines,
  padEndWidth,
  takeHeadWidth,
  takeTailWidth,
  truncate,
  wrapIndex,
  wrapLines
} from '../../src/ui/format.js';

describe('grapheme-aware width clipping', () => {
  it('never splits combining sequences', () => {
    const text = 'cafe\u0301!';
    expect(takeHeadWidth(text, 4)).toBe('cafe\u0301');
    expect(takeTailWidth(text, 4)).toBe('afe\u0301!');
    expect(takeTailWidth(text, 3)).toBe('fe\u0301!');
    expect(truncate(text, 4)).toBe('caf…');
    expect(takeHeadWidth('e\u0301x', 1)).toBe('e\u0301');
  });

  it('never splits ZWJ emoji or flag clusters', () => {
    const family = '👨‍👩‍👧‍👦';
    expect(stringWidth(family)).toBe(2);
    expect(takeHeadWidth(`a${family}b`, 3)).toBe(`a${family}`);
    expect(takeHeadWidth(`a${family}b`, 2)).toBe('a');
    expect(takeTailWidth(`a${family}b`, 3)).toBe(`${family}b`);
    expect(takeTailWidth(`a${family}b`, 2)).toBe('b');

    const flag = '🇵🇱';
    expect(takeHeadWidth(`${flag}x`, 2)).toBe(flag);
    expect(takeHeadWidth(`${flag}x`, 1)).toBe('');
  });

  it('keeps CJK double-width characters within maxWidth', () => {
    const text = '日本語テスト';
    const head = takeHeadWidth(text, 5);
    expect(head).toBe('日本');
    expect(stringWidth(head)).toBeLessThanOrEqual(5);

    const clipped = truncate(text, 5);
    expect(clipped).toBe('日本…');
    expect(stringWidth(clipped)).toBeLessThanOrEqual(5);

    const tail = takeTailWidth(text, 5);
    expect(tail).toBe('スト');
    expect(stringWidth(tail)).toBeLessThanOrEqual(5);
  });

  it('handles zero and negative bounds safely', () => {
    expect(takeHeadWidth('abc', 0)).toBe('');
    expect(takeTailWidth('abc', 0)).toBe('');
    expect(truncate('abc', 0)).toBe('');
    expect(truncate('abc', 1)).toBe('…');
  });
});

describe('wrapLines and clipLines', () => {
  it('wraps long text by display width without exceeding maxWidth', () => {
    const lines = wrapLines('日本語テスト', 4);
    expect(lines).toEqual(['日本', '語テ', 'スト']);
    for (const line of lines) {
      expect(stringWidth(line)).toBeLessThanOrEqual(4);
    }
  });

  it('clips multi-line output with an ellipsis on the final kept line', () => {
    const lines = wrapLines('line one\nline two\nline three', 20);
    expect(clipLines(lines, 2, 20)).toBe('line one\nline two…');
  });
});

describe('padEndWidth and wrapIndex', () => {
  it('pads by terminal cell width', () => {
    expect(stringWidth(padEndWidth('日本', 6))).toBe(6);
  });

  it('wraps indices safely including negative deltas and empty lengths', () => {
    expect(wrapIndex(0, -1, 4)).toBe(3);
    expect(wrapIndex(3, 1, 4)).toBe(0);
    expect(wrapIndex(0, 1, 0)).toBe(0);
  });
});
