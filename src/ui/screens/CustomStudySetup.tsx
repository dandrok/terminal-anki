import { useRef, useState } from 'react';
import { Box, Text } from 'ink';
import { Layout } from '../components/Layout.js';
import { StepperRow } from '../components/Rows.js';
import { screenControls, type Control } from '../controls.js';
import { useHelp } from '../hooks/useHelp.js';
import { useScreenInput } from '../hooks/useScreenInput.js';
import { useTheme } from '../hooks/useTheme.js';
import { useConfig } from '../hooks/useConfig.js';
import { plural, wrapIndex } from '../format.js';
import type { CustomStudyFilters, DifficultyLevel } from '../../types/index.js';

const DIFFICULTIES: (DifficultyLevel | null)[] = [null, 'new', 'learning', 'young', 'mature'];
const LIMITS: (number | null)[] = [null, 10, 25, 50];

const FIELDS = ['scope', 'tags', 'difficulty', 'limit', 'order'] as const;
type Field = (typeof FIELDS)[number];

const SETUP_CONTROLS: Control[] = screenControls([
  { key: '↑↓/jk', label: 'field', description: 'Move between filters' },
  { key: '←→/hl', label: 'change', description: 'Change the highlighted filter' },
  { key: 'space', label: 'toggle', description: 'Toggle a tag on or off' },
  { key: '⏎', label: 'start', description: 'Start studying with these filters' }
]);

export interface CustomStudySetupProps {
  allTags: readonly string[];
  /** How many cards the current filters would select. */
  matchCount: (filters: CustomStudyFilters) => number;
  onStart: (filters: CustomStudyFilters) => void;
  onCancel: () => void;
}

/**
 * Build the filter set for a custom session.
 *
 * The chosen scope is folded into the returned filters as `dueOnly`, rather
 * than being asked for and then dropped — which is what made "study due cards
 * with filters" behave identically to "study all cards" in v1.
 */
export function CustomStudySetup({
  allTags,
  matchCount,
  onStart,
  onCancel
}: CustomStudySetupProps) {
  const theme = useTheme();
  const config = useConfig();
  const { isHelpOpen, toggleHelp } = useHelp();

  const [fieldIndex, setFieldIndex] = useState(0);
  const [dueOnly, setDueOnly] = useState(true);
  const [tagIndex, setTagIndex] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [difficultyIndex, setDifficultyIndex] = useState(0);
  const [limitIndex, setLimitIndex] = useState(0);
  const [randomOrder, setRandomOrder] = useState(config.shuffle);

  /**
   * Which row and tag the keys are acting on, mid-chunk.
   *
   * Ink delivers everything that arrived in one read at once, so "jl" is a
   * single callback and React has not committed the row move by the time the
   * `l` is handled. Reading the row from the render closure changed the filter
   * the cursor had just left.
   */
  const cursor = useRef({ fieldIndex: 0, tagIndex: 0 });

  const field: Field = FIELDS[fieldIndex];
  const difficulty = DIFFICULTIES[difficultyIndex];
  const limit = LIMITS[limitIndex];

  const filters: CustomStudyFilters = {
    dueOnly,
    ...(selectedTags.length > 0 ? { tags: selectedTags } : {}),
    ...(difficulty ? { difficulty } : {}),
    ...(limit ? { limit } : {}),
    randomOrder
  };

  const matches = matchCount(filters);

  const move = (delta: number): void => {
    cursor.current.fieldIndex = wrapIndex(cursor.current.fieldIndex, delta, FIELDS.length);
    setFieldIndex(cursor.current.fieldIndex);
  };

  const cycle = (delta: number): void => {
    switch (FIELDS[cursor.current.fieldIndex]) {
      case 'scope':
        setDueOnly(current => !current);
        break;
      case 'tags':
        if (allTags.length > 0) {
          cursor.current.tagIndex = wrapIndex(cursor.current.tagIndex, delta, allTags.length);
          setTagIndex(cursor.current.tagIndex);
        }
        break;
      case 'difficulty':
        setDifficultyIndex(current => wrapIndex(current, delta, DIFFICULTIES.length));
        break;
      case 'limit':
        setLimitIndex(current => wrapIndex(current, delta, LIMITS.length));
        break;
      case 'order':
        setRandomOrder(current => !current);
        break;
    }
  };

  const toggleTag = (): void => {
    const tag = allTags[cursor.current.tagIndex];
    if (FIELDS[cursor.current.fieldIndex] !== 'tags' || !tag) {
      return;
    }
    setSelectedTags(current =>
      current.includes(tag) ? current.filter(entry => entry !== tag) : [...current, tag]
    );
  };

  useScreenInput({
    isHelpOpen,
    toggleHelp,
    onBack: onCancel,
    onKey: (stroke, key) => {
      if (key.return) {
        if (matches > 0) {
          onStart(filters);
        }
        return true;
      }
      if (stroke === ' ') {
        toggleTag();
        return true;
      }
      if (key.upArrow || stroke === 'k') {
        move(-1);
      } else if (key.downArrow || stroke === 'j') {
        move(1);
      } else if (key.leftArrow || stroke === 'h') {
        cycle(-1);
      } else if (key.rightArrow || stroke === 'l') {
        cycle(1);
      }
      return false;
    }
  });

  const tagLabel =
    allTags.length === 0
      ? 'no tags yet'
      : `${selectedTags.includes(allTags[tagIndex] ?? '') ? '[x]' : '[ ]'} ${allTags[tagIndex]}` +
        (selectedTags.length > 0 ? `  (${selectedTags.length} selected)` : '');

  return (
    <Layout
      title="◎ Custom study"
      status={matches > 0 ? `${plural(matches, 'card')} match` : 'nothing matches'}
      controls={SETUP_CONTROLS}
      isHelpOpen={isHelpOpen}
    >
      <Box flexDirection="column">
        <StepperRow
          label="Scope"
          value={dueOnly ? 'due cards only' : 'all cards'}
          isActive={field === 'scope'}
          labelWidth={12}
        />
        <StepperRow label="Tags" value={tagLabel} isActive={field === 'tags'} labelWidth={12} />
        <StepperRow
          label="Difficulty"
          value={difficulty ?? 'any'}
          isActive={field === 'difficulty'}
          labelWidth={12}
        />
        <StepperRow
          label="Limit"
          value={limit === null ? 'all matching' : `${limit} cards`}
          isActive={field === 'limit'}
          labelWidth={12}
        />
        <StepperRow
          label="Order"
          value={randomOrder ? 'shuffled' : 'as listed'}
          isActive={field === 'order'}
          labelWidth={12}
        />

        <Box marginTop={1}>
          <Text color={matches > 0 ? theme.success : theme.error}>
            {matches > 0
              ? `⏎ starts a session of ${plural(matches, 'card')}`
              : 'Nothing matches these filters.'}
          </Text>
        </Box>
      </Box>
    </Layout>
  );
}
