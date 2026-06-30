export class ParticleSystem {
  constructor() {
    this.particles = [];
  }

  spawn(x, y, color, count = 20) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 300 + 100;
      this.particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1.0,
        color: color,
        size: Math.random() * 3 + 2,
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 500 * dt; // gravity
      p.life -= dt * 1.5;

      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export class EmojiRenderer {
  constructor() {
    this.cache = new Map();
    this.offscreenCanvas = document.createElement('canvas');
    this.offscreenCanvas.width = 64;
    this.offscreenCanvas.height = 64;
    this.offctx = this.offscreenCanvas.getContext('2d', {
      willReadFrequently: true,
    });
  }

  async loadEmoji(emojiChar) {
    if (this.cache.has(emojiChar)) return this.cache.get(emojiChar);

    // Convert emoji to Twemoji URL hex
    let codePoints = [];
    for (let i = 0; i < emojiChar.length; i++) {
      let cp = emojiChar.codePointAt(i).toString(16);
      codePoints.push(cp);
      if (emojiChar.codePointAt(i) > 0xffff) i++;
    }
    const hex = codePoints.join('-');
    const url = `https://cdn.jsdelivr.net/gh/twitter/twemoji@latest/assets/svg/${hex}.svg`;

    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });
      this.cache.set(emojiChar, img);
      return img;
    } catch (e) {
      console.warn(
        `Failed to load SVG for ${emojiChar}, falling back to text.`,
        e
      );
      // Fallback object with text info
      const fallback = { isFallback: true, text: emojiChar };
      this.cache.set(emojiChar, fallback);
      return fallback;
    }
  }

  getTintedEmoji(img, tintColor, size) {
    if (img.isFallback) return img; // Can't easily tint text here, handle in draw

    // Adjust offscreen canvas size to match requested rendering size
    if (this.offscreenCanvas.width !== size) {
      this.offscreenCanvas.width = size;
      this.offscreenCanvas.height = size;
    }

    this.offctx.clearRect(0, 0, size, size);

    // Draw original
    this.offctx.drawImage(img, 0, 0, size, size);

    if (tintColor) {
      // Apply color shifting
      this.offctx.globalCompositeOperation = 'source-in';
      this.offctx.fillStyle = tintColor;
      this.offctx.fillRect(0, 0, size, size);
      this.offctx.globalCompositeOperation = 'source-over';
    }

    // Need a persistent image to return or draw immediately.
    // Returning a new canvas object or just using the shared one.
    // For performance, we'll draw it directly to the main context from the renderer
    return this.offscreenCanvas;
  }
}

export class Visuals {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = canvas.width;
    this.height = canvas.height;

    this.particles = new ParticleSystem();
    this.emojiRenderer = new EmojiRenderer();

    this.neonColors = ['#00f2fe', '#ff007f', '#7f00ff', '#ffeb3b', '#00e676'];

    this.trailContext = document.createElement('canvas');
    this.trailContext.width = this.width;
    this.trailContext.height = this.height;
    this.tctx = this.trailContext.getContext('2d');

    // Settings
    this.glowRadius = 15;
    this.trailLength = 20;
    this.currentEmoji = 'none'; // 'none', 'random', or emoji char

