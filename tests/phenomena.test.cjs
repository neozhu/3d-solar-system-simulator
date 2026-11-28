const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  module._compile(outputText, filename);
};

const { useSimulationStore: store } = require('../src/store/useSimulationStore.ts');

test('solar disturbance waits while paused and returns to the original observation', () => {
  store.setState({ globalTimeElapsedDays: -134, timeMultiplier: 30, selectedPlanetId: 'sun', isPaused: true });
  const actions = store.getState();
  actions.startDemo('aurora');
  actions.incrementTime(6);
  actions.togglePause();
  actions.incrementTime(5);
  assert.equal(store.getState().selectedPlanetId, 'sun');
  assert.equal(store.getState().demo.seconds, 6);
  actions.togglePause();
  actions.incrementTime(1);
  assert.equal(store.getState().selectedPlanetId, 'earth');
  actions.exitDemo();
  const state = store.getState();
  assert.equal(state.demo, null);
  assert.equal(state.selectedPlanetId, 'sun');
  assert.equal(state.globalTimeElapsedDays, -134);
  assert.equal(state.timeMultiplier, 30);
  assert.equal(state.isPaused, true);
});

test('selecting a different body leaves the transit preset and resumes the original clock', () => {
  store.setState({ globalTimeElapsedDays: 500, selectedPlanetId: 'jupiter', isPaused: false, timeMultiplier: 3 });
  const actions = store.getState();
  actions.startDemo('transit');
  actions.setSelectedPlanetId('jupiter');
  assert.equal(store.getState().demo.kind, 'transit');
  actions.incrementTime(8);
  assert.ok(store.getState().globalTimeElapsedDays < 1);
  actions.setSelectedPlanetId('mars');
  actions.incrementTime(2);
  assert.equal(store.getState().demo, null);
  assert.equal(store.getState().globalTimeElapsedDays, 506);
  assert.equal(store.getState().selectedPlanetId, 'mars');
});
