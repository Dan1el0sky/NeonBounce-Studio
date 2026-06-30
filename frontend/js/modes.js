import { ArcBoundary, AABB, LineSegment } from './physics.js';

export class BaseMode {
  constructor(engine, width, height) {
    this.engine = engine;
    this.width = width;
    this.height = height;
    this.cx = width / 2;
    this.cy = height / 2;
    this.ballRadius = 15;
  }

  init() {
    this.engine.clear();
    this.setup();
  }

  setup() {
    // Override
  }

  update() {
    // Override
  }
}

export class ClassicMode extends BaseMode {
  setup() {
    this.engine.addBall(this.cx, this.cy, this.ballRadius);
    this.rotation = 0;
    this.rotationSpeed = 1.0;
    this.gapSize = Math.PI / 4; // 45 degrees
    this.ringRadii = [150, 300, 450, 600];
  }

  setParams(params) {
    if (params.rotationSpeed !== undefined)
      this.rotationSpeed = params.rotationSpeed;
    if (params.gapSize !== undefined) {
      // Map gap size slider (10-200) to radians
      this.gapSize = (params.gapSize / 100) * (Math.PI / 2);
    }
  }

  update(dt) {
    this.rotation += this.rotationSpeed * dt;

    // Rebuild arc boundaries dynamically since they rotate
    this.engine.arcBoundaries = [];

    for (let i = 0; i < this.ringRadii.length; i++) {
      const r = this.ringRadii[i];
      const angleOffset =
        this.rotation * (i % 2 === 0 ? 1 : -1) + (i * Math.PI) / 2;

      // Draw ring with one gap
      const startAngle = angleOffset + this.gapSize / 2;
      const endAngle = angleOffset + Math.PI * 2 - this.gapSize / 2;

      this.engine.arcBoundaries.push(
        new ArcBoundary(this.cx, this.cy, r, startAngle, endAngle, true)
      );
      this.engine.arcBoundaries.push(
        new ArcBoundary(this.cx, this.cy, r + 10, startAngle, endAngle, false)
      );
    }
  }
}

export class InfiniteLoopMode extends BaseMode {
  setup() {
    this.engine.addBall(this.cx, this.cy - 100, this.ballRadius);
    this.arenaRadius = 400;
    this.engine.arcBoundaries.push(
      new ArcBoundary(this.cx, this.cy, this.arenaRadius, 0, Math.PI * 2, true)
    );

    // Setup multiplier gate (represented as a line segment)
    this.gateLine = new LineSegment(
      this.cx - 50,
      this.cy + 100,
      this.cx + 50,
      this.cy + 100
    );
    this.engine.lines.push(this.gateLine);
    this.ballHistory = new Map(); // to track which balls have passed the gate recently
  }

  update() {
    const maxBalls = 1500;
    const newBalls = [];

    for (const ball of this.engine.balls) {
      if (!ball.active) continue;

      // Check if passing through gate (roughly crossing the line Y coord)
      const passed =
        ball.pos.y > this.gateLine.p1.y &&
        ball.pos.x > this.gateLine.p1.x &&
        ball.pos.x < this.gateLine.p2.x;
      const history = this.ballHistory.get(ball.id) || { passed: false };

      if (
        passed &&
        !history.passed &&
        this.engine.balls.length + newBalls.length < maxBalls
      ) {
        // Clone
        const b = new this.engine.balls[0].constructor(
          ball.pos.x,
          ball.pos.y,
          ball.radius
        );
        b.vel.x = ball.vel.x * -1; // mirrored velocity
        b.vel.y = ball.vel.y;
        newBalls.push(b);
        history.passed = true;
        this.ballHistory.set(ball.id, history);
      } else if (!passed && history.passed) {
        // Reset when bouncing back up (though they might not in some gravity)
        history.passed = false;
        this.ballHistory.set(ball.id, history);
      }
    }

    for (const nb of newBalls) {
      this.engine.balls.push(nb);
    }

    // Optimization: if too many balls, maybe delete oldest (though we capped growth)
    if (this.engine.balls.length > maxBalls) {
      this.engine.balls.splice(0, this.engine.balls.length - maxBalls);
    }
  }
}

export class DestructionMode extends BaseMode {
  setup() {
    this.engine.addBall(this.cx, this.cy, this.ballRadius);
    this.fragments = [];

    // Create a grid of AABBs
    const cols = 10;
    const rows = 10;
    const blockW = 40;
    const blockH = 20;
    const startX = this.cx - (cols * blockW) / 2;
    const startY = this.cy - 200;

    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        // Leave center clear for the ball
        if (i > 3 && i < 6 && j > 3 && j < 6) continue;

        const aabb = new AABB(
          startX + i * blockW,
          startY + j * blockH,
          blockW - 2,
          blockH - 2
        );
        // Tag it as breakable
        aabb.breakable = true;
        this.engine.aabbs.push(aabb);
      }
    }

    // Inject custom collision logic for breaking AABBs
    const originalCallback = this.engine.onCollision;
    this.engine.onCollision = (a, b, pt) => {
      if (b && b instanceof AABB && b.breakable && b.active) {
        b.active = false;
        // Spawn visual fragment physics (we can handle fragments here natively)
        this.fragments.push({
          x: b.pos.x,
          y: b.pos.y,
          w: b.width,
          h: b.height,
          vx: (this.engine.rng.next() - 0.5) * 200,
          vy: (this.engine.rng.next() - 0.5) * 200,
          active: true,
        });
      }
      if (originalCallback) originalCallback(a, b, pt);
    };

    this.engine.arcBoundaries.push(
      new ArcBoundary(this.cx, this.cy, 600, 0, Math.PI * 2, true)
    );
  }

  update(dt) {
    // Update fragment physics
    for (const frag of this.fragments) {
      if (!frag.active) continue;
      frag.vy += this.engine.gravity.y * dt;
      frag.x += frag.vx * dt;
      frag.y += frag.vy * dt;
      if (frag.y > this.height + 200) frag.active = false; // Kill out of bounds
    }
    this.engine.fragments = this.fragments; // Expose for rendering
  }
}

