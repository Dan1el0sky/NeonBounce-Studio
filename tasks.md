# Implementation Tasks Checklist: NeonBounce Studio

This document is a comprehensive step-by-step roadmap for building **NeonBounce Studio**. It separates the implementation tasks for the **Backend** (Python/FastAPI) and the **Frontend** (Vite/Vanilla JS/Canvas), making it ready for an AI agent to execute.

---

## 🛠️ Part 1: Backend Development (Python / FastAPI)

### Task Group B1: Setup & Infrastructure (Multi-OS Optimized)
- [ ] **B1.1 Environment Setup**
  - Initialize a Python 3.10+ virtual environment.
  - Create a `requirements.txt` containing: `fastapi`, `uvicorn`, `ytmusicapi`, `yt-dlp`, `basic-pitch`, `pretty_midi`, `mido`, `pydub`.
- [ ] **B1.2 Multi-OS Pathing & FFmpeg Configuration**
  - Use Python's `pathlib.Path` for all file operations to prevent path separator issues between Windows (`\`) and Linux (`/`).
  - Implement a helper to verify `ffmpeg` is available on the system path, supporting both Linux (installed via `apt`) and Windows (installed via Chocolatey or manual PATH).
- [ ] **B1.3 Dockerization (for Linux/Windows consistency)**
  - Write a `Dockerfile` using a python-slim base, installing `ffmpeg` and `libsndfile1` via `apt-get`. This ensures the AI developing in a Linux environment can run the exact same environment as the user on Windows.
- [ ] **B1.4 FastAPI Boilerplate**
  - Set up `main.py` with CORS middleware configured to allow connections from the frontend (default Vite port `http://localhost:5173`).
  - Create routers structure: `/api/search` and `/api/transcribe`.

### Task Group B2: Core API Endpoints
- [ ] **B2.1 YouTube Music Search Router (`/api/search`)**
  - Initialize the `ytmusicapi.YTMusic` class.
  - Implement a `GET /api/search` endpoint that parses the query string and searches YT Music tracks.
  - Return a sanitized JSON list including: `videoId`, `title`, `artist`, `duration`, and `thumbnail` URL.
- [ ] **B2.2 Audio Downloader (`/api/transcribe`)**
  - Setup a downloader script using `yt-dlp`.
  - Extract the audio stream of a given `videoId` and save it locally using `pathlib`.
  - Invoke `ffmpeg` programmatically to convert the file to a monophonic WAV at `22050Hz`.
- [ ] **B2.3 AI Transcriber**
  - Configure Spotify's `basic-pitch` model.
  - Write an inference helper that takes the 22kHz WAV, processes it through `basic-pitch`, and outputs a `.mid` file in a temporary folder.

### Task Group B3: Melody Processing & Filtering
- [ ] **B3.1 Melody Extraction Algorithm**
  - Load the output `.mid` file using `pretty_midi`.
  - Identify the primary melodic track by analyzing the highest average pitch and active note density.
  - Implement a **Highest-Pitch Monophonic Filter**:
    - Iterate through all notes sorted by onset time.
    - If multiple notes overlap at any timestamp, keep only the one with the highest pitch.
    - Filter out short noise notes (duration < 0.05 seconds).
    - If silent gaps exceed 2 seconds, stretch notes or fill gaps.
- [ ] **B3.2 Sequence Serializer**
  - Format the monophonic melody into a clean JSON note list: `[{"pitch": int, "name": str}, ...]`.
- [ ] **B3.3 Copyright Inspector**
  - Implement a keyword checker comparing the track metadata against a list of restricted record labels (Universal, Sony, Warner, etc.).
  - Set `copyright_restricted: true` if matches occur, appending clear advice to use the "silent video export + in-app audio overlay" workflow.

---

## 🎨 Part 2: Frontend Development (Vite / Vanilla JS / CSS)

