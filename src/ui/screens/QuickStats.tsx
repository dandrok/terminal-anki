import { Box, Text } from 'ink';
import { Layout } from '../components/Layout.js';
import { StatRow } from '../components/Rows.js';
import { READONLY_CONTROLS } from '../controls.js';
import { useScreenInput } from '../hooks/useScreenInput.js';
import { useHelp } from '../hooks/useHelp.js';
import { useTheme } from '../hooks/useTheme.js';
import { useAppState } from '../hooks/useStore.js';
import { selectExtendedStats } from '../../state/selectors.js';
import type { DifficultyLevel } from '../../types/index.js';

const BUCKETS: { key: DifficultyLevel; label: string }[] = [
  { key: 'new', label: 'New (≤1 day)' },
  { key: 'learning', label: 'Learning (2-7 days)' },
  { key: 'young', label: 'Young (1-4 weeks)' },
  { key: 'mature', label: 'Mature (1+ month)' }
];

export interface QuickStatsProps {
  onBack: () => void;
  onQuit: () => void;
}

export function QuickStats({ onBack, onQuit }: QuickStatsProps) {
  const theme = useTheme();
  const { isHelpOpen, toggleHelp } = useHelp();
  const stats = selectExtendedStats(useAppState());

  useScreenInput({ isHelpOpen, toggleHelp, onBack, onQuit });

  const unlocked = stats.achievements.filter(achievement => achievement.unlockedAt).length;

  return (
    <Layout title="◈ Quick stats" controls={READONLY_CONTROLS} isHelpOpen={isHelpOpen}>
      <Box flexDirection="column">
        <StatRow label="Total cards" value={String(stats.totalCards)} />
        <StatRow label="Due today" value={String(stats.dueCards)} />
        <StatRow label="Total reviews" value={String(stats.totalReviews)} />
        <StatRow label="Average easiness" value={stats.averageEasiness.toFixed(2)} />
        <StatRow label="Current streak" value={`${stats.learningStreak.currentStreak} days`} />
        <StatRow label="Achievements" value={`${unlocked}/${stats.achievements.length}`} />

        <Box marginTop={1}>
          <Text bold color={theme.primary}>
            Card distribution
          </Text>
        </Box>
        {BUCKETS.map(bucket => (
          <Box key={bucket.key}>
            <Text color={theme[bucket.key]}>{bucket.label.padEnd(20)}</Text>
            <Text color={theme.text}>{stats.distribution[bucket.key]} cards</Text>
          </Box>
        ))}
      </Box>
    </Layout>
  );
}
