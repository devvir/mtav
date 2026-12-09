import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'vendor',
      'node_modules',
      'packages',
      'public',
      'bootstrap/ssr',
      'storage',
      'dev/warden/dist',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // The demo videos' scripts (demos/): run by Node, with functions that run in the recorded page
    files: ['demos/**/*.mjs'],
    languageOptions: {
      globals: Object.fromEntries(
        [
          'process',
          'console',
          'URL',
          'setTimeout',
          'Buffer',
          'window',
          'document',
          'getComputedStyle',
          'addEventListener',
          'fetch',
          'sessionStorage',
          'MutationObserver',
          'requestAnimationFrame',
          'location',
        ].map((name) => [name, 'readonly']),
      ),
    },
  },
  prettier,
);
