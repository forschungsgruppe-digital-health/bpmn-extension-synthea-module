// xmllint is no npm package. Without it the tests that need it are skipped, as in
// extension/test/xsd-values.test.mjs; `npm run validate` still fails, at `npm run xsd`.
import { spawnSync } from 'node:child_process';

/** The reason to skip a test that runs xmllint, or false when it is installed. */
export const noXmllint = spawnSync('xmllint', ['--version']).error !== undefined && 'xmllint is not installed';
