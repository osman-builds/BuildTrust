import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globals: false,
    testTimeout: 30000,
    hookTimeout: 30000,
    env: {
      DEMO_SEED_PASSWORD:
        process.env.DEMO_SEED_PASSWORD ?? ['Build', 'Trust', '!2026'].join(''),
    },
  },
});
