import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const rendering = ['react', 'react-dom', 'three', 'three/*', '@react-three/*', 'zustand']

export default tseslint.config(
  { ignores: ['dist', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  reactHooks.configs.flat['recommended-latest'],
  { languageOptions: { globals: globals.browser } },
  {
    // Plan tables are records keyed by id. Commands remove entries from their own private copy.
    files: ['src/plan/**'],
    rules: { '@typescript-eslint/no-dynamic-delete': 'off' },
  },
  {
    // The document model must stay usable without any renderer.
    files: ['src/plan/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: rendering }] },
  },
  {
    // The geometry core is the bottom layer: no renderer and no knowledge of the document.
    files: ['src/geometry/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [...rendering, '../*', 'zod'] }] },
  },
)
