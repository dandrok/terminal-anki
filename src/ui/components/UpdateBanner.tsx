import { Box, Text } from 'ink';
import { useTheme } from '../hooks/useTheme.js';
import { useTerminalSize } from '../hooks/useTerminalSize.js';

export interface UpdateBannerProps {
  latestVersion: string;
}

/**
 * What the banner says, at a given width.
 *
 * A pure function so both wordings can be asserted without a terminal; the
 * narrow one has to fit next to a 72-column frame without wrapping into a
 * second line that looks like another menu entry.
 */
export function updateBannerText(latestVersion: string, isNarrow: boolean): string {
  return isNarrow
    ? `v${latestVersion} · anki update`
    : `v${latestVersion} available · run anki update`;
}

/**
 * One line saying a newer version exists, and how to get it.
 *
 * Deliberately quiet: muted text, no border, below the menu rather than in the
 * header where it would compete with the due count. It is information, not an
 * alarm, and the app is perfectly usable without acting on it.
 *
 * The command is shown because "an update is available" without a next step
 * just makes the reader go and look it up.
 */
export function UpdateBanner({ latestVersion }: UpdateBannerProps) {
  const theme = useTheme();
  const { isNarrow } = useTerminalSize();

  return (
    <Box marginTop={1}>
      <Text color={theme.muted} wrap="truncate">
        <Text color={theme.warning}>[update]</Text> {updateBannerText(latestVersion, isNarrow)}
      </Text>
    </Box>
  );
}
