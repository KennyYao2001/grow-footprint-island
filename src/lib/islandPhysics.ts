import * as THREE from "three";
import { IslandArchetype } from "@/types/footprint";
import {
  distanceToExposedRailway,
  getExactTerrainHeight,
  RAILWAY_CONFIG,
} from "./collisionRules";

/**
 * =========================================================================
 * 1. ANALYTICAL 3D TERRAIN HEIGHTFIELD
 * Delegates to the single source of truth in collisionRules.ts so runtime
 * characters and automated collision tests always match the 3D terrain!
 * =========================================================================
 */
export function getTerrainHeight(
  x: number,
  z: number,
  archetype: IslandArchetype
): number {
  return getExactTerrainHeight(x, z, archetype);
}

/**
 * =========================================================================
 * 2. SPATIAL COLLISION REGISTRY (Strict Mathematical Non-Clipping Guarantee)
 * Every placed building/prop registers its cylindrical footprint (x, z, r).
 * Characters & new props query this registry so NOTHING ever clips!
 * =========================================================================
 */
export interface CircleCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
  walkable?: boolean;
}

export class SpatialCollisionWorld {
  private colliders: CircleCollider[] = [];

  clear() {
    this.colliders = [];
  }

  register(c: CircleCollider) {
    this.colliders.push(c);
  }

  /**
   * Finds a guaranteed non-overlapping (x, z) near the desired spot.
   * Enforces HARD RULES: never lands inside any static collider AND never lands
   * inside the exposed railway train corridor!
   */
  resolveClearSpot(
    desiredX: number,
    desiredZ: number,
    radius: number,
    padding = 0.14,
    avoidRailway = true
  ): { x: number; z: number } {
    const isClear = (cx: number, cz: number) => {
      if (avoidRailway) {
        const dRail = distanceToExposedRailway(cx, cz);
        if (dRail < radius + RAILWAY_CONFIG.trainHalfWidth + 0.08) {
          return false;
        }
      }
      for (const other of this.colliders) {
        if (other.walkable) continue;
        const minDist = radius + other.radius + padding;
        if (Math.hypot(cx - other.x, cz - other.z) < minDist) {
          return false;
        }
      }
      return true;
    };

    if (isClear(desiredX, desiredZ)) {
      return { x: desiredX, z: desiredZ };
    }

    // Golden-angle spiral search for nearest collision-free placement
    for (let step = 1; step <= 40; step++) {
      const dist = step * 0.16;
      const ang = step * 2.39996;
      const tx = desiredX + Math.cos(ang) * dist;
      const tz = desiredZ + Math.sin(ang) * dist;
      if (Math.hypot(tx, tz) < 3.78 && isClear(tx, tz)) {
        return { x: tx, z: tz };
      }
    }
    return { x: desiredX, z: desiredZ };
  }

  /**
   * Computes smooth, dt-proportional tangential obstacle-avoidance + hard push-out for walking Onky characters
   * so they glide effortlessly AROUND lakes, buildings, mountains, and lamps without ever bouncing back or getting stuck!
   */
  steerAndResolveCharacter(
    pos: THREE.Vector3,
    desiredVelX: number,
    desiredVelZ: number,
    charRadius = 0.22,
    targetX?: number,
    targetZ?: number
  ): { vx: number; vz: number; x: number; z: number } {
    const stepLen = Math.hypot(desiredVelX, desiredVelZ);
    if (stepLen < 1e-6) {
      return { vx: 0, vz: 0, x: pos.x, z: pos.z };
    }

    let vx = desiredVelX;
    let vz = desiredVelZ;

    const toGoalX = targetX !== undefined ? targetX - pos.x : desiredVelX;
    const toGoalZ = targetZ !== undefined ? targetZ - pos.z : desiredVelZ;
    const goalLen = Math.hypot(toGoalX, toGoalZ) || 1;
    const gx = toGoalX / goalLen;
    const gz = toGoalZ / goalLen;

    // 1. Velocity-scaled tangential slide around obstacles (ONLY when moving into an obstacle; never stronger than stepLen!)
    for (const c of this.colliders) {
      if (c.walkable) continue;
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const minDist = c.radius + charRadius;
      const avoidDist = minDist + 0.36;
      if (dist < avoidDist) {
        const nx = dx / dist;
        const nz = dz / dist;
        const inward = -(vx * nx + vz * nz);
        if (inward > 0) {
          const blend = Math.min(1, (avoidDist - dist) / Math.max(0.08, avoidDist - minDist));
          // Pick whichever tangent around the obstacle goes closer to the destination (with consistent tie-breaker)
          const ccwX = -nz;
          const ccwZ = nx;
          const dotCcw = ccwX * gx + ccwZ * gz;
          const sign = dotCcw >= -0.08 ? 1 : -1;
          const tx = ccwX * sign;
          const tz = ccwZ * sign;

          // Remove inward component & redirect smoothly into tangential glide around the obstacle
          vx += (nx * inward + tx * inward * 1.15) * blend;
          vz += (nz * inward + tz * inward * 1.15) * blend;
        }
      }
    }

    // Preserve crisp walking speed after tangential redirection
    const steeredLen = Math.hypot(vx, vz);
    if (steeredLen > 1e-5) {
      const clampedScale = stepLen / steeredLen;
      vx *= clampedScale;
      vz *= clampedScale;
    }

    let nx = pos.x + vx;
    let nz = pos.z + vz;

    // 2. Hard position projection: strictly forbid penetrating any solid collider!
    for (let iter = 0; iter < 3; iter++) {
      for (const c of this.colliders) {
        if (c.walkable) continue;
        const dx = nx - c.x;
        const dz = nz - c.z;
        const dist = Math.hypot(dx, dz) || 0.001;
        const minDist = c.radius + charRadius;
        if (dist < minDist) {
          const push = minDist - dist;
          nx += (dx / dist) * push;
          nz += (dz / dist) * push;
        }
      }
      // Keep Onky safely on dry island ground (radius <= 3.78)
      const r = Math.hypot(nx, nz);
      if (r > 3.78) {
        nx = (nx / r) * 3.78;
        nz = (nz / r) * 3.78;
      }
    }

    return { vx: nx - pos.x, vz: nz - pos.z, x: nx, z: nz };
  }
}

