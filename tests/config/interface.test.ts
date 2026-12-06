import { describe, expect, it } from 'vitest';
import {
  DEFAULT_INTERFACE,
  INTERFACE_MODES,
  isInterfaceMode,
  resolveInterfaceMode
} from '../../src/config/interface.js';
import { DEFAULT_CONFIG } from '../../src/config/schema.js';

describe('resolveInterfaceMode', () => {
  it('uses the stored preference when no flag was given', () => {
    expect(resolveInterfaceMode(undefined, { interface: 'tui' })).toBe('tui');
    expect(resolveInterfaceMode(undefined, { interface: 'cli' })).toBe('cli');
  });

  it('lets the flag win over the stored preference', () => {
    // The direction the whole feature turns on: a flag describes this launch,
    // not the user's default.
    expect(resolveInterfaceMode('cli', { interface: 'tui' })).toBe('cli');
    expect(resolveInterfaceMode('tui', { interface: 'cli' })).toBe('tui');
  });

  it('leaves the stored preference untouched', () => {
    // Frozen so a mutation would throw rather than pass unnoticed. Nothing in
    // this path may write back — that is the difference between `anki --cli`
    // and choosing `cli` in the settings screen.
    const config = Object.freeze({ interface: 'tui' as const });
    expect(resolveInterfaceMode('cli', config)).toBe('cli');
    expect(config.interface).toBe('tui');
  });

  it('never reports an interface that is not one of the two', () => {
    for (const mode of INTERFACE_MODES) {
      expect(INTERFACE_MODES).toContain(resolveInterfaceMode(mode, DEFAULT_CONFIG));
    }
    expect(INTERFACE_MODES).toContain(resolveInterfaceMode(undefined, DEFAULT_CONFIG));
  });
});

describe('defaults', () => {
  it('is inline, which is what the app did before the flag existed', () => {
    expect(DEFAULT_INTERFACE).toBe('cli');
    expect(DEFAULT_CONFIG.interface).toBe(DEFAULT_INTERFACE);
  });
});

describe('isInterfaceMode', () => {
  it.each(INTERFACE_MODES)('accepts %j', mode => {
    expect(isInterfaceMode(mode)).toBe(true);
  });

  it.each(['', 'CLI', 'inline', 'fullscreen', 'tui ', 0, null, undefined, ['tui']])(
    'rejects %j',
    value => {
      expect(isInterfaceMode(value)).toBe(false);
    }
  );
});
