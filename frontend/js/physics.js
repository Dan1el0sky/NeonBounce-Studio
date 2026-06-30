export class Vector2 {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  add(v) {
    return new Vector2(this.x + v.x, this.y + v.y);
  }

  sub(v) {
    return new Vector2(this.x - v.x, this.y - v.y);
  }

  mult(n) {
    return new Vector2(this.x * n, this.y * n);
  }

  div(n) {
    return new Vector2(this.x / n, this.y / n);
  }

  mag() {
    return Math.sqrt(this.x * this.x + this.y * this.y);
  }

  magSq() {
    return this.x * this.x + this.y * this.y;
  }

  normalize() {
    let m = this.mag();
    if (m !== 0) {
      return this.div(m);
    }
    return new Vector2(0, 0);
  }

  dot(v) {
    return this.x * v.x + this.y * v.y;
  }

  cross(v) {
    return this.x * v.y - this.y * v.x;
  }

  clone() {
    return new Vector2(this.x, this.y);
  }
}

let _circleIdCounter = 0;

export class Circle {
  constructor(x, y, radius, isStatic = false) {
    this.pos = new Vector2(x, y);
    this.vel = new Vector2(0, 0);
    this.radius = radius;
    this.isStatic = isStatic;
    this.elasticity = 0.95;
    this.mass = isStatic ? Infinity : radius;
    this.color = '#fff';
    this.active = true;
    this.id = 'circle_' + _circleIdCounter++; // Used for tracking deterministically
  }

  update(dt, gravity, restitution) {
    if (this.isStatic || !this.active) return;

    // Apply gravity
    this.vel.y += gravity.y * dt;
    this.vel.x += gravity.x * dt;

    // Clamp velocity to prevent tunneling (determinism safeguard)
    const maxSpeed = 2000;
    const speedSq = this.vel.magSq();
    if (speedSq > maxSpeed * maxSpeed) {
      this.vel = this.vel.normalize().mult(maxSpeed);
    }

    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;

    this.elasticity = restitution;
  }
}

// For gaps in rings
export class ArcBoundary {
  constructor(cx, cy, radius, startAngle, endAngle, isInnerBound = false) {
    this.cx = cx;
    this.cy = cy;
    this.radius = radius;
    this.startAngle = startAngle;
    this.endAngle = endAngle;
    this.isInnerBound = isInnerBound;
  }
}

export class LineSegment {
  constructor(x1, y1, x2, y2) {
    this.p1 = new Vector2(x1, y1);
    this.p2 = new Vector2(x2, y2);

    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.sqrt(dx * dx + dy * dy);

    this.normal = new Vector2(-dy / length, dx / length); // Left-hand normal
  }
}

export class AABB {
  constructor(x, y, width, height) {
    this.pos = new Vector2(x, y);
    this.width = width;
    this.height = height;
    this.active = true;
  }
}

export class DeterministicRandom {
  constructor(seed) {
    this.seed = seed;
  }

  // LCG
  next() {
    this.seed = (this.seed * 1664525 + 1013904223) % 4294967296;
    return this.seed / 4294967296;
  }

  range(min, max) {
    return min + this.next() * (max - min);
  }
}

export class PhysicsEngine {
  constructor() {
    this.dt = 1 / 120;
    this.substeps = 2;
    this.gravity = new Vector2(0, 9.8 * 100); // Scale gravity for pixels
    this.restitution = 0.95;

    this.balls = [];
    this.staticCircles = [];
    this.lines = [];
    this.aabbs = [];
    this.arcBoundaries = [];

    this.time = 0;
    this.onCollision = null; // Callback for audio/visuals

    this.rng = new DeterministicRandom(12345);
  }

  clear() {
    this.balls = [];
    this.staticCircles = [];
    this.lines = [];
    this.aabbs = [];
    this.arcBoundaries = [];
    this.time = 0;
  }

  addBall(x, y, radius) {
    const ball = new Circle(x, y, radius);
    this.balls.push(ball);
    return ball;
  }

  step() {
    for (let i = 0; i < this.substeps; i++) {
      this.update(this.dt);
    }
  }

