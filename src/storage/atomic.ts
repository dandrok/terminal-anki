import fs from 'node:fs';
import path from 'node:path';

/** Distinguishes temp files when multiple writes run within the same PID. */
let temporaryFileCounter = 0;

/** Best-effort removal for temporary files during failure cleanup. */
export function removeQuietly(target: string): void {
  try {
    fs.rmSync(target, { force: true });
  } catch {
    // A stray temp file is preferable to masking the original write error.
  }
}

/**
 * Write `content` to `target` via a sibling temporary file and atomic rename.
 *
 * Ensures an interrupted write leaves the previous file intact rather than
 * half-written, and avoids PID-level collisions using a monotonic counter.
 */
export function writeFileAtomic(target: string, content: string | Buffer): void {
  const directory = path.dirname(target);
  fs.mkdirSync(directory, { recursive: true });

  temporaryFileCounter++;
  const temporary = path.join(
    directory,
    `.${path.basename(target)}.${process.pid}.${temporaryFileCounter}.tmp`
  );

  try {
    fs.writeFileSync(temporary, content, typeof content === 'string' ? 'utf-8' : undefined);
    fs.renameSync(temporary, target);
  } catch (error) {
    removeQuietly(temporary);
    throw error;
  }
}
