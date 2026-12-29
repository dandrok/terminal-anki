import { useRef, useState } from 'react';
import { Box, Text } from 'ink';
import stringWidth from 'string-width';
import { Layout } from '../components/Layout.js';
import { CardText } from '../components/CardText.js';
import { ConfirmDialog } from '../components/ConfirmDialog.js';
import { TextField, applyKey } from '../components/TextField.js';
import { screenControls, type Control } from '../controls.js';
import { useHelp } from '../hooks/useHelp.js';
import { useScreenInput } from '../hooks/useScreenInput.js';
import { useTheme } from '../hooks/useTheme.js';
import { useTerminalSize } from '../hooks/useTerminalSize.js';
import { useAppState, useDispatch } from '../hooks/useStore.js';
import { selectCanUndo, selectCards, selectSearchResults } from '../../state/selectors.js';
import { difficultyOf, isDue } from '../../core/sm2.js';
import { clipLines, plural, truncate, wrapIndex, wrapLines } from '../format.js';
import { describeMedia, hasMedia, imageMarker, parseSegments } from '../../core/media.js';
import type { Flashcard } from '../../types/index.js';

/** Default chrome rows reserved when the answer is hidden at standard width. */
const HIDDEN_CHROME_ROWS = 16;

/** Estimate how many terminal rows `FooterBar` wraps into at `maxWidth`. */
function estimateFooterRows(
  controls: readonly Control[],
  isNarrow: boolean,
  maxWidth: number
): number {
  const limit = Math.max(1, maxWidth);
  let rows = 1;
  let lineWidth = 0;

  for (const control of controls) {
    const label = `[${control.key}]${isNarrow ? '' : ` ${control.label}`}`;
    const itemWidth = stringWidth(label);
    if (lineWidth === 0) {
      lineWidth = itemWidth;
    } else if (lineWidth + 1 + itemWidth <= limit) {
      lineWidth += 1 + itemWidth;
    } else {
      rows++;
      lineWidth = itemWidth;
    }
  }

  return rows;
}

const BROWSE_CONTROLS: Control[] = screenControls([
  { key: '↑↓/jk', label: 'move', description: 'Move between cards' },
  { key: '⏎', label: 'answer', description: 'Show or hide the answer' },
  { key: '/', label: 'filter', description: 'Filter the list as you type' },
  { key: 'e', label: 'edit', description: 'Edit the highlighted card' },
  { key: 'd', label: 'delete', description: 'Delete the highlighted card' },
  { key: 'u', label: 'undo', description: 'Undo the last delete or edit' }
]);

const FILTER_CONTROLS: Control[] = screenControls(
  [{ key: '⏎', label: 'done', description: 'Keep the filter and return to the list' }],
  { isTextInput: true }
);

/**
 * While the delete prompt is up, only these keys do anything.
 *
 * The footer used to keep listing the browse keys, so it advertised j, k, e and
 * u at the exact moment none of them worked.
 */
const CONFIRM_CONTROLS: Control[] = screenControls([
  { key: 'y', label: 'delete', description: 'Delete the card for good' },
  { key: 'n', label: 'keep', description: 'Keep the card and return to the list' }
]);

export interface BrowseProps {
  onBack: () => void;
  onEdit: (card: Flashcard) => void;
  /** Restrict to cards matching this query on entry, for the search route. */
  initialQuery?: string;
}

/**
 * Fit a revealed card back (plain text or text + image markers) inside
 * `maxAnswerRows` so `CardText` never pushes the Browse frame past `rows`.
 */