  update(dt) {
    this.time += dt;

    // 1. Update positions
    for (const ball of this.balls) {
      ball.update(dt, this.gravity, this.restitution);
    }

    // 2. Resolve Collisions
    for (let i = 0; i < this.balls.length; i++) {
      const ball = this.balls[i];
      if (!ball.active) continue;

      // Ball-Ball
      for (let j = i + 1; j < this.balls.length; j++) {
        const other = this.balls[j];
        if (!other.active) continue;
        this.resolveCircleCircle(ball, other);
      }

      // Ball-Static Circle
      for (const staticCircle of this.staticCircles) {
        if (!staticCircle.active) continue;
        this.resolveCircleCircle(ball, staticCircle);
      }

      // Ball-AABB
      for (const aabb of this.aabbs) {
        if (!aabb.active) continue;
        this.resolveCircleAABB(ball, aabb);
      }

      // Ball-Line
      for (const line of this.lines) {
        this.resolveCircleLine(ball, line);
      }

      // Ball-Arc Boundary (e.g. Classic Mode spinning rings)
      for (const arc of this.arcBoundaries) {
        this.resolveCircleArcBoundary(ball, arc);
      }
    }
  }

  resolveCircleCircle(c1, c2) {
    const dx = c2.pos.x - c1.pos.x;
    const dy = c2.pos.y - c1.pos.y;
    const distSq = dx * dx + dy * dy;
    const radSum = c1.radius + c2.radius;

    if (distSq < radSum * radSum && distSq > 0) {
      const dist = Math.sqrt(distSq);
      const overlap = radSum - dist;

      const nx = dx / dist;
      const ny = dy / dist;

      // Static resolution (separation)
      if (c1.isStatic && !c2.isStatic) {
        c2.pos.x += nx * overlap;
        c2.pos.y += ny * overlap;
      } else if (!c1.isStatic && c2.isStatic) {
        c1.pos.x -= nx * overlap;
        c1.pos.y -= ny * overlap;
      } else {
        // Both dynamic
        const m1 = c1.mass;
        const m2 = c2.mass;
        const totalMass = m1 + m2;

        c1.pos.x -= nx * (overlap * (m2 / totalMass));
        c1.pos.y -= ny * (overlap * (m2 / totalMass));
        c2.pos.x += nx * (overlap * (m1 / totalMass));
        c2.pos.y += ny * (overlap * (m1 / totalMass));
      }

      // Dynamic resolution (velocity)
      const rvx = c2.vel.x - c1.vel.x;
      const rvy = c2.vel.y - c1.vel.y;
      const velAlongNormal = rvx * nx + rvy * ny;

      // Only resolve if moving towards each other
      if (velAlongNormal < 0) {
        const e = Math.min(c1.elasticity, c2.elasticity);
        let j = -(1 + e) * velAlongNormal;

        if (c1.isStatic) {
          j /= 1 / c2.mass;
          c2.vel.x += nx * (j / c2.mass);
          c2.vel.y += ny * (j / c2.mass);
        } else if (c2.isStatic) {
          j /= 1 / c1.mass;
          c1.vel.x -= nx * (j / c1.mass);
          c1.vel.y -= ny * (j / c1.mass);
        } else {
          j /= 1 / c1.mass + 1 / c2.mass;
          const impulseX = nx * j;
          const impulseY = ny * j;

          c1.vel.x -= impulseX / c1.mass;
          c1.vel.y -= impulseY / c1.mass;
          c2.vel.x += impulseX / c2.mass;
          c2.vel.y += impulseY / c2.mass;
        }

        if (this.onCollision) {
          this.onCollision(c1, c2, c1.pos.clone().add(c2.pos).div(2));
        }
      }
    }
  }

  resolveCircleAABB(circle, aabb) {
    // Find closest point on AABB to circle
    let testX = circle.pos.x;
    let testY = circle.pos.y;

    if (circle.pos.x < aabb.pos.x) testX = aabb.pos.x;
    else if (circle.pos.x > aabb.pos.x + aabb.width)
      testX = aabb.pos.x + aabb.width;

    if (circle.pos.y < aabb.pos.y) testY = aabb.pos.y;
    else if (circle.pos.y > aabb.pos.y + aabb.height)
      testY = aabb.pos.y + aabb.height;

    const dx = circle.pos.x - testX;
    const dy = circle.pos.y - testY;
    const distSq = dx * dx + dy * dy;

    if (distSq < circle.radius * circle.radius) {
      const dist = Math.sqrt(distSq);

      if (dist === 0) return; // Deep intersection fallback needed, skipping for simple deterministic

      const nx = dx / dist;
      const ny = dy / dist;

      const overlap = circle.radius - dist;

      // Separate
      circle.pos.x += nx * overlap;
      circle.pos.y += ny * overlap;

      // Reflect velocity
      const dot = circle.vel.x * nx + circle.vel.y * ny;
      if (dot < 0) {
        circle.vel.x = (circle.vel.x - 2 * dot * nx) * circle.elasticity;
        circle.vel.y = (circle.vel.y - 2 * dot * ny) * circle.elasticity;

        if (this.onCollision)
          this.onCollision(circle, aabb, new Vector2(testX, testY));
      }
    }
  }

