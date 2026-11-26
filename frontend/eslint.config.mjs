// ESLint configuration of the store. Run with `npm run lint` (also run by the CI).
// The rules are explained in CODING.md.
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier/flat';
import jsxA11y from 'eslint-plugin-jsx-a11y';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Accessibility (CODING.md § Accessibility): the strict set, not only the recommended one.
      // The plugin itself is already registered by eslint-config-next.
      ...jsxA11y.flatConfigs.strict.rules,
      // async/await only (CODING.md § Async code).
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.property.name='then']",
          message: 'Use async/await instead of .then().',
        },
      ],
      // Named exports only (CODING.md § Naming).
      'no-restricted-exports': ['error', { restrictDefaultExports: { direct: true } }],
    },
  },
  {
    // Next.js special files and tool configs require a default export.
    files: [
      'src/app/**/{page,layout,loading,error,global-error,not-found,template,default}.tsx',
      '*.config.{ts,mts,mjs}',
    ],
    rules: { 'no-restricted-exports': 'off' },
  },
  // Formatting belongs to Prettier: turns off the ESLint rules that conflict with it.
  prettier,
  globalIgnores([
    '**/.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'test-results/**',
    'playwright-report/**',
  ]),
]);

export default eslintConfig;