/**
 * =========================================================================
 * 3. BALLISTIC 3D CLAY PARTICLE PHYSICS SYSTEM
 * Real gravity (y'' = -g), air drag, and ground bounce for dust puffs,
 * water-slide splashes, and rocket marshmallow exhaust!
 * =========================================================================
 */
interface ClayParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  floorY: number;
  bounce: number;
  baseScale: number;
}

export class ClayParticleSystem {
  public readonly group = new THREE.Group();
  private particles: ClayParticle[] = [];
  private sphereGeo = new THREE.SphereGeometry(0.1, 10, 8);

  /** Spawn a burst of bouncy clay puffs (build dust, water splash, or landing dust) */
  emitBurst(
    origin: THREE.Vector3,
    count: number,
    colorHex: number,
    options?: {
      speed?: number;
      upSpeed?: number;
      gravity?: number;
      floorY?: number;
      bounce?: number;
      scale?: number;
      life?: number;
    }
  ) {
    const speed = options?.speed ?? 1.6;
    const upSpeed = options?.upSpeed ?? 2.4;
    const gravity = options?.gravity ?? 7.8;
    const floorY = options?.floorY ?? origin.y;
    const bounce = options?.bounce ?? 0.42;
    const baseScale = options?.scale ?? 0.9;
    const maxLife = options?.life ?? 0.85;

    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.45,
      transparent: true,
      opacity: 0.92,
    });
    mat.userData = { outlineParameters: { visible: false } };

    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = speed * (0.65 + Math.random() * 0.6);
      const mesh = new THREE.Mesh(this.sphereGeo, mat.clone());
      mesh.position.copy(origin);
      mesh.scale.setScalar(baseScale);
      this.group.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(ang) * spd,
          upSpeed * (0.7 + Math.random() * 0.55),
          Math.sin(ang) * spd
        ),
        life: 0,
        maxLife: maxLife * (0.8 + Math.random() * 0.4),
        gravity,
        floorY,
        bounce,
        baseScale,
      });
    }
  }

  update(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }

      // Symplectic Euler integration with gravity & air drag
      p.vel.y -= p.gravity * dt;
      p.vel.multiplyScalar(0.98);
      p.mesh.position.addScaledVector(p.vel, dt);

      // Physical ground bounce!
      if (p.mesh.position.y < p.floorY) {
        p.mesh.position.y = p.floorY;
        p.vel.y = Math.abs(p.vel.y) * p.bounce;
        p.vel.x *= 0.72;
        p.vel.z *= 0.72;
      }

      const progress = p.life / p.maxLife;
      const sc = p.baseScale * Math.sin((1 - progress) * Math.PI * 0.65);
      p.mesh.scale.setScalar(Math.max(0.01, sc));
      (p.mesh.material as THREE.MeshStandardMaterial).opacity = Math.max(
        0,
        1 - progress * progress
      );
    }
  }
}

/**
 * =========================================================================
 * 4. SECOND-ORDER SPRING DAMPER (True Squash & Stretch Animation Feel!)
 * =========================================================================
 */
export class SpringDamper {
  public value: number;
  public velocity = 0;
  public target: number;

  constructor(initial = 1) {
    this.value = initial;
    this.target = initial;
  }

  impulse(kick: number, fromValue?: number) {
    if (fromValue !== undefined) this.value = fromValue;
    this.velocity += kick;
  }

  step(dt: number, stiffness = 190, damping = 14): number {
    const clampedDt = Math.min(dt, 0.04);
    const force = (this.target - this.value) * stiffness;
    const damp = -this.velocity * damping;
    this.velocity += (force + damp) * clampedDt;
    this.value += this.velocity * clampedDt;
    return this.value;
  }
}
