# 🌀 NeonBounce Studio 🎹

An automated, high-performance web application designed to generate viral, rhythm-synced bouncing ball short-form videos for TikTok, YouTube Shorts, and Instagram Reels. 

By utilizing client-side deterministic physics, AI-powered music transcription, and offline video encoding, **NeonBounce Studio** allows creators to generate stunning, oddly satisfying ASMR content in minutes—entirely for free.

---

## ✨ Key Features

- **🎹 AI-Powered Music Syncing:** Search any song via YouTube Music. The backend downloads the audio, transcribes it using Spotify's `basic-pitch` neural network, extracts the monophonic melody line, and syncs every ball collision to a musical note.
- **🛡️ Copyright Protection Workflow:** Detects copyrighted tracks and guides creators to export silent videos, allowing them to overlay official trending audio directly inside social media apps to maximize algorithmic reach and avoid muting.
- **🌀 8 Satisfying Simulation Modes:**
  1. **Classic:** Concentric rotating rings with escape gaps.
  2. **Infinite Loop:** Multiplying portals spawning up to 1,500 balls.
  3. **Destruction:** Circular brick-breaker walls with falling debris physics.
  4. **Accumulation:** Balls that freeze on contact, building pegboard obstacles.
  5. **Collision:** Two balls playing harmonies that explode on impact.
  6. **Web Expansion:** The ball grows with every bounce, weaving a dense geometric web.
  7. **Trail Expansion:** The ball paints the screen with a permanent, thick neon rainbow trail.
  8. **Spiral:** A rolling spiral vortex filled with multipliers and destructible glass.
- **📐 Platform Safe-Zone Scaling:** Toggleable overlays for TikTok and YouTube Shorts UI buttons. Dynamically scales and shifts the simulation viewport so the action is never blocked by app interfaces.
- **📹 Perfect 60 FPS Export:** Renders the physics and graphics frame-by-frame (offline) to an offscreen canvas, mixing it with synthesized audio via `OfflineAudioContext` into a stutter-free **Full HD (1080x1920) MP4** using `mp4-muxer`.
- **🎭 110+ Animated Emojis:** Replace the standard ball with animated emojis that blink, react with "shocked" faces on collisions, and color-shift dynamically.

---

## 🏗️ System Architecture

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

## 🛠️ Technology Stack

### Frontend
- **Core:** HTML5 Canvas, Vanilla JavaScript (ES6+), CSS Grid/Flexbox
- **Build Tool:** Vite
- **Audio:** Tone.js (Web Audio API synthesis)
- **Video Multiplexing:** `mp4-muxer.js`
- **Design System:** Vanilla CSS (Glassmorphic dark mode, neon glow, custom keyframe animations)

### Backend
- **Framework:** FastAPI (Python 3.10+)
- **Audio Dowloading:** `yt-dlp` & `ffmpeg`
- **Music Transcription:** Spotify's `basic-pitch`
- **MIDI Processing:** `pretty_midi` & `mido`
- **Environment:** Docker (Multi-OS support for Windows & Linux)

---

## 🚀 Development Roadmap

To begin building, refer to the following guide files in this repository:
1. **[Implementation Plan](implementation_plan.md):** Detailed technical specifications, math models, and architectural blueprints.
2. **[Tasks Checklist](tasks.md):** A step-by-step development roadmap divided by Backend, Frontend, and Testing/Quality check phases.
