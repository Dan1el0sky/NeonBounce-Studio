// Standalone Web Worker
// Since it's a standard web worker without a bundler mapping everything easily,
// we will import the physics file and modes via importScripts in standard setups,
// but since we are using Vite, we can use `type: "module"` workers.

import { PhysicsEngine } from './physics.js';
import { ModeFactory } from './modes.js';

self.onmessage = function (e) {
  const { action, params } = e.data;
  if (action === 'SEARCH') {
    runSearch(params);
  }
};

function runSearch(params) {
  const targetMin = 60.0;
  const targetMax = 90.0;

  const width = 1080;
  const height = 1920;
  const maxSimTime = targetMax + 5; // give up if it takes too long

  // We want to run Monte Carlo iterations looking for a seed
  const iterations = 500;
  const engine = new PhysicsEngine();

  const modeClass = ModeFactory[params.mode];
  if (!modeClass) {
    self.postMessage({ status: 'error', message: 'Invalid mode' });
    return;
  }

  let foundSeed = null;
  let finalDuration = 0;

  for (let i = 0; i < iterations; i++) {
    // Generate a random seed
    const testSeed = Math.floor(Math.random() * 1000000);
    engine.rng.seed = testSeed;

    // Set parameters (could randomize them here, but for now just use provided with random seed)
    engine.gravity = params.gravity;
    engine.restitution = params.restitution;

    const mode = new modeClass(engine, width, height);
    if (mode.setParams) mode.setParams(params);
    mode.init();

    // Run headless simulation loop
    let simTime = 0;
    const dt = engine.dt; // 1/120
    let finished = false;

    // Optimization: run math loop
    while (simTime < maxSimTime) {
      engine.update(dt);
      mode.update(dt);
      simTime += dt;

      // Checking for finish condition:
      // For Classic Mode: ball escapes bounds
      // For Destruction: all blocks broken
      // For Accumulation: time limit reached (no explicit win state usually, so it goes full time)

      let ballOut = false;
      for (const ball of engine.balls) {
        if (!ball.active) continue;
        // Check if ball left arena entirely (e.g. escaped classic rings)
        const dx = ball.pos.x - width / 2;
        const dy = ball.pos.y - height / 2;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist > width) {
          // escaped far away
          ballOut = true;
          break;
        }
      }

      if (ballOut) {
        finished = true;
        break;
      }

      // If we are in destruction, check if aabbs are all inactive
      if (params.mode === 'DESTRUCTION') {
        let allBroken = true;
        for (const aabb of engine.aabbs) {
          if (aabb.active) {
            allBroken = false;
            break;
          }
        }
        if (allBroken) {
          finished = true;
          break;
        }
      }
    }

    if (finished && simTime >= targetMin && simTime <= targetMax) {
      foundSeed = testSeed;
      finalDuration = simTime;
      break;
    }
  }

  if (foundSeed !== null) {
    self.postMessage({
      status: 'success',
      seed: foundSeed,
      duration: finalDuration,
    });
  } else {
    self.postMessage({
      status: 'failed',
      message: `No seed found after ${iterations} iterations.`,
    });
  }
}
