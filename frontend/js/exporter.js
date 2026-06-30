import * as Tone from 'tone';
import * as Muxer from 'mp4-muxer';

export function getSafeViewport(width, height, platform) {
  let scale = 0.82;
  let offsetX = 0;
  let offsetY = -50;

  if (platform === 'youtube_shorts') {
    scale = 0.85;
    offsetY = -30;
  } else if (platform === 'tiktok') {
    scale = 0.8;
    offsetY = -60;
  }

  return {
    x: (width - width * scale) / 2 + offsetX,
    y: (height - height * scale) / 2 + offsetY,
    w: width * scale,
    h: height * scale,
    scale: scale,
    offsetX: offsetX,
    offsetY: offsetY,
  };
}

export class Exporter {
  constructor(engineParams, visualsSettings, audioParams) {
    this.engineParams = engineParams;
    this.visualsSettings = visualsSettings;
    this.audioParams = audioParams;
    this.width = 1080;
    this.height = 1920;
    this.fps = 60;
  }

  async runExport(duration, platform) {
    console.log('Starting offline export pipeline...');
    const totalFrames = Math.floor(duration * this.fps);
    const frameDt = 1 / this.fps;

    // 1. Setup Offscreen Canvas
    const canvas = document.createElement('canvas');
    canvas.width = this.width;
    canvas.height = this.height;
    const ctx = canvas.getContext('2d');

    // Setup Engine and Visuals offline
    // (We dynamic import because we don't want to instantiate everything if we don't use it,
    // but here we can just assume they are available if bundled or passed in)
    // Since we are in an ES module, we will just use the passed classes.
    const { PhysicsEngine } = await import('./physics.js');
    const { Visuals } = await import('./visuals.js');
    const { ModeFactory } = await import('./modes.js');
    const { AudioEngine } = await import('./audio.js');

    const engine = new PhysicsEngine();
    engine.gravity = this.engineParams.gravity;
    engine.restitution = this.engineParams.restitution;
    engine.rng.seed = this.engineParams.seed || 12345;

    const modeClass = ModeFactory[this.engineParams.mode];
    const mode = new modeClass(engine, this.width, this.height);
    if (mode.setParams) mode.setParams(this.engineParams);
    mode.init();

    const visuals = new Visuals(canvas);
    visuals.setSettings(this.visualsSettings);

    // Viewport config
    const vp = getSafeViewport(this.width, this.height, platform);

    // 2. Setup Offline Audio Context
    const offlineCtx = new Tone.OfflineContext(2, duration, 44100);
    const audio = new AudioEngine();
    await audio.init(offlineCtx);
    audio.setPreset(this.audioParams.preset);
    audio.loadSequence(this.audioParams.sequence);

    engine.onCollision = (a, b, pt) => {
      visuals.triggerShock(a, audio.currentIndex);
      if (b && b.id) visuals.triggerShock(b, audio.currentIndex + 1);
      visuals.particles.spawn(
        pt.x,
        pt.y,
        visuals.neonColors[audio.currentIndex % visuals.neonColors.length]
      );

      // Note: In offline context, Tone.Transport time isn't what we want.
      // We want exact frame time.
      audio.triggerNote(engine.time);
    };

    // 3. Setup Muxer
    const muxer = new Muxer.Muxer({
      target: new Muxer.ArrayBufferTarget(),
      video: {
        codec: 'avc',
        width: this.width,
        height: this.height,
      },
      audio: {
        codec: 'aac',
        sampleRate: 44100,
        numberOfChannels: 2,
      },
      firstTimestampBehavior: 'offset',
    });

    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => console.error('Video encoding error', e),
    });

    videoEncoder.configure({
      codec: 'avc1.640028',
      width: this.width,
      height: this.height,
      bitrate: 10_000_000,
      framerate: this.fps,
    });

    // Loop frames with yielding to prevent main thread freeze and manage queue size
    for (let frame = 0; frame < totalFrames; frame++) {
      // Wait if encoder queue is getting too large
      if (videoEncoder.encodeQueueSize > 30) {
        await new Promise((resolve) => {
          const checkQueue = () => {
            if (videoEncoder.encodeQueueSize <= 30) resolve();
            else setTimeout(checkQueue, 10);
          };
          checkQueue();
        });
      }

      // Yield occasionally to keep UI responsive
      if (frame % 30 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }

      // Update physics exactly to match 1/60th second
      // The engine does 2 substeps internally
      const subStepsToRun = Math.round(frameDt / engine.dt); // Should be 2 since 1/60 / 1/120 = 2

      for (let s = 0; s < subStepsToRun; s++) {
        engine.update(engine.dt);
      }
      mode.update(frameDt);
      visuals.update(frameDt);

      // Render Frame with Safe Zone Scaling
      ctx.fillStyle = '#050505';
      ctx.fillRect(0, 0, this.width, this.height);

      ctx.save();
      // Translate to center, scale, translate back
      ctx.translate(vp.x + vp.w / 2, vp.y + vp.h / 2);
      ctx.scale(vp.scale, vp.scale);
      ctx.translate(-this.width / 2, -this.height / 2);

      visuals.render(engine);

      ctx.restore();

      // Feed to encoder
      // Need to convert canvas to VideoFrame
      const videoFrame = new VideoFrame(canvas, {
        timestamp: (frame * 1000000) / this.fps,
      });
      videoEncoder.encode(videoFrame);
      videoFrame.close();

      if (frame % 60 === 0) {
        console.log(`Rendered frame ${frame}/${totalFrames}`);
      }
    }

    await videoEncoder.flush();

    // 4. Render Audio Offline
    console.log('Rendering offline audio...');
    // We used offlineCtx previously, we must render it
    const audioBuffer = await offlineCtx.render();

    // Convert AudioBuffer to AudioData to feed muxer
    const leftChannel = audioBuffer.getChannelData(0);
    const rightChannel = audioBuffer.getChannelData(1);

    // mp4-muxer expects an array of AudioData. We can create one large chunk or multiple.
    // The easiest way is to push one large AudioData.

    // Wait, mp4-muxer audio encoder pipeline expects we provide AudioData objects.
    // Actually, WebCodecs AudioEncoder needs to be used if we want AAC.
    // Let's setup AudioEncoder.
    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (e) => console.error('Audio encoding error', e),
    });

    audioEncoder.configure({
      codec: 'mp4a.40.2',
      sampleRate: 44100,
      numberOfChannels: 2,
      bitrate: 128_000,
    });

    // WebCodecs AudioData requires interleaved planar or planar float32.
    // We'll create chunks of say 1 second.
    const samplesPerChunk = 44100;
    for (let i = 0; i < leftChannel.length; i += samplesPerChunk) {
      const end = Math.min(i + samplesPerChunk, leftChannel.length);
      const chunkLength = end - i;

      const pL = leftChannel.subarray(i, end);
      const pR = rightChannel.subarray(i, end);

      const planarData = new Float32Array(chunkLength * 2);
      planarData.set(pL, 0);
      planarData.set(pR, chunkLength);

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: 44100,
        numberOfFrames: chunkLength,
        numberOfChannels: 2,
        timestamp: (i / 44100) * 1000000,
        data: planarData,
      });

      audioEncoder.encode(audioData);
      audioData.close();
    }

    await audioEncoder.flush();
    muxer.finalize();

    // 5. Download File
    const { buffer } = muxer.target;
    const blob = new Blob([buffer], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `neonbounce-${platform}-${this.engineParams.seed}.mp4`;
    a.click();
    URL.revokeObjectURL(url);

    console.log('Export complete!');
  }
}
