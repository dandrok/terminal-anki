import { describe, expect, it, vi } from 'vitest';
import { Browse } from '../../src/ui/screens/Browse.js';
import { selectCards } from '../../src/state/selectors.js';
import type * as TerminalSizeModule from '../../src/ui/hooks/useTerminalSize.js';
import { createMemoryStore, inStore, withRender, ENTER } from './render.js';

// Pin terminal dimensions so row-budget assertions do not depend on the host PTY.
vi.mock('../../src/ui/hooks/useTerminalSize.js', async importOriginal => {
  const actual = await importOriginal<typeof TerminalSizeModule>();
  return {
    ...actual,
    useTerminalSize: () => ({ columns: 80, rows: 24, isNarrow: false })
  };
});

describe('Browse delete confirmation', () => {
  it('offers only the keys that work while confirming', async () => {
    await withRender(
      inStore(createMemoryStore(3), <Browse onBack={vi.fn()} onEdit={vi.fn()} />),
      async ({ frame, press }) => {
        expect(frame()).toContain('delete');
        await press('d');
        const output = frame();
        expect(output).toContain('Delete this card?');
        // The browse keys do nothing here, so the footer must not advertise them.
        expect(output).not.toContain('filter');
        expect(output).not.toContain('undo');
        expect(output).toContain('[y]');
        expect(output).toContain('[n]');
        // The standard tail is still where it always is.
        expect(output.indexOf('back')).toBeLessThan(output.indexOf('help'));
      }
    );
  });

  it('deletes on y and can be undone', async () => {
    const store = createMemoryStore(3);
    await withRender(
      inStore(store, <Browse onBack={vi.fn()} onEdit={vi.fn()} />),
      async ({ frame, press }) => {
        await press('d');
        await press('y');
        expect(selectCards(store.getSnapshot())).toHaveLength(2);
        expect(frame()).toContain('2 cards');

        await press('u');
        expect(selectCards(store.getSnapshot())).toHaveLength(3);
      }
    );
  });

  it('keeps the card on n', async () => {
    const store = createMemoryStore(3);
    await withRender(
      inStore(store, <Browse onBack={vi.fn()} onEdit={vi.fn()} />),
      async ({ frame, press }) => {
        await press('d');
        await press('n');
        expect(selectCards(store.getSnapshot())).toHaveLength(3);
        expect(frame()).not.toContain('Delete this card?');
      }
    );
  });
});

describe('Browse revealed-answer layout', () => {
  it('fits within terminal rows when a multi-line answer is revealed', async () => {
    const longBack = Array.from({ length: 18 }, (_, i) => `Answer line ${i + 1}`).join('\n');
    const store = createMemoryStore(12, { backPrefix: `${longBack} ` });

    await withRender(
      inStore(store, <Browse onBack={vi.fn()} onEdit={vi.fn()} />),
      async ({ frame, press }) => {
        const hiddenLines = frame().split('\n').length;
        expect(hiddenLines).toBeLessThanOrEqual(24);

        await press(ENTER);
        const revealedFrame = frame();
        expect(revealedFrame).toContain('Answer line 1');
        // Verify an answer line itself ends with ellipsis (not the `/ filter…` placeholder).
        expect(revealedFrame).toMatch(/Answer line \d+.*…$/m);
        expect(revealedFrame.split('\n').length).toBeLessThanOrEqual(24);
      }
    );
  });

  it('caps metadata tag lists and combined text+media answers to terminal rows', async () => {
    const longTags = Array.from({ length: 20 }, (_, i) => `long-tag-${i}`);
    const longMediaBack =
      Array.from({ length: 12 }, (_, i) => `Caption ${i + 1}`).join('\n') + '\n⟦img:diagram.png⟧';
    const store = createMemoryStore(10, { backPrefix: `${longMediaBack} `, tags: longTags });

    await withRender(
      inStore(store, <Browse onBack={vi.fn()} onEdit={vi.fn()} />),
      async ({ frame, press }) => {
        await press(ENTER);
        const revealedFrame = frame();
        expect(revealedFrame).toContain('[image: diagram.png]');
        expect(revealedFrame.split('\n').length).toBeLessThanOrEqual(24);
      }
    );
  });

  it('caps answers whose image markers exceed the available rows', async () => {
    const manyImages = Array.from({ length: 10 }, (_, i) => `⟦img:pic-${i}.png⟧`).join(' ');
    const store = createMemoryStore(10, { backPrefix: `${manyImages} ` });

    await withRender(
      inStore(store, <Browse onBack={vi.fn()} onEdit={vi.fn()} />),
      async ({ frame, press }) => {
        await press(ENTER);
        const revealedFrame = frame();
        expect(revealedFrame).toContain('[image: pic-0.png]');
        expect(revealedFrame).toContain('more image');
        expect(revealedFrame.split('\n').length).toBeLessThanOrEqual(24);
      }
    );
  });
});
