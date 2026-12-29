import { Box, Text } from 'ink';
import { useTheme } from '../hooks/useTheme.js';
import { padEndWidth } from '../format.js';

export interface StatRowProps {
  label: string;
  value: string;
  color?: string;
  labelWidth?: number;
}

/** Two-column label/value row shared across summary and stats screens. */
export function StatRow({ label, value, color, labelWidth = 20 }: StatRowProps) {
  const theme = useTheme();
  return (
    <Box>
      <Text color={theme.muted}>{padEndWidth(label, labelWidth)}</Text>
      <Text color={color ?? theme.text}>{value}</Text>
    </Box>
  );
}

export interface StepperRowProps {
  label: string;
  value: string;
  isActive: boolean;
  labelWidth: number;
  valueWidth?: number;
}

/** Interactive `◀ value ▶` field row shared by Settings and CustomStudySetup. */
export function StepperRow({
  label,
  value,
  isActive,
  labelWidth,
  valueWidth = 0
}: StepperRowProps) {
  const theme = useTheme();
  const displayValue = valueWidth > 0 ? padEndWidth(value, valueWidth) : value;

  return (
    <Box>
      <Text color={isActive ? theme.primary : theme.muted}>{isActive ? '❯ ' : '  '}</Text>
      <Text color={isActive ? theme.primary : theme.muted}>
        {padEndWidth(`${label}:`, labelWidth)}
      </Text>
      {/* Reserve affordance space on inactive rows so moving the cursor never shifts text. */}
      <Text color={isActive ? theme.text : theme.muted} bold={isActive}>
        {isActive ? '◀ ' : '  '}
        {displayValue}
        {isActive ? ' ▶' : '  '}
      </Text>
    </Box>
  );
}
