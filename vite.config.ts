import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { outDir: 'dist', chunkSizeWarningLimit: 2500 },
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts'] },
});
