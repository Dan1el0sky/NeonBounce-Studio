import assert from 'node:assert';
import { PhysicsEngine, Vector2 } from '../js/physics.js';
import { ModeFactory } from '../js/modes.js';

console.log('Running Determinism Regression Test...');

function runSimulation(seed, steps) {
  const engine = new PhysicsEngine();
  engine.gravity = new Vector2(0, 980);
  engine.restitution = 0.95;
  engine.rng.seed = seed;

  // We use Classic Mode for the determinism test
  const ClassicMode = ModeFactory['CLASSIC'];
  const mode = new ClassicMode(engine, 1080, 1920);
  mode.init();

  // Run loop
  for (let i = 0; i < steps; i++) {
    // Engine step runs 2 sub-steps internally
    engine.step();
    mode.update(1 / 60);
  }

  // We expect exactly 1 ball in classic mode
  assert.strictEqual(engine.balls.length, 1, 'Expected exactly 1 ball');

  const ball = engine.balls[0];
  return {
    x: ball.pos.x,
    y: ball.pos.y,
    vx: ball.vel.x,
    vy: ball.vel.y,
  };
}

// 60 frames/sec * 60 seconds = 3600 frames (7200 substeps)
const frames = 3600;
const seed = 42;

console.log(`Running simulation 1 for ${frames} frames...`);
const result1 = runSimulation(seed, frames);

console.log(`Running simulation 2 for ${frames} frames...`);
const result2 = runSimulation(seed, frames);

try {
  // Assert coordinates to the 14th decimal place.
  // In JavaScript, standard math uses double precision floats,
  // we use a small epsilon for assertion, though a truly deterministic
  // engine will yield exactly the same bits.
  assert.strictEqual(
    result1.x,
    result2.x,
    'X coordinates do not match perfectly'
  );
  assert.strictEqual(
    result1.y,
    result2.y,
    'Y coordinates do not match perfectly'
  );
  assert.strictEqual(
    result1.vx,
    result2.vx,
    'X velocities do not match perfectly'
  );
  assert.strictEqual(
    result1.vy,
    result2.vy,
    'Y velocities do not match perfectly'
  );

  console.log('\n✅ Determinism Regression Test Passed!');
  console.log('Final State:', result1);
} catch (e) {
  console.error('\n❌ Determinism Test Failed:');
  console.error('Result 1:', result1);
  console.error('Result 2:', result2);
  console.error(e.message);
  process.exit(1);
}
