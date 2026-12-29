import { Box, Text } from 'ink';
import stringWidth from 'string-width';
import type { Control } from '../controls.js';
import type { ThemePalette } from '../theme/palette.js';
import { padEndWidth } from '../format.js';

export interface HelpOverlayProps {
  controls: readonly Control[];
  theme: ThemePalette;
  isNarrow: boolean;
}

export function HelpOverlay({ controls, theme, isNarrow }: HelpOverlayProps) {
  // Manual width padding rather than a Box width: these are sibling <Text>
  // nodes in one row, so flex widths would not align them.
  const keyWidth = Math.max(
    0,
    ...controls.map(control => stringWidth(`[${control.key}] ${control.label}`))
  );

  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={theme.primary}
      paddingX={2}
      paddingY={1}
      gap={isNarrow ? 1 : 0}
    >
      <Box marginBottom={1}>
        <Text bold color={theme.primary}>
          Keys on this screen
        </Text>
      </Box>

      {controls.map(control => {
        const shortcut = `[${control.key}] ${control.label}`;
        return (
          <Box key={control.key} flexDirection={isNarrow ? 'column' : 'row'}>
            <Text color={theme.secondary}>
              {isNarrow ? shortcut : padEndWidth(shortcut, keyWidth)}
            </Text>
            <Text color={theme.muted}>
              <Text color={theme.primary}>{isNarrow ? '  └─▶ ' : '  ──▶ '}</Text>
              {control.description}
            </Text>
          </Box>
        );
      })}

      <Box marginTop={1}>
        <Text italic color={theme.muted}>
          press [?], [q] or [esc] to close
        </Text>
      </Box>
    </Box>
  );
}
