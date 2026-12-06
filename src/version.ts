import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/**
 * The version of this build.
 *
 * Read from the shipped `package.json` rather than baked in at build time, so
 * the two can never disagree. The relative path resolves the same way from
 * `src/version.ts` under tsx and from `dist/version.js` once installed: both
 * sit exactly one level below the package root.
 *
 * `require` rather than a JSON import because `resolveJsonModule` is off, and
 * the startup-budget test only recognises this form as cheap.
 */
export const APP_VERSION = (require('../package.json') as { version: string }).version;
