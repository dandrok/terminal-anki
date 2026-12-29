/** Narrow an unknown value to a plain key-value object (excluding null and arrays). */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Explicit no-op callback for optional handlers/persistence hooks. */
export function noop(): void {
  // Intentionally empty.
}
