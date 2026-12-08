// ESLint configuration of the site server. Run with `npm run lint` (also run by the CI).
// The rules are explained in CODING.md.
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', 'coverage/', 'src/generated/'] },
  js.configs.recommended,
  // Type-aware rules: they catch, for example, promises that are not awaited.
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        projectService: {
          // Config files and scripts are outside tsconfig.json's `include`.
          allowDefaultProject: [
            '*.config.ts',
            '*.config.js',
            'prisma/seed.ts',
            'scripts/*.ts',
            'scripts/simulator/*.ts',
          ],
          // The default is 8 files; the simulator's own files go past it.
          maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 30,
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // `_name` marks a value that is unused on purpose (e.g. Express error handlers).
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' },
      ],
      // Short, simple functions (CODING.md § Readability).
      'max-lines-per-function': ['error', { max: 40, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 10],
      'max-depth': ['error', 3],
      'max-params': ['error', 3],
      // One way to write things (CODING.md § Naming and § TypeScript).
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      'no-restricted-exports': ['error', { restrictDefaultExports: { direct: true } }],
      // async/await only (CODING.md § Async code).
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.property.name='then']",
          message: 'Use async/await instead of .then().',
        },
      ],
      // Logs go through lib/logger.ts (CODING.md § Logs).
      'no-console': 'error',
      // SQL built from strings can be injected (CODING.md § Database).
      'no-restricted-properties': [
        'error',
        { property: '$queryRawUnsafe', message: 'Use the $queryRaw`...` template.' },
        { property: '$executeRawUnsafe', message: 'Use the $executeRaw`...` template.' },
      ],
    },
  },
  {
    // Tests: a `describe` block is one long function.
    files: ['**/*.test.ts'],
    rules: { 'max-lines-per-function': 'off' },
  },
  {
    // Command-line scripts: they print their result.
    files: ['prisma/seed.ts', 'scripts/*.ts', 'scripts/simulator/*.ts'],
    rules: { 'no-console': 'off' },
  },
  {
    // Tools that require a default export.
    files: ['*.config.ts', '*.config.js', 'src/test/global-setup.ts'],
    rules: { 'no-restricted-exports': 'off' },
  },
  {
    // This file is plain JavaScript: no type information.
    files: ['eslint.config.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