### Task Group F1: Setup & CSS Design System (Multi-OS Dev)
- [ ] **F1.1 Project Structure**
  - Initialize a Vite vanilla JS project.
  - Use `cross-env` in `package.json` scripts to ensure environment variables compile cleanly on both Windows PowerShell and Linux bash.
  - Create a folder layout: `js/` (physics, visuals, audio, exporter, search, app), `assets/` (emojis, icons), `index.html`, and `index.css`.
- [ ] **F1.2 CSS Glassmorphic Dark-Mode UI**
  - Implement CSS variables for neon colors (`--neon-cyan: #00f2fe`, `--neon-pink: #ff007f`, `--neon-violet: #7f00ff`).
  - Write the sidebar CSS layout (`.control-sidebar`) with glassmorphism values: `background: rgba(17, 24, 39, 0.65)`, `backdrop-filter: blur(16px)`, and subtle neon border accents.
  - Style collapsible accordion cards for the settings categories (Source, Modes, Physics, Visuals, Export).

### Task Group F2: Custom Deterministic Physics Core
- [ ] **F2.1 Fixed Timestep Update Loop**
  - Implement a `requestAnimationFrame` loop that runs the physics updates in fixed intervals of `dt = 1/120` seconds (2 sub-steps per frame at 60 FPS).
  - Eliminate any dynamic time delta (`lastTime - currentTime`) inside the physics equations to guarantee 100% repeatability.
- [ ] **F2.2 Collisions & Geometries**
  - Write a Circle-to-Circle collision resolver (for balls bouncing inside rotating rings).
  - Write a Circle-to-Line segment collision resolver (for spiral walls and barriers).
  - Write a Circle-to-AABB box collision resolver (for destruction blocks).
  - Implement bounciness (restitution coefficient), gravity vectors, and speed clamps.

### Task Group F3: The 8 Simulation Modes
- [ ] **F3.1 CLASSIC Mode**
  - Draw concentric spinning circles with customizable gaps. Detect when the ball crosses a gap and resolve boundaries.
- [ ] **F3.2 INFINITE LOOP Mode**
  - Add multiplier portal gates. When a ball enters a gate, instantiate a clone. Cap the array at 1,500 active balls.
- [ ] **F3.3 DESTRUCTION Mode**
  - Generate a grid of breakable rectangular blocks. On collision, set the block to inactive and spawn gravity-based falling shard polygons.
- [ ] **F3.4 ACCUMULATION Mode**
  - Implement a pegboard. When balls land on outer boundary pegs, change their physics state to static, turning them into solid geometry.
- [ ] **F3.5 COLLISION Mode**
  - Initialize two balls. Check for ball-to-ball collision. On collision, disable both balls and spawn 200 colorful particle balls with random velocities.
- [ ] **F3.6 WEB EXPANSION Mode**
  - Increase ball size by `+1px` on each impact. Store collision coordinates in an array and draw neon connecting strings from each coordinate back to a center node.
- [ ] **F3.7 TRAIL EXPANSION Mode**
  - Grow the ball on each bounce. Render a wide fading ribbon trail containing a moving HSL color-wheel gradient that remains drawn on the screen.
- [ ] **F3.8 SPIRAL Mode**
  - Mathematically plot spiral corridor boundaries. Allow the ball to roll smoothly through the corridor, hitting obstacles.

### Task Group F4: Visuals & Emojis
- [ ] **F4.1 Neon Bloom (Glow)**
  - Write a multi-pass 2D canvas glowing function (first drawing thick blurred lines, then sharp bright lines).
- [ ] **F4.2 Particle Burst System**
  - Create a particle generator class that spawns colorful gravity-affected sparks on collisions.
- [ ] **F4.3 Animated Emoji Loader**
  - Load 110+ SVG emojis. Draw them onto the Canvas as ball textures.
  - Implement expression shifting (e.g. mouth opening wide on impact) with a 150ms timeout.
  - Code the Canvas Color-Shifting blend method to tint emojis into neon hues.

