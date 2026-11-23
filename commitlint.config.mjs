// Commit message rules for Flowshopper. See CONTRIBUTING.md § Commit messages.
const scopes = [
  // Web
  'site', 'backoffice', 'auth', 'cart', 'search', 'payment', 'realtime',
  'instrumentation', 'privacy', 'a11y', 'simulator', 'mock-reco',
  // AI
  'reco', 'trending', 'buy-again', 'similar', 'for-you', 'cold-start', 'eval',
  'api', 'mock-site',
  // Shared
  'contract', 'decisions', 'data', 'ci', 'deps', 'docs', 'repo', 'release',
];

export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'perf', 'refactor', 'test', 'docs', 'style', 'build', 'ci', 'chore', 'revert'],
    ],
    // The scope is optional, but when present it must be in the list.
    'scope-enum': [2, 'always', scopes],
    'scope-case': [2, 'always', 'kebab-case'],
    'subject-case': [2, 'always', 'lower-case'],
    'subject-full-stop': [2, 'never', '.'],
    'header-max-length': [2, 'always', 72],
    'body-max-line-length': [2, 'always', 100],
  },
};
