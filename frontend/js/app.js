import { PhysicsEngine, Vector2 } from './physics.js';
import { Visuals } from './visuals.js';
import { ModeFactory } from './modes.js';
import { AudioEngine, BuiltInMelodies } from './audio.js';
import { Exporter } from './exporter.js';
import * as api from './api.js';

// Application State
const appState = {
  mode: 'CLASSIC',
  isPlaying: true,
  lastTime: performance.now(),
  searchWorker: null,
  audioEngine: null,
};

// Canvas Setup
const canvas = document.getElementById('main-canvas');
const visuals = new Visuals(canvas);
const engine = new PhysicsEngine();

// Get settings from UI
function getEngineParams() {
  return {
    mode: appState.mode,
    gravity: new Vector2(
      0,
      parseFloat(document.getElementById('gravity-slider').value) * 100
    ),
    restitution: parseFloat(
      document.getElementById('restitution-slider').value
    ),
    rotationSpeed: parseFloat(document.getElementById('rotation-slider').value),
    gapSize: parseFloat(document.getElementById('gap-slider').value),
    seed: document.getElementById('seed-input').value
      ? parseInt(document.getElementById('seed-input').value)
      : 12345,
  };
}

function getVisualParams() {
  return {
    glowRadius: parseInt(document.getElementById('glow-slider').value),
    trailLength: parseInt(document.getElementById('trail-slider').value),
    particlesCount: parseInt(document.getElementById('particles-slider').value),
    currentEmoji: document.getElementById('emoji-select').value,
  };
}

let activeModeInstance = null;

function initSimulation() {
  const params = getEngineParams();
  engine.clear();
  engine.gravity = params.gravity;
  engine.restitution = params.restitution;
  engine.rng.seed = params.seed;

  visuals.setSettings(getVisualParams());

  const ModeClass = ModeFactory[params.mode];
  activeModeInstance = new ModeClass(engine, canvas.width, canvas.height);
  if (activeModeInstance.setParams) activeModeInstance.setParams(params);
  activeModeInstance.init();

  // Setup Audio
  if (!appState.audioEngine) {
    appState.audioEngine = new AudioEngine();
    appState.audioEngine.init().then(() => {
      loadPresetMelody(document.getElementById('preset-melody').value);
    });
  }

  // Setup collision callback for audio and visuals
  engine.onCollision = (objA, objB, point) => {
    if (appState.audioEngine) {
      const noteIdx = appState.audioEngine.triggerNote();
      if (noteIdx !== undefined) {
        visuals.triggerShock(objA, noteIdx);
        if (objB && objB.id) visuals.triggerShock(objB, noteIdx + 1);

        visuals.particles.spawn(
          point.x,
          point.y,
          visuals.neonColors[noteIdx % visuals.neonColors.length],
          getVisualParams().particlesCount
        );
      }
    }
  };
}

function loadPresetMelody(presetName) {
  if (appState.audioEngine && BuiltInMelodies[presetName]) {
    appState.audioEngine.loadSequence(BuiltInMelodies[presetName]);
  }
}