### Task Group F5: Audio Engine
- [ ] **F5.1 Tone.js Synth Setup**
  - Create a FM Synthesizer for **Piano** (sharp attack, exponential decay).
  - Create an AM Synthesizer for **Xylophone** (metallic sine waves with fast envelope decay).
  - Create a Sine Synthesizer for **Music Box** (pure upper-octave frequencies with long release).
  - Create a Custom Synthesizer for **8-Bit Retro** (square waves with pitch vibrato).
  - Implement a Karplus-Strong string synthesis model for **Acoustic Guitar**.
- [ ] **F5.2 Sequential Note Player**
  - Connect the collision callback from `physics.js` to an audio trigger. Map the next element of the imported note array to play sequentially.

### Task Group F6: Worker-based Search & 60 FPS Exporter
- [ ] **F6.1 Background Duration Search**
  - Move the physics calculation logic into a `search-worker.js` Web Worker.
  - Run the math loop at 10,000 steps/sec.
  - Run Monte Carlo searches (randomizing seed inputs) to find simulations lasting between 60.00 and 90.00 seconds.
- [ ] **F6.2 Safe Zone Overlay & Viewport**
  - Draw semi-transparent bounding guidelines representing TikTok and YouTube Shorts overlay buttons.
  - Implement `getSafeViewport` to scale the canvas contents down and center them during playback and export.
- [ ] **F6.3 Offline Frame-by-Frame Exporter**
  - Setup an offscreen canvas at 1080x1920.
  - Implement frame-by-frame manual updating of the physics steps.
  - Render each frame to the offscreen canvas and feed it to `mp4-muxer.js`.
  - Compile Tone.js audio offline using `OfflineAudioContext` and mux it with the video track to download a locked 60 FPS MP4.

---

## 🔗 Part 3: System Integration

- [ ] **I1.1 API Hookup**
  - Connect the frontend search UI components to the backend FastAPI endpoints.
  - Route the `/api/transcribe` JSON response directly into the Tone.js note sequencer.

---

## 🧪 Part 4: Code Quality, Testing, & Multi-OS Validation

### Task Group T1: Code Quality Linters (Must run before commit)
- [ ] **T1.1 Backend Quality Checks**
  - Run `black . --check` to verify PEP 8 formatting.
  - Run `ruff check .` or `flake8 .` to check for code smells, unused imports, and syntax issues.
  - Run `mypy .` to verify type annotations on critical endpoints and helpers.
- [ ] **T1.2 Frontend Quality Checks**
  - Run `eslint .` to check for JavaScript syntax and performance anti-patterns.
  - Run `prettier --check .` to ensure consistent code styling.

### Task Group T2: Automated Testing
- [ ] **T2.1 Backend Unit Tests (pytest)**
  - Write unit tests in `backend/tests/` using `pytest` and `httpx.AsyncClient`.
  - Mock YouTube Music API and `yt-dlp` calls to test `/api/search` and `/api/transcribe` routers without making external network calls.
  - Assert that the monophonic melody filter correctly parses a polyphonic MIDI mock file into the expected JSON format.
- [ ] **T2.2 Determinism Regression Test**
  - Write a headless script `tests/verify_determinism.js` in Node.
  - Instantiate the custom physics engine, set a fixed seed, and run it for 7,200 steps (60 seconds of simulation time).
  - Record the final `(x, y)` position and velocity of the ball.
  - Re-run the test. Assert that the coordinates and velocities match down to the 14th decimal place.
- [ ] **T2.3 Exporter Muxing Validation**
  - Write a test to run the offline audio-video exporter with dummy data. Assert that the generated file contains valid MP4 headers and that the audio track matches the duration of the video track.

### Task Group T3: Multi-OS Verification (Windows & Linux)
- [ ] **T3.1 Path Resolution Verification**
  - Run the backend test suite on both Windows and Linux (or inside the Docker container). Confirm that temporary directories are created and cleaned up without path-related exceptions.
- [ ] **T3.2 FFmpeg Executable Test**
  - Run a validation script that attempts to execute `ffmpeg -version` on the host OS. Ensure that the Python backend successfully captures the output, confirming that the pathing setup works on both platforms.
