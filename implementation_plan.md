# Technical Blueprint: NeonBounce Studio

**NeonBounce Studio** is an automated, client-server web application designed to generate viral, rhythm-synced bouncing ball short-form videos. This document serves as a detailed implementation plan for both frontend and backend teams (or for a senior AI agent) to execute.

---

## System Architecture Overview

To support a seamless "YouTube Music Search to Bouncing Ball" workflow, the application is divided into a lightweight, high-performance web frontend and a Python-based audio-processing backend:

```mermaid
sequenceDiagram
    participant User as Creator (Frontend)
    participant UI as Glassmorphic Sidebar
    participant BE as FastAPI Backend
    participant YT as YouTube Music API
    participant BP as Spotify Basic Pitch (AI)
    
    User->>UI: Type song query (e.g. "Levitating")
    UI->>BE: GET /api/search?q=Levitating
    BE->>YT: Search tracks & scrape metadata
    YT-->>BE: Results list (Title, Thumbnail, VideoID)
    BE-->>UI: Return formatted search results
    User->>UI: Select track and click "Transcribe"
    UI->>BE: POST /api/transcribe {videoId}
    Note over BE: 1. Download audio via yt-dlp<br/>2. Convert to 22kHz mono WAV
    BE->>BP: Run inference (Audio-to-MIDI)
    BP-->>BE: Raw MIDI pitch & timing data
    Note over BE: 3. Run Melody Extraction Algorithm<br/>(Monophonic filter)
    Note over BE: 4. Perform Copyright Check
    BE-->>UI: Return Melody JSON + Copyright report
    UI->>User: Display preview & load notes into physics engine
```

---

## System Launch & Setup (Multi-OS)

To provide an easy setup experience across Windows and Linux, the repository includes:
- **`run.bat` (Launch Script):** Automates launching the application on Windows. Checks for Python, Node.js, and Docker. Offers two options:
  1. Launch the local FastAPI backend (creating `.venv` and installing `requirements.txt`) and Vite frontend concurrently.
  2. Launch the stack using `docker-compose up`.

---

## Part 1: Backend Architecture & Implementation Steps

The backend handles heavy media downloads, audio-to-MIDI neural network transcribing, and symbolic melody processing.

