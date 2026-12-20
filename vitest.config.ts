import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          globals: true,
          include: ['src/**/*.spec.ts', 'test/*.spec.mjs'],
        },
      },
      {
        test: {
          name: 'e2e',
          include: ['test/*.e2e-spec.mjs'],
        },
      },
    ],
  },
});
