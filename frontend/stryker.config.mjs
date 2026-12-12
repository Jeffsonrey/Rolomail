// Mutation testing (ROL-95): "npm run test:mutation". Report in reports/mutation/mutation.html.
// Report only for now: no "break" threshold, so a low score never fails the build.
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  vitest: { configFile: 'vitest.stryker.config.mts' },
  mutate: ['src/app/**/*.ts', '!src/app/**/*.spec.ts'],
  reporters: ['html', 'json', 'clear-text', 'progress'],
  coverageAnalysis: 'perTest',
  // Mutants in field initialisers rerun every test; skipping them halves the run time.
  ignoreStatic: true,
  incremental: true,
  incrementalFile: 'reports/stryker-incremental.json',
  thresholds: { high: 80, low: 60, break: null },
  tempDirName: '.stryker-tmp',
};
