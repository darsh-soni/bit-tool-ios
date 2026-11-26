import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'dev-dist', 'node_modules', 'playwright-report', 'test-results', '.claude'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: 'Use lib/storage.ts (keys must start with bitpocket:).' },
      ],
    },
  },
  {
    files: ['src/lib/storage.ts', 'e2e/**', '**/*.test.ts'],
    rules: { 'no-restricted-globals': 'off' },
  },
  prettier,
);
