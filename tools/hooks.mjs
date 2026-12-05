// Points git at .githooks/ (the pre-push gate), once, when `npm run verify` runs in a clone. Not a `prepare` script, so
// an install outside a clone is untouched. Adapted from yggi/webmidi's practice (AGENTS.md @ 7acb327).
import { execFileSync } from 'node:child_process';

try {
  const current = execFileSync('git', ['config', '--get', 'core.hooksPath'], { encoding: 'utf8' }).trim();
  if (current === '.githooks') process.exit(0);
} catch {
  // not set yet, or not a clone
}
try {
  execFileSync('git', ['rev-parse', '--git-dir'], { stdio: 'ignore' });
  execFileSync('git', ['config', 'core.hooksPath', '.githooks']);
  console.log('git now runs .githooks/pre-push (npm run verify) before a push');
} catch {
  // not a clone: nothing to point
}
