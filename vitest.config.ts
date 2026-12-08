import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@org/constants': resolve(__dirname, 'libs/constants/src/index.ts'),
      '@org/types': resolve(__dirname, 'libs/types/src/index.ts'),
      '@org/env': resolve(__dirname, 'libs/env/src/index.ts'),
      '@org/utils': resolve(__dirname, 'libs/utils/src/index.ts'),
      '@org/validation': resolve(__dirname, 'libs/validation/src/index.ts'),
      '@org/permissions': resolve(__dirname, 'libs/permissions/src/index.ts'),
      '@org/location': resolve(__dirname, 'libs/location/src/index.ts'),
      '@org/payments': resolve(__dirname, 'libs/payments/src/index.ts'),
      '@org/domain': resolve(__dirname, 'libs/domain/src/index.ts'),
      '@org/app-core': resolve(__dirname, 'libs/app-core/src/index.ts'),
      '@org/database': resolve(__dirname, 'libs/database/src/index.ts'),
    },
  },
  test: {
    include: ['tests/**/*.spec.ts'],
  },
});