export class AccumulationMode extends BaseMode {
  setup() {
    // Ball spawned later
    this.arenaRadius = 400;
    this.engine.arcBoundaries.push(
      new ArcBoundary(this.cx, this.cy, this.arenaRadius, 0, Math.PI * 2, true)
    );
    this.spawnTimer = 0;
  }

  update(dt) {
    this.spawnTimer += dt;
    if (this.spawnTimer > 1.0) {
      // Spawn every 1s
      this.spawnTimer = 0;
      const b = this.engine.addBall(this.cx, this.cy - 200, this.ballRadius);
      b.vel.x = (this.engine.rng.next() - 0.5) * 500;
    }

    // Check for balls hitting boundary to turn static
    for (const ball of this.engine.balls) {
      if (ball.isStatic) continue;
      const dx = ball.pos.x - this.cx;
      const dy = ball.pos.y - this.cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // If near edge, or near another static ball (simplified)
      if (dist > this.arenaRadius - this.ballRadius * 2) {
        ball.isStatic = true;
        ball.vel.x = 0;
        ball.vel.y = 0;
        ball.mass = Infinity;
        // Move from balls to staticCircles to optimize?
      }
    }
  }
}

export class CollisionMode extends BaseMode {
  setup() {
    const b1 = this.engine.addBall(this.cx - 100, this.cy, this.ballRadius);
    const b2 = this.engine.addBall(this.cx + 100, this.cy, this.ballRadius);
    b1.vel.x = 200;
    b2.vel.x = -200;

    this.arenaRadius = 400;
    this.engine.arcBoundaries.push(
      new ArcBoundary(this.cx, this.cy, this.arenaRadius, 0, Math.PI * 2, true)
    );
  }
}

export class WebExpansionMode extends BaseMode {
  setup() {
    const ball = this.engine.addBall(this.cx, this.cy, this.ballRadius);
    this.arenaRadius = 450;
    this.engine.arcBoundaries.push(
      new ArcBoundary(this.cx, this.cy, this.arenaRadius, 0, Math.PI * 2, true)
    );
    this.collisionPoints = [];

    const originalCallback = this.engine.onCollision;
    this.engine.onCollision = (a, b, pt) => {
      if (a === ball) {
        a.radius += 1;
        a.mass = a.radius;
        this.collisionPoints.push({ x: pt.x, y: pt.y });
      }
      if (originalCallback) originalCallback(a, b, pt);
    };
  }

  update() {
    // Expose to visuals
    this.engine.webPoints = this.collisionPoints;
    this.engine.webCenter = { x: this.cx, y: this.cy };
  }
}

export class TrailExpansionMode extends BaseMode {
  setup() {
    const ball = this.engine.addBall(this.cx, this.cy, this.ballRadius);
    this.arenaRadius = 450;
    this.engine.arcBoundaries.push(
      new ArcBoundary(this.cx, this.cy, this.arenaRadius, 0, Math.PI * 2, true)
    );

    const originalCallback = this.engine.onCollision;
    this.engine.onCollision = (a, b, pt) => {
      if (a === ball) {
        a.radius += 2;
        a.mass = a.radius;
      }
      if (originalCallback) originalCallback(a, b, pt);
    };
  }
}

export class SpiralMode extends BaseMode {
  setup() {
    this.engine.addBall(this.cx, this.cy - 10, this.ballRadius);
    this.rotation = 0;
    this.rotationSpeed = 0.5;
  }

  update(dt) {
    this.rotation += this.rotationSpeed * dt;

    // Approximate Archimedean spiral with line segments
    this.engine.lines = [];
    const a = 50; // start radius
    const b = 15; // gap between turns
    let prevX = null,
      prevY = null;

    for (let theta = 0; theta < Math.PI * 10; theta += 0.2) {
      const r = a + b * theta;
      const angle = theta + this.rotation;
      const x = this.cx + r * Math.cos(angle);
      const y = this.cy + r * Math.sin(angle);

      if (prevX !== null) {
        this.engine.lines.push(new LineSegment(prevX, prevY, x, y));
      }
      prevX = x;
      prevY = y;
    }
  }
}

export const ModeFactory = {
  CLASSIC: ClassicMode,
  INFINITE_LOOP: InfiniteLoopMode,
  DESTRUCTION: DestructionMode,
  ACCUMULATION: AccumulationMode,
  COLLISION: CollisionMode,
  WEB_EXPANSION: WebExpansionMode,
  TRAIL_EXPANSION: TrailExpansionMode,
  SPIRAL: SpiralMode,
};