    this.ballStates = new Map(); // Store shock state and colors
  }

  setSettings(settings) {
    if (settings.glowRadius !== undefined)
      this.glowRadius = settings.glowRadius;
    if (settings.trailLength !== undefined)
      this.trailLength = settings.trailLength;
    if (settings.currentEmoji !== undefined) {
      this.currentEmoji = settings.currentEmoji;
      if (this.currentEmoji !== 'none' && this.currentEmoji !== 'random') {
        this.emojiRenderer.loadEmoji(this.currentEmoji);
      } else if (this.currentEmoji === 'random') {
        // Preload a few for random
        ['😀', '😎', '😲', '😍', '😡'].forEach((e) =>
          this.emojiRenderer.loadEmoji(e)
        );
      }
    }
  }

  triggerShock(ball, colorIndex) {
    const color = this.neonColors[colorIndex % this.neonColors.length];
    this.ballStates.set(ball.id, { shockTimer: 0.15, color: color });

    // Randomize emoji if random mode
    if (this.currentEmoji === 'random') {
      const emojis = ['😀', '😎', '😲', '😍', '😡'];
      const rand = emojis[Math.floor(Math.random() * emojis.length)];
      const state = this.ballStates.get(ball.id);
      state.overrideEmoji = rand;
      // Also load shock face temporarily
      this.emojiRenderer.loadEmoji('😲');
    } else if (this.currentEmoji !== 'none') {
      this.emojiRenderer.loadEmoji('😲'); // preload shock
    }
  }

  update(dt) {
    this.particles.update(dt);

    for (const [, state] of this.ballStates.entries()) {
      if (state.shockTimer > 0) {
        state.shockTimer -= dt;
        if (state.shockTimer <= 0) {
          state.shockTimer = 0;
        }
      }
    }
  }

  clear() {
    this.ctx.fillStyle = '#050505';
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  drawGlowLine(x1, y1, x2, y2, color, thickness) {
    this.ctx.save();
    this.ctx.strokeStyle = color;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';

    // Multi-pass bloom
    if (this.glowRadius > 0) {
      this.ctx.shadowBlur = this.glowRadius;
      this.ctx.shadowColor = color;
      this.ctx.lineWidth = thickness + 4;
      this.ctx.globalAlpha = 0.5;
      this.ctx.beginPath();
      this.ctx.moveTo(x1, y1);
      this.ctx.lineTo(x2, y2);
      this.ctx.stroke();
    }

    this.ctx.shadowBlur = 0;
    this.ctx.globalAlpha = 1.0;
    this.ctx.lineWidth = thickness;
    this.ctx.fillStyle = '#fff'; // Bright core
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();

    this.ctx.restore();
  }

  drawGlowArc(cx, cy, r, startAngle, endAngle, color, thickness) {
    this.ctx.save();
    this.ctx.strokeStyle = color;
    this.ctx.lineCap = 'round';

    if (this.glowRadius > 0) {
      this.ctx.shadowBlur = this.glowRadius;
      this.ctx.shadowColor = color;
      this.ctx.lineWidth = thickness + 4;
      this.ctx.globalAlpha = 0.5;
      this.ctx.beginPath();
      this.ctx.arc(cx, cy, r, startAngle, endAngle);
      this.ctx.stroke();
    }

    this.ctx.shadowBlur = 0;
    this.ctx.globalAlpha = 1.0;
    this.ctx.lineWidth = thickness;
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, r, startAngle, endAngle);
    this.ctx.stroke();

    this.ctx.restore();
  }

  render(engine) {
    this.clear();

    // 1. Draw persistent trails (fade old trails based on trailLength)
    this.tctx.fillStyle = `rgba(5, 5, 5, ${1.0 - this.trailLength / 100})`;
    this.tctx.fillRect(0, 0, this.width, this.height);

    // Draw balls to trail context
    for (const ball of engine.balls) {
      const state = this.ballStates.get(ball.id);
      const color = state ? state.color : '#00f2fe';

      this.tctx.fillStyle = color;
      this.tctx.beginPath();
      this.tctx.arc(ball.pos.x, ball.pos.y, ball.radius * 0.8, 0, Math.PI * 2);
      this.tctx.fill();
    }

    // Blend trail onto main canvas
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'screen'; // Additive blending for neon look
    this.ctx.drawImage(this.trailContext, 0, 0);
    this.ctx.restore();

    // 2. Draw Environment Physics Objects
    // Lines
    for (const line of engine.lines) {
      this.drawGlowLine(
        line.p1.x,
        line.p1.y,
        line.p2.x,
        line.p2.y,
        '#7f00ff',
        4
      );
    }

    // AABBs
    for (const aabb of engine.aabbs) {
      if (!aabb.active) continue;
      // Draw AABB outline glow
      this.drawGlowLine(
        aabb.pos.x,
        aabb.pos.y,
        aabb.pos.x + aabb.width,
        aabb.pos.y,
        '#ff007f',
        3
      );
      this.drawGlowLine(
        aabb.pos.x + aabb.width,
        aabb.pos.y,
        aabb.pos.x + aabb.width,
        aabb.pos.y + aabb.height,
        '#ff007f',
        3
      );
      this.drawGlowLine(
        aabb.pos.x + aabb.width,
        aabb.pos.y + aabb.height,
        aabb.pos.x,
        aabb.pos.y + aabb.height,
        '#ff007f',
        3
      );
      this.drawGlowLine(
        aabb.pos.x,
        aabb.pos.y + aabb.height,
        aabb.pos.x,
        aabb.pos.y,
        '#ff007f',
        3
      );
    }

    // Destruction Mode Fragments
    if (engine.fragments) {
      for (const frag of engine.fragments) {
        if (!frag.active) continue;
        this.drawGlowLine(
          frag.x,
          frag.y,
          frag.x + frag.w,
          frag.y,
          '#ff007f',
          1
        );
        this.drawGlowLine(
          frag.x + frag.w,
          frag.y,
          frag.x + frag.w,
          frag.y + frag.h,
          '#ff007f',
          1
        );
        this.drawGlowLine(
          frag.x + frag.w,
          frag.y + frag.h,
          frag.x,
          frag.y + frag.h,
          '#ff007f',
          1
        );
        this.drawGlowLine(
          frag.x,
          frag.y + frag.h,
          frag.x,
          frag.y,
          '#ff007f',
          1
        );
      }
    }

    // Web Expansion Mode Lines
    if (engine.webPoints && engine.webCenter) {
      for (const pt of engine.webPoints) {
        this.drawGlowLine(
          engine.webCenter.x,
          engine.webCenter.y,
          pt.x,
          pt.y,
          'rgba(0, 242, 254, 0.5)',
          2
        );
      }
    }

    // Arcs
    for (const arc of engine.arcBoundaries) {
      this.drawGlowArc(
        arc.cx,
        arc.cy,
        arc.radius,
        arc.startAngle,
        arc.endAngle,
        '#00f2fe',
        3
      );
    }

    // 3. Draw Particles
    this.particles.draw(this.ctx);

    // 4. Draw Balls
    for (const ball of engine.balls) {
      const state = this.ballStates.get(ball.id) || {
        shockTimer: 0,
        color: '#fff',
      };

      if (this.currentEmoji === 'none') {
        // Solid glowing circle
        this.ctx.save();
        this.ctx.fillStyle = '#ffffff';
        if (this.glowRadius > 0) {
          this.ctx.shadowBlur = this.glowRadius;
          this.ctx.shadowColor = state.color;
        }
        this.ctx.beginPath();
        this.ctx.arc(ball.pos.x, ball.pos.y, ball.radius, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.restore();
      } else {
        // Draw Emoji
        let eChar = this.currentEmoji;
        if (eChar === 'random') {
          eChar = state.overrideEmoji || '😀';
        }
        if (state.shockTimer > 0) {
          eChar = '😲';
        }

        const img = this.emojiRenderer.cache.get(eChar);
        const size = ball.radius * 2;

        if (img) {
          if (img.isFallback) {
            this.ctx.save();
            this.ctx.font = `${size}px sans-serif`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(img.text, ball.pos.x, ball.pos.y);
            this.ctx.restore();
          } else {
            // Apply tint if shocked
            const renderCanvas =
              state.shockTimer > 0
                ? this.emojiRenderer.getTintedEmoji(img, state.color, size)
                : img;

            this.ctx.drawImage(
              renderCanvas,
              ball.pos.x - ball.radius,
              ball.pos.y - ball.radius,
              size,
              size
            );
          }
        } else {
          // Fallback while loading
          this.ctx.fillStyle = state.color;
          this.ctx.beginPath();
          this.ctx.arc(ball.pos.x, ball.pos.y, ball.radius, 0, Math.PI * 2);
          this.ctx.fill();
        }
      }
    }
  }
}
