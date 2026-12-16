import { defineConfig } from 'vitest/config';
// Files share one emulator and clear it between tests, so run them one at a time.
export default defineConfig({ test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 20000, fileParallelism: false } });
