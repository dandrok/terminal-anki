import { Box, Text } from 'ink';
import { Layout } from '../components/Layout.js';
import { StatRow } from '../components/Rows.js';
import { screenControls } from '../controls.js';
import { useScreenInput } from '../hooks/useScreenInput.js';
import { useHelp } from '../hooks/useHelp.js';
import { useTheme } from '../hooks/useTheme.js';

const SUMMARY_CONTROLS = screenControls([
  { key: '⏎', label: 'menu', description: 'Return to the main menu' }
]);

export interface SessionSummaryProps {
  studied: number;
  correctAnswers: number;
  skipped: number;
  remainingDue: number;
  quitEarly: boolean;
  onDone: () => void;
  onQuit: () => void;
}

/**
 * The result of a session, as a screen.
 *
 * v1 printed this with console.log, so it scrolled away the moment the menu
 * redrew. Here it stays put until dismissed.
 */
export function SessionSummary({
  studied,
  correctAnswers,
  skipped,
  remainingDue,
  quitEarly,
  onDone,
  onQuit
}: SessionSummaryProps) {
  const theme = useTheme();
  const { isHelpOpen, toggleHelp } = useHelp();

  useScreenInput({
    isHelpOpen,
    toggleHelp,
    onBack: onDone,
    onQuit,
    onKey: (stroke, key) => {
      if (key.return || stroke === ' ') {
        onDone();
        return true;
      }
      return false;
    }
  });

  const accuracy = studied > 0 ? Math.round((correctAnswers / studied) * 100) : 0;

  return (
    <Layout title="◎ Session complete" controls={SUMMARY_CONTROLS} isHelpOpen={isHelpOpen}>
      <Box flexDirection="column">
        <StatRow label="Studied" value={`${studied} cards`} color={theme.success} />
        {studied > 0 ? <StatRow label="Accuracy" value={`${accuracy}%`} /> : null}
        {skipped > 0 ? <StatRow label="Skipped" value={`${skipped} cards`} /> : null}
        <StatRow label="Remaining due" value={`${remainingDue} cards`} />

        <Box marginTop={1}>
          <Text color={theme.muted}>
            {quitEarly ? 'Ended early — see you next time.' : 'Nice work. Keep it up.'}
          </Text>
        </Box>
      </Box>
    </Layout>
  );
}
