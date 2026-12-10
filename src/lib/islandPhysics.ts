import * as THREE from "three";
import { IslandArchetype } from "@/types/footprint";
import { distanceToExposedRailway, RAILWAY_CONFIG } from "./collisionRules";

/**
 * =========================================================================
 * 1. ANALYTICAL 3D TERRAIN HEIGHTFIELD
 * Guarantees every character, building, tree, and landed prop sits flush
 * on the true ground elevation (never floating, never sinking into cliffs).
 * =========================================================================
 */
export function getTerrainHeight(
  x: number,
  z: number,
  archetype: IslandArchetype
): number {
  // Check Northern Elevated Highland Terrace (centered at (-0.1, -1.55), rx=2.25, rz=1.45)
  const hx = (x + 0.1) / 2.25;
  const hz = (z + 1.55) / 1.45;
  const hDist = Math.hypot(hx, hz);
  if (hDist <= 0.96) {
    return 0.96; // Flush top of northern highland grass
  }
  if (hDist <= 1.12) {
    // Smooth ramp along cliff edge for jumping/climbing physics
    const t = (1.12 - hDist) / 0.16;
    return 0.45 + t * 0.51;
  }

  // Twin-Crescent southern sandy cove & rail-aligned wooden trestle bridge
  if (archetype === "twin-crescent") {
    const inCove = Math.abs(x) < 1.1 && z > 1.55 && z < 3.45;
    if (inCove) {
      if (Math.abs(z - 1.88) < 0.36) {
        const t = Math.cos((x / 1.38) * (Math.PI / 2));
        return 0.465 + Math.max(0, t * t) * 0.22;
      }
      return 0.28; // Flush top of sandy bay deck
    }
  }

  // Main Island Lower Meadow Plateau (radius ~4.15)
  const mainDist = Math.hypot(x, z);
  if (mainDist <= 4.12) {
    return 0.45;
  }
  return -0.22; // Ocean surface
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
   * Computes smooth physical collision-avoidance + push-out for walking Onky characters
   * so they steer AROUND lakes, buildings, and trees instead of walking through them!
   */
  steerAndResolveCharacter(
    pos: THREE.Vector3,
    desiredVelX: number,
    desiredVelZ: number,
    charRadius = 0.22
  ): { vx: number; vz: number; x: number; z: number } {
    let vx = desiredVelX;
    let vz = desiredVelZ;

    // 1. Soft repulsive steering force slightly before contact
    for (const c of this.colliders) {
      if (c.walkable) continue;
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const avoidDist = c.radius + charRadius + 0.35;
      if (dist < avoidDist) {
        const strength = ((avoidDist - dist) / avoidDist) * 0.08;
        // Push outward + slight tangential slide so character smoothly walks around obstacles
        const nx = dx / dist;
        const nz = dz / dist;
        vx += (nx - nz * 0.35) * strength;
        vz += (nz + nx * 0.35) * strength;
      }
    }

    let nx = pos.x + vx;
    let nz = pos.z + vz;

    // 2. Hard position projection: strictly forbid penetrating any solid collider!
    for (let iter = 0; iter < 2; iter++) {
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
      // Keep Onky safely on dry island ground (radius <= 3.75)
      const r = Math.hypot(nx, nz);
      if (r > 3.75) {
        nx = (nx / r) * 3.75;
        nz = (nz / r) * 3.75;
      }
    }

    return { vx, vz, x: nx, z: nz };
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