function fitRevealedAnswer(
  back: string,
  answerWidth: number,
  maxAnswerRows: number
): { value: string; rows: number; imageMaxRows: number; isMedia: boolean } {
  if (!hasMedia(back)) {
    const wrapped = wrapLines(back, answerWidth);
    const rows = Math.max(1, Math.min(wrapped.length, maxAnswerRows));
    return {
      value: clipLines(wrapped, rows, answerWidth),
      rows,
      imageMaxRows: rows,
      isMedia: false
    };
  }

  const segments = parseSegments(back);
  const imageCount = segments.filter(segment => segment.kind === 'image').length;
  const overflows = imageCount > maxAnswerRows;
  const maxImages = overflows
    ? Math.max(1, maxAnswerRows - (maxAnswerRows > 1 ? 1 : 0))
    : imageCount;
  const omittedImages = imageCount - maxImages;

  let textBudget = overflows ? 0 : Math.max(0, maxAnswerRows - maxImages);
  let usedTextRows = 0;
  let keptImages = 0;
  const kept: string[] = [];

  for (const segment of segments) {
    if (segment.kind === 'image') {
      if (keptImages < maxImages) {
        kept.push(imageMarker(segment.file));
        keptImages++;
      }
      continue;
    }
    const trimmed = segment.value.trim();
    if (!trimmed || textBudget <= 0) {
      continue;
    }
    const wrapped = wrapLines(trimmed, answerWidth);
    const take = Math.min(wrapped.length, textBudget);
    kept.push(clipLines(wrapped, take, answerWidth));
    usedTextRows += take;
    textBudget -= take;
  }

  if (omittedImages > 0 && maxAnswerRows > 1) {
    kept.push(truncate(`(+${plural(omittedImages, 'more image')})`, answerWidth));
    usedTextRows += 1;
  }

  const remainingForImages = Math.max(1, maxAnswerRows - usedTextRows);
  const imageMaxRows = Math.max(
    1,
    Math.min(8, Math.floor(remainingForImages / Math.max(1, keptImages)))
  );
  const rows = Math.min(maxAnswerRows, usedTextRows + keptImages * imageMaxRows);

  return {
    value: kept.join('\n'),
    rows: Math.max(1, rows),
    imageMaxRows,
    isMedia: true
  };
}

