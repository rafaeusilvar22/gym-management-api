import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.integration.spec.ts'],
    // Os testes compartilham o mesmo banco, então rodam um arquivo por vez.
    fileParallelism: false,
  },
});
