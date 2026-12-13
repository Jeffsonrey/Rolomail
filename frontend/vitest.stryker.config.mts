// Used only by Stryker (mutation testing, ROL-95). "npm run test:ci" keeps using Angular's own test builder.
// Stryker's Vitest runner needs a Vitest config file; the Analog plugin compiles the Angular components for it.
import angular from '@analogjs/vite-plugin-angular';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [angular({ tsconfig: 'tsconfig.spec.json' })],
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.spec.ts'],
    setupFiles: ['src/testing/stryker-test-setup.ts'],
  },
});