### Technology Stack
- **Framework:** FastAPI (Python 3.10+) for high-speed async endpoints.
- **Task Runner:** BackgroundTasks (built-in FastAPI) or Celery + Redis (for production scaling).
- **Core Libraries:**
  - `ytmusicapi` to query YouTube Music search index.
  - `yt-dlp` to download high-quality audio streams.
  - `basic-pitch` (Spotify's transcription model) for polyphonic music transcribing.
  - `pretty_midi` / `mido` for MIDI structure parsing and filtering.
  - `ffmpeg` (system dependency) for audio resampling/transmuxing.

### Step 1: YouTube Music Search Engine
**File:** `backend/api/search.py`
- Expose `GET /api/search?query=<string>`.
- Use the `ytmusicapi` package to fetch song listings.
- **Output JSON Format:**
  ```json
  [
    {
      "id": "videoIdString",
      "title": "Song Title",
      "artist": "Artist Name",
      "duration": 184,
      "thumbnail": "https://img.youtube.com/...jpg"
    }
  ]
  ```

### Step 2: Audio Downloader & Resampler
**File:** `backend/utils/downloader.py`
- Expose `POST /api/transcribe { "videoId": "string" }`.
- This endpoint is **asynchronous**: it immediately queues a background task using FastAPI's `BackgroundTasks` and returns `{ "task_id": "uuid", "status": "processing" }`.
- Expose a polling endpoint `GET /api/tasks/{task_id}` that returns status `"processing"`, `"completed"`, or `"failed"`.
- When completed, it returns the compiled JSON note sequence.
- Invoke `yt-dlp` in the background task with options to download *only audio* in the best format.
- Use `ffmpeg` to resample the audio to **22050Hz, monophonic, WAV format** (optimized for Spotify's Basic Pitch input shape to speed up inference).
- Clean up intermediate raw files after processing.

### Step 3: Audio-to-MIDI AI Transcriber
**File:** `backend/utils/transcribe.py`
- Load Spotify's `basic_pitch` PyTorch/TensorFlow model into memory on startup.
- Run `predict_and_save` on the resampled WAV.
- Output raw MIDI file.

### Step 4: Melody Extraction Algorithm (Monophonic Filtering)
**File:** `backend/utils/melody_filter.py`
Since raw transcription yields overlapping chords and background noise, the ball needs a clean, single-note line to follow.
1. Load the transcribed MIDI file using `pretty_midi`.
2. Find the primary melodic track by analyzing the highest average pitch and note density.
3. Apply a **Highest-Pitch Monophonic Filter**:
   - Loop through all notes sorted by onset time.
   - If two or more notes overlap in time, discard the lower-pitched notes (keeping the melody line).
   - If there are silent gaps larger than 2 seconds, **shift all subsequent notes earlier in time** to eliminate the gap. This keeps the visual ball moving and maintains a steady rhythmic flow without introducing placeholder notes.
4. Export the notes into a simple JSON array:
   ```json
   {
     "song_title": "Example Song",
     "note_sequence": [
       { "pitch": 60, "name": "C4" },
       { "pitch": 64, "name": "E4" },
       { "pitch": 67, "name": "G4" }
     ]
   }
   ```

### Step 5: Copyright Checker & Metadata Lookup
**File:** `backend/utils/copyright.py`
- Search the track metadata against a local database of known licensed labels (Sony, Universal, Warner, etc.) and check duration thresholds.
- If a match is found, return `copyright_restricted: true` with instructions:
  - *"Warning: This audio is copyrighted. Social platforms will claim or mute this audio. We recommend exporting the video as SILENT, and overlaying the official audio directly inside TikTok or YouTube Shorts during upload to bypass mute filters and boost algorithm distribution."*

---

## Part 2: Frontend Architecture & Implementation Steps

The frontend runs the Canvas renderer, the custom deterministic physics engine, and the 60 FPS frame-by-frame recorder.

### Technology Stack
- **Build Tool:** Vite + Vanilla JS (fast, lightweight, standard CSS).
- **Audio Synthesis:** Tone.js (via CDN or npm).
- **Video Assembly:** `mp4-muxer.js` (muxes WebM-formatted Canvas streams or raw H.264 frames with AAC audio).
- **Core Components:**
  - `physics.js`: 100% deterministic custom 2D canvas collisions.
  - `visuals.js`: Canvas drawing, bloom/glow shaders, particles, and emoji renderers.
  - `search.js`: Worker-based simulation runner.
  - `exporter.js`: Frame-by-frame offscreen renderer and file compiler.

### Step 1: Sleek, Dark-Mode Glassmorphic UI (Sidebar)
**File:** `frontend/index.html` & `frontend/index.css`
- **Layout:** CSS Grid with 2 columns:
  - **Left column:** HTML5 Canvas (set to vertical 9:16 aspect ratio, centered in its container).
  - **Right column (Sidebar):** The Control Panel (width: 400px).
- **Glassmorphism Spec:**
  ```css
  .control-sidebar {
    background: rgba(17, 24, 39, 0.65); /* Slate gray with alpha */
    backdrop-filter: blur(16px) saturate(180%);
    border-left: 1px solid rgba(255, 255, 255, 0.08);
    box-shadow: -10px 0 30px rgba(0, 0, 0, 0.5);
    color: #e5e7eb;
    font-family: 'Inter', sans-serif;
  }
  ```
- **Neon Accents:** Primary colors are bright cyan (`#00f2fe`), hot pink (`#ff007f`), and electric violet (`#7f00ff`).
- **Interactive Collapsible Sections:**
  1. **Source Select:** Toggle between "YouTube Music Search", "Upload Midi", or "Copyright-Free Presets".
  2. **Simulation Modes:** Clean card grid matching the 8 official modes.
  3. **Visual Customization:** Glow size, trail lengths, particle burst slider, emoji toggles.
  4. **Physics Engine:** Gravity, rotation, restitution (bounciness).
  5. **Export Manager:** Lock duration, safe zones, export buttons.

### Step 2: 100% Deterministic Physics Core
**File:** `frontend/js/physics.js`
- **Why Custom?** Browsers process frames at variable rates (60Hz, 120Hz, etc.). Standard delta time calculations (`dt = time - lastTime`) create floating-point differences, breaking repeatability.
- **Fixed Sub-Step Implementation:**
  - Always run the engine at a fixed time-step `dt = 1 / 120` seconds.
  - In each render frame, run exactly 2 physics updates.
  - Math is fully algebraic (no `Math.random()` allowed unless seeded via a deterministic LCG/Xorshift algorithm).
- **Circle-Boundary Collision Logic:**
  ```javascript
  // For a circle boundary of radius R and center (cx, cy)
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  const distance = Math.sqrt(dx * dx + dy * dy);
  if (distance + ball.radius >= R) {
      // Resolve overlap
      const nx = dx / distance;
      const ny = dy / distance;
      ball.x = cx + nx * (R - ball.radius);
      ball.y = cy + ny * (R - ball.radius);
      // Rebound with restitution
      const dot = ball.vx * nx + ball.vy * ny;
      ball.vx = (ball.vx - 2 * dot * nx) * ball.elasticity;
      ball.vy = (ball.vy - 2 * dot * ny) * ball.elasticity;
      triggerCollisionEvent();
  }
  ```

### Step 3: Detailed Specifications for the 8 Core Simulation Modes
These match the official configurations of the target product:

1. **CLASSIC:** Concentric spinning rings with gaps. The ball bounces inside and tries to escape through gaps to the outer rings. Each gap boundary collision plays the next MIDI note.
2. **INFINITE LOOP:** A circular arena containing multiplier gates. A single ball bounces, and each time it passes through a multiplier gate, it duplicates. The system must render up to 1,500 independent, sound-triggering glowing balls simultaneously without dropping frames.
3. **DESTRUCTION:** The arena walls are made of concentric layers of destructible neon blocks. Bounces break individual blocks. The blocks fall outward with gravity and ragdoll physics, and the ball escapes when a clean path to the outside is cleared.
4. **ACCUMULATION:** Spikes line the inner boundaries. Balls spawn on the musical rhythm, bounce, and freeze/lock into place upon hitting a boundary peg, slowly building up a dense cluster of obstacle pegs until a release trigger clears them.
5. **COLLISION:** Two balls bounce independently inside a circular arena. They trace separate paths, playing alternating parts of the melody. When their physics bounds intersect, they trigger a spectacular color explosion of hundreds of mini rainbow-colored balls.
6. **WEB EXPANSION:** The ball bounces inside a circular area, growing larger with each impact. At each collision point, the engine draws a persistent line (web string) connecting the collision coordinates back to a central node (or to previous bounce coordinates), weaving a dense, hypnotic geometric web.
7. **TRAIL EXPANSION:** The ball grows slightly larger on every collision. It leaves a wide, permanent, highly saturated neon rainbow trail that "paints the void." The trail behaves like an additive color mask, creating a beautiful solid colorful canvas as the ball expands.
8. **SPIRAL:** A rotating spiral corridor with multipliers and destructible glass diamonds. The ball rolls and bounces down the narrow channels, triggering notes on obstacles and shattering diamonds along the path.

### Step 4: Music Player & Tone.js Synths
**File:** `frontend/js/audio.js`
- Parse the note array returned from the backend.
- Maintain an index pointer `currentIndex = 0`.
- On physics collision event:
  - Retrieve note `noteSequence[currentIndex]`.
  - Trigger Synth: `synth.triggerAttackRelease(note.name, "8n")`.
  - Increment `currentIndex` (looping at end).
- **Synthesizer Presets:**
  - **Grand Piano:** Multi-oscillator FM synth with sharp attack and soft decay.
  - **Xylophone:** High-frequency, metallic bell-like sound.
  - **Music Box:** Pure sine waves playing in upper octaves (C6-C8) with long release.
  - **8-Bit Retro:** Square wave oscillator with slight pitch vibrato.
  - **Acoustic Guitar:** Plucked string model utilizing physical Karplus-Strong string synthesis.

### Step 5: Background Duration Search (Web Worker)
**File:** `frontend/js/search.js`
- Spawns a dedicated Web Worker.
- Worker runs the `physics.js` loop without rendering to a canvas, simulating at **10,000 steps per second**.
- Randomizes parameters (initial launch angles, ring speeds, gravity settings) based on a seeded RNG.
- If a parameter set causes the ball to exit the simulation (or finish the song) between **60 and 90 seconds**, the worker pauses and returns the configuration seed to the main UI.

### Step 6: Animated Emoji Balls
**File:** `frontend/js/visuals.js`
- Over 110+ animated emojis available across categories (Happy, Love, Sad, Angry, Shocked, Tired).
- **Emoji Rendering:** Emojis are drawn onto the Canvas from SVG assets.
- **Dynamic Face Animations:**
  - *Idle State:* Eyes blink, mouth moves slightly as if humming.
  - *Impact State:* On collision, the face instantly changes to a "shocked" expression (mouth open wide, eyes squeezed shut) for 150ms before returning to normal.
  - *Color Shift Algorithm:* To change the emoji's color (e.g., making a yellow face red or blue), we draw the emoji to a temporary canvas, apply a hue-rotate filter using `ctx.globalCompositeOperation = "source-in"` with the target neon color, and draw the recolored image back onto the main canvas.
  - *Random Mode:* If enabled, the emoji texture shifts to a random expression on every single collision.

### Step 7: Safe Zone Scaling Algorithm
**File:** `frontend/js/exporter.js`
YouTube Shorts, TikTok, and Instagram Reels place UI buttons (like, comment, share, channel logo, description) on the right side and bottom of the screen. If the bouncing ball or destructible glass is in these zones, the viewer cannot see the action, hurting retention.
- **Safe Zone Definition:**
  - *TikTok Safe Zone:* Top 15%, Bottom 25%, Right 20%.
  - *YouTube Shorts Safe Zone:* Top 10%, Bottom 20%, Right 15%.
- **Scaling Implementation:**
  - When "Safe Zone Optimization" is enabled, the rendering viewport is scaled down by a factor (e.g., `0.80`) and centered.
  - A bounding box representing the active platform's UI overlay is drawn semi-transparently on the screen during editing so the creator can see exactly where the buttons will be.
  - During export, the simulation is drawn inside the calculated safe area, ensuring 100% of the visual action occurs in the clear center of the mobile screen.

```javascript
// Safe Zone Viewport Calculation (1080x1920)
function getSafeViewport(width, height, platform) {
    let scale = 0.82; // Default scale down to leave margins
    let offsetX = 0;
    let offsetY = -50; // Shift slightly upward to avoid the bottom description overlay
    
    if (platform === 'youtube_shorts') {
        scale = 0.85;
        offsetY = -30;
    } else if (platform === 'tiktok') {
        scale = 0.80;
        offsetY = -60;
    }
    
    return {
        x: (width - width * scale) / 2 + offsetX,
        y: (height - height * scale) / 2 + offsetY,
        w: width * scale,
        h: height * scale
    };
}
```

### Step 8: Frame-by-Frame Offline Exporter
- **Perfect 60 FPS Export Pipeline:**
  1. Freeze live canvas.
  2. Setup an offscreen canvas at exactly **1080x1920** (TikTok format).
  3. Create an `OfflineAudioContext` for Tone.js.
  4. Loop through the physics engine frame by frame:
     - Run 2 physics steps (`2 * (1/120)`).
     - Render visuals to the offscreen canvas using the `getSafeViewport` parameters.
     - Record audio nodes to the offline audio context.
     - Extract frame image data (`canvas.toBlob` or WebGL frame read).
     - Write the frame to `mp4-muxer`.
  5. Mux the final synthesized WAV and the H.264 video track.
  6. Trigger a browser file download for the resulting MP4.

---

## Part 3: Popular Copyright-Free Built-in Melodies

For creators wanting to skip YouTube Music downloads and make instant videos, the frontend will include the following pre-parsed copyright-free classics:

1. **Beethoven - Für Elise** (High speed, melodic, very viral in ASMR niches).
2. **Camille Saint-Saëns - Danse Macabre** (Playful, mysterious rhythm).
3. **Pachelbel - Canon in D** (Steady tempo, relaxing progression).
4. **Mozart - Turkish March (Rondo alla Turca)** (Fast tempo, high-contrast visual bounces).
5. **Traditional - Coffin Dance / Astronomia** (Copyright-free arrangement, massive meme potential).
6. **Vivaldi - Four Seasons (Winter - Allegro)** (Extremely fast notes, perfect for destruction or spiral modes).

---

## Part 4: Viral Video Strategy Checklist (Mapped to Technical Features)

Our app directly automates all 10 viral video strategies:

| # | Viral Video Tip | Technical Implementation in NeonBounce Studio |
| :--- | :--- | :--- |
| **1** | **3-Second Hook** | Simulation starts with the ball already in motion at high speed, immediately hitting a destructible glass obstacle in the first second (no slow build-ups). |
| **2** | **60-Second Sweet Spot** | Web Worker search engine filters simulations to find configurations lasting exactly 60–90 seconds. |
| **3** | **Destructible Glass** | Integrated glass physics in Classic, Spiral, Accumulation, and Destruction modes with fragment physics and flying shards. |
| **4** | **Sync Note to Impact** | Sequential MIDI note player plays the next note of the song precisely on every collision. |
| **5** | **Neon Visuals** | Multi-pass canvas glow (neon bloom), rainbow trails, and particle bursts on a dark slate background. |
| **6** | **Post Daily** | Automated processing pipeline (YT Music -> MIDI -> Video Export) reduces video creation time to under 5 minutes. |
| **7** | **Rotate Modes** | 8 distinct simulation modes (Classic, Infinite Loop, Destruction, Accumulation, Collision, Web Expansion, Trail Expansion, Spiral). |
| **8** | **Duration Search** | Web Worker simulates physics at 10,000 steps/sec to find matching seeds automatically. |
| **9** | **Safe Zones** | Bounding box guide overlays and the `getSafeViewport` scaling algorithm compress action away from platform buttons. |
| **10** | **Animated Emojis** | 110+ SVG emojis that animate on collision, change color, and can cycle randomly. |
| **11** | **Trending Audio** | YT Music search + automatic AI transcription to MIDI, allowing creators to sync to trending songs. |
| **12** | **Copyright Protection** | Metadata check warns creators when a song is copyrighted and recommends exporting a silent video to overlay the official audio in-app. |
