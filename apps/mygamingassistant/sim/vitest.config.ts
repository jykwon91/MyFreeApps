import "../../../packages/shared-core/test-support/pinTestEnvironment.cjs";
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
