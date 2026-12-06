import { describe, expect, it } from 'vitest';
import { renderOptionsFor } from '../../src/ui/start.js';

/**
 * The whole feature, in one mapping.
 *
 * `cli` and `tui` are the same application; what differs is whether Ink draws
 * inline or on the alternate screen. Everything else — screens, keys, data,
 * writes — is identical, so this is the only place the choice has to be right.
 */
describe('renderOptionsFor', () => {
  it('draws inline for cli, leaving the scrollback alone', () => {
    expect(renderOptionsFor('cli')).toEqual({ alternateScreen: false });
  });

  it('takes over the terminal for tui', () => {
    expect(renderOptionsFor('tui')).toEqual({ alternateScreen: true });
  });

  it('never emits any other option', () => {
    // A stray option here could turn on debug mode or redirect stdout, which
    // would change behaviour far beyond the screen discipline this feature is
    // about.
    for (const mode of ['cli', 'tui'] as const) {
      expect(Object.keys(renderOptionsFor(mode))).toEqual(['alternateScreen']);
    }
  });
});