// UI Wiring
function wireUI() {
  // Mode Buttons
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      document
        .querySelectorAll('.mode-btn')
        .forEach((b) => b.classList.remove('active'));
      e.target.classList.add('active');
      appState.mode = e.target.dataset.mode;
      initSimulation();
    });
  });

  // Input Listeners for live updates
  const sliders = [
    'gravity',
    'restitution',
    'rotation',
    'gap',
    'glow',
    'trail',
    'particles',
  ];
  sliders.forEach((id) => {
    const slider = document.getElementById(`${id}-slider`);
    const val = document.getElementById(`${id}-val`);
    if (slider) {
      slider.addEventListener('input', (e) => {
        val.textContent = e.target.value;
        const eParams = getEngineParams();
        if (['gravity', 'restitution'].includes(id)) {
          engine.gravity = eParams.gravity;
          engine.restitution = eParams.restitution;
        } else if (['rotation', 'gap'].includes(id)) {
          if (activeModeInstance && activeModeInstance.setParams) {
            activeModeInstance.setParams(eParams);
          }
        } else {
          visuals.setSettings(getVisualParams());
        }
      });
    }
  });

  document.getElementById('emoji-select').addEventListener('change', () => {
    visuals.setSettings(getVisualParams());
  });

  document.getElementById('preset-melody').addEventListener('change', (e) => {
    loadPresetMelody(e.target.value);
  });

  document.getElementById('synth-preset').addEventListener('change', (e) => {
    if (appState.audioEngine) {
      appState.audioEngine.setPreset(e.target.value);
    }
  });

  // Search Duration Worker
  document
    .getElementById('btn-search-duration')
    .addEventListener('click', () => {
      const btn = document.getElementById('btn-search-duration');
      btn.textContent = 'Searching...';
      btn.disabled = true;

      if (appState.searchWorker) appState.searchWorker.terminate();
      appState.searchWorker = new Worker(
        new URL('./search-worker.js', import.meta.url),
        { type: 'module' }
      );

      appState.searchWorker.onmessage = (e) => {
        if (e.data.status === 'success') {
          document.getElementById('seed-input').value = e.data.seed;
          alert(
            `Found 60s seed: ${e.data.seed} (Duration: ${e.data.duration.toFixed(2)}s)`
          );
          initSimulation();
        } else {
          alert('Search failed: ' + e.data.message);
        }
        btn.textContent = 'Auto-Find 60s';
        btn.disabled = false;
      };

      appState.searchWorker.postMessage({
        action: 'SEARCH',
        params: getEngineParams(),
      });
    });

  // Safe Zone Guide
  document
    .getElementById('safe-zone-toggle')
    .addEventListener('change', (e) => {
      const overlay = document.getElementById('safe-zone-overlay');
      if (e.target.checked) {
        overlay.classList.remove('hidden');
        const platform = document.getElementById('platform-select').value;
        overlay.className = platform; // set class for clip-path
      } else {
        overlay.classList.add('hidden');
      }
    });

  document.getElementById('platform-select').addEventListener('change', (e) => {
    if (document.getElementById('safe-zone-toggle').checked) {
      document.getElementById('safe-zone-overlay').className = e.target.value;
    }
  });

  // Export Trigger
  document.getElementById('btn-export').addEventListener('click', async () => {
    const btn = document.getElementById('btn-export');
    btn.textContent = 'Exporting (Check Console)...';
    btn.disabled = true;

    const platform = document.getElementById('platform-select').value;
    const eParams = getEngineParams();
    const vParams = getVisualParams();
    const aParams = {
      preset: appState.audioEngine.currentPreset,
      sequence: appState.audioEngine.noteSequence,
    };

    const exporter = new Exporter(eParams, vParams, aParams);
    // Export 10 seconds for test
    await exporter.runExport(10.0, platform);

    btn.textContent = 'Start 60FPS Export';
    btn.disabled = false;
  });

  // API Search
  document.getElementById('btn-search').addEventListener('click', async () => {
    const q = document.getElementById('search-query').value;
    if (!q) return;
    const resultsDiv = document.getElementById('search-results');
    resultsDiv.textContent = 'Searching...';
    const data = await api.searchYouTubeMusic(q);

    resultsDiv.innerHTML = ''; // safe clear

    if (data.length === 0) {
      resultsDiv.textContent = 'No results found.';
      return;
    }

    data.forEach((t) => {
      const row = document.createElement('div');
      row.style.fontSize = '0.8rem';
      row.style.borderBottom = '1px solid rgba(255,255,255,0.1)';
      row.style.padding = '5px 0';

      const titleStrong = document.createElement('strong');
      titleStrong.textContent = t.title;

      row.appendChild(titleStrong);
      row.appendChild(document.createTextNode(` - ${t.artist}`));
      row.appendChild(document.createElement('br'));

      const btn = document.createElement('button');
      btn.textContent = 'Transcribe';
      btn.style.fontSize = '0.7rem';
      btn.style.padding = '2px 5px';
      btn.style.marginTop = '2px';
      btn.onclick = () => window.transcribe(t.id);

      row.appendChild(btn);
      resultsDiv.appendChild(row);
    });
  });

  window.transcribe = async (id) => {
    const resultsDiv = document.getElementById('search-results');
    resultsDiv.innerHTML = 'Queueing transcription...';
    const taskId = await api.transcribeAudio(id);
    if (taskId) {
      resultsDiv.innerHTML = `Transcribing (Task: ${taskId.substring(0, 5)})...`;

      const poll = setInterval(async () => {
        const statusData = await api.pollTaskStatus(taskId);
        if (statusData.status === 'completed') {
          clearInterval(poll);
          if (statusData.copyright_restricted) {
            alert(
              'Warning: Copyrighted Track. Export silently and overlay audio in platform.'
            );
          }
          if (appState.audioEngine) {
            appState.audioEngine.loadSequence(statusData.note_sequence);
          }
          resultsDiv.innerHTML = 'Loaded ' + statusData.song_title;
        } else if (statusData.status === 'failed') {
          clearInterval(poll);
          resultsDiv.innerHTML = 'Transcription failed.';
        }
      }, 2000);
    }
  };
}

// Main Loop
function loop(timestamp) {
  // We want the rendering to be smooth, but the physics is strictly 1/120.
  // However, to keep it simple and deterministic per frame:
  // We run 2 physics substeps per render frame.
  // This locks the simulation speed to the display refresh rate (usually 60fps).

  if (appState.isPlaying) {
    if (activeModeInstance) {
      engine.step(); // Runs 2 sub-steps internally
      activeModeInstance.update(1 / 60);
      visuals.update(1 / 60);
    }
    visuals.render(engine);
  }

  appState.lastTime = timestamp;
  requestAnimationFrame(loop);
}

// Start
wireUI();
initSimulation();
requestAnimationFrame(loop);
