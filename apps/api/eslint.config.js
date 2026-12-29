import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

// The architecture rule, enforced by the linter: the inner layers do not know
// about frameworks, drivers or the layers around them.
const frameworkImports = {
  group: [
    '@nestjs/*',
    'kysely',
    'kysely/*',
    'pg',
    'amqplib',
    'argon2',
    'class-validator',
    'class-transformer',
    'express',
  ],
  message: 'domain/ and application/ must not depend on frameworks or drivers.',
};
const outerLayers = {
  group: ['**/infrastructure/**', '**/http/**'],
  message: 'Dependencies point inwards: declare a port in application/.',
};

export default defineConfig(
  { ignores: ['dist', 'coverage', 'eslint.config.js'] },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    files: ['src/**/application/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [frameworkImports, outerLayers] }],
    },
  },
  {
    files: ['src/**/domain/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            frameworkImports,
            outerLayers,
            { group: ['**/application/**'], message: 'domain/ is the innermost layer.' },
          ],
        },
      ],
    },
  },
  {
    files: ['test/**/*.ts', '**/*.spec.ts'],
    rules: {
      // In-memory doubles implement async ports without awaiting anything.
      '@typescript-eslint/require-await': 'off',
      // supertest bodies are untyped.
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
    },
  },
);