export function Browse({ onBack, onEdit, initialQuery }: BrowseProps) {
  const theme = useTheme();
  const { columns, rows, isNarrow } = useTerminalSize();
  const state = useAppState();
  const dispatch = useDispatch();
  const { isHelpOpen, toggleHelp } = useHelp();

  const frontWidth = Math.max(20, Math.min(columns - 10, 88));
  const dividerWidth = Math.max(20, Math.min(columns - 6, 60));

  const [query, setQuery] = useState(initialQuery ?? '');
  const [filtering, setFiltering] = useState(initialQuery !== undefined);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const cards = query.trim() ? selectSearchResults(state, query) : [...selectCards(state)];

  const clamped = Math.min(index, Math.max(0, cards.length - 1));
  const card = cards[clamped];
  const canUndo = selectCanUndo(state);
  const activeControls = filtering ? FILTER_CONTROLS : BROWSE_CONTROLS;
  const innerWidth = Math.max(16, columns - 2);
  const footerRows = estimateFooterRows(activeControls, isNarrow, innerWidth);

  // Fixed vertical chrome outside the card list and answer body:
  // Layout padding (2) + HeaderBar (3) + body/list/footer gaps (3) + filter (1)
  // + footerRows + optional detail header/meta/undo (3 or 4).
  const detailChrome = card ? 3 + (canUndo ? 1 : 0) : 0;
  const baseChrome = 9 + footerRows + detailChrome;
  const answerWidth = Math.max(14, Math.min(innerWidth - 2, 80));

  let visibleRows = Math.max(4, rows - Math.max(HIDDEN_CHROME_ROWS, baseChrome + (card ? 1 : 0)));
  let answerRows = 1;
  let displayedBack = card?.back ?? '';
  let answerIsMedia = false;

  if (revealed && card) {
    const contentBudget = Math.max(2, rows - baseChrome);
    const minListRows = Math.min(
      cards.length,
      Math.max(1, Math.min(4, Math.floor(contentBudget / 2)))
    );
    const maxAnswerSpace = Math.max(1, contentBudget - minListRows);
    const fitted = fitRevealedAnswer(card.back, answerWidth, maxAnswerSpace);
    answerIsMedia = fitted.isMedia;
    answerRows = fitted.imageMaxRows;
    visibleRows = Math.max(1, contentBudget - fitted.rows);
    displayedBack = fitted.value;
  }

  /**
   * The filter text as it stands mid-chunk.
   *
   * Ink hands over everything that arrived in one read at once, so typing
   * quickly delivers several characters in a single callback and none of them
   * are committed while the rest are handled. Folding each one into the render
   * closure's `query` kept only the last character typed.
   */
  const pendingQuery = useRef(query);

  const move = (delta: number): void => {
    if (cards.length === 0) {
      return;
    }
    // Off the pending index, so "jjj" in one chunk moves three rows.
    setIndex(current => {
      const from = Math.min(current, Math.max(0, cards.length - 1));
      return wrapIndex(from, delta, cards.length);
    });
    setRevealed(false);
  };

  const confirmDelete = (): void => {
    if (!card) {
      return;
    }
    dispatch({ type: 'card/delete', id: card.id, now: new Date() });
    setConfirming(false);
    setRevealed(false);
    // Stay put: the next card slides into this row, which is what a list does.
    setIndex(Math.min(clamped, Math.max(0, cards.length - 2)));
  };

  useScreenInput({
    isHelpOpen,
    toggleHelp,
    onBack: () => {
      if (confirming) {
        setConfirming(false);
      } else if (filtering) {
        setFiltering(false);
      } else {
        onBack();
      }
    },
    isTextInput: filtering,
    onKey: (stroke, key) => {
      if (confirming) {
        if (stroke === 'y') {
          confirmDelete();
        } else if (stroke === 'n') {
          setConfirming(false);
        }
        return true;
      }

      if (filtering) {
        if (key.return) {
          setFiltering(false);
          return true;
        }
        const next = applyKey(pendingQuery.current, stroke, key, 60);
        if (next !== pendingQuery.current) {
          pendingQuery.current = next;
          setQuery(next);
          setIndex(0);
        }
        return false;
      }

      if (key.upArrow || stroke === 'k') {
        move(-1);
      } else if (key.downArrow || stroke === 'j') {
        move(1);
      } else if (key.return) {
        setRevealed(current => !current);
      } else if (stroke === '/') {
        setFiltering(true);
      } else if (stroke === 'e' && card) {
        onEdit(card);
      } else if (stroke === 'd' && card) {
        setConfirming(true);
      } else if (stroke === 'u') {
        dispatch({ type: 'undo', now: new Date() });
      }
      return false;
    }
  });

  const total = selectCards(state).length;
  const status = query.trim() ? `${cards.length} of ${total} match` : `${total} cards`;

  if (confirming && card) {
    return (
      <Layout title="□ Browse" status={status} controls={CONFIRM_CONTROLS} isHelpOpen={isHelpOpen}>
        <ConfirmDialog
          question="Delete this card?"
          detail={truncate(card.front, 50)}
          confirmLabel="delete"
        />
      </Layout>
    );
  }

  // Keep the cursor inside the window as it moves down a long list.
  const start = Math.max(
    0,
    Math.min(clamped - Math.floor(visibleRows / 2), cards.length - visibleRows)
  );
  const window = cards.slice(Math.max(0, start), Math.max(0, start) + visibleRows);

  return (
    <Layout title="□ Browse" status={status} controls={activeControls} isHelpOpen={isHelpOpen}>
      <Box flexDirection="column">
        <Box>
          <Text color={filtering ? theme.primary : theme.muted}>/ </Text>
          <TextField value={query} placeholder="filter…" isActive={filtering} width={40} />
        </Box>

        <Box flexDirection="column" marginTop={1}>
          {cards.length === 0 ? (
            <Text italic color={theme.muted}>
              {query.trim() ? 'Nothing matches that filter.' : 'No cards yet.'}
            </Text>
          ) : (
            window.map(entry => {
              const isSelected = entry.id === card?.id;
              const bucket = difficultyOf(entry);
              return (
                <Box key={entry.id}>
                  <Text color={isSelected ? theme.primary : theme.muted}>
                    {isSelected ? '❯ ' : '  '}
                  </Text>
                  <Text color={theme[bucket]}>{isDue(entry) ? '●' : '○'} </Text>
                  <Text color={isSelected ? theme.text : theme.muted} bold={isSelected}>
                    {/* One line per card here, so a picture is named rather
                        than drawn — a row is not the place for one. */}
                    {truncate(describeMedia(entry.front), frontWidth)}
                  </Text>
                </Box>
              );
            })
          )}
        </Box>

        {card ? (
          <Box flexDirection="column" marginTop={1}>
            <Text color={theme.muted}>{'─'.repeat(dividerWidth)}</Text>
            {revealed ? (
              <CardText
                value={displayedBack}
                color={theme.success}
                maxColumns={answerIsMedia ? Math.min(32, answerWidth) : answerWidth}
                maxRows={answerRows}
              />
            ) : (
              <Text color={theme.muted}>press ⏎ to show the answer</Text>
            )}
            <Text color={theme.muted}>
              {truncate(
                `${difficultyOf(card)} · ${card.repetitions} reviews · ease ${card.easiness.toFixed(2)}` +
                  (card.tags.length > 0 ? ` · ${card.tags.join(', ')}` : ''),
                innerWidth
              )}
            </Text>
            {canUndo ? <Text color={theme.warning}>u undoes the last change</Text> : null}
          </Box>
        ) : null}
      </Box>
    </Layout>
  );
}