  resolveCircleLine(circle, line) {
    // Closest point on line segment
    const lineLenSq = line.p1.sub(line.p2).magSq();
    let t = 0;

    if (lineLenSq !== 0) {
      t =
        ((circle.pos.x - line.p1.x) * (line.p2.x - line.p1.x) +
          (circle.pos.y - line.p1.y) * (line.p2.y - line.p1.y)) /
        lineLenSq;
      t = Math.max(0, Math.min(1, t));
    }

    const closestX = line.p1.x + t * (line.p2.x - line.p1.x);
    const closestY = line.p1.y + t * (line.p2.y - line.p1.y);

    const dx = circle.pos.x - closestX;
    const dy = circle.pos.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < circle.radius * circle.radius) {
      const dist = Math.sqrt(distSq);
      if (dist === 0) return;

      const nx = dx / dist;
      const ny = dy / dist;

      const overlap = circle.radius - dist;

      circle.pos.x += nx * overlap;
      circle.pos.y += ny * overlap;

      const dot = circle.vel.x * nx + circle.vel.y * ny;
      if (dot < 0) {
        circle.vel.x = (circle.vel.x - 2 * dot * nx) * circle.elasticity;
        circle.vel.y = (circle.vel.y - 2 * dot * ny) * circle.elasticity;

        if (this.onCollision)
          this.onCollision(circle, line, new Vector2(closestX, closestY));
      }
    }
  }

  resolveCircleArcBoundary(circle, arc) {
    const dx = circle.pos.x - arc.cx;
    const dy = circle.pos.y - arc.cy;
    const dist = Math.sqrt(dx * dx + dy * dy);

    let isColliding = false;
    let overlap = 0;

    if (arc.isInnerBound) {
      // Ball inside the circle
      if (dist + circle.radius >= arc.radius) {
        isColliding = true;
        overlap = dist + circle.radius - arc.radius;
      }
    } else {
      // Ball hitting from outside
      if (dist - circle.radius <= arc.radius && dist > arc.radius) {
        isColliding = true;
        overlap = arc.radius - (dist - circle.radius);
      }
    }

    if (isColliding) {
      // Check angle to see if it's in the gap
      let angle = Math.atan2(dy, dx);
      if (angle < 0) angle += Math.PI * 2;

      let start = arc.startAngle;
      let end = arc.endAngle;

      // Normalize start/end
      start = ((start % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      end = ((end % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

      let inGap;
      if (start < end) {
        inGap = angle > start && angle < end;
      } else {
        inGap = angle > start || angle < end;
      }

      if (!inGap) {
        // Resolve collision
        const nx = dx / dist;
        const ny = dy / dist;

        if (arc.isInnerBound) {
          circle.pos.x -= nx * overlap;
          circle.pos.y -= ny * overlap;

          const dot = circle.vel.x * nx + circle.vel.y * ny;
          if (dot > 0) {
            circle.vel.x = (circle.vel.x - 2 * dot * nx) * circle.elasticity;
            circle.vel.y = (circle.vel.y - 2 * dot * ny) * circle.elasticity;

            if (this.onCollision)
              this.onCollision(
                circle,
                arc,
                new Vector2(
                  circle.pos.x + nx * circle.radius,
                  circle.pos.y + ny * circle.radius
                )
              );
          }
        } else {
          circle.pos.x += nx * overlap;
          circle.pos.y += ny * overlap;

          const dot = circle.vel.x * nx + circle.vel.y * ny;
          if (dot < 0) {
            circle.vel.x = (circle.vel.x - 2 * dot * nx) * circle.elasticity;
            circle.vel.y = (circle.vel.y - 2 * dot * ny) * circle.elasticity;

            if (this.onCollision)
              this.onCollision(
                circle,
                arc,
                new Vector2(
                  circle.pos.x - nx * circle.radius,
                  circle.pos.y - ny * circle.radius
                )
              );
          }
        }
      }
    }
  }
}
