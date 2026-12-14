"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OutlineEffect } from "three/examples/jsm/effects/OutlineEffect.js";
import { ComputedIslandState, TrainTier } from "@/lib/islandEngine";
import {
  CC0_MODELS,
  CLAY_LANDMARKS,
  CLAY_LANDMARK_ORDER,
  detectClayLandmark,
  detectRegionStyle,
  REGION_STYLES,
} from "@/lib/regionAssets";
import {
  addCliffCreaseLines,
  applyEyezmazeToonStyle,
  buildArchetypeMountain3D,
  buildArmillaryWonder,
  buildBlueTrolley3D,
  buildBulletExpressCar3D,
  buildBulletExpressLoco3D,
  buildClaySeagull3D,
  buildClaySkyscraper3D,
  buildClayTrainCar3D,
  buildClayTrainLoco3D,
  buildClearSkyAndSun3D,
  buildCombos3D,
  buildContextualMicroDecor3D,
  buildCustomDock3D,
  buildCustomRecipeAsset3D,
  buildEyezmazeChalet3D,
  buildEyezmazeTree3D,
  buildIslandTerrain3D,
  buildLensHoodSummit,
  buildMiniUfo3D,
  buildMushroomTent,
  buildNightFireflies3D,
  buildPaperPlanesAndLanterns3D,
  buildPropellerPlane3D,
  buildRailwayTrack3D,
  buildSailboatCinemaScreen,
  buildSatelliteShowcaseIslet3D,
  buildSculptedLandmark3D,
  buildSecretEnding3D,
  buildSuitcaseGondola,
  buildTrainTunnelPortals,
  buildVinylStump,
  buildWaterfallRainbow3D,
  buildWorldSurroundings3D,
  ComboAnimatedRefs,
  createContactShadowDisc,
  createSoftFadeTexture,
  createStylizedOceanMaterial,
  disableOutlineOnObject,
  getDockPlacement,
  getEyezmazeToonGradient,
  getRailwayPoint,
  SeagullRig,
  SecretEndingRefs,
  SkyEnvironmentRefs,
} from "@/lib/grow3dBuilders";
import {
  BIOMES,
  BIOME_ORDER,
  BiomeType,
  ClayLandmarkId,
  ComboId,
  getBiomeDisplayMeta,
  ProceduralAssetRecipe,
  RegionStyle,
  SecretEndingId,
} from "@/types/footprint";
import {
  ClayParticleSystem,
  getTerrainHeight,
  SpatialCollisionWorld,
  SpringDamper,
} from "@/lib/islandPhysics";
import {
  getIslandBlueprint,
  isInsideTrainTunnel,
  SCENE_LAYOUT,
} from "@/lib/collisionRules";
import { getOnkyVisitSpotForPlacedTrip } from "@/lib/islandSlots";
import { withBasePath } from "@/lib/appMode";
import { growSound } from "@/lib/soundFx";

export type SkyMode = "auto" | "day" | "sunset" | "aurora";

export type UpgradeVisualTarget =
  | { kind: "biome"; biome: BiomeType; level: 2 | 3 }
  | { kind: "rail" }
  | { kind: "family"; memberIndex: 1 | 2 | 3 }
  | { kind: "rainbow" }
  | { kind: "biplane" }
  | { kind: "paperPlanes" }
  | { kind: "ufo" }
  | { kind: "trip"; tripId: string };

interface GrowIsland3DProps {
  island: ComputedIslandState;
  selectedBiome: BiomeType | null;
  selectedTripId?: string | null;
  cameraFocusTripId?: string | null;
  /** Fired on Beat 2 of growth playback to pop 3D "UP!" badges right beside each upgraded building/object! */
  upgradeBurst?: { seq: number; targets: UpgradeVisualTarget[] } | null;
  activeCombo: ComboId | null;
  activeEnding: SecretEndingId | null;
  skyOverride: SkyMode;
  trainTierOverride?: TrainTier | null;
  hybridMode: boolean;
  resetTrigger: number;
  captureSnapshotRef?: React.MutableRefObject<(() => string | null) | null>;
  onSelectBiome: (biome: BiomeType) => void;
  onSelectTrip?: (tripId: string, biome: BiomeType) => void;
  onInteractOnky?: (message: string) => void;
  onClickEmpty?: () => void;
}

interface OnkyRig {
  name: string;
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  hasCamera: boolean;
  pos: THREE.Vector3;
  target: THREE.Vector3;
  vy: number;
  grounded: boolean;
  squash: SpringDamper;
  baseScale: number;
  happyTimer: number;
  isDragged: boolean;
  dragTiltX: number;
  dragTiltZ: number;
}

const ONKY_SPOTS_3D: Record<BiomeType, [number, number, number]> =
  SCENE_LAYOUT.onkyBiomeSpots;

function normalizeModel(raw: THREE.Object3D, targetHeight: number): THREE.Group {
  const wrapper = new THREE.Group();
  const clone = raw.clone(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = size.y > 0.001 ? targetHeight / size.y : 1;
  clone.scale.setScalar(scale);
  clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

  clone.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if (std.roughness !== undefined) {
            std.roughness = Math.max(0.48, Math.min(0.78, std.roughness));
          }
          if (std.metalness !== undefined) {
            std.metalness = Math.min(0.15, std.metalness);
          }
        });
      }
    }
  });

  wrapper.add(clone);
  return wrapper;
}

/** Smooth rounded-square / squircle clay block geometry ("圆方的粘土人") */
function createRoundedSquareClayGeometry(
  w: number,
  h: number,
  d: number,
  bevel: number
): THREE.BufferGeometry {
  const iw = Math.max(0.01, w - bevel * 2);
  const ih = Math.max(0.01, h - bevel * 2);
  const id = Math.max(0.01, d - bevel * 2);
  const r = Math.min(iw, ih) * 0.36;

  const shape = new THREE.Shape();
  const x = -iw / 2;
  const y = -ih / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + iw - r, y);
  shape.quadraticCurveTo(x + iw, y, x + iw, y + r);
  shape.lineTo(x + iw, y + ih - r);
  shape.quadraticCurveTo(x + iw, y + ih, x + iw - r, y + ih);
  shape.lineTo(x + r, y + ih);
  shape.quadraticCurveTo(x, y + ih, x, y + ih - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: id,
    bevelEnabled: true,
    bevelSegments: 6,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 10,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/** Plump 3D glossy clay heart geometry for click/drag love reactions! */
function createHeart3DGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.075);
  s.bezierCurveTo(0.015, -0.055, 0.11, 0.015, 0.11, 0.072);
  s.bezierCurveTo(0.11, 0.118, 0.055, 0.132, 0.0, 0.082);
  s.bezierCurveTo(-0.055, 0.132, -0.11, 0.118, -0.11, 0.072);
  s.bezierCurveTo(-0.11, 0.015, -0.015, -0.055, 0, -0.075);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.036,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.022,
    bevelThickness: 0.022,
    curveSegments: 12,
  });
  geo.center();
  return geo;
}

interface FloatingHeart {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxLife: number;
  phase: number;
  targetScale: number;
}

class FloatingHeartSystem {
  group = new THREE.Group();
  private hearts: FloatingHeart[] = [];
  private geo = createHeart3DGeometry();
  private mats = [
    new THREE.MeshBasicMaterial({ color: 0xff5c97 }),
    new THREE.MeshBasicMaterial({ color: 0xff7eb3 }),
    new THREE.MeshBasicMaterial({ color: 0xff9ec6 }),
  ];

  emit(origin: THREE.Vector3, count = 4) {
    for (let i = 0; i < count; i++) {
      const mat = this.mats[i % this.mats.length];
      mat.userData = { outlineParameters: { visible: false } };
      const m = new THREE.Mesh(this.geo, mat);
      m.userData = { outlineParameters: { visible: false } };
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.6;
      const spread = 0.06 + Math.random() * 0.10;
      m.position.set(
        origin.x + Math.cos(angle) * spread,
        origin.y + Math.random() * 0.08,
        origin.z + Math.sin(angle) * spread
      );
      m.scale.setScalar(0.01);
      this.group.add(m);
      this.hearts.push({
        mesh: m,
        vel: new THREE.Vector3(
          Math.cos(angle) * (0.18 + Math.random() * 0.16),
          0.52 + Math.random() * 0.24,
          Math.sin(angle) * (0.18 + Math.random() * 0.16)
        ),
        age: 0,
        maxLife: 0.78 + Math.random() * 0.25,
        phase: Math.random() * Math.PI * 2,
        targetScale: 0.68 + Math.random() * 0.26,
      });
    }
  }

  update(dt: number, time: number) {
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i];
      h.age += dt;
      if (h.age >= h.maxLife) {
        this.group.remove(h.mesh);
        this.hearts.splice(i, 1);
        continue;
      }
      const p = h.age / h.maxLife;
      h.mesh.position.x += (h.vel.x * (1 - p * 0.65) + Math.sin(time * 5 + h.phase) * 0.18) * dt;
      h.mesh.position.y += h.vel.y * (1 - p * 0.28) * dt;
      h.mesh.position.z += h.vel.z * (1 - p * 0.65) * dt;
      h.mesh.rotation.y += dt * 2.6;
      const popIn = Math.min(1, p * 5.2);
      const fadeOut = p > 0.65 ? Math.max(0.001, 1 - (p - 0.65) / 0.35) : 1;
      const sc = h.targetScale * popIn * fadeOut * (1 + Math.sin(popIn * Math.PI) * 0.22);
      h.mesh.scale.setScalar(Math.max(0.001, sc));
    }
  }
}

/** Crisp EYEZMAZE Yellow-Ink "UP!" Sprite Texture rendered directly in 3D space beside upgraded buildings! */
function createUpBadgeTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;

  const drawRoundRect = (x: number, y: number, rw: number, rh: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + rw - r, y);
    ctx.quadraticCurveTo(x + rw, y, x + rw, y + r);
    ctx.lineTo(x + rw, y + rh - r);
    ctx.quadraticCurveTo(x + rw, y + rh, x + rw - r, y + rh);
    ctx.lineTo(x + r, y + rh);
    ctx.quadraticCurveTo(x, y + rh, x, y + rh - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  // Hard Retina EYEZMAZE comic drop shadow
  drawRoundRect(44, 48, w - 88, h - 76, 68);
  ctx.fillStyle = "#2b1f16";
  ctx.fill();

  // Vibrant sunshine-yellow pill body + bold jet-black ink outline
  drawRoundRect(44, 28, w - 88, h - 76, 68);
  ctx.fillStyle = "#ffe44d";
  ctx.fill();
  ctx.lineWidth = 20;
  ctx.strokeStyle = "#2b1f16";
  ctx.stroke();

  // Razor-sharp Retina "UP!" lettering
  ctx.fillStyle = "#2b1f16";
  ctx.font = "900 112px -apple-system, BlinkMacSystemFont, 'SF Pro Rounded', 'Helvetica Neue', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("UP!", w / 2 + 4, h / 2 - 8);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

interface FloatingUpBadge {
  sprite: THREE.Sprite;
  basePos: THREE.Vector3;
  age: number;
  maxLife: number;
  delay: number;
}

class FloatingUpBadgeSystem {
  group = new THREE.Group();
  private badges: FloatingUpBadge[] = [];
  private tex: THREE.CanvasTexture | null = null;

  private ensureTex(): THREE.CanvasTexture {
    if (!this.tex) {
      this.tex = createUpBadgeTexture();
    }
    return this.tex;
  }

  clearOld() {
    for (const b of this.badges) {
      if (b.age > 0 && b.age < b.maxLife * 0.88) {
        b.age = b.maxLife * 0.88; // Instant snappy scale-pop dismissal on rapid clicks (ZERO ghost UP! smudges!)
      }
    }
  }

  emit(worldPos: THREE.Vector3, delay = 0) {
    const mat = new THREE.SpriteMaterial({
      map: this.ensureTex(),
      transparent: true,
      opacity: 1,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(worldPos);
    sprite.scale.set(0.001, 0.001, 1);
    sprite.renderOrder = 999;
    sprite.userData.outlineParameters = { visible: false };
    this.group.add(sprite);
    this.badges.push({
      sprite,
      basePos: worldPos.clone(),
      age: -delay,
      maxLife: 2.05,
      delay,
    });
  }

  update(dt: number, time: number) {
    for (let i = this.badges.length - 1; i >= 0; i--) {
      const b = this.badges[i];
      b.age += dt;
      if (b.age < 0) {
        b.sprite.visible = false;
        continue;
      }
      b.sprite.visible = true;
      if (b.age >= b.maxLife) {
        this.group.remove(b.sprite);
        b.sprite.material.dispose();
        this.badges.splice(i, 1);
        continue;
      }
      const p = b.age / b.maxLife;
      // 100% OPAQUE crisp EYEZMAZE comic pop-in & snappy scale-pop to 0 at end (NEVER semi-transparent muddy smudges over dark trees!)
      let sc = 1.0;
      if (p < 0.13) {
        sc = Math.sin((p / 0.13) * (Math.PI * 0.64)) * 1.15;
      } else if (p < 0.24) {
        sc = 1.12 - ((p - 0.13) / 0.11) * 0.12;
      } else if (p > 0.86) {
        const k = (p - 0.86) / 0.14;
        sc = Math.max(0.001, (1 - k) * (1 + Math.sin(k * Math.PI) * 0.15));
      }
      b.sprite.scale.set(0.84 * sc, 0.42 * sc, 1);
      b.sprite.position.set(
        b.basePos.x,
        b.basePos.y + Math.min(0.24, p * 0.26) + Math.sin(time * 6.2 + i) * 0.024,
        b.basePos.z
      );
      b.sprite.material.opacity = sc < 0.18 ? sc / 0.18 : 1.0;
    }
  }

  dispose() {
    this.badges.forEach((b) => {
      this.group.remove(b.sprite);
      b.sprite.material.dispose();
    });
    this.badges = [];
    if (this.tex) {
      this.tex.dispose();
      this.tex = null;
    }
  }
}

/** Soft radial feathered spotlight / contact shadow canvas texture (ZERO harsh 2D ring edges!) */
function createSoftGroundHaloTexture(
  kind: "sunlight" | "dropShadow" | "ripple"
): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const cx = size / 2;
  const g = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);

  if (kind === "sunlight") {
    // Whisper-soft warm sunlight glow on grass (feels like a gallery spotlight, not a game gizmo)
    g.addColorStop(0.0, "rgba(255, 251, 220, 0.42)");
    g.addColorStop(0.52, "rgba(254, 240, 138, 0.24)");
    g.addColorStop(0.82, "rgba(255, 255, 255, 0.06)");
    g.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
  } else if (kind === "dropShadow") {
    // Organic soft contact shadow + whisper-thin warm cream rim (like Nintendo clay dioramas!)
    g.addColorStop(0.0, "rgba(15, 23, 42, 0.34)");
    g.addColorStop(0.48, "rgba(15, 23, 42, 0.16)");
    g.addColorStop(0.68, "rgba(255, 255, 255, 0.38)");
    g.addColorStop(0.78, "rgba(255, 255, 255, 0.08)");
    g.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
  } else {
    // Delicate translucent click ripple wave
    g.addColorStop(0.0, "rgba(255, 255, 255, 0.0)");
    g.addColorStop(0.58, "rgba(255, 255, 255, 0.0)");
    g.addColorStop(0.76, "rgba(255, 255, 255, 0.55)");
    g.addColorStop(0.88, "rgba(255, 250, 230, 0.2)");
    g.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
  }

  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Authentic EYEZMAZE Original GROW Island Faceless Onky!
 * - Classic chibi silhouette: smooth oval sphere head (~42% height), slim soft-capsule torso,
 *   shoulder-width sturdy rounded legs (hip-pivoted!), and TRUE 2-segment bendable arms
 *   (shoulder pivot + upper arm + smooth elbow joint + forearm pivot!)
 */
function buildFacelessOnky(
  name: string,
  colorHex: number,
  withCamera = false,
  scale = 1
): OnkyRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(scale);
  root.add(body);

  const toonMat = new THREE.MeshToonMaterial({
    color: colorHex,
    gradientMap: getEyezmazeToonGradient(),
  });

  // 1. Slim soft-capsule chibi torso (narrower than head — classic EYEZMAZE Onky ratio!)
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.092, 0.125, 10, 18),
    toonMat
  );
  torso.scale.set(1.02, 1.0, 0.86);
  torso.position.y = 0.275;
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // 2. Smooth iconic EYEZMAZE oval sphere head (no blocky corners, sits snugly on shoulders!)
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 22, 18),
    toonMat
  );
  head.scale.set(1.03, 0.96, 0.96);
  head.position.y = 0.505;
  head.castShadow = true;
  head.receiveShadow = true;
  body.add(head);

  // 3. TRUE 2-Segment Bendable Articulated Arms (Shoulder -> Upper Arm -> Elbow Joint -> Forearm!)
  const upperArmGeo = new THREE.CapsuleGeometry(0.032, 0.056, 8, 12);
  const elbowBallGeo = new THREE.SphereGeometry(0.031, 10, 8);
  const forearmGeo = new THREE.CapsuleGeometry(0.030, 0.058, 8, 12);

  const makeBendableArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.106, 0.345, 0);

    const upper = new THREE.Mesh(upperArmGeo, toonMat);
    upper.position.y = -0.046;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.094, 0);

    const joint = new THREE.Mesh(elbowBallGeo, toonMat);
    const fore = new THREE.Mesh(forearmGeo, toonMat);
    fore.position.y = -0.046;
    fore.castShadow = true;
    elbow.add(joint, fore);

    shoulder.add(elbow);
    body.add(shoulder);
    return { shoulder, elbow };
  };

  const leftRig = makeBendableArm(-1);
  const rightRig = makeBendableArm(1);

  // Natural relaxed resting arm bend (hanging softly at sides, zero awkward T-pose!)
  leftRig.shoulder.rotation.set(0, 0, -0.14);
  leftRig.elbow.rotation.set(-0.32, 0, 0.14);
  rightRig.shoulder.rotation.set(0, 0, 0.14);
  rightRig.elbow.rotation.set(-0.32, 0, -0.14);

  // 4. Hip-Pivoted Sturdy Rounded Legs (classic inverted-U stance, feet flush at y = +0.006!)
  const legGeo = new THREE.CapsuleGeometry(0.045, 0.086, 8, 14);
  const makeHipLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.056, 0.182, 0);
    const mesh = new THREE.Mesh(legGeo, toonMat);
    mesh.position.y = -0.088; // bottom = 0.182 - (0.088 + 0.088) = +0.006 (never sinks!)
    mesh.castShadow = true;
    hip.add(mesh);
    body.add(hip);
    return hip;
  };
  const leftLeg = makeHipLeg(-1);
  const rightLeg = makeHipLeg(1);

  if (withCamera) {
    const camBody = new THREE.Mesh(
      createRoundedSquareClayGeometry(0.112, 0.076, 0.054, 0.014),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.36 })
    );
    camBody.position.set(0, 0.25, 0.125);
    camBody.castShadow = true;
    body.add(camBody);

    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.036, 14),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.4 })
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.25, 0.156);
    body.add(lens);
  }

  // Generous invisible grab hitbox so clicking/dragging Onkys feels effortless!
  const hitBoxMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  hitBoxMat.userData = { outlineParameters: { visible: false } };
  const hitBox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.72, 10),
    hitBoxMat
  );
  hitBox.position.y = 0.34;
  body.add(hitBox);

  // Soft painted oval contact shadow pinned to ground beneath each Onky!
  const onkyShadow = createContactShadowDisc(0.22 * scale, 0.18 * scale, 0.28);
  onkyShadow.position.y = 0.012;
  root.add(onkyShadow);

  applyEyezmazeToonStyle(root, 0.0036);

  return {
    name,
    root,
    body,
    head,
    shadowDisc: onkyShadow,
    leftShoulder: leftRig.shoulder,
    leftElbow: leftRig.elbow,
    rightShoulder: rightRig.shoulder,
    rightElbow: rightRig.elbow,
    leftLeg,
    rightLeg,
    hasCamera: withCamera,
    pos: new THREE.Vector3(0, 0.45, 1.45),
    target: new THREE.Vector3(0, 0.45, 1.45),
    vy: 0,
    grounded: true,
    squash: new SpringDamper(1),
    baseScale: scale,
    happyTimer: 0,
    isDragged: false,
    dragTiltX: 0,
    dragTiltZ: 0,
  };
}

function buildTorii3D(): THREE.Group {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b2d42, roughness: 0.5 });

  const pillarGeo = new THREE.CylinderGeometry(0.065, 0.078, 1.05, 12);
  const pL = new THREE.Mesh(pillarGeo, redMat);
  pL.position.set(-0.42, 0.525, 0);
  pL.castShadow = true;
  const pR = pL.clone();
  pR.position.x = 0.42;

  const lowerBeam = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.09, 0.1), redMat);
  lowerBeam.position.set(0, 0.78, 0);
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.11, 0.15), redMat);
  topBeam.position.set(0, 1.02, 0);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.06, 0.19), darkMat);
  cap.position.set(0, 1.09, 0);

  g.add(pL, pR, lowerBeam, topBeam, cap);
  return g;
}

function buildPagoda3D(): THREE.Group {
  const g = new THREE.Group();
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.5 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.3,
    roughness: 0.3,
  });

  [
    { w: 0.52, h: 0.32, rw: 0.78, y: 0.16 },
    { w: 0.4, h: 0.26, rw: 0.62, y: 0.5 },
    { w: 0.3, h: 0.22, rw: 0.48, y: 0.78 },
  ].forEach(({ w, h, rw, y }) => {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), creamMat);
    body.position.y = y;
    body.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(rw * 0.72, 0.16, 4), redMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = y + h / 2 + 0.06;
    roof.castShadow = true;
    g.add(body, roof);
  });

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, 0.26, 8), goldMat);
  spire.position.y = 1.12;
  g.add(spire);
  return g;
}

function buildObservatory3D(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.25 });
  const scopeMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.35 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 0.45, 24), whiteMat);
  base.position.y = 0.225;
  base.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.035, 10, 28), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.45;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    whiteMat
  );
  dome.position.y = 0.45;
  dome.castShadow = true;
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.52, 14), scopeMat);
  scope.position.set(0.28, 0.78, 0.14);
  scope.rotation.z = -0.82;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.06), glowMat);
  door.position.set(0, 0.14, 0.49);

  g.add(base, ring, dome, scope, door);
  return g;
}

function buildLighthouse3D(): {
  group: THREE.Group;
  beamPivot: THREE.Group;
  beamMat: THREE.MeshBasicMaterial;
  nightLight: THREE.PointLight;
} {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  const segs: [number, number, number, number, THREE.Material][] = [
    [0.24, 0.29, 0.26, 0.13, whiteMat],
    [0.2, 0.24, 0.24, 0.38, redMat],
    [0.17, 0.2, 0.24, 0.62, whiteMat],
    [0.14, 0.17, 0.24, 0.86, redMat],
  ];
  segs.forEach(([rt, rb, h, y, m]) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 20), m);
    mesh.position.y = y;
    mesh.castShadow = true;
    group.add(mesh);
  });

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.2, 18), lanternMat);
  lantern.position.y = 1.08;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.22, 18), redMat);
  roof.position.y = 1.29;
  roof.castShadow = true;

  const nightLight = new THREE.PointLight(0xfde047, 0, 5.5);
  nightLight.position.y = 1.12;

  const beamPivot = new THREE.Group();
  beamPivot.position.y = 1.08;
  const beamGeo = new THREE.ConeGeometry(0.62, 3.0, 24, 1, true);
  beamGeo.translate(0, -1.5, 0);
  beamGeo.rotateZ(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    alphaMap: createSoftFadeTexture(),
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  disableOutlineOnObject(beamMesh);
  beamPivot.add(beamMesh);
  group.add(lantern, roof, nightLight, beamPivot);

  return { group, beamPivot, beamMat, nightLight };
}

function buildHotAirBalloon3D(): THREE.Group {
  const g = new THREE.Group();
  const env = new THREE.Mesh(
    new THREE.SphereGeometry(0.44, 24, 18),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.45 })
  );
  env.scale.set(1, 1.18, 1);
  env.position.y = 0.65;
  env.castShadow = true;
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.06, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.45 })
  );
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.68;
  const basket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.11, 0.18, 12),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 })
  );
  const flame = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  flame.position.y = 0.18;
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 });
  [
    [-0.08, -0.08],
    [0.08, -0.08],
    [-0.08, 0.08],
    [0.08, 0.08],
  ].forEach(([rx, rz]) => {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 6), ropeMat);
    rope.position.set(rx * 1.15, 0.20, rz * 1.15);
    rope.rotation.z = rx * 1.4;
    rope.rotation.x = -rz * 1.4;
    g.add(rope);
  });
  const burnerLight = new THREE.PointLight(0xffb703, 1.3, 3.2);
  burnerLight.position.y = 0.28;

  g.add(env, band, basket, flame, burnerLight);
  return g;
}

/**
 * Authentic EYEZMAZE GROW Island Concave-Flared Hand-Drawn Ridged Mountain Peak!
 * Sweeps outward gracefully from a craggy jagged crest with organic vertical ridge ribs
 * and bold black ink crease lines (matching the signature brown volcano/peak silhouette!).
 */
function buildFlaredPeakMesh(baseRadius: number, height: number, seed: number): THREE.Mesh {
  const segs = 14;
  const rings = 7;
  const pts: THREE.Vector2[] = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings; // 0 = base, 1 = apex
    // Concave volcanic/alpine flare curve: wide sweeping skirt -> slender jagged peak!
    const rad = baseRadius * Math.pow(1 - t, 1.38) + 0.055 * (1 - t * 0.45);
    pts.push(new THREE.Vector2(Math.max(0.02, rad), t * height));
  }
  const geo = new THREE.LatheGeometry(pts, segs);
  const nonIdx = geo.toNonIndexed();
  const pos = nonIdx.attributes.position;
  const colArr = new Float32Array(pos.count * 3);
  const warmMid = new THREE.Color(0xb67444);
  const warmLight = new THREE.Color(0xc98a58);
  const warmDark = new THREE.Color(0x93562d);

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const r0 = Math.hypot(vx, vz);
    const t = vy / Math.max(0.01, height);
    const ang = Math.atan2(vz, vx);
    if (r0 > 0.03) {
      // Organic fluted mountain ridges & craggy side spurs!
      const flute = 1 + 0.13 * Math.sin(ang * 5 + seed) * (1 - t * 0.45) + 0.06 * Math.cos(ang * 7 - seed);
      const nr = r0 * flute;
      pos.setX(i, (vx / r0) * nr);
      pos.setZ(i, (vz / r0) * nr);
    }
    // Smooth continuous vertical ridge shading by azimuth sector (ZERO checkerboard!)
    const sector = Math.floor((((ang + Math.PI) / (Math.PI * 2)) * segs + 0.5) % segs);
    const c = sector % 3 === 0 ? warmLight : sector % 3 === 1 ? warmMid : warmDark;
    colArr[i * 3] = c.r;
    colArr[i * 3 + 1] = c.g;
    colArr[i * 3 + 2] = c.b;
  }
  nonIdx.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
  nonIdx.computeVertexNormals();

  const mat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    gradientMap: getEyezmazeToonGradient(),
  });
  const mesh = new THREE.Mesh(nonIdx, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Hand-drawn vertical ridge ink creases ONLY (threshold 24° avoids horizontal ring lines!)
  addCliffCreaseLines(mesh, 24);
  return mesh;
}

function buildSnowMountains3D(fullHeight: boolean): THREE.Group {
  const g = new THREE.Group();
  const snowMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap: getEyezmazeToonGradient(),
  });

  const h1 = fullHeight ? 2.15 : 1.05;
  const r1 = fullHeight ? 1.12 : 0.76;
  const peak1 = buildFlaredPeakMesh(r1, h1, 0.7);
  g.add(peak1);

  if (fullHeight) {
    // Crisp scalloped cartoon snow cap sitting neatly on the upper flared summit
    const cap1 = new THREE.Mesh(new THREE.ConeGeometry(r1 * 0.30, h1 * 0.34, 12), snowMat);
    cap1.position.set(0, h1 * 0.84, 0);
    g.add(cap1);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), snowMat);
      puff.scale.set(1.15, 0.7, 1.15);
      puff.position.set(Math.cos(a) * r1 * 0.25, h1 * 0.69, Math.sin(a) * r1 * 0.25);
      g.add(puff);
    }

    const peak2 = buildFlaredPeakMesh(0.72, 1.38, 2.4);
    peak2.position.set(-0.92, 0, 0.25);
    const cap2 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.44, 10), snowMat);
    cap2.position.set(-0.92, 1.16, 0.25);
    g.add(peak2, cap2);
  }
  return g;
}

export default function GrowIsland3D({
  island,
  selectedBiome,
  selectedTripId,
  cameraFocusTripId,
  upgradeBurst = null,
  activeCombo,
  activeEnding,
  skyOverride,
  trainTierOverride = null,
  hybridMode,
  resetTrigger,
  captureSnapshotRef,
  onSelectBiome,
  onSelectTrip,
  onInteractOnky,
  onClickEmpty,
}: GrowIsland3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [hoverTip, setHoverTip] = useState<{
    icon: string;
    title: string;
    subtitle: string;
  } | null>(null);
  const hoveredBiomeRef = useRef<BiomeType | null>(null);
  const hoveredTripIdRef = useRef<string | null>(null);
  const hoveredOnkyIdxRef = useRef<number | null>(null);

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const modelsCacheRef = useRef<Record<string, THREE.Object3D>>({});
  const clayTexCacheRef = useRef<Record<string, THREE.Texture>>({});

  const terrainContainerRef = useRef<THREE.Group | null>(null);
  const decorGroupRef = useRef<THREE.Group | null>(null);
  const biomeGroupsRef = useRef<Record<BiomeType, THREE.Group> | null>(null);
  const tripModelsGroupRef = useRef<THREE.Group | null>(null);
  const tripSpringsRef = useRef<Record<string, { spring: SpringDamper; seenKey: string }>>({});
  const synergyGroupRef = useRef<THREE.Group | null>(null);
  const comboGroupRef = useRef<THREE.Group | null>(null);
  const endingGroupRef = useRef<THREE.Group | null>(null);

  // Smooth animated camera glide target (cancelled instantly when user grabs mouse!)
  const camGlideRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
  } | null>(null);

  const comboAnimRef = useRef<ComboAnimatedRefs>({
    coconutSled: null,
    iceSlideCurve: null,
    iceSplashPoint: null,
    jellyfish: [],
    origamiBoat: null,
    propPlane: null,
    parachuteBox: null,
    parachuteCanopy: null,
    filmCoasterCar: null,
    filmCoasterCurve: null,
  });

  // Real Physics Engine Instances (Collision World + Ballistic Particles + Spring Dampers)
  const collisionWorldRef = useRef<SpatialCollisionWorld>(new SpatialCollisionWorld());
  const particleSysRef = useRef<ClayParticleSystem | null>(null);
  const heartSysRef = useRef<FloatingHeartSystem | null>(null);
  const upBadgeSysRef = useRef<FloatingUpBadgeSystem | null>(null);
  const hasMountedTripsRef = useRef(false);
  const prevFamilyCountRef = useRef<number | null>(null);
  const prevRailTierRef = useRef<TrainTier | null>(null);
  const physicsStateRef = useRef({
    slideU: 0,
    paraY: 3.6,
    paraVy: 0,
    paraState: "falling" as "falling" | "landed",
    paraRestTimer: 0,
    paraSpring: new SpringDamper(1),
    rocketSmokeTimer: 0,
    trainSteamTimer: 0,
    trainBoostTimer: 0,
    trainPhase: 0.8,
    balloonBounceTimer: 0,
    boatBoostTimer: 0,
    boatPhase: 0,
    cloudShowerTimer: 0,
    cloudShowerOrigin: new THREE.Vector3(0, 6.2, -3.5),
    cloudDropAccum: 0,
    rainbowTimer: 0,
    onkyStuckTimer: 0,
    onkyLastCheckX: 0,
    onkyLastCheckZ: 0,
  });

  const endingAnimRef = useRef<SecretEndingRefs>({
    ufoGroup: null,
    rocketGroup: null,
    satellite: null,
    whaleGroup: null,
    bubbles: [],
    yearBalloon: null,
  });

  const dynamicRefs = useRef<{
    scene: THREE.Scene | null;
    trainLoco: THREE.Object3D | null;
    trainCar: THREE.Object3D | null;
    trainWheels: THREE.Mesh[];
    trainChimneyTip: THREE.Vector3 | null;
    trainHeadlampLight: THREE.PointLight | null;
    sailBoat: THREE.Object3D | null;
    balloon: THREE.Object3D | null;
    gondola: THREE.Object3D | null;
    vinylDisc: THREE.Mesh | null;
    armillaryRings: THREE.Mesh[];
    magicCarpet: THREE.Mesh | null;
    lighthouseBeam: THREE.Group | null;
    lighthouseBeamMat: THREE.MeshBasicMaterial | null;
    nightLights: THREE.PointLight[];
    waterfallDrops: THREE.Mesh[];
    oceanGeo: THREE.BufferGeometry | null;
    oceanMat: THREE.ShaderMaterial | null;
    oceanMesh: THREE.Mesh | null;
    isletGroup: THREE.Group | null;
    surroundingsGroup: THREE.Group | null;
    surroundingBobbers: THREE.Object3D[];
    surroundingOrbiters: THREE.Object3D[];
    desertMat: THREE.ShaderMaterial | null;
    skyEnv: SkyEnvironmentRefs | null;
    seagulls: SeagullRig[];
    firefliesGroup: THREE.Group | null;
    fireflies: THREE.Mesh[];
    ambientMotesGroup: THREE.Group | null;
    ambientMotes: THREE.Mesh[];
    lampHalosGroup: THREE.Group | null;
    foamRing1: THREE.Mesh | null;
    foamRing2: THREE.Mesh | null;
    sunLight: THREE.DirectionalLight | null;
    hemiLight: THREE.HemisphereLight | null;
    rimLight: THREE.DirectionalLight | null;
    oceanBounceLight: THREE.DirectionalLight | null;
    hoverRing: THREE.Mesh | null;
    hoverSpotLight: THREE.PointLight | null;
    dropTargetRing: THREE.Mesh | null;
    clickRipple: { mesh: THREE.Mesh; age: number; maxAge: number; active: boolean } | null;
    buildBeacon: {
      group: THREE.Group;
      ringMat: THREE.MeshBasicMaterial;
      beamMat: THREE.MeshBasicMaterial;
      age: number;
      maxAge: number;
      active: boolean;
    } | null;
    heroOnky: OnkyRig | null;
    partnerOnky: OnkyRig | null;
    kidA: OnkyRig | null;
    kidB: OnkyRig | null;
    heartMesh: THREE.Mesh | null;
    flashLight: THREE.PointLight | null;
    rainbowGroup: THREE.Group | null;
    paperPlanes: THREE.Group[];
    skyLanterns: THREE.Group[];
    propPlaneRoot: THREE.Group | null;
    propPlaneProp: THREE.Object3D | null;
    propPlanePuffs: THREE.Mesh[];
    miniUfoRoot: THREE.Group | null;
    miniUfoRing: THREE.Group | null;
    miniUfoBeam: THREE.Mesh | null;
    yearArrivalProgress: number;
  }>({
    scene: null,
    trainLoco: null,
    trainCar: null,
    trainWheels: [],
    trainChimneyTip: null,
    trainHeadlampLight: null,
    sailBoat: null,
    balloon: null,
    gondola: null,
    vinylDisc: null,
    armillaryRings: [],
    magicCarpet: null,
    lighthouseBeam: null,
    lighthouseBeamMat: null,
    nightLights: [],
    waterfallDrops: [],
    oceanGeo: null,
    oceanMat: null,
    oceanMesh: null,
    isletGroup: null,
    surroundingsGroup: null,
    surroundingBobbers: [],
    surroundingOrbiters: [],
    desertMat: null,
    skyEnv: null,
    seagulls: [],
    firefliesGroup: null,
    fireflies: [],
    ambientMotesGroup: null,
    ambientMotes: [],
    lampHalosGroup: null,
    foamRing1: null,
    foamRing2: null,
    sunLight: null,
    hemiLight: null,
    rimLight: null,
    oceanBounceLight: null,
    hoverRing: null,
    hoverSpotLight: null,
    dropTargetRing: null,
    clickRipple: null,
    buildBeacon: null,
    heroOnky: null,
    partnerOnky: null,
    kidA: null,
    kidB: null,
    heartMesh: null,
    flashLight: null,
    rainbowGroup: null,
    paperPlanes: [],
    skyLanterns: [],
    propPlaneRoot: null,
    propPlaneProp: null,
    propPlanePuffs: [],
    miniUfoRoot: null,
    miniUfoRing: null,
    miniUfoBeam: null,
    yearArrivalProgress: 1,
  });

  const springAnimRef = useRef<Record<BiomeType, { spring: SpringDamper; prevKey: string }>>({
    mountain: { spring: new SpringDamper(1), prevKey: "" },
    heritage: { spring: new SpringDamper(1), prevKey: "" },
    city: { spring: new SpringDamper(1), prevKey: "" },
    forest: { spring: new SpringDamper(1), prevKey: "" },
    coast: { spring: new SpringDamper(1), prevKey: "" },
    wonder: { spring: new SpringDamper(1), prevKey: "" },
  });

  const islandRef = useRef(island);
  islandRef.current = island;

  const trainTierOverrideRef = useRef<TrainTier | null>(trainTierOverride);
  trainTierOverrideRef.current = trainTierOverride;

  const onSelectBiomeRef = useRef(onSelectBiome);
  onSelectBiomeRef.current = onSelectBiome;

  const onSelectTripRef = useRef(onSelectTrip);
  onSelectTripRef.current = onSelectTrip;

  const onInteractOnkyRef = useRef(onInteractOnky);
  onInteractOnkyRef.current = onInteractOnky;

  const onClickEmptyRef = useRef(onClickEmpty);
  onClickEmptyRef.current = onClickEmpty;

  const effectiveSky = skyOverride === "auto" ? island.skyMode : skyOverride;

  const getOverviewCameraPose = () => {
    const el = mountRef.current;
    const w = el?.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 1200);
    const h = el?.clientHeight || (typeof window !== "undefined" ? window.innerHeight : 800);
    const isPortrait = w / Math.max(1, h) < 0.82;
    // Floating-Cloud extends asymmetrically east (Sky-Airship Pier + moored blimp) -> recentre framing on true world bounds!
    const shiftX = islandRef.current?.archetype === "floating-cloud" ? (isPortrait ? 0.62 : 0.32) : 0;
    return {
      isPortrait,
      pos: isPortrait
        ? new THREE.Vector3(shiftX, 14.4, 45.8)
        : new THREE.Vector3(shiftX, 8.55, 25.2),
      target: isPortrait
        ? new THREE.Vector3(shiftX, 1.46, 0.06)
        : new THREE.Vector3(shiftX, 1.38, -0.08),
    };
  };

  useEffect(() => {
    if (resetTrigger === 0 || !cameraRef.current || !controlsRef.current) return;
    const pose = getOverviewCameraPose();
    camGlideRef.current = {
      pos: pose.pos,
      target: pose.target,
    };
  }, [resetTrigger]);

  // Trigger Carry-Over Balloon landing arrival when switching years!
  const prevYearRef = useRef(island.year);
  useEffect(() => {
    if (prevYearRef.current !== island.year) {
      prevYearRef.current = island.year;
      dynamicRefs.current.yearArrivalProgress = 0;
    }
  }, [island.year]);

  // Cinematic Front-Facing Centered Camera Glide:
  // Always places the camera directly IN FRONT of the asset's front normal (sin(rotY), cos(rotY))
  // with the asset framed dead-center in the viewport, and gracefully pulls back to overview when closed!
  const prevFocusTripIdRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevFocusTripIdRef.current;
    prevFocusTripIdRef.current = cameraFocusTripId ?? null;

    if (cameraFocusTripId) {
      const placed = island.slotAllocation.byTripId[cameraFocusTripId];
      if (!placed) return;
      const { x, y, z, rotY } = placed.slot;
      const frontX = Math.sin(rotY || 0);
      const frontZ = Math.cos(rotY || 0);
      const { isPortrait } = getOverviewCameraPose();
      // On portrait phones, aim slightly LOWER so the 3D landmark projects cleanly into the UPPER
      // open showcase window (top ~50% of screen), completely unobstructed above the bottom photo card!
      const lookAt = new THREE.Vector3(x, y + (isPortrait ? -1.15 : 0.56), z);
      const horizDist = isPortrait ? 14.2 : 10.6;
      const elevY = isPortrait ? 4.4 : 4.8;
      const camPos = new THREE.Vector3(
        x + frontX * horizDist,
        y + elevY,
        z + frontZ * horizDist
      );
      camGlideRef.current = { pos: camPos, target: lookAt };

      // Hero Onky happily waves next to the focused landmark!
      if (dynamicRefs.current.heroOnky) {
        dynamicRefs.current.heroOnky.happyTimer = 1.65;
        if (dynamicRefs.current.heroOnky.grounded) {
          dynamicRefs.current.heroOnky.vy = 2.6;
          dynamicRefs.current.heroOnky.grounded = false;
        }
      }
    } else if (prev && !cameraFocusTripId) {
      // Photo card closed -> glide smoothly back to iconic EYEZMAZE panoramic framing!
      const pose = getOverviewCameraPose();
      camGlideRef.current = {
        pos: pose.pos,
        target: pose.target,
      };
    }
  }, [cameraFocusTripId, island.slotAllocation]);

  // Update Hero Onky target on specific model build/select (always resolved to a guaranteed reachable spot!)
  useEffect(() => {
    if (!dynamicRefs.current.heroOnky) return;
    if (selectedTripId) {
      const placed = island.slotAllocation.byTripId[selectedTripId];
      if (placed) {
        const [tx, , tz] = getOnkyVisitSpotForPlacedTrip(placed, island.archetype);
        const safe = collisionWorldRef.current.resolveClearSpot(tx, tz, 0.22, 0.04, false);
        const safeY = getTerrainHeight(safe.x, safe.z, island.archetype);
        dynamicRefs.current.heroOnky.target.set(safe.x, safeY, safe.z);
        if (dynamicRefs.current.flashLight) {
          dynamicRefs.current.flashLight.position.set(placed.slot.x, placed.slot.y + 0.85, placed.slot.z);
          dynamicRefs.current.flashLight.intensity = 4.8;
        }
        return;
      }
    }
    if (!selectedBiome) {
      // When planting finishes or photo card closes, return Hero Onky to the front family lawn (NEVER stranded near tracks!)
      const home = getIslandBlueprint(island.archetype).onkyHomeSpots[0];
      if (home) {
        dynamicRefs.current.heroOnky.target.set(home.x, 0.45, home.z);
      }
      return;
    }
    const [tx, , tz] = getIslandBlueprint(island.archetype).onkyBiomeSpots[selectedBiome];
    const safe = collisionWorldRef.current.resolveClearSpot(tx, tz, 0.22, 0.04, false);
    const safeY = getTerrainHeight(safe.x, safe.z, island.archetype);
    dynamicRefs.current.heroOnky.target.set(safe.x, safeY, safe.z);
    if (dynamicRefs.current.flashLight) {
      dynamicRefs.current.flashLight.position.set(safe.x, safeY + 0.65, safe.z);
      dynamicRefs.current.flashLight.intensity = 4.5;
    }
  }, [selectedTripId, selectedBiome, island.archetype, island.slotAllocation]);

  // Beat 2 Upgrade Celebration Burst: Pop 3D "UP!" badges right beside EVERY upgraded building/object + Onky cheers!
  useEffect(() => {
    if (!upgradeBurst || upgradeBurst.seq === 0) return;
    const {
      heroOnky,
      partnerOnky,
      kidA,
      kidB,
      trainLoco,
      propPlaneRoot,
      miniUfoRoot,
      buildBeacon,
      flashLight,
    } = dynamicRefs.current;
    const bp = getIslandBlueprint(island.archetype);

    const onkys = [heroOnky, partnerOnky, kidA, kidB];
    onkys.forEach((o, i) => {
      if (!o || !o.root.visible || o.isDragged) return;
      o.happyTimer = Math.max(o.happyTimer, 2.3);
      if (o.grounded) {
        o.vy = 2.3 + (i % 2) * 0.3;
        o.grounded = false;
        o.squash.impulse(8.5, 1);
      }
    });

    const resolveTargetPos = (t: UpgradeVisualTarget): THREE.Vector3 | null => {
      if (t.kind === "biome") {
        const latestInBiome = island.biomes[t.biome].trips[island.biomes[t.biome].trips.length - 1];
        const latestPlaced = latestInBiome ? island.slotAllocation.byTripId[latestInBiome.id] : null;
        if (t.biome === "mountain") {
          if (t.level === 2) {
            return new THREE.Vector3(bp.upgradeAnchors.chalet.x + 0.35, 1.85, bp.upgradeAnchors.chalet.z);
          }
          return new THREE.Vector3(bp.mountain.x + 0.55, bp.highland.topY + bp.mountain.height + 0.35, bp.mountain.z);
        }
        if (t.biome === "city" && t.level === 3) {
          return new THREE.Vector3(bp.upgradeAnchors.skyscraper.x + 0.42, 2.05, bp.upgradeAnchors.skyscraper.z);
        }
        if (t.biome === "forest") {
          const anchor = t.level === 3 ? bp.upgradeAnchors.vinyl : bp.upgradeAnchors.mushroom;
          return new THREE.Vector3(anchor.x + 0.35, 1.48, anchor.z);
        }
        if (t.biome === "coast" && t.level === 3) {
          return new THREE.Vector3(bp.slots.lighthouse.x + 0.38, 1.98, bp.slots.lighthouse.z);
        }
        if (t.biome === "wonder" && t.level === 3) {
          return new THREE.Vector3(bp.slots.wonder.x + 0.45, 2.48, bp.slots.wonder.z);
        }
        if (latestPlaced) {
          return new THREE.Vector3(latestPlaced.slot.x + 0.42, latestPlaced.slot.y + 1.38, latestPlaced.slot.z);
        }
        const [bx, by, bz] = bp.onkyBiomeSpots[t.biome];
        return new THREE.Vector3(bx + 0.3, by + 1.35, bz);
      }
      if (t.kind === "rail") {
        if (trainLoco) {
          return new THREE.Vector3(trainLoco.position.x, trainLoco.position.y + 1.05, trainLoco.position.z);
        }
        return new THREE.Vector3(0.4, 1.55, 1.25);
      }
      if (t.kind === "family") {
        const member = t.memberIndex === 1 ? partnerOnky : t.memberIndex === 2 ? kidA : kidB;
        if (member) {
          return new THREE.Vector3(member.pos.x + 0.35, member.pos.y + 1.12, member.pos.z);
        }
        return new THREE.Vector3(0.7, 1.55, 1.4);
      }
      if (t.kind === "rainbow") {
        return new THREE.Vector3(bp.mountain.x * 0.45 + 0.85, 2.7, bp.mountain.z - 0.15);
      }
      if (t.kind === "biplane") {
        if (propPlaneRoot) {
          return new THREE.Vector3(propPlaneRoot.position.x, propPlaneRoot.position.y + 0.62, propPlaneRoot.position.z);
        }
        return new THREE.Vector3(-2.4, 3.8, -0.8);
      }
      if (t.kind === "paperPlanes") {
        return new THREE.Vector3(1.1, 2.95, 0.15);
      }
      if (t.kind === "ufo") {
        if (miniUfoRoot) {
          return new THREE.Vector3(miniUfoRoot.position.x + 0.55, miniUfoRoot.position.y + 0.35, miniUfoRoot.position.z);
        }
        return new THREE.Vector3(0.8, 4.3, -0.5);
      }
      if (t.kind === "trip") {
        const placed = island.slotAllocation.byTripId[t.tripId];
        if (placed) {
          return new THREE.Vector3(placed.slot.x + 0.42, placed.slot.y + 1.38, placed.slot.z);
        }
      }
      return null;
    };

    // Smoothly fade previous turn's badges so rapid clicking never piles up overlapping UP! bubbles,
    // and emit at most 2 crisp well-separated 3D "UP!" badges clamped strictly below the top-center Polaroid card!
    upBadgeSysRef.current?.clearOld();
    const emittedPositions: THREE.Vector3[] = [];
    for (const target of upgradeBurst.targets) {
      if (emittedPositions.length >= 2) break;
      const rawPos = resolveTargetPos(target);
      if (!rawPos) continue;
      // Keep UP! badges strictly below y=1.88 (and nudged sideways away from x ∈ [-1.1, 1.1] when high)
      // so they NEVER collide behind the top-center Polaroid Photo Card!
      const pos = rawPos.clone();
      pos.y = Math.min(pos.y, 1.72);
      if (pos.y > 1.38 && Math.abs(pos.x) < 1.35) {
        pos.x = pos.x >= 0 ? 1.42 : -1.42;
      }
      // Keep UP! badges inside x ∈ [-2.45, 2.45] so they never overlap outer companion floating sky-islets!
      pos.x = THREE.MathUtils.clamp(pos.x, -2.45, 2.45);
      if (emittedPositions.some((ep) => Math.hypot(ep.x - pos.x, ep.z - pos.z) < 1.85)) {
        pos.x += pos.x >= 0 ? 0.95 : -0.95;
        pos.y = Math.max(1.18, pos.y - 0.34);
      }
      if (emittedPositions.some((ep) => ep.distanceTo(pos) < 1.55)) continue;
      emittedPositions.push(pos);
      const delay = (emittedPositions.length - 1) * 0.18;
      upBadgeSysRef.current?.emit(pos, delay);
      particleSysRef.current?.emitBurst(
        new THREE.Vector3(pos.x, Math.max(0.55, pos.y - 0.5), pos.z),
        10,
        0xffe44d,
        {
          speed: 1.9,
          upSpeed: 2.9,
          floorY: 0.45,
          bounce: 0.45,
          scale: 0.88,
          life: 0.95,
        }
      );
    }

    const primary = emittedPositions[0];
    const placed = selectedTripId ? island.slotAllocation.byTripId[selectedTripId] : null;
    const bx = primary ? primary.x : placed ? placed.slot.x : 0;
    const by = placed ? placed.slot.y : 0.65;
    const bz = primary ? primary.z : placed ? placed.slot.z : 0.3;

    if (buildBeacon && placed) {
      buildBeacon.group.position.set(placed.slot.x, placed.slot.y + 0.03, placed.slot.z);
      buildBeacon.group.visible = true;
      buildBeacon.age = 0;
      buildBeacon.maxAge = 2.0;
      buildBeacon.active = true;
    }
    if (flashLight) {
      flashLight.position.set(bx, by + 1.2, bz);
      flashLight.intensity = 6.0;
    }
  }, [upgradeBurst, selectedTripId, island]);

  // 1. Initialize Three.js Scene & Load 20 CC0 GLB Models + 6 Route-A Clay Sprites
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 740;
    const height = container.clientHeight || 500;

    const scene = new THREE.Scene();
    dynamicRefs.current.scene = scene;

    // Low-distortion 26° FOV Isometric-feel EYEZMAZE Diorama Camera (portrait-aware so mobile phones frame the whole island!)
    const initPose = getOverviewCameraPose();
    const camera = new THREE.PerspectiveCamera(26, width / height, 0.1, 240);
    camera.position.copy(initPose.pos);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    // Adaptive pixel ratio (cap 1.5x): razor-sharp cel edges while slashing OutlineEffect double-pass GPU fill-rate!
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    // Crisp PCFShadowMap matches EYEZMAZE cel shadows AND runs ~2x faster than PCFSoftShadowMap on Retina GPUs!
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    // True-to-palette Flash cel colors (no murky ACES desaturation!)
    renderer.toneMapping = THREE.LinearToneMapping;
    renderer.toneMappingExposure = 1.0;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Authentic EYEZMAZE GROW Island Bold Crisp Jet-Black Ink Outlines!
    const outlineEffect = new OutlineEffect(renderer, {
      defaultThickness: 0.0036,
      defaultColor: [0.06, 0.04, 0.03],
      defaultAlpha: 1.0,
      defaultKeepAlive: false,
    });
    outlineEffect.autoClear = true;
    outlineEffect.setSize(width, height);

    if (captureSnapshotRef) {
      captureSnapshotRef.current = () => {
        renderer.clear();
        outlineEffect.render(scene, camera);
        return renderer.domElement.toDataURL("image/png");
      };
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.rotateSpeed = 0.65;
    controls.zoomSpeed = 0.72;
    controls.enablePan = false;
    controls.minDistance = 8.5;
    controls.maxDistance = initPose.isPortrait ? 48.0 : 32.0;
    controls.minPolarAngle = 0.45;
    controls.maxPolarAngle = 1.24;
    controls.target.copy(initPose.target);
    controls.update();
    controlsRef.current = controls;

    // Never fight the user: cancel any active smooth camera glide & show crisp grabbing cursor ONLY while orbiting!
    let isOrbiting = false;
    const onControlsStart = () => {
      camGlideRef.current = null;
      isOrbiting = true;
      renderer.domElement.style.cursor = "grabbing";
    };
    const onControlsEnd = () => {
      isOrbiting = false;
      renderer.domElement.style.cursor = "";
    };
    controls.addEventListener("start", onControlsStart);
    controls.addEventListener("end", onControlsEnd);

    // Crystal-Clear 3D Sky Dome + Radiant Sun + Puffy White Summer Clouds (ZERO fog!)
    const skyEnv = buildClearSkyAndSun3D();
    scene.add(skyEnv.group);
    dynamicRefs.current.skyEnv = skyEnv;

    // Cute Translucent Cel-Shaded Mini Rainbow Arc (appears for 5.5s when clicking any sky cloud!)
    const rainbowGroup = new THREE.Group();
    const rbColors = [0xff6b6b, 0xffb347, 0xffe44d, 0x6ee7b7, 0x60a5fa, 0xa78bfa];
    rbColors.forEach((hex, idx) => {
      const r = 4.6 - idx * 0.16;
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.085, 8, 36, Math.PI),
        new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      rainbowGroup.add(arc);
    });
    rainbowGroup.position.set(0, 1.55, -3.4);
    rainbowGroup.visible = false;
    disableOutlineOnObject(rainbowGroup);
    scene.add(rainbowGroup);
    dynamicRefs.current.rainbowGroup = rainbowGroup;

    // 3 Soaring Cartoon Seagulls gliding inside the central sky corridor (NEVER touching flanking desktop Visa-Stamp columns!)
    const seagulls = [
      buildClaySeagull3D(4.6, 3.65, 0.26, 0.35),
      buildClaySeagull3D(5.1, 3.92, 0.22, 2.65),
      buildClaySeagull3D(4.3, 3.48, 0.29, 4.55),
    ];
    seagulls.forEach((sg) => {
      applyEyezmazeToonStyle(sg.group, 0.002);
      scene.add(sg.group);
    });
    dynamicRefs.current.seagulls = seagulls;

    // 14 Magical Golden Night Fireflies drifting above the central forest pond at sunset/night!
    const { group: ffGroup, flies } = buildNightFireflies3D();
    disableOutlineOnObject(ffGroup);
    scene.add(ffGroup);
    dynamicRefs.current.firefliesGroup = ffGroup;
    dynamicRefs.current.fireflies = flies;

    // 22 Archetype-Matched Micro-Atmosphere Motes (snowflakes / cloud wisps / blossom petals / aurora motes)
    const motesGroup = new THREE.Group();
    const motes: THREE.Mesh[] = [];
    const moteGeo = new THREE.SphereGeometry(0.044, 6, 6);
    for (let i = 0; i < 22; i++) {
      const mMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const m = new THREE.Mesh(moteGeo, mMat);
      const ang = (i / 22) * Math.PI * 2 + (i % 3) * 0.4;
      const rad = 1.1 + (i % 6) * 0.62;
      m.userData = {
        baseX: Math.cos(ang) * rad,
        baseY: 1.0 + (i % 5) * 0.72,
        baseZ: Math.sin(ang) * rad,
        phase: i * 1.13,
        speed: 0.42 + (i % 4) * 0.16,
      };
      m.position.set(m.userData.baseX, m.userData.baseY, m.userData.baseZ);
      motesGroup.add(m);
      motes.push(m);
    }
    disableOutlineOnObject(motesGroup);
    scene.add(motesGroup);
    dynamicRefs.current.ambientMotesGroup = motesGroup;
    dynamicRefs.current.ambientMotes = motes;

    // Warm Lantern Glow Halos around Street Lamps (automatically glow at Sunset & Aurora Night!)
    const lampHalosGroup = new THREE.Group();
    disableOutlineOnObject(lampHalosGroup);
    scene.add(lampHalosGroup);
    dynamicRefs.current.lampHalosGroup = lampHalosGroup;

    // Cozy Studio Ghibli × EYEZMAZE Afternoon Light Rig:
    // Warm honey-cream key sun + sky-blue shadow fill (luminous, never muddy!) + golden peach rim + sea bounce!
    const hemiLight = new THREE.HemisphereLight(0xd4f1ff, 0x7cb838, 0.94);
    scene.add(hemiLight);
    dynamicRefs.current.hemiLight = hemiLight;

    const sunLight = new THREE.DirectionalLight(0xfff1d2, 1.24);
    sunLight.position.set(9.5, 13.8, 8.8); // Pleasant 48° afternoon angle: compact, sculptural, cozy shadows!
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 36;
    const d = 6.8;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.035;
    sunLight.shadow.radius = 4.5; // Feather-soft cozy storybook shadow edges at 4x lower shadow VRAM!
    scene.add(sunLight);
    dynamicRefs.current.sunLight = sunLight;

    const rimLight = new THREE.DirectionalLight(0xffdfa8, 0.44); // Soft golden backlit rim halo!
    rimLight.position.set(-9, 7.5, -8.5);
    scene.add(rimLight);
    dynamicRefs.current.rimLight = rimLight;

    // Subtle turquoise ocean under-bounce lifting cliff shadows warmly
    const oceanBounceLight = new THREE.DirectionalLight(0x67e8f9, 0.28);
    oceanBounceLight.position.set(0.5, -4.5, 5.5);
    scene.add(oceanBounceLight);
    dynamicRefs.current.oceanBounceLight = oceanBounceLight;

    const flashLight = new THREE.PointLight(0xfffbeb, 0, 4.5);
    scene.add(flashLight);
    dynamicRefs.current.flashLight = flashLight;

    // Warm Village Night Lights
    const warmSpots: [number, number, number, number][] = [
      [2.65, 1.35, 0.2, 0xffd166],
      [-2.45, 1.1, 0.4, 0xff9f1c],
      [-1.38, 1.45, -1.1, 0xfef08a],
      [-1.0, 1.0, 2.55, 0xffb703],
    ];
    dynamicRefs.current.nightLights = warmSpots.map(([x, y, z, col]) => {
      const pl = new THREE.PointLight(col, 0, 5.2);
      pl.position.set(x, y, z);
      scene.add(pl);
      return pl;
    });

    // Crystal-Clear Opaque 3D Ocean with gentle Ref 3 EYEZMAZE Earth-horizon arc (~15% down from top, revealing cyan sky + clouds!)
    const oceanGeo = new THREE.PlaneGeometry(240, 240, 96, 96);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = createStylizedOceanMaterial();
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.y = -0.24;
    scene.add(ocean);
    dynamicRefs.current.oceanGeo = oceanGeo;
    dynamicRefs.current.oceanMat = oceanMat;
    dynamicRefs.current.oceanMesh = ocean;

    // Off-Island World Surroundings Container (Sky Cloud-Sea / Desert Dune-Sea / Polar Ice-Floes / Whale & Buoy!)
    const surroundingsGroup = new THREE.Group();
    scene.add(surroundingsGroup);
    dynamicRefs.current.surroundingsGroup = surroundingsGroup;

    // Dynamic Annual Terrain Container
    const terrainContainer = new THREE.Group();
    scene.add(terrainContainer);
    terrainContainerRef.current = terrainContainer;

    // Tiny-Glade Contextual Micro-Decor Container (Wildflowers, Warm Streetlamps, Beach Pebbles)
    const decorGroup = new THREE.Group();
    scene.add(decorGroup);
    decorGroupRef.current = decorGroup;

    // Whisper-soft Feathered Sunlight Glow under hovered landmark + Warm Gallery Spotlight (ZERO harsh 2D rings!)
    const sunlightHaloTex = createSoftGroundHaloTexture("sunlight");
    const hoverRing = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 1.75),
      new THREE.MeshBasicMaterial({
        map: sunlightHaloTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.visible = false;
    disableOutlineOnObject(hoverRing);
    scene.add(hoverRing);
    dynamicRefs.current.hoverRing = hoverRing;

    const hoverSpotLight = new THREE.PointLight(0xfff4cc, 0, 3.8, 1.8);
    scene.add(hoverSpotLight);
    dynamicRefs.current.hoverSpotLight = hoverSpotLight;

    // Organic Soft Contact Shadow + Cream Rim beneath dragged Onky (replaces harsh neon RTS donut!)
    const dropShadowTex = createSoftGroundHaloTexture("dropShadow");
    const dropTargetRing = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshBasicMaterial({
        map: dropShadowTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      })
    );
    dropTargetRing.rotation.x = -Math.PI / 2;
    dropTargetRing.visible = false;
    disableOutlineOnObject(dropTargetRing);
    scene.add(dropTargetRing);
    dynamicRefs.current.dropTargetRing = dropTargetRing;

    // Delicate Translucent Click Ripple (soft expanding tactile feedback on click/drop!)
    const rippleTex = createSoftGroundHaloTexture("ripple");
    const rippleMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 1.0),
      new THREE.MeshBasicMaterial({
        map: rippleTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    rippleMesh.rotation.x = -Math.PI / 2;
    rippleMesh.visible = false;
    disableOutlineOnObject(rippleMesh);
    scene.add(rippleMesh);
    const clickRippleState = { mesh: rippleMesh, age: 0, maxAge: 0.44, active: false };
    dynamicRefs.current.clickRipple = clickRippleState;

    const triggerClickRipple = (x: number, y: number, z: number, startScale = 0.45) => {
      clickRippleState.mesh.position.set(x, y + 0.03, z);
      clickRippleState.mesh.scale.setScalar(startScale);
      clickRippleState.mesh.visible = true;
      clickRippleState.age = 0;
      clickRippleState.active = true;
    };

    // Golden 3D Build Spotlight Ground Ring (pure ground-level warm halo — ZERO mid-air cylinder beam!)
    const buildBeaconGroup = new THREE.Group();
    const beaconRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe44d,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beaconRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.72, 32), beaconRingMat);
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.y = 0.025;
    const beaconBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfff3a1,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    buildBeaconGroup.add(beaconRing);
    buildBeaconGroup.visible = false;
    disableOutlineOnObject(buildBeaconGroup);
    scene.add(buildBeaconGroup);
    const buildBeaconState = {
      group: buildBeaconGroup,
      ringMat: beaconRingMat,
      beamMat: beaconBeamMat,
      age: 0,
      maxAge: 2.3,
      active: false,
    };
    dynamicRefs.current.buildBeacon = buildBeaconState;

    // Satellite Mini-Islet cleanly clear of expanded R=4.15 island!
    const isletGroup = new THREE.Group();
    isletGroup.position.set(5.95, -0.1, -1.15);
    const isletCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.78, 0.24, 24),
      new THREE.MeshStandardMaterial({ color: 0xa66d46, roughness: 0.84 })
    );
    const isletGrass = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x95db2e, roughness: 0.68 })
    );
    isletGrass.scale.set(1, 0.42, 1);
    isletGrass.position.y = 0.08;
    isletGroup.add(isletCliff, isletGrass);
    applyEyezmazeToonStyle(isletGroup, 0.0024);
    scene.add(isletGroup);
    dynamicRefs.current.isletGroup = isletGroup;

    // 3D Sculpted Floating Heart Particle System for Onky click & drag interactions!
    const heartSys = new FloatingHeartSystem();
    disableOutlineOnObject(heartSys.group);
    scene.add(heartSys.group);
    heartSysRef.current = heartSys;

    // Authentic EYEZMAZE 3D Floating "UP!" Sprites beside upgraded buildings & objects!
    const upBadgeSys = new FloatingUpBadgeSystem();
    disableOutlineOnObject(upBadgeSys.group);
    scene.add(upBadgeSys.group);
    upBadgeSysRef.current = upBadgeSys;

    // Authentic EYEZMAZE Onky Family: 2 Adults (Yellow + Pink) + 2 Little Kids (Peach + Sky-Blue) at MAX!
    const [adult1Spot, adult2Spot, kid1Spot, kid2Spot] = SCENE_LAYOUT.onkyHomeSpots;
    const heroOnky = buildFacelessOnky("相机小黄豆丁", 0xfff380, true, 1.0);
    heroOnky.pos.set(adult1Spot.x, 0.45, adult1Spot.z);
    heroOnky.target.copy(heroOnky.pos);
    heroOnky.root.position.copy(heroOnky.pos);
    heroOnky.root.rotation.y = 0.22;
    heroOnky.root.userData.onkyIdx = 0;
    scene.add(heroOnky.root);
    dynamicRefs.current.heroOnky = heroOnky;

    const partnerOnky = buildFacelessOnky("粉粉豆丁", 0xffadc6, false, 0.96);
    partnerOnky.pos.set(adult2Spot.x, 0.45, adult2Spot.z);
    partnerOnky.target.copy(partnerOnky.pos);
    partnerOnky.root.position.copy(partnerOnky.pos);
    partnerOnky.root.rotation.y = -0.26;
    partnerOnky.root.userData.onkyIdx = 1;
    scene.add(partnerOnky.root);
    dynamicRefs.current.partnerOnky = partnerOnky;

    const kidA = buildFacelessOnky("迷你橘豆丁", 0xffbe76, false, 0.68);
    kidA.pos.set(kid1Spot.x, 0.45, kid1Spot.z);
    kidA.target.copy(kidA.pos);
    kidA.root.position.copy(kidA.pos);
    kidA.root.rotation.y = 0.14;
    kidA.root.userData.onkyIdx = 2;
    scene.add(kidA.root);
    dynamicRefs.current.kidA = kidA;

    const kidB = buildFacelessOnky("迷你蓝豆丁", 0x7dd3fc, false, 0.62);
    kidB.pos.set(kid2Spot.x, 0.45, kid2Spot.z);
    kidB.target.copy(kidB.pos);
    kidB.root.position.copy(kidB.pos);
    kidB.root.rotation.y = -0.16;
    kidB.root.userData.onkyIdx = 3;
    scene.add(kidB.root);
    dynamicRefs.current.kidB = kidB;

    const allOnkys: OnkyRig[] = [heroOnky, partnerOnky, kidA, kidB];

    // Real 3D glossy floating heart between couple
    const heartMesh = new THREE.Mesh(
      createHeart3DGeometry(),
      new THREE.MeshPhysicalMaterial({
        color: 0xff4d8d,
        emissive: 0xe11d48,
        emissiveIntensity: 0.42,
        roughness: 0.22,
        clearcoat: 0.65,
      })
    );
    heartMesh.position.set(0.92, 1.28, 1.58);
    scene.add(heartMesh);
    dynamicRefs.current.heartMesh = heartMesh;

    // Layer Groups
    const biomeGroups = {} as Record<BiomeType, THREE.Group>;
    BIOME_ORDER.forEach((b) => {
      const g = new THREE.Group();
      g.userData.biome = b;
      scene.add(g);
      biomeGroups[b] = g;
    });
    biomeGroupsRef.current = biomeGroups;

    // Dedicated Per-Trip 3D Models Layer (up to 12 collision-audited slots, individually hoverable & clickable!)
    const tripModelsGroup = new THREE.Group();
    scene.add(tripModelsGroup);
    tripModelsGroupRef.current = tripModelsGroup;

    const synergyGroup = new THREE.Group();
    scene.add(synergyGroup);
    synergyGroupRef.current = synergyGroup;

    const comboGroup = new THREE.Group();
    scene.add(comboGroup);
    comboGroupRef.current = comboGroup;

    const endingGroup = new THREE.Group();
    scene.add(endingGroup);
    endingGroupRef.current = endingGroup;

    // Ballistic 3D Clay Particle System (Dust puffs, water splashes, rocket smoke)
    const particleSys = new ClayParticleSystem();
    scene.add(particleSys.group);
    particleSysRef.current = particleSys;

    // Load 20 CC0 GLB Models + 6 Route-A Clay Sprites
    const loader = new GLTFLoader();
    const texLoader = new THREE.TextureLoader();
    const entries = Object.entries(CC0_MODELS);
    const clayEntries = CLAY_LANDMARK_ORDER.map((id) => [id, CLAY_LANDMARKS[id].url] as const);
    let loadedCount = 0;
    const totalToLoad = entries.length + clayEntries.length;

    const markLoaded = () => {
      loadedCount++;
      if (loadedCount === totalToLoad) setModelsLoaded(true);
    };

    clayEntries.forEach(([id, url]) => {
      texLoader.load(
        withBasePath(url),
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          clayTexCacheRef.current[id] = tex;
          markLoaded();
        },
        undefined,
        markLoaded
      );
    });

    entries.forEach(([key, url]) => {
      loader.load(
        withBasePath(url),
        (gltf) => {
          modelsCacheRef.current[key] = gltf.scene;
          if (key === "palm") {
            const palm = normalizeModel(gltf.scene, 1.25);
            palm.position.set(-0.15, 0.25, 0);
            applyEyezmazeToonStyle(palm, 0.0022);
            isletGroup.add(palm);
          }
          if (key === "chest") {
            const chest = normalizeModel(gltf.scene, 0.32);
            chest.position.set(0.26, 0.26, 0.14);
            chest.rotation.y = -0.5;
            applyEyezmazeToonStyle(chest, 0.002);
            isletGroup.add(chest);
          }
          markLoaded();
        },
        undefined,
        markLoaded
      );
    });

    // Interactive Click, Drag-and-Drop & Love-Heart Raycasting for Onkys + Landmarks!
    const raycaster = new THREE.Raycaster();
    const pointerDown = { x: 0, y: 0 };
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.35);
    const dragHitPt = new THREE.Vector3();
    let activeDragOnky: OnkyRig | null = null;
    let didDragMove = false;
    let dragHeartCooldown = 0;

    const getNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      return new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
    };

    const raycastOnky = (ndc: THREE.Vector2): OnkyRig | null => {
      raycaster.setFromCamera(ndc, camera);
      const visibleRoots = allOnkys.filter((o) => o.root.visible).map((o) => o.root);
      const hits = raycaster.intersectObjects(visibleRoots, true);
      if (hits.length === 0) return null;
      let obj: THREE.Object3D | null = hits[0].object;
      while (obj) {
        if (typeof obj.userData?.onkyIdx === "number") {
          return allOnkys[obj.userData.onkyIdx] || null;
        }
        obj = obj.parent;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDown.x = e.clientX;
      pointerDown.y = e.clientY;
      didDragMove = false;

      const hitOnky = raycastOnky(getNdc(e));
      if (hitOnky) {
        activeDragOnky = hitOnky;
        controls.enabled = false; // Give drag control to the picked-up clay Onky!
        dragPlane.constant = -(hitOnky.pos.y + 0.85);
        hitOnky.squash.impulse(6.2, 1);
        renderer.domElement.style.cursor = "grabbing";
      }
    };

    let lastHoverRaycastMs = 0;

    const onPointerMove = (e: PointerEvent) => {
      const ndc = getNdc(e);
      if (activeDragOnky) {
        const moveDist = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
        if (moveDist > 6) {
          didDragMove = true;
          activeDragOnky.isDragged = true;
          activeDragOnky.grounded = false;
          raycaster.setFromCamera(ndc, camera);
          if (raycaster.ray.intersectPlane(dragPlane, dragHitPt)) {
            // Keep dragged Onky safely over the island (clamped to R <= 3.72)
            const r = Math.hypot(dragHitPt.x, dragHitPt.z);
            let nx = dragHitPt.x;
            let nz = dragHitPt.z;
            if (r > 3.72) {
              nx = (nx / r) * 3.72;
              nz = (nz / r) * 3.72;
            }
            const vx = nx - activeDragOnky.pos.x;
            const vz = nz - activeDragOnky.pos.z;
            activeDragOnky.dragTiltZ = THREE.MathUtils.clamp(-vx * 2.4, -0.55, 0.55);
            activeDragOnky.dragTiltX = THREE.MathUtils.clamp(vz * 2.4, -0.55, 0.55);
            activeDragOnky.pos.x += vx * 0.42;
            activeDragOnky.pos.z += vz * 0.42;
            const groundBelow = getTerrainHeight(
              activeDragOnky.pos.x,
              activeDragOnky.pos.z,
              islandRef.current.archetype
            );
            activeDragOnky.pos.y += (groundBelow + 0.95 - activeDragOnky.pos.y) * 0.32;
            activeDragOnky.target.set(activeDragOnky.pos.x, groundBelow, activeDragOnky.pos.z);

            // Project exact collision-safe landing indicator ring onto the ground below!
            if (dynamicRefs.current.dropTargetRing) {
              const safeDrop = collisionWorldRef.current.resolveClearSpot(
                activeDragOnky.pos.x,
                activeDragOnky.pos.z,
                0.26,
                0.1
              );
              const safeY = getTerrainHeight(safeDrop.x, safeDrop.z, islandRef.current.archetype);
              dynamicRefs.current.dropTargetRing.visible = true;
              dynamicRefs.current.dropTargetRing.position.set(safeDrop.x, safeY + 0.035, safeDrop.z);
            }

            if (dragHeartCooldown <= 0) {
              dragHeartCooldown = 0.28;
              heartSys.emit(
                new THREE.Vector3(activeDragOnky.pos.x, activeDragOnky.pos.y + 0.65, activeDragOnky.pos.z),
                1
              );
            }
          }
        }
        return;
      }

      // Skip hover raycasting while orbiting camera so dragging stays 100% butter-smooth!
      if (isOrbiting) return;

      // Throttle hover raycasts to ~22Hz (45ms) so 120Hz trackpads don't burn CPU on redundant scene intersections!
      const nowPerf = performance.now();
      if (nowPerf - lastHoverRaycastMs < 45) return;
      lastHoverRaycastMs = nowPerf;

      // Hover detection: Onkys (grab cursor + perk-up!) OR Biome Landmarks (pointer cursor + soft clay lift & sunlight!)
      const hoveredOnky = raycastOnky(ndc);
      if (hoveredOnky) {
        renderer.domElement.style.cursor = "grab";
        hoveredBiomeRef.current = null;
        hoveredOnkyIdxRef.current = (hoveredOnky.root.userData.onkyIdx as number) ?? null;
        setHoverTip((prev) =>
          prev?.title === hoveredOnky.name
            ? prev
            : {
                icon: "💛",
                title: hoveredOnky.name,
                subtitle: "轻点冒爱心 · 拖住可抱起换位置",
              }
        );
        return;
      }
      hoveredOnkyIdxRef.current = null;

      raycaster.setFromCamera(ndc, camera);
      // 1. Check INDIVIDUAL 3D trip models FIRST (click/hover specific model, NOT whole biome!)
      const tHits = raycaster.intersectObjects(tripModelsGroup.children, true);
      if (tHits.length > 0) {
        let obj: THREE.Object3D | null = tHits[0].object;
        let foundTripId: string | null = null;
        let foundBiome: BiomeType | null = null;
        while (obj) {
          if (obj.userData && obj.userData.tripId) {
            foundTripId = obj.userData.tripId as string;
            foundBiome = (obj.userData.biome as BiomeType) || null;
            break;
          }
          obj = obj.parent;
        }
        if (foundTripId) {
          const placed = islandRef.current.slotAllocation.byTripId[foundTripId];
          if (placed) {
            renderer.domElement.style.cursor = "pointer";
            hoveredTripIdRef.current = foundTripId;
            hoveredBiomeRef.current = null;
            const bm = getBiomeDisplayMeta(placed.trip.biome, islandRef.current.archetype);
            const nextTitle = placed.trip.title;
            setHoverTip((prev) =>
              prev?.title === nextTitle
                ? prev
                : {
                    icon: bm.icon,
                    title: nextTitle,
                    subtitle: `${placed.trip.date} · ${placed.trip.location} · 点击看原图 · 双击聚焦`,
                  }
            );
            return;
          }
        }
      }
      hoveredTripIdRef.current = null;

      // 2. Fallback: ambient biome scenery (mountain cone, lighthouse, dock, pond)
      const bHits = raycaster.intersectObjects(Object.values(biomeGroups), true);
      if (bHits.length > 0) {
        let obj: THREE.Object3D | null = bHits[0].object;
        let foundBiome: BiomeType | null = null;
        while (obj) {
          if (obj.userData && obj.userData.biome) {
            foundBiome = obj.userData.biome as BiomeType;
            break;
          }
          obj = obj.parent;
        }
        if (foundBiome) {
          renderer.domElement.style.cursor = "pointer";
          hoveredBiomeRef.current = foundBiome;
          const bState = islandRef.current.biomes[foundBiome];
          const latest = bState.trips[bState.trips.length - 1];
          const bm = getBiomeDisplayMeta(foundBiome, islandRef.current.archetype);
          const nextTitle = latest ? `${bm.short} · ${latest.title}` : bm.short;
          setHoverTip((prev) =>
            prev?.title === nextTitle
              ? prev
              : {
                  icon: bm.icon,
                  title: nextTitle,
                  subtitle: latest ? `点击查看本区 ${bState.trips.length} 站原图 · 双击聚焦` : "点击点亮这片地貌",
                }
          );
          return;
        }
      }

      renderer.domElement.style.cursor = "";
      hoveredBiomeRef.current = null;
      hoveredTripIdRef.current = null;
      setHoverTip((prev) => (prev === null ? prev : null));
    };

    const onPointerUp = (e: PointerEvent) => {
      if (activeDragOnky) {
        const o = activeDragOnky;
        activeDragOnky = null;
        controls.enabled = true;
        renderer.domElement.style.cursor = "";
        if (dynamicRefs.current.dropTargetRing) {
          dynamicRefs.current.dropTargetRing.visible = false;
        }

        if (!didDragMove) {
          // CLICK INTERACTION: Joyful bounce jump + arm wave + burst of 3D floating hearts!
          o.vy = 4.2;
          o.grounded = false;
          o.happyTimer = 1.65;
          o.squash.impulse(8.2, 1);
          growSound.playPop();
          heartSys.emit(new THREE.Vector3(o.pos.x, o.pos.y + 0.72, o.pos.z), 5);
          onInteractOnkyRef.current?.(
            `💕 ${o.name}开心地蹦了起来，头顶冒出一串小红心~（试试按住拖动它放到别处！）`
          );
        } else {
          // DRAG & DROP INTERACTION: Resolve non-clipping landing spot + gravity drop + reunion hearts!
          o.isDragged = false;
          o.vy = 0;
          o.grounded = false;
          const clear = collisionWorldRef.current.resolveClearSpot(o.pos.x, o.pos.z, 0.26, 0.1);
          const gy = getTerrainHeight(clear.x, clear.z, islandRef.current.archetype);
          o.pos.x = clear.x;
          o.pos.z = clear.z;
          o.target.set(clear.x, gy, clear.z);
          o.happyTimer = 1.4;
          triggerClickRipple(clear.x, gy, clear.z, 0.35);
          growSound.playLevelUp();

          // Easter egg: dropping an Onky next to a friend triggers a double heart shower!
          let buddyHit: OnkyRig | null = null;
          for (const other of allOnkys) {
            if (other !== o && other.root.visible) {
              if (Math.hypot(other.pos.x - clear.x, other.pos.z - clear.z) < 1.15) {
                buddyHit = other;
                break;
              }
            }
          }
          if (buddyHit) {
            buddyHit.vy = 3.8;
            buddyHit.grounded = false;
            buddyHit.happyTimer = 1.8;
            buddyHit.squash.impulse(7.5, 1);
            heartSys.emit(new THREE.Vector3(clear.x, gy + 0.8, clear.z), 7);
            onInteractOnkyRef.current?.(
              `💖 ${o.name}和${buddyHit.name}贴贴抱团，开心得冒出一大串爱心！`
            );
          } else {
            // Check if dropped right next to any biome landmark -> auto-snap photo & open its card!
            let nearBiome: BiomeType | null = null;
            let bestDist = 1.18;
            for (const b of BIOME_ORDER) {
              const [bx, , bz] = ONKY_SPOTS_3D[b];
              const d = Math.hypot(clear.x - bx, clear.z - bz);
              if (d < bestDist && islandRef.current.biomes[b].trips.length > 0) {
                bestDist = d;
                nearBiome = b;
              }
            }
            heartSys.emit(new THREE.Vector3(clear.x, gy + 0.75, clear.z), 4);
            if (nearBiome) {
              onSelectBiomeRef.current(nearBiome);
              onInteractOnkyRef.current?.(
                `📸 ${o.name}在「${BIOMES[nearBiome].short}」前摆好姿势打卡，为你翻开旅行原图！`
              );
            } else {
              onInteractOnkyRef.current?.(
                `💛 你把${o.name}轻放在了新位置，它开心地冒出小红心！`
              );
            }
          }
        }
        return;
      }

      if (Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y) > 6) return;
      raycaster.setFromCamera(getNdc(e), camera);
      // 1. Click SPECIFIC 3D trip model FIRST!
      const tHits = raycaster.intersectObjects(tripModelsGroup.children, true);
      if (tHits.length > 0) {
        let obj: THREE.Object3D | null = tHits[0].object;
        while (obj) {
          if (obj.userData && obj.userData.tripId) {
            const clickedTripId = obj.userData.tripId as string;
            const placed = islandRef.current.slotAllocation.byTripId[clickedTripId];
            if (placed) {
              triggerClickRipple(placed.slot.x, placed.slot.y + 0.02, placed.slot.z, 0.58);
              if (onSelectTripRef.current) {
                onSelectTripRef.current(clickedTripId, placed.trip.biome);
              } else {
                onSelectBiomeRef.current(placed.trip.biome);
              }
              return;
            }
          }
          obj = obj.parent;
        }
      }
      // 2. Fallback: click ambient biome scenery
      const hits = raycaster.intersectObjects(Object.values(biomeGroups), true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj) {
          if (obj.userData && obj.userData.biome) {
            const clickedBiome = obj.userData.biome as BiomeType;
            const anchor = BIOME_RING_ANCHORS[clickedBiome];
            triggerClickRipple(anchor.x, anchor.y, anchor.z, 0.65);
            onSelectBiomeRef.current(clickedBiome);
            return;
          }
          obj = obj.parent;
        }
      }

      // 3. EYEZMAZE Living Toy Easter Eggs (Click train / balloon / boat / gondola / cloud / sun / open grass!)
      const toyTargets: Array<{ obj: THREE.Object3D; kind: "train" | "balloon" | "boat" | "gondola" | "orbiter" }> = [];
      if (dynamicRefs.current.trainLoco?.visible) toyTargets.push({ obj: dynamicRefs.current.trainLoco, kind: "train" });
      if (dynamicRefs.current.trainCar?.visible) toyTargets.push({ obj: dynamicRefs.current.trainCar, kind: "train" });
      if (dynamicRefs.current.balloon?.visible) toyTargets.push({ obj: dynamicRefs.current.balloon, kind: "balloon" });
      if (dynamicRefs.current.sailBoat?.visible) toyTargets.push({ obj: dynamicRefs.current.sailBoat, kind: "boat" });
      if (dynamicRefs.current.gondola?.visible) toyTargets.push({ obj: dynamicRefs.current.gondola, kind: "gondola" });
      for (const orb of dynamicRefs.current.surroundingOrbiters) {
        if (orb.visible) toyTargets.push({ obj: orb, kind: "orbiter" });
      }
      if (toyTargets.length > 0) {
        const toyHits = raycaster.intersectObjects(toyTargets.map((t) => t.obj), true);
        if (toyHits.length > 0) {
          const hitPt = toyHits[0].point.clone();
          let matchedKind: "train" | "balloon" | "boat" | "gondola" | "orbiter" = "balloon";
          for (const t of toyTargets) {
            let cur: THREE.Object3D | null = toyHits[0].object;
            while (cur) {
              if (cur === t.obj) {
                matchedKind = t.kind;
                break;
              }
              cur = cur.parent;
            }
          }
          if (matchedKind === "train") {
            physicsStateRef.current.trainBoostTimer = 3.2;
            growSound.playWhistle();
            particleSys.emitBurst(hitPt.clone().add(new THREE.Vector3(0, 0.45, 0)), 10, 0xffe44d, {
              speed: 1.4,
              upSpeed: 2.3,
              gravity: 3.2,
              scale: 0.72,
              life: 0.85,
            });
            onInteractOnkyRef.current?.("🚂 呜呜~ 小火车拉响汽笛全速冲刺啦！");
            return;
          }
          if (matchedKind === "boat") {
            physicsStateRef.current.boatBoostTimer = 3.0;
            growSound.playWhistle();
            particleSys.emitBurst(hitPt.clone().add(new THREE.Vector3(0, 0.2, 0)), 10, 0xe0f7ff, {
              speed: 1.5,
              upSpeed: 1.9,
              gravity: 4.0,
              scale: 0.65,
              life: 0.75,
            });
            onInteractOnkyRef.current?.("⛵ 小帆船乘风破浪加速巡航~");
            return;
          }
          physicsStateRef.current.balloonBounceTimer = 2.6;
          growSound.playWhistle();
          [0xff6b9d, 0xffe44d, 0x7dd3fc].forEach((c) => {
            particleSys.emitBurst(hitPt.clone(), 4, c, {
              speed: 1.6,
              upSpeed: 1.8,
              gravity: 2.4,
              scale: 0.68,
              life: 0.95,
            });
          });
          onInteractOnkyRef.current?.(
            matchedKind === "gondola"
              ? "🚡 缆车开心晃了晃，撒下一串彩虹星星！"
              : matchedKind === "orbiter"
              ? "✨ 岛外巡游小伙伴开心地向你打了个招呼~"
              : "🎈 热气球欢快转了一圈，洒下彩虹星星糖！"
          );
          return;
        }
      }

      // 3b. Click Sky Clouds -> Pastel petal shower + Mini Rainbow Arc! / Click Sun -> Golden Sparkle!
      if (dynamicRefs.current.skyEnv) {
        const visClouds = dynamicRefs.current.skyEnv.clouds.filter((c) => c.visible);
        if (visClouds.length > 0) {
          const cloudHits = raycaster.intersectObjects(visClouds, true);
          if (cloudHits.length > 0) {
            const cPos = cloudHits[0].point.clone();
            physicsStateRef.current.cloudShowerTimer = 3.5;
            physicsStateRef.current.rainbowTimer = 5.5;
            physicsStateRef.current.cloudShowerOrigin.set(
              THREE.MathUtils.clamp(cPos.x * 0.22, -2.6, 2.6),
              4.6,
              THREE.MathUtils.clamp(cPos.z * 0.14, -2.0, 2.0)
            );
            growSound.playCloudRain();
            [0xffb3c6, 0x93c5fd, 0xfef08a].forEach((c) => {
              particleSys.emitBurst(physicsStateRef.current.cloudShowerOrigin.clone(), 5, c, {
                speed: 1.5,
                upSpeed: 0.5,
                gravity: 2.6,
                scale: 0.62,
                life: 1.3,
              });
            });
            onInteractOnkyRef.current?.("☁️ 轻轻戳了一下云朵，下起彩虹花瓣小雨，天边弯出小彩虹~");
            return;
          }
        }
        if (dynamicRefs.current.skyEnv.sunGroup.visible) {
          const sunHits = raycaster.intersectObjects([dynamicRefs.current.skyEnv.sunGroup], true);
          if (sunHits.length > 0) {
            growSound.playLevelUp();
            if (dynamicRefs.current.flashLight) {
              dynamicRefs.current.flashLight.position.set(0, 4.5, 0);
              dynamicRefs.current.flashLight.intensity = 6.0;
            }
            particleSys.emitBurst(new THREE.Vector3(0, 4.0, -1.2), 12, 0xffe44d, {
              speed: 2.0,
              upSpeed: 1.2,
              gravity: 1.8,
              scale: 0.72,
              life: 1.1,
            });
            onInteractOnkyRef.current?.("☀️ 太阳公公打了个哈欠，整座小岛暖洋洋的~");
            return;
          }
        }
      }

      // 3c. Click Open Island Grass -> Close photo card & Hero Onky happily trots over to explore!
      if (terrainContainerRef.current) {
        const gHits = raycaster.intersectObjects(terrainContainerRef.current.children, true);
        if (gHits.length > 0) {
          const gp = gHits[0].point;
          if (Math.hypot(gp.x, gp.z) < 4.35 && gp.y > 0.12) {
            onClickEmptyRef.current?.();
            const safeSpot = collisionWorldRef.current.resolveClearSpot(gp.x, gp.z, 0.26, 0.08);
            const gy = getTerrainHeight(safeSpot.x, safeSpot.z, islandRef.current.archetype);
            if (dynamicRefs.current.heroOnky) {
              dynamicRefs.current.heroOnky.target.set(safeSpot.x, gy, safeSpot.z);
              dynamicRefs.current.heroOnky.happyTimer = 1.25;
            }
            triggerClickRipple(safeSpot.x, gy, safeSpot.z, 0.34);
            growSound.playFootstepBoop();
            particleSys.emitBurst(new THREE.Vector3(safeSpot.x, gy + 0.08, safeSpot.z), 5, 0xbef264, {
              speed: 0.9,
              upSpeed: 1.5,
              floorY: gy,
              scale: 0.5,
              life: 0.55,
            });
            onInteractOnkyRef.current?.("🐾 小黄人好奇地屁颠屁颠跑过去瞧了瞧 ♪");
            return;
          }
        }
      }

      onClickEmptyRef.current?.();
    };

    // Double-click landmark -> smooth camera focus glide; Double-click ocean -> smooth camera reset!
    const BIOME_RING_ANCHORS: Record<BiomeType, { x: number; y: number; z: number; scale: number }> = {
      mountain: { x: 0.25, y: 1.15, z: -1.58, scale: 1.38 },
      heritage: { x: -3.22, y: 0.48, z: 0.08, scale: 1.05 },
      city: { x: 3.22, y: 0.48, z: -0.05, scale: 1.08 },
      forest: { x: -0.08, y: 0.48, z: 0.35, scale: 1.18 },
      coast: { x: -1.5, y: 0.48, z: 2.82, scale: 1.02 },
      wonder: { x: -1.48, y: 1.15, z: -1.48, scale: 0.98 },
    };

    const onDoubleClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      // Double-click any Onky -> Family Photo Pose (all visible Onkys jump, wave & burst hearts!)
      const dblOnky = raycastOnky(ndc);
      if (dblOnky) {
        allOnkys.forEach((o, i) => {
          if (!o.root.visible) return;
          o.vy = 4.1 + (i % 2) * 0.35;
          o.grounded = false;
          o.happyTimer = 3.2;
          o.squash.impulse(8.5, 1);
          o.root.rotation.y = 0; // Face camera for family portrait!
          heartSys.emit(new THREE.Vector3(o.pos.x, o.pos.y + 0.78, o.pos.z), 4);
        });
        growSound.playMaxFanfare();
        onInteractOnkyRef.current?.("📸 小人一家集结挥手比耶！快点右上角📷拍一张全家福明信片吧~");
        return;
      }

      raycaster.setFromCamera(ndc, camera);
      const tHits = raycaster.intersectObjects(tripModelsGroup.children, true);
      if (tHits.length > 0) {
        let obj: THREE.Object3D | null = tHits[0].object;
        while (obj) {
          if (obj.userData && obj.userData.tripId) {
            const clickedTripId = obj.userData.tripId as string;
            const placed = islandRef.current.slotAllocation.byTripId[clickedTripId];
            if (placed) {
              const { x, y, z, rotY } = placed.slot;
              const frontX = Math.sin(rotY || 0);
              const frontZ = Math.cos(rotY || 0);
              camGlideRef.current = {
                pos: new THREE.Vector3(x + frontX * 10.6, y + 4.8, z + frontZ * 10.6),
                target: new THREE.Vector3(x, y + 0.56, z),
              };
              if (onSelectTripRef.current) {
                onSelectTripRef.current(clickedTripId, placed.trip.biome);
              } else {
                onSelectBiomeRef.current(placed.trip.biome);
              }
              return;
            }
          }
          obj = obj.parent;
        }
      }
      const hits = raycaster.intersectObjects(Object.values(biomeGroups), true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj) {
          if (obj.userData && obj.userData.biome) {
            const b = obj.userData.biome as BiomeType;
            const anchor = BIOME_RING_ANCHORS[b];
            // Always frame the front/south face of the focused district centered cleanly!
            const frontX = Math.sin(anchor.x * 0.14);
            const frontZ = Math.cos(anchor.x * 0.14);
            camGlideRef.current = {
              pos: new THREE.Vector3(anchor.x + frontX * 11.4, anchor.y + 5.1, anchor.z + frontZ * 11.4),
              target: new THREE.Vector3(anchor.x, anchor.y + 0.55, anchor.z),
            };
            onSelectBiomeRef.current(b);
            return;
          }
          obj = obj.parent;
        }
      } else {
        // Double-click empty ocean -> smooth glide back to EYEZMAZE isometric diorama framing!
        const pose = getOverviewCameraPose();
        camGlideRef.current = {
          pos: pose.pos,
          target: pose.target,
        };
      }
    };

    // Safety release if pointer is cancelled or window loses focus mid-drag
    const onSafeDragAbort = () => {
      if (!activeDragOnky) return;
      const o = activeDragOnky;
      activeDragOnky = null;
      o.isDragged = false;
      o.grounded = false;
      o.vy = 0;
      controls.enabled = true;
      renderer.domElement.style.cursor = "";
      if (dynamicRefs.current.dropTargetRing) {
        dynamicRefs.current.dropTargetRing.visible = false;
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("dblclick", onDoubleClick);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onSafeDragAbort);
    window.addEventListener("blur", onSafeDragAbort);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 740;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      outlineEffect.setSize(w, h);
    });
    ro.observe(container);

    // 60FPS Real Physics & Living Diorama Animation Loop
    let rafId = 0;
    let time = 0;
    let lastTs = performance.now();
    let frameCount = 0;
    let lastParticleChildCount = 0;
    const _hoverPosScratch = new THREE.Vector3();
    const _spotPosScratch = new THREE.Vector3();

    const animate = (nowTs: number) => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        lastTs = nowTs;
        rafId = requestAnimationFrame(animate);
        return;
      }
      const dt = Math.min(0.04, Math.max(0.004, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      time += dt;

      // Smooth exponential camera focus/reset glide (auto-completes cleanly & yields to user drag!)
      if (camGlideRef.current) {
        const alpha = 1 - Math.exp(-6.8 * dt);
        camera.position.lerp(camGlideRef.current.pos, alpha);
        controls.target.lerp(camGlideRef.current.target, alpha);
        if (
          camera.position.distanceTo(camGlideRef.current.pos) < 0.04 &&
          controls.target.distanceTo(camGlideRef.current.target) < 0.03
        ) {
          camera.position.copy(camGlideRef.current.pos);
          controls.target.copy(camGlideRef.current.target);
          camGlideRef.current = null;
        }
      }
      controls.update();

      // Update Whisper-Soft Sunlight Halo, Gallery Spotlight, Drop Shadow & Click Ripple!
      if (dynamicRefs.current.hoverRing && dynamicRefs.current.hoverSpotLight) {
        const ht = hoveredTripIdRef.current;
        const hb = hoveredBiomeRef.current;
        const haloMat = dynamicRefs.current.hoverRing.material as THREE.MeshBasicMaterial;
        const placedHover = ht ? islandRef.current.slotAllocation.byTripId[ht] : null;
        const anchor = placedHover
          ? {
              x: placedHover.slot.x,
              y: placedHover.slot.y + 0.03,
              z: placedHover.slot.z,
              scale: Math.max(0.85, placedHover.slot.radius * 1.85),
            }
          : hb
          ? BIOME_RING_ANCHORS[hb]
          : null;

        if (anchor && !activeDragOnky && !isOrbiting) {
          dynamicRefs.current.hoverRing.visible = true;
          _hoverPosScratch.set(anchor.x, anchor.y + 0.012, anchor.z);
          dynamicRefs.current.hoverRing.position.lerp(
            _hoverPosScratch,
            1 - Math.exp(-14 * dt)
          );
          const breathe = anchor.scale * (1.02 + Math.sin(time * 3.2) * 0.045);
          dynamicRefs.current.hoverRing.scale.setScalar(breathe);
          haloMat.opacity += (0.85 - haloMat.opacity) * (1 - Math.exp(-10 * dt));

          _spotPosScratch.set(anchor.x, anchor.y + 1.55, anchor.z + 0.35);
          dynamicRefs.current.hoverSpotLight.position.lerp(
            _spotPosScratch,
            1 - Math.exp(-12 * dt)
          );
          dynamicRefs.current.hoverSpotLight.intensity +=
            (1.65 - dynamicRefs.current.hoverSpotLight.intensity) * (1 - Math.exp(-10 * dt));
        } else {
          haloMat.opacity += (0 - haloMat.opacity) * (1 - Math.exp(-12 * dt));
          if (haloMat.opacity < 0.02) dynamicRefs.current.hoverRing.visible = false;
          dynamicRefs.current.hoverSpotLight.intensity +=
            (0 - dynamicRefs.current.hoverSpotLight.intensity) * (1 - Math.exp(-12 * dt));
        }
      }
      if (dynamicRefs.current.dropTargetRing?.visible) {
        const dp = 0.94 + Math.sin(time * 5.0) * 0.06;
        dynamicRefs.current.dropTargetRing.scale.setScalar(dp);
      }
      if (clickRippleState.active) {
        clickRippleState.age += dt;
        const p = Math.min(1, clickRippleState.age / clickRippleState.maxAge);
        const ease = 1 - Math.pow(1 - p, 3);
        clickRippleState.mesh.scale.setScalar(0.45 + ease * 1.65);
        (clickRippleState.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.72;
        if (p >= 1) {
          clickRippleState.active = false;
          clickRippleState.mesh.visible = false;
        }
      }
      if (buildBeaconState.active) {
        buildBeaconState.age += dt;
        const p = Math.min(1, buildBeaconState.age / buildBeaconState.maxAge);
        const fadeIn = Math.min(1, p * 6.0);
        const fadeOut = p > 0.45 ? Math.max(0, 1 - (p - 0.45) / 0.55) : 1;
        const pulse = 1 + Math.sin(time * 8.5) * 0.1;
        buildBeaconState.group.scale.set(pulse, 0.9 + fadeIn * 0.25, pulse);
        buildBeaconState.ringMat.opacity = fadeIn * fadeOut * 0.82;
        buildBeaconState.beamMat.opacity = fadeIn * fadeOut * 0.32;
        if (p >= 1) {
          buildBeaconState.active = false;
          buildBeaconState.group.visible = false;
        }
      }

      // Step ballistic 3D clay particles & 3D floating love hearts!
      particleSys.update(dt);
      const curParticleCount = particleSys.group.children.length;
      if (curParticleCount > lastParticleChildCount) {
        disableOutlineOnObject(particleSys.group);
      }
      lastParticleChildCount = curParticleCount;
      heartSys.update(dt, time);
      upBadgeSys.update(dt, time);
      if (dragHeartCooldown > 0) dragHeartCooldown -= dt;

      // 1. GPU Rolling Ocean Waves + Desert Dune Ripples + Off-Island Surroundings + Drifting Summer Clouds + Soaring Seagulls
      if (dynamicRefs.current.oceanMat) {
        dynamicRefs.current.oceanMat.uniforms.uTime.value = time;
      }
      if (dynamicRefs.current.desertMat) {
        dynamicRefs.current.desertMat.uniforms.uTime.value = time;
      }
      dynamicRefs.current.surroundingBobbers.forEach((obj) => {
        const baseY = (obj.userData.baseY as number) ?? obj.position.y;
        const ph = (obj.userData.phase as number) ?? 0;
        obj.position.y = baseY + Math.sin(time * 1.45 + ph) * 0.065;
        obj.rotation.z = Math.sin(time * 1.15 + ph) * 0.04;
      });
      dynamicRefs.current.surroundingOrbiters.forEach((obj) => {
        const r = (obj.userData.orbitRadius as number) ?? 6.2;
        const baseY = (obj.userData.orbitY as number) ?? 2.0;
        const spd = (obj.userData.orbitSpeed as number) ?? 0.25;
        const ph = (obj.userData.orbitPhase as number) ?? 0;
        const a = time * spd + ph;
        const nx = Math.cos(a) * r;
        const nz = Math.sin(a) * r;
        const leap = obj.userData.leap ? Math.max(0, Math.sin(time * 2.2 + ph)) * 0.52 : Math.sin(time * 1.2 + ph) * 0.24;
        obj.position.set(nx, baseY + leap, nz);
        obj.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
        if (obj.userData.leap) {
          obj.rotation.x = -Math.cos(time * 2.2 + ph) * 0.45;
        }
      });
      if (dynamicRefs.current.skyEnv) {
        dynamicRefs.current.skyEnv.sunRaysGroup.rotation.z = time * 0.14;
        dynamicRefs.current.skyEnv.auroraMat.uniforms.uTime.value = time;
        dynamicRefs.current.skyEnv.clouds.forEach((cl, i) => {
          cl.position.x = (cl.userData.baseX as number) + Math.sin(time * 0.08 + i * 1.4) * 2.2;
          cl.position.y = (cl.userData.baseY as number) + Math.cos(time * 0.25 + i) * 0.16;
        });
      }
      dynamicRefs.current.seagulls.forEach((sg, idx) => {
        const a = time * sg.speed + sg.phase;
        const x = Math.cos(a) * (sg.orbitR * 0.72) + 0.15;
        const z = Math.sin(a) * (sg.orbitR * 0.76) - 0.55;
        const y = sg.orbitY + Math.sin(time * 1.4 + idx * 1.9) * 0.20;
        sg.group.position.set(x, y, z);
        sg.group.rotation.y = Math.atan2(-Math.sin(a) * (sg.orbitR * 0.72), Math.cos(a) * (sg.orbitR * 0.76));
        const flap = Math.sin(time * 7.2 + idx * 2.1) * 0.52;
        sg.leftWing.rotation.z = flap;
        sg.rightWing.rotation.z = -flap;
      });
      if (dynamicRefs.current.firefliesGroup?.visible) {
        dynamicRefs.current.fireflies.forEach((ff) => {
          const ph = ff.userData.phase as number;
          ff.position.x = (ff.userData.baseX as number) + Math.sin(time * 0.9 + ph) * 0.25;
          ff.position.y = (ff.userData.baseY as number) + Math.cos(time * 1.3 + ph) * 0.18;
          ff.position.z = (ff.userData.baseZ as number) + Math.sin(time * 0.7 + ph * 1.3) * 0.22;
          const pulse = 0.55 + 0.45 * Math.sin(time * 3.8 + ph * 2.0);
          ff.scale.setScalar(pulse);
        });
      }
      // Archetype-matched gentle drifting micro-atmosphere particles (snow, cloud wisps, petals, embers!)
      if (dynamicRefs.current.ambientMotesGroup?.visible) {
        const arch = islandRef.current.archetype;
        const isSnow = arch === "winter-glacier";
        const isRising = arch === "volcanic-hotspring";
        const isBreeze = arch === "floating-cloud" || arch === "desert-oasis";
        dynamicRefs.current.ambientMotes.forEach((m, idx) => {
          const ph = m.userData.phase as number;
          const spd = m.userData.speed as number;
          const bx = m.userData.baseX as number;
          const by = m.userData.baseY as number;
          const bz = m.userData.baseZ as number;
          if (isSnow) {
            const drop = ((time * spd * 0.65 + ph) % 3.6);
            m.position.set(
              bx + Math.sin(time * 1.1 + ph) * 0.35,
              4.3 - drop,
              bz + Math.cos(time * 0.9 + ph) * 0.35
            );
          } else if (isRising) {
            const rise = ((time * spd * 0.55 + ph) % 3.2);
            m.position.set(
              bx * 0.75 + Math.sin(time * 1.4 + ph) * 0.25,
              0.9 + rise,
              bz * 0.75 + Math.cos(time * 1.2 + ph) * 0.25
            );
          } else if (isBreeze) {
            const drift = (((time * spd * 0.8 + ph) % 8.4) - 4.2);
            m.position.set(
              drift,
              by + Math.sin(time * 1.2 + ph) * 0.28,
              bz + Math.cos(time * 0.7 + ph) * 0.3
            );
          } else {
            m.position.set(
              bx + Math.sin(time * 0.65 + ph) * 0.45,
              by + Math.cos(time * 0.85 + ph) * 0.32,
              bz + Math.sin(time * 0.55 + ph * 1.4) * 0.4
            );
          }
          const twinkle = 0.65 + 0.35 * Math.sin(time * 2.4 + idx);
          m.scale.setScalar(twinkle);
        });
      }
      if (dynamicRefs.current.lampHalosGroup?.visible) {
        dynamicRefs.current.lampHalosGroup.children.forEach((halo, i) => {
          const s = 0.94 + Math.sin(time * 3.1 + i * 1.7) * 0.09;
          halo.scale.setScalar(s);
        });
      }

      // 2. Breathing shoreline foam
      if (dynamicRefs.current.foamRing1 && dynamicRefs.current.foamRing2) {
        const s1 = 1 + Math.sin(time * 1.7) * 0.024;
        dynamicRefs.current.foamRing1.scale.set(s1, s1, 1);
        const s2 = 1 + Math.sin(time * 1.7 + Math.PI) * 0.026;
        dynamicRefs.current.foamRing2.scale.set(s2, s2, 1);
      }

      // 3. True Second-Order Spring-Damper Growth + Silky Vertical-Only Clay Hover Buoyancy (ZERO sideways shift!)
      BIOME_ORDER.forEach((b) => {
        const entry = springAnimRef.current[b];
        const grp = biomeGroups[b];
        if (!grp) return;
        const s = Math.max(0.05, entry.spring.step(dt, 145, 9.5));
        const stretchY = s;
        const squashXZ = s < 1 ? s : 1 / Math.sqrt(Math.max(0.6, s));
        grp.scale.set(
          Math.max(0.05, squashXZ * Math.min(1, s)),
          stretchY,
          Math.max(0.05, squashXZ * Math.min(1, s))
        );
        // Smooth vertical buoyancy lift on hover (never pushes outer buildings sideways!)
        const targetLift = hoveredBiomeRef.current === b && !hoveredTripIdRef.current && !activeDragOnky && !isOrbiting ? 0.065 : 0;
        grp.position.y += (targetLift - grp.position.y) * (1 - Math.exp(-12 * dt));
      });

      // 3b. Per-Trip Individual Spring Pop-In & Smooth Single-Model Hover Lift!
      if (tripModelsGroupRef.current) {
        tripModelsGroupRef.current.children.forEach((child) => {
          const tid = child.userData.tripId as string | undefined;
          if (!tid) return;
          const baseY = (child.userData.baseY as number) ?? 0.45;
          const spEntry = tripSpringsRef.current[tid];
          if (spEntry) {
            const s = Math.max(0.05, spEntry.spring.step(dt, 145, 9.5));
            const stretchY = s;
            const squashXZ = s < 1 ? s : 1 / Math.sqrt(Math.max(0.6, s));
            child.scale.set(
              Math.max(0.05, squashXZ * Math.min(1, s)),
              stretchY,
              Math.max(0.05, squashXZ * Math.min(1, s))
            );
          }
          const targetY =
            baseY + (hoveredTripIdRef.current === tid && !activeDragOnky && !isOrbiting ? 0.085 : 0);
          child.position.y += (targetY - child.position.y) * (1 - Math.exp(-14 * dt));
        });
      }

      // 4. Unified Water-Free 3-Stage Rail Transport (Blue Trolley -> Steam Train -> Neon Bullet Express!)
      const { trainLoco, trainCar, trainWheels, trainChimneyTip } = dynamicRefs.current;
      const curIsland = islandRef.current;
      const activeRailTier = trainTierOverrideRef.current ?? curIsland.diversity.trainTier;
      const railOrder: Record<TrainTier, number> = { none: 0, trolley: 1, steam: 2, express: 3 };
      if (prevRailTierRef.current !== null && railOrder[activeRailTier] > railOrder[prevRailTierRef.current]) {
        physicsStateRef.current.trainBoostTimer = 2.4;
        if (trainLoco) {
          particleSys.emitBurst(
            new THREE.Vector3(trainLoco.position.x, trainLoco.position.y + 0.45, trainLoco.position.z),
            14,
            activeRailTier === "express" ? 0x38bdf8 : 0xffe44d,
            { speed: 2.1, upSpeed: 3.0, floorY: 0.45, bounce: 0.4, scale: 0.9, life: 0.95 }
          );
        }
      }
      prevRailTierRef.current = activeRailTier;
      if (physicsStateRef.current.trainBoostTimer > 0) {
        physicsStateRef.current.trainBoostTimer = Math.max(0, physicsStateRef.current.trainBoostTimer - dt);
      }
      const baseRailSpeed =
        activeRailTier === "express" ? 0.72 : activeRailTier === "trolley" ? 0.48 : 0.56;
      const trainSpeedMult = physicsStateRef.current.trainBoostTimer > 0 ? 2.25 : 1.0;
      physicsStateRef.current.trainPhase += dt * baseRailSpeed * trainSpeedMult;
      if ((curIsland.hasTrain || activeRailTier !== "none") && trainLoco) {
        const place3DCar = (car: THREE.Object3D, lag: number) => {
          const ang = physicsStateRef.current.trainPhase - lag;
          const pt = getRailwayPoint(ang, curIsland.archetype);
          const nextPt = getRailwayPoint(ang + 0.045, curIsland.archetype);
          const dx = nextPt.x - pt.x;
          const dy = nextPt.y - pt.y;
          const dz = nextPt.z - pt.z;
          const horiz = Math.max(0.001, Math.hypot(dx, dz));
          car.position.set(pt.x, pt.y + 0.015, pt.z);
          car.rotation.order = "YXZ";
          car.rotation.y = Math.atan2(dx, dz);
          // Smooth pitch up/down when climbing and descending the twin-crescent wooden trestle bridge!
          car.rotation.x = -Math.atan2(dy, horiz);
          // Hide smoothly while inside THIS island's unique mountain tunnel between the two portals!
          car.visible = !isInsideTrainTunnel(pt.x, pt.z, curIsland.archetype);
        };
        place3DCar(trainLoco, 0);
        if (trainCar) place3DCar(trainCar, 0.31);

        // Spin all wheels smoothly!
        for (let i = 0; i < trainWheels.length; i++) {
          trainWheels[i].rotation.x += dt * 7.5 * (baseRailSpeed / 0.56) * trainSpeedMult;
        }

        // Emit soft rising white clay steam puffs on Steam Loco (extra lively when boosted!)
        if (trainLoco.visible && trainChimneyTip) {
          physicsStateRef.current.trainSteamTimer += dt;
          const steamInterval = physicsStateRef.current.trainBoostTimer > 0 ? 0.11 : 0.28;
          if (physicsStateRef.current.trainSteamTimer > steamInterval) {
            physicsStateRef.current.trainSteamTimer = 0;
            trainLoco.updateMatrixWorld();
            const worldChimney = trainChimneyTip.clone().applyMatrix4(trainLoco.matrixWorld);
            particleSys.emitBurst(
              worldChimney,
              1,
              physicsStateRef.current.trainBoostTimer > 0 ? 0xfff3b0 : 0xf8fafc,
              {
                speed: 0.25,
                upSpeed: 1.45,
                gravity: 1.4,
                floorY: 0.45,
                bounce: 0.0,
                scale: physicsStateRef.current.trainBoostTimer > 0 ? 1.15 : 0.95,
                life: 0.85,
              }
            );
          }
        }
      }

      // 5. Sailboat Cinema Yacht cleanly outside R=6.0 open sea (ZERO dock overlap on ALL 6 archetypes!)
      if (physicsStateRef.current.boatBoostTimer > 0) {
        physicsStateRef.current.boatBoostTimer = Math.max(0, physicsStateRef.current.boatBoostTimer - dt);
      }
      physicsStateRef.current.boatPhase += dt * 0.34 * (physicsStateRef.current.boatBoostTimer > 0 ? 2.3 : 1.0);
      if (dynamicRefs.current.sailBoat) {
        const bAng = physicsStateRef.current.boatPhase;
        const bx = Math.sin(bAng) * 3.15;
        const bz = 6.02 + Math.cos(bAng * 2) * 0.22;
        dynamicRefs.current.sailBoat.position.set(bx, -0.2 + Math.sin(time * 2.4) * 0.04, bz);
        dynamicRefs.current.sailBoat.rotation.y = Math.cos(bAng) > 0 ? Math.PI / 2 : -Math.PI / 2;
        dynamicRefs.current.sailBoat.rotation.z = Math.sin(time * 2.1) * (physicsStateRef.current.boatBoostTimer > 0 ? 0.13 : 0.06);
      }

      // 6. Regular Hot-Air Balloon (West High Sky, smooth Cross-Year Arrival Landing + click bounce spin!)
      if (physicsStateRef.current.balloonBounceTimer > 0) {
        physicsStateRef.current.balloonBounceTimer = Math.max(0, physicsStateRef.current.balloonBounceTimer - dt);
      }
      if (dynamicRefs.current.balloon) {
        dynamicRefs.current.yearArrivalProgress = Math.min(
          1,
          dynamicRefs.current.yearArrivalProgress + dt * 0.85
        );
        const arrivalLift = (1 - dynamicRefs.current.yearArrivalProgress) * 3.8;
        const boostPop =
          physicsStateRef.current.balloonBounceTimer > 0
            ? Math.sin(physicsStateRef.current.balloonBounceTimer * Math.PI * 1.6) * 0.55
            : 0;
        dynamicRefs.current.balloon.position.set(
          -2.75 + Math.sin(time * 0.42) * 0.45,
          2.85 + arrivalLift + Math.cos(time * 0.9) * 0.2 + Math.max(0, boostPop),
          -1.65 + Math.cos(time * 0.35) * 0.3
        );
        dynamicRefs.current.balloon.rotation.y +=
          dt * (physicsStateRef.current.balloonBounceTimer > 0 ? 3.8 : 0.25);
      }

      // 6b. Cloud-Click Pastel Petal Shower + Mini Rainbow Arc!
      if (physicsStateRef.current.cloudShowerTimer > 0) {
        physicsStateRef.current.cloudShowerTimer = Math.max(0, physicsStateRef.current.cloudShowerTimer - dt);
        physicsStateRef.current.cloudDropAccum += dt;
        if (physicsStateRef.current.cloudDropAccum > 0.16) {
          physicsStateRef.current.cloudDropAccum = 0;
          const colors = [0xffb3c6, 0x93c5fd, 0xfef08a, 0xa7f3d0];
          const pick = colors[Math.floor(Math.random() * colors.length)];
          const org = physicsStateRef.current.cloudShowerOrigin;
          particleSys.emitBurst(
            new THREE.Vector3(org.x + (Math.random() - 0.5) * 1.8, org.y, org.z + (Math.random() - 0.5) * 1.2),
            2,
            pick,
            {
              speed: 0.7,
              upSpeed: 0.1,
              gravity: 2.2,
              floorY: 0.45,
              scale: 0.55,
              life: 1.45,
            }
          );
        }
      }
      if (dynamicRefs.current.rainbowGroup) {
        if (physicsStateRef.current.rainbowTimer > 0) {
          physicsStateRef.current.rainbowTimer = Math.max(0, physicsStateRef.current.rainbowTimer - dt);
          const rem = physicsStateRef.current.rainbowTimer;
          const fade = rem > 4.6 ? (5.5 - rem) / 0.9 : rem < 1.1 ? rem / 1.1 : 1.0;
          dynamicRefs.current.rainbowGroup.visible = true;
          dynamicRefs.current.rainbowGroup.children.forEach((child) => {
            const m = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
            if (m) m.opacity = fade * 0.52;
          });
        } else {
          dynamicRefs.current.rainbowGroup.visible = false;
        }
      }

      // 7. Suitcase Alpine Gondola (strictly follows THIS island's collision-audited gondola path!)
      if (dynamicRefs.current.gondola) {
        const gCfg = getIslandBlueprint(curIsland.archetype).gondola;
        const p = (Math.sin(time * 0.6) + 1) / 2;
        const endY = gCfg.end.y - 0.14;
        dynamicRefs.current.gondola.position.set(
          gCfg.start.x + (gCfg.end.x - gCfg.start.x) * p,
          gCfg.start.y + (endY - gCfg.start.y) * p - Math.sin(p * Math.PI) * gCfg.sag,
          gCfg.start.z + (gCfg.end.z - gCfg.start.z) * p
        );
        dynamicRefs.current.gondola.rotation.z = Math.cos(time * 1.4) * 0.09;
      }

      // 8. Spinning Tree-Stump Vinyl Record Player
      if (dynamicRefs.current.vinylDisc) {
        dynamicRefs.current.vinylDisc.rotation.y += dt * 2.4;
      }

      // 9. Nested Rotating Brass Armillary Star-Rings & Levitating Carpet
      if (dynamicRefs.current.armillaryRings.length === 3) {
        dynamicRefs.current.armillaryRings[0].rotation.x = time * 0.5;
        dynamicRefs.current.armillaryRings[0].rotation.y = time * 0.3;
        dynamicRefs.current.armillaryRings[1].rotation.y = -time * 0.7;
        dynamicRefs.current.armillaryRings[1].rotation.z = time * 0.4;
        dynamicRefs.current.armillaryRings[2].rotation.x = -time * 0.9;
      }
      if (dynamicRefs.current.magicCarpet) {
        dynamicRefs.current.magicCarpet.position.y = 0.38 + Math.sin(time * 2.2) * 0.08;
        dynamicRefs.current.magicCarpet.rotation.z = Math.sin(time * 1.5) * 0.06;
      }

      // 10. Rotating Lighthouse Projector Beam
      if (dynamicRefs.current.lighthouseBeam) {
        dynamicRefs.current.lighthouseBeam.rotation.y = -0.7 + Math.sin(time * 0.75) * 0.65;
      }

      // 11. Waterfall Droplets
      dynamicRefs.current.waterfallDrops.forEach((drop, i) => {
        const phase = (time * 1.45 + i * 0.22) % 1;
        drop.position.set(
          -0.08 + Math.sin(i * 2.1) * 0.08,
          1.12 - phase * 0.68,
          -0.55 + phase * 0.48
        );
        drop.scale.setScalar(0.6 + Math.sin(phase * Math.PI) * 0.6);
      });

      // 11b. 4-Axis DNA Scene Evolutions: High-Altitude Origami Paper Planes, Dusk Sky Lanterns, Vintage Biplane & Secret Mini UFO!
      if (dynamicRefs.current.paperPlanes.length > 0) {
        dynamicRefs.current.paperPlanes.forEach((pp, i) => {
          const a = time * (0.42 + i * 0.06) + i * 2.15;
          const rx = 1.72 + i * 0.26;
          const rz = 1.42 + i * 0.22;
          const x = Math.cos(a) * rx;
          const z = Math.sin(a) * rz - 0.35;
          const y = 3.85 + i * 0.24 + Math.sin(a * 2.0 + i) * 0.14;
          const vx = -Math.sin(a) * rx;
          const vz = Math.cos(a) * rz;
          pp.position.set(x, y, z);
          pp.rotation.order = "YXZ";
          pp.rotation.y = Math.atan2(vx, vz);
          pp.rotation.z = -0.22;
          pp.rotation.x = -Math.cos(a * 2.0 + i) * 0.12;
        });
      }

      if (dynamicRefs.current.skyLanterns.length > 0) {
        dynamicRefs.current.skyLanterns.forEach((lt, i) => {
          if (!lt.visible) return;
          const phase = (time * 0.11 + i * 0.17) % 1;
          const baseAng = i * ((Math.PI * 2) / 6) + Math.sin(time * 0.4 + i) * 0.18;
          const rad = 1.55 + (i % 2) * 0.45;
          lt.position.set(
            Math.cos(baseAng) * rad + Math.sin(time * 0.65 + i) * 0.14,
            1.95 + phase * 2.45,
            Math.sin(baseAng) * rad - 0.35 + Math.cos(time * 0.55 + i) * 0.14
          );
          const sc = Math.sin(phase * Math.PI);
          lt.scale.setScalar(Math.max(0.05, 0.5 + sc * 0.6));
          lt.rotation.y = time * 0.5 + i;
        });
      }

      if (dynamicRefs.current.propPlaneRoot) {
        const pa = -time * 0.46 + 0.8;
        const rPlane = 4.35;
        const px = Math.cos(pa) * rPlane;
        const pz = Math.sin(pa) * rPlane;
        const py = 3.58 + Math.sin(time * 1.15) * 0.18;
        const vx = Math.sin(pa) * rPlane; // d/dt(cos(-t)) = sin(-t)*(-1) = -sin(pa)*(-1) = +sin(pa)
        const vz = -Math.cos(pa) * rPlane;
        dynamicRefs.current.propPlaneRoot.position.set(px, py, pz);
        dynamicRefs.current.propPlaneRoot.rotation.order = "YXZ";
        dynamicRefs.current.propPlaneRoot.rotation.y = Math.atan2(vx, vz);
        dynamicRefs.current.propPlaneRoot.rotation.z = 0.24;
        if (dynamicRefs.current.propPlaneProp) {
          dynamicRefs.current.propPlaneProp.rotation.z += dt * 24;
        }
        dynamicRefs.current.propPlanePuffs.forEach((puff, idx) => {
          const lagA = pa + (idx + 1) * 0.11;
          puff.position.set(
            Math.cos(lagA) * rPlane + Math.sin(time * 1.8 + idx) * 0.05,
            3.55 + Math.sin(time * 1.15 - idx * 0.25) * 0.16,
            Math.sin(lagA) * rPlane + Math.cos(time * 1.6 + idx) * 0.05
          );
          puff.scale.setScalar(0.65 + idx * 0.18);
        });
      }

      if (dynamicRefs.current.miniUfoRoot) {
        const ua = time * 0.36;
        dynamicRefs.current.miniUfoRoot.position.set(
          Math.cos(ua) * 1.55,
          4.15 + Math.sin(time * 1.45) * 0.15,
          Math.sin(ua) * 1.2 - 0.55
        );
        dynamicRefs.current.miniUfoRoot.rotation.z = Math.sin(time * 0.9) * 0.08;
        if (dynamicRefs.current.miniUfoRing) {
          dynamicRefs.current.miniUfoRing.rotation.y = time * 2.2;
        }
        if (dynamicRefs.current.miniUfoBeam) {
          const bm = dynamicRefs.current.miniUfoBeam.material as THREE.MeshBasicMaterial;
          const baseOp = (bm.userData?.baseOpacity as number | undefined) ?? 0.16;
          bm.opacity = baseOp + Math.sin(time * 3.0) * 0.05;
        }
      }

      // 12. Real-Physics Cross-Biome Chemical Reaction Animations!
      const ca = comboAnimRef.current;
      const ps = physicsStateRef.current;

      // 12a. Gravity-Accelerated Ice-Coconut Water Slide + Ballistic Water Splash!
      if (ca.coconutSled && ca.iceSlideCurve) {
        // Gravity acceleration: slow at snowy top, fast swooping into the ocean pool!
        const speed = 0.16 + 0.68 * ps.slideU;
        ps.slideU += speed * dt;
        if (ps.slideU >= 1) {
          ps.slideU = 0;
          if (ca.iceSplashPoint) {
            particleSys.emitBurst(ca.iceSplashPoint, 8, 0xbae6fd, {
              speed: 1.5,
              upSpeed: 2.8,
              gravity: 9.2,
              floorY: -0.1,
              bounce: 0.25,
              scale: 0.75,
              life: 0.68,
            });
          }
        }
        const pt = ca.iceSlideCurve.getPointAt(ps.slideU);
        const tan = ca.iceSlideCurve.getTangentAt(ps.slideU);
        ca.coconutSled.position.copy(pt);
        ca.coconutSled.position.y += 0.14;
        ca.coconutSled.rotation.y = Math.atan2(tan.x, tan.z);
      }

      ca.jellyfish.forEach((jf, idx) => {
        jf.position.y = 0.12 + Math.sin(time * 2.2 + idx * 1.4) * 0.14;
        const pulse = 1 + Math.sin(time * 3.2 + idx) * 0.08;
        jf.scale.set(pulse, 1 / pulse, pulse);
      });

      if (ca.origamiBoat) {
        const ba = time * 0.32 + 2.4;
        ca.origamiBoat.position.set(
          Math.cos(ba) * 5.05,
          -0.06 + Math.sin(time * 2.6) * 0.04,
          Math.sin(ba) * 4.45
        );
        ca.origamiBoat.rotation.y = -ba;
      }

      // 12b. High-Altitude Plane (y=4.25, 100% clear of snow peak!) + Physical Landing Parachute Suitcase!
      if (ca.propPlane) {
        const pa = time * 0.55;
        ca.propPlane.position.set(
          Math.cos(pa) * 3.9,
          4.25 + Math.sin(time * 1.8) * 0.14,
          Math.sin(pa) * 3.2
        );
        ca.propPlane.rotation.y = Math.atan2(-Math.sin(pa) * 3.9, Math.cos(pa) * 3.2);
        ca.propPlane.rotation.z = 0.2;
      }
      if (ca.parachuteBox) {
        const px = SCENE_LAYOUT.parachuteSpot.x;
        const pz = SCENE_LAYOUT.parachuteSpot.z;
        const groundY = getTerrainHeight(px, pz, curIsland.archetype);
        if (ps.paraState === "falling") {
          // Smooth air-resistance descent (never sinks through ground!)
          ps.paraVy = Math.max(-1.05, ps.paraVy - 2.6 * dt);
          ps.paraY += ps.paraVy * dt;
          ca.parachuteBox.position.set(px + Math.sin(time * 3.2) * 0.12, ps.paraY, pz);
          ca.parachuteBox.rotation.z = Math.sin(time * 3.2) * 0.22;
          if (ca.parachuteCanopy) ca.parachuteCanopy.scale.setScalar(1);

          if (ps.paraY <= groundY) {
            // SOLID GROUND IMPACT: bounce squash + dust burst + detach chute!
            ps.paraY = groundY;
            ps.paraVy = 0;
            ps.paraState = "landed";
            ps.paraRestTimer = 0;
            ps.paraSpring.impulse(-8.5, 1);
            particleSys.emitBurst(new THREE.Vector3(px, groundY + 0.06, pz), 6, 0xfef3c7, {
              speed: 1.2,
              upSpeed: 1.8,
              floorY: groundY,
              scale: 0.65,
              life: 0.55,
            });
          }
        } else {
          ps.paraRestTimer += dt;
          const sq = Math.max(0.55, ps.paraSpring.step(dt, 220, 14));
          ca.parachuteBox.position.set(px, groundY, pz);
          ca.parachuteBox.rotation.z *= 0.85;
          ca.parachuteBox.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
          if (ca.parachuteCanopy) {
            const collapse = Math.max(0.001, 1 - ps.paraRestTimer * 4);
            ca.parachuteCanopy.scale.setScalar(collapse);
          }
          if (ps.paraRestTimer > 2.4) {
            ps.paraState = "falling";
            ps.paraY = 3.8;
            ps.paraVy = 0;
            ca.parachuteBox.scale.setScalar(1);
          }
        }
      }

      // 12c. 35mm Film Coaster Camera Car (Ground-hugging + TRUE Mountain Tunnel Occlusion!)
      if (ca.filmCoasterCar && ca.filmCoasterCurve) {
        const fu = (time * 0.16) % 1;
        const pt = ca.filmCoasterCurve.getPointAt(fu);
        const tan = ca.filmCoasterCurve.getTangentAt(fu);
        ca.filmCoasterCar.position.copy(pt);
        ca.filmCoasterCar.position.y += 0.2;
        ca.filmCoasterCar.rotation.y = Math.atan2(tan.x, tan.z);
        // Hide camera car cleanly inside the northern hillside tunnel!
        const inTunnel = pt.z < -0.52 && pt.x > -2.2 && pt.x < 2.15;
        ca.filmCoasterCar.visible = !inTunnel;
      }

      // 13. Annual Secret Ending Animations + Ballistic Rocket Exhaust Puffs!
      const ea = endingAnimRef.current;
      if (ea.ufoGroup) {
        ea.ufoGroup.position.x = 2.15 + Math.sin(time * 0.55) * 0.7;
        ea.ufoGroup.position.y = 3.65 + Math.cos(time * 1.6) * 0.16;
        ea.ufoGroup.rotation.y = time * 0.9;
        ea.ufoGroup.rotation.z = Math.sin(time * 1.1) * 0.08;
      }
      if (ea.rocketGroup) {
        ea.rocketGroup.position.y = 2.05 + Math.sin(time * 2.5) * 0.16;
        ea.rocketGroup.rotation.y = time * 0.45;
        ps.rocketSmokeTimer += dt;
        if (ps.rocketSmokeTimer > 0.24) {
          ps.rocketSmokeTimer = 0;
          particleSys.emitBurst(
            new THREE.Vector3(SCENE_LAYOUT.rocketPad.x, 1.85, SCENE_LAYOUT.rocketPad.z),
            2,
            0xf8fafc,
            {
            speed: 0.7,
            upSpeed: -1.8,
            gravity: 3.5,
            floorY: 0.52,
            bounce: 0.55,
            scale: 1.05,
            life: 0.85,
          });
        }
      }
      if (ea.satellite) {
        const sa = time * 0.72;
        ea.satellite.position.set(Math.cos(sa) * 4.1, 3.35 + Math.sin(sa * 2) * 0.25, Math.sin(sa) * 3.4);
        ea.satellite.rotation.y = -sa;
      }
      if (ea.whaleGroup) {
        const wa = time * 0.3;
        ea.whaleGroup.position.set(Math.cos(wa) * 2.8, 3.45 + Math.sin(time * 1.2) * 0.26, Math.sin(wa) * 2.2);
        ea.whaleGroup.rotation.y = Math.atan2(-Math.sin(wa) * 2.8, Math.cos(wa) * 2.2) - Math.PI / 2;
        ea.whaleGroup.rotation.z = Math.sin(time * 1.5) * 0.08;
      }
      ea.bubbles.forEach((b, idx) => {
        b.position.y = 1.5 + ((time * 0.45 + idx * 0.35) % 2.4);
        b.position.x += Math.sin(time * 1.4 + idx) * 0.002;
      });
      if (ea.yearBalloon) {
        ea.yearBalloon.position.y = 3.05 + Math.sin(time * 1.1) * 0.22;
        ea.yearBalloon.rotation.y = time * 0.35;
      }

      // 14. Family Growth Progression synced directly with 4-Act Island Era (`familyCount`: 1 -> 2 -> 3 -> 4)!
      if (dynamicRefs.current.heroOnky && dynamicRefs.current.partnerOnky && dynamicRefs.current.heartMesh) {
        const hasPartner = curIsland.familyCount >= 2;
        dynamicRefs.current.partnerOnky.root.visible = hasPartner;
        if (dynamicRefs.current.kidA) {
          dynamicRefs.current.kidA.root.visible = curIsland.familyCount >= 3;
        }
        if (dynamicRefs.current.kidB) {
          dynamicRefs.current.kidB.root.visible = curIsland.familyCount >= 4;
        }
        // Celebrate newly unlocked family members with a joyful arrival leap + 3D heart shower!
        if (prevFamilyCountRef.current !== null && curIsland.familyCount > prevFamilyCountRef.current) {
          const arrivals = [
            dynamicRefs.current.partnerOnky,
            dynamicRefs.current.kidA,
            dynamicRefs.current.kidB,
          ];
          for (let fIdx = prevFamilyCountRef.current; fIdx < curIsland.familyCount; fIdx++) {
            const newcomer = arrivals[fIdx - 1];
            if (newcomer && !newcomer.isDragged) {
              newcomer.vy = 3.0;
              newcomer.grounded = false;
              newcomer.happyTimer = 2.8;
              newcomer.squash.impulse(9.2, 1);
              heartSys.emit(new THREE.Vector3(newcomer.pos.x, newcomer.pos.y + 0.8, newcomer.pos.z), 8);
              particleSys.emitBurst(
                new THREE.Vector3(newcomer.pos.x, newcomer.pos.y + 0.2, newcomer.pos.z),
                12,
                0xffe44d,
                { speed: 1.8, upSpeed: 2.8, floorY: newcomer.pos.y, bounce: 0.45, scale: 0.85, life: 0.9 }
              );
            }
          }
        }
        prevFamilyCountRef.current = curIsland.familyCount;
        dynamicRefs.current.heartMesh.visible = hasPartner;
        if (hasPartner) {
          const midX = (dynamicRefs.current.heroOnky.pos.x + dynamicRefs.current.partnerOnky.pos.x) * 0.5;
          const midZ = (dynamicRefs.current.heroOnky.pos.z + dynamicRefs.current.partnerOnky.pos.z) * 0.5;
          const coupleDist = Math.hypot(
            dynamicRefs.current.heroOnky.pos.x - dynamicRefs.current.partnerOnky.pos.x,
            dynamicRefs.current.heroOnky.pos.z - dynamicRefs.current.partnerOnky.pos.z
          );
          // Love heart floats ONLY while the couple stand side-by-side (never a stray magenta blob mid-island!)
          dynamicRefs.current.heartMesh.visible = coupleDist < 1.25;
          const midY = Math.max(dynamicRefs.current.heroOnky.pos.y, dynamicRefs.current.partnerOnky.pos.y);
          const hPhase = (time * 0.45) % 1;
          dynamicRefs.current.heartMesh.position.set(midX, midY + 0.74 + hPhase * 0.46, midZ);
          dynamicRefs.current.heartMesh.rotation.y = time * 1.8;
          dynamicRefs.current.heartMesh.scale.setScalar(
            Math.max(0.001, Math.sin(hPhase * Math.PI) * 0.9)
          );
        }
      }

      allOnkys.forEach((o, idx) => {
        if (!o.root.visible) return;
        if (o.happyTimer > 0) o.happyTimer = Math.max(0, o.happyTimer - dt);

        if (o.isDragged) {
          // Adorable dangling mid-air kick & animated bendable-elbow flail while carried!
          const kick = Math.sin(time * 22 + idx);
          o.leftLeg.rotation.x = kick * 0.72;
          o.rightLeg.rotation.x = -kick * 0.72;
          o.leftShoulder.rotation.set(0.15, 0, -2.25 + Math.sin(time * 16) * 0.25);
          o.rightShoulder.rotation.set(0.15, 0, 2.25 - Math.sin(time * 16) * 0.25);
          o.leftElbow.rotation.set(-0.55, 0, 0.45 + Math.sin(time * 20) * 0.35);
          o.rightElbow.rotation.set(-0.55, 0, -0.45 - Math.sin(time * 20) * 0.35);
          o.head.rotation.z = Math.sin(time * 12) * 0.12;
          o.body.rotation.x += (o.dragTiltX - o.body.rotation.x) * 0.25;
          o.body.rotation.z += (o.dragTiltZ - o.body.rotation.z) * 0.25;
          o.dragTiltX *= 0.88;
          o.dragTiltZ *= 0.88;
          o.body.position.y = 0;
        } else {
          o.body.rotation.x *= 0.82;
          o.body.rotation.z *= 0.82;

          const dx = o.target.x - o.pos.x;
          const dz = o.target.z - o.pos.z;
          const dist = Math.hypot(dx, dz);

          if (idx === 0 && dist > 0.1) {
            // Hero Onky smooth tangential obstacle-avoidance steering + highland climb jump!
            const speed = Math.min(6.0, Math.max(2.0, dist * 4.5)) * dt;
            const desiredVx = (dx / dist) * speed;
            const desiredVz = (dz / dist) * speed;
            const steered = collisionWorldRef.current.steerAndResolveCharacter(
              o.pos,
              desiredVx,
              desiredVz,
              0.22,
              o.target.x,
              o.target.z
            );
            const nextGroundY = getTerrainHeight(steered.x, steered.z, curIsland.archetype);

            // Hard Runtime Safety Jump: climb highland OR leap cleanly OVER an approaching train!
            const nearMovingTrain =
              (trainLoco?.visible &&
                Math.hypot(trainLoco.position.x - steered.x, trainLoco.position.z - steered.z) < 0.98) ||
              (trainCar?.visible &&
                Math.hypot(trainCar.position.x - steered.x, trainCar.position.z - steered.z) < 0.98);
            if (o.grounded && (nextGroundY - o.pos.y > 0.16 || nearMovingTrain)) {
              o.vy = nearMovingTrain ? 5.1 : 5.6;
              o.grounded = false;
              o.squash.impulse(6.5, 1);
              particleSys.emitBurst(new THREE.Vector3(o.pos.x, o.pos.y + 0.05, o.pos.z), 4, 0xfef9c3, {
                speed: 0.9,
                upSpeed: 1.4,
                floorY: o.pos.y,
                scale: 0.5,
                life: 0.4,
              });
            }

            const movedDist = Math.hypot(steered.x - o.pos.x, steered.z - o.pos.z);
            o.pos.x = steered.x;
            o.pos.z = steered.z;

            // Smooth shortest-angle facing based on actual resolved motion (zero twitching!)
            if (movedDist > 0.0015) {
              const targetYaw = Math.atan2(steered.vx, steered.vz);
              let diff = targetYaw - o.root.rotation.y;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              o.root.rotation.y += diff * Math.min(1, dt * 14);
            }

            // Anti-stuck safeguard: if squeezed between tight props, hop cleanly or settle happily if already close!
            ps.onkyStuckTimer += dt;
            if (ps.onkyStuckTimer > 0.45) {
              const progress = Math.hypot(
                o.pos.x - ps.onkyLastCheckX,
                o.pos.z - ps.onkyLastCheckZ
              );
              ps.onkyStuckTimer = 0;
              ps.onkyLastCheckX = o.pos.x;
              ps.onkyLastCheckZ = o.pos.z;
              if (progress < 0.08) {
                if (dist < 0.9) {
                  // Already right beside destination -> settle cleanly instead of running in place!
                  o.target.set(o.pos.x, o.pos.y, o.pos.z);
                  o.happyTimer = Math.max(o.happyTimer, 0.75);
                } else {
                  // Tight pinch -> joyful cartoon hop + clear tangent sidestep toward goal!
                  const safeNext = collisionWorldRef.current.resolveClearSpot(
                    o.pos.x + (dx / dist) * 0.55,
                    o.pos.z + (dz / dist) * 0.55,
                    0.22,
                    0.04,
                    false
                  );
                  o.pos.x = safeNext.x;
                  o.pos.z = safeNext.z;
                  if (o.grounded) {
                    o.vy = 4.4;
                    o.grounded = false;
                    o.squash.impulse(6.0, 1);
                  }
                }
              }
            }

            // Lively cartoon run with naturally bending elbows!
            const stride = Math.sin(time * 16);
            o.leftLeg.rotation.x = stride * 0.62;
            o.rightLeg.rotation.x = -stride * 0.62;
            o.leftShoulder.rotation.set(-stride * 0.52, 0, -0.18);
            o.rightShoulder.rotation.set(stride * 0.52, 0, 0.18);
            o.leftElbow.rotation.set(-0.65 - Math.max(0, stride) * 0.45, 0, 0.16);
            o.rightElbow.rotation.set(-0.65 - Math.max(0, -stride) * 0.45, 0, -0.16);
            o.head.rotation.z = stride * 0.05;
            o.body.position.y = o.grounded ? Math.abs(Math.sin(time * 16)) * 0.065 : 0;
          } else {
            if (idx === 0) {
              ps.onkyStuckTimer = 0;
              ps.onkyLastCheckX = o.pos.x;
              ps.onkyLastCheckZ = o.pos.z;
            }
            o.leftLeg.rotation.x *= 0.84;
            o.rightLeg.rotation.x *= 0.84;
            const lerpR = 0.18;
            if (o.happyTimer > 0) {
              // Excited overhead cheer with lively bending elbows!
              const w = Math.sin(time * 16) * 0.28;
              o.leftShoulder.rotation.z += (-2.35 + w - o.leftShoulder.rotation.z) * 0.26;
              o.rightShoulder.rotation.z += (2.35 - w - o.rightShoulder.rotation.z) * 0.26;
              o.leftShoulder.rotation.x *= 0.8;
              o.rightShoulder.rotation.x *= 0.8;
              o.leftElbow.rotation.set(-0.25, 0, 0.55 + Math.sin(time * 18) * 0.35);
              o.rightElbow.rotation.set(-0.25, 0, -0.55 - Math.sin(time * 18) * 0.35);
              o.head.rotation.z = Math.sin(time * 10) * 0.1;
              o.body.position.y = o.grounded ? Math.abs(Math.sin(time * 10)) * 0.06 : 0;
            } else if (hoveredOnkyIdxRef.current === idx) {
              // Cute EYEZMAZE one-hand bent-elbow wave + curious head tilt on hover!
              o.leftShoulder.rotation.z += (-0.16 - o.leftShoulder.rotation.z) * lerpR;
              o.leftShoulder.rotation.x += (0 - o.leftShoulder.rotation.x) * lerpR;
              o.leftElbow.rotation.set(-0.35, 0, 0.16);
              o.rightShoulder.rotation.z += (2.15 - o.rightShoulder.rotation.z) * 0.22;
              o.rightShoulder.rotation.x += (-0.25 - o.rightShoulder.rotation.x) * 0.22;
              o.rightElbow.rotation.set(-0.2, 0, -0.35 + Math.sin(time * 12) * 0.45);
              o.head.rotation.z += (0.14 - o.head.rotation.z) * 0.18;
              o.body.position.y = Math.abs(Math.sin(time * 8.5 + idx)) * 0.05;
            } else if (o.hasCamera) {
              // Authentic GROW Island bent-elbow pose: cradling the vintage camera in front of chest!
              const breath = Math.sin(time * 3.2) * 0.05;
              o.leftShoulder.rotation.x += (-0.42 + breath - o.leftShoulder.rotation.x) * lerpR;
              o.leftShoulder.rotation.z += (-0.22 - o.leftShoulder.rotation.z) * lerpR;
              o.leftElbow.rotation.x += (-0.98 - o.leftElbow.rotation.x) * lerpR;
              o.leftElbow.rotation.z += (0.48 - o.leftElbow.rotation.z) * lerpR;

              o.rightShoulder.rotation.x += (-0.42 - breath - o.rightShoulder.rotation.x) * lerpR;
              o.rightShoulder.rotation.z += (0.22 - o.rightShoulder.rotation.z) * lerpR;
              o.rightElbow.rotation.x += (-0.98 - o.rightElbow.rotation.x) * lerpR;
              o.rightElbow.rotation.z += (-0.48 - o.rightElbow.rotation.z) * lerpR;
              o.head.rotation.z += (Math.sin(time * 1.8) * 0.04 - o.head.rotation.z) * 0.12;
              o.body.position.y = Math.abs(Math.sin(time * 3.6)) * 0.025;
            } else {
              // Natural relaxed hanging arms with gentle bent elbows (exact original Onky silhouette!)
              const sway = Math.sin(time * 2.8 + idx * 1.4) * 0.08;
              o.leftShoulder.rotation.x += (sway - o.leftShoulder.rotation.x) * lerpR;
              o.leftShoulder.rotation.z += (-0.14 - o.leftShoulder.rotation.z) * lerpR;
              o.leftElbow.rotation.x += (-0.34 - o.leftElbow.rotation.x) * lerpR;
              o.leftElbow.rotation.z += (0.16 - o.leftElbow.rotation.z) * lerpR;

              o.rightShoulder.rotation.x += (-sway - o.rightShoulder.rotation.x) * lerpR;
              o.rightShoulder.rotation.z += (0.14 - o.rightShoulder.rotation.z) * lerpR;
              o.rightElbow.rotation.x += (-0.34 - o.rightElbow.rotation.x) * lerpR;
              o.rightElbow.rotation.z += (-0.16 - o.rightElbow.rotation.z) * lerpR;
              o.head.rotation.z += (Math.sin(time * 1.6 + idx) * 0.05 - o.head.rotation.z) * 0.12;
              o.body.position.y = Math.abs(Math.sin(time * (3.4 + idx * 0.4) + idx)) * 0.025;
            }
          }

          // Real gravity & solid ground landing for ALL 4 Onkys (from clicks, drops, or jumps!)
          const groundY = getTerrainHeight(o.pos.x, o.pos.z, curIsland.archetype);
          if (!o.grounded || o.pos.y > groundY + 0.02) {
            o.vy -= 15.5 * dt;
            o.pos.y += o.vy * dt;
            if (o.pos.y <= groundY) {
              o.pos.y = groundY;
              o.vy = 0;
              o.grounded = true;
              o.squash.impulse(-7.8, 1); // Juicy clay landing squash!
              particleSys.emitBurst(new THREE.Vector3(o.pos.x, groundY + 0.04, o.pos.z), 5, 0xffffff, {
                speed: 1.0,
                upSpeed: 1.3,
                floorY: groundY,
                scale: 0.52,
                life: 0.42,
              });
            }
          } else {
            o.pos.y += (groundY - o.pos.y) * 0.25;
          }
        }

        const sq = Math.max(0.62, o.squash.step(dt, 240, 14));
        const xz = o.baseScale / Math.sqrt(sq);
        o.body.scale.set(xz, o.baseScale * sq, xz);
        // Prevent Onky-vs-Onky physical overlap when two Onkys stand or walk close!
        if (!o.isDragged) {
          for (const other of allOnkys) {
            if (other === o || !other.root.visible || other.isDragged) continue;
            // Resting family members are never shoved around by the running Hero — only the Hero side-steps them!
            if (idx !== 0 && other === allOnkys[0]) continue;
            const sepX = o.pos.x - other.pos.x;
            const sepZ = o.pos.z - other.pos.z;
            const sepDist = Math.hypot(sepX, sepZ) || 0.001;
            const minSep = (0.19 * o.baseScale + 0.19 * other.baseScale) + 0.04;
            if (sepDist < minSep) {
              const push = (minSep - sepDist) * 0.35;
              o.pos.x += (sepX / sepDist) * push;
              o.pos.z += (sepZ / sepDist) * push;
            }
          }
        }
        // Keep painted contact shadow strictly pinned on the ground surface even while jumping/dragged!
        const curGroundY = getTerrainHeight(o.pos.x, o.pos.z, curIsland.archetype);
        const liftH = Math.max(0, o.pos.y - curGroundY);
        o.shadowDisc.position.y = curGroundY - o.pos.y + 0.012;
        o.shadowDisc.scale.setScalar(Math.max(0.45, 1 - liftH * 0.35));
        o.root.position.copy(o.pos);
      });

      if (dynamicRefs.current.flashLight && dynamicRefs.current.flashLight.intensity > 0.01) {
        dynamicRefs.current.flashLight.intensity *= 0.84;
      }

      // Refresh dynamic shadow map at 30Hz (every 2nd frame) while rendering camera smoothly at 60Hz!
      frameCount++;
      if ((frameCount & 1) === 0) {
        renderer.shadowMap.needsUpdate = true;
      }

      renderer.clear();
      outlineEffect.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("dblclick", onDoubleClick);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onSafeDragAbort);
      window.removeEventListener("blur", onSafeDragAbort);
      controls.removeEventListener("start", onControlsStart);
      controls.removeEventListener("end", onControlsEnd);
      sunlightHaloTex.dispose();
      dropShadowTex.dispose();
      rippleTex.dispose();
      upBadgeSys.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // 2. Rebuild Annual Island Terrain Archetype, Off-Island Surroundings & Family Home Spots whenever Year / Archetype changes!
  useEffect(() => {
    const tc = terrainContainerRef.current;
    if (!tc) return;
    while (tc.children.length > 0) tc.remove(tc.children[0]);

    const bp = getIslandBlueprint(island.archetype);
    const { group, foamRing1, foamRing2, oceanColor } = buildIslandTerrain3D(
      island.archetype
    );
    tc.add(group);
    dynamicRefs.current.foamRing1 = foamRing1;
    dynamicRefs.current.foamRing2 = foamRing2;

    // Rebuild Off-Island World Surroundings (Sky Cloud-Sea / Desert Dunes / Polar Ice-Floes / Whale & Buoy!)
    const sg = dynamicRefs.current.surroundingsGroup;
    if (sg) {
      while (sg.children.length > 0) sg.remove(sg.children[0]);
      const { group: envGroup, bobbers, orbiters, desertMat } = buildWorldSurroundings3D(
        island.archetype
      );
      sg.add(envGroup);
      dynamicRefs.current.surroundingBobbers = bobbers;
      dynamicRefs.current.surroundingOrbiters = orbiters;
      dynamicRefs.current.desertMat = desertMat;
    }

    // Common-Sense World Logic: Floating Sky Island & Desert Oasis have NO ocean!
    const hasOcean = bp.surroundings !== "sky" && bp.surroundings !== "desert";
    if (dynamicRefs.current.oceanMesh) {
      dynamicRefs.current.oceanMesh.visible = hasOcean;
    }
    if (dynamicRefs.current.isletGroup) {
      dynamicRefs.current.isletGroup.visible = bp.hasSatelliteIslet;
    }
    if (dynamicRefs.current.oceanMat && hasOcean) {
      dynamicRefs.current.oceanMat.uniforms.uHasIslet.value = bp.hasSatelliteIslet ? 1.0 : 0.0;
      dynamicRefs.current.oceanMat.uniforms.uMidColor.value.setHex(oceanColor);
      if (bp.surroundings === "lake") {
        dynamicRefs.current.oceanMat.uniforms.uShallowColor.value.setHex(0x6ee7d8);
        dynamicRefs.current.oceanMat.uniforms.uDeepColor.value.setHex(0x137a78);
      } else if (bp.surroundings === "canyon") {
        dynamicRefs.current.oceanMat.uniforms.uShallowColor.value.setHex(0x52c8de);
        dynamicRefs.current.oceanMat.uniforms.uDeepColor.value.setHex(0x166d94);
      } else if (bp.surroundings === "caldera") {
        dynamicRefs.current.oceanMat.uniforms.uShallowColor.value.setHex(0x7be0d6);
        dynamicRefs.current.oceanMat.uniforms.uDeepColor.value.setHex(0x196978);
      } else if (bp.surroundings === "tropical") {
        dynamicRefs.current.oceanMat.uniforms.uShallowColor.value.setHex(0x2dd4bf);
        dynamicRefs.current.oceanMat.uniforms.uDeepColor.value.setHex(0x0c74b8);
      } else if (bp.surroundings === "polar") {
        dynamicRefs.current.oceanMat.uniforms.uShallowColor.value.setHex(0x60b8f8);
        dynamicRefs.current.oceanMat.uniforms.uDeepColor.value.setHex(0x0b3f8c);
      } else {
        dynamicRefs.current.oceanMat.uniforms.uShallowColor.value.setHex(0x36adf8);
        dynamicRefs.current.oceanMat.uniforms.uDeepColor.value.setHex(0x1066cc);
      }
    }

    // Smoothly align the 4-member Onky family (2 Adults + 2 Kids) onto THIS island's collision-free home spots!
    const onkyRigs = [
      dynamicRefs.current.heroOnky,
      dynamicRefs.current.partnerOnky,
      dynamicRefs.current.kidA,
      dynamicRefs.current.kidB,
    ];
    bp.onkyHomeSpots.forEach((spot, i) => {
      const rig = onkyRigs[i];
      if (!rig || rig.isDragged) return;
      rig.pos.set(spot.x, 0.45, spot.z);
      rig.target.set(spot.x, 0.45, spot.z);
      rig.root.position.set(spot.x, 0.45, spot.z);
    });
    // Re-frame the overview on THIS world's true asymmetric bounds (e.g. Floating-Cloud's east Sky-Airship Pier)!
    if (cameraRef.current && controlsRef.current) {
      const pose = getOverviewCameraPose();
      camGlideRef.current = { pos: pose.pos, target: pose.target };
    }
  }, [island.archetype]);

  // 3. Sync Sky Dome, Sun/Moon, Studio IBL, Rim/Bounce Lights & Moving Train Headlamp
  useEffect(() => {
    const {
      scene,
      sunLight,
      hemiLight,
      rimLight,
      oceanBounceLight,
      trainHeadlampLight,
      lighthouseBeamMat,
      nightLights,
      oceanMat,
      skyEnv,
    } = dynamicRefs.current;
    if (!sunLight || !hemiLight) return;

    if (effectiveSky === "aurora") {
      if (scene) scene.environmentIntensity = 0.24;
      sunLight.color.setHex(0x8bb8ff);
      sunLight.intensity = 0.72;
      hemiLight.color.setHex(0x4b7ec2);
      hemiLight.groundColor.setHex(0x1b3a30);
      hemiLight.intensity = 0.74;
      if (rimLight) {
        rimLight.color.setHex(0x34d399);
        rimLight.intensity = 0.56;
      }
      if (oceanBounceLight) {
        oceanBounceLight.color.setHex(0x2dd4bf);
        oceanBounceLight.intensity = 0.3;
      }
      if (trainHeadlampLight) trainHeadlampLight.intensity = 3.2;
      if (lighthouseBeamMat) lighthouseBeamMat.opacity = 0.58;
      nightLights.forEach((l) => (l.intensity = 2.6));
      if (skyEnv) {
        skyEnv.skyMat.uniforms.uZenithColor.value.setHex(0x061026);
        skyEnv.skyMat.uniforms.uMidSkyColor.value.setHex(0x0e2249);
        skyEnv.skyMat.uniforms.uHorizonColor.value.setHex(0x163d69);
        skyEnv.sunGroup.visible = false;
        skyEnv.moonGroup.visible = true;
        skyEnv.starsGroup.visible = true;
        skyEnv.auroraMesh.visible = true;
        skyEnv.clouds.forEach((c) => (c.visible = false));
      }
      if (dynamicRefs.current.firefliesGroup) {
        dynamicRefs.current.firefliesGroup.visible = true;
      }
      if (oceanMat) {
        oceanMat.uniforms.uSunDir.value.set(0.32, 0.26, -0.9).normalize();
        oceanMat.uniforms.uShallowColor.value.setHex(0x18b098);
        oceanMat.uniforms.uMidColor.value.setHex(0x0f3266);
        oceanMat.uniforms.uDeepColor.value.setHex(0x081b3b);
        oceanMat.uniforms.uFoamColor.value.setHex(0xbef8f0);
        oceanMat.uniforms.uSunColor.value.setHex(0xb8e6ff);
        oceanMat.uniforms.uSkyHorizonColor.value.setHex(0x1e4d7a);
      }
    } else if (effectiveSky === "sunset") {
      if (scene) scene.environmentIntensity = 0.36;
      // Golden-honey key light + warm cream-lime sky fill so EYEZMAZE chartreuse grass stays bright golden-lime (ZERO muddy olive-khaki!)
      sunLight.color.setHex(0xffdf9a);
      sunLight.intensity = 1.34;
      hemiLight.color.setHex(0xfff2d6);
      hemiLight.groundColor.setHex(0x8ec436);
      hemiLight.intensity = 0.96;
      if (rimLight) {
        rimLight.color.setHex(0xffb88c);
        rimLight.intensity = 0.52;
      }
      if (oceanBounceLight) {
        oceanBounceLight.color.setHex(0xfdba74);
        oceanBounceLight.intensity = 0.28;
      }
      if (trainHeadlampLight) trainHeadlampLight.intensity = 1.4;
      if (lighthouseBeamMat) lighthouseBeamMat.opacity = 0.34;
      nightLights.forEach((l) => (l.intensity = 1.1));
      if (skyEnv) {
        skyEnv.skyMat.uniforms.uZenithColor.value.setHex(0x3b6cb8);
        skyEnv.skyMat.uniforms.uMidSkyColor.value.setHex(0xf9946b);
        skyEnv.skyMat.uniforms.uHorizonColor.value.setHex(0xffe099);
        skyEnv.sunGroup.visible = true;
        skyEnv.sunGroup.position.set(11.5, -1.35, -42);
        skyEnv.sunCoreMat.color.setHex(0xffba42);
        skyEnv.sunHaloMat.color.setHex(0xff8c42);
        skyEnv.moonGroup.visible = false;
        skyEnv.starsGroup.visible = false;
        skyEnv.auroraMesh.visible = false;
        skyEnv.clouds.forEach((c) => (c.visible = true));
      }
      if (dynamicRefs.current.firefliesGroup) {
        dynamicRefs.current.firefliesGroup.visible = true;
      }
      if (oceanMat) {
        oceanMat.uniforms.uSunDir.value.set(0.28, 0.14, -0.95).normalize();
        oceanMat.uniforms.uShallowColor.value.setHex(0x3dc4d6);
        oceanMat.uniforms.uMidColor.value.setHex(0x1f62a6);
        oceanMat.uniforms.uDeepColor.value.setHex(0x143b70);
        oceanMat.uniforms.uFoamColor.value.setHex(0xfff1dc);
        oceanMat.uniforms.uSunColor.value.setHex(0xffc970);
        oceanMat.uniforms.uSkyHorizonColor.value.setHex(0xffbe7a);
      }
    } else {
      sunLight.color.setHex(0xfff1d2); // Warm afternoon golden-cream sunlight
      sunLight.intensity = 1.22;
      hemiLight.color.setHex(0xd4f1ff); // Sky-blue luminous fill so shadows feel airy & cozy!
      hemiLight.groundColor.setHex(0x7cb838);
      hemiLight.intensity = 0.94;
      if (rimLight) {
        rimLight.color.setHex(0xffdfa8);
        rimLight.intensity = 0.44;
      }
      if (oceanBounceLight) {
        oceanBounceLight.color.setHex(0x67e8f9);
        oceanBounceLight.intensity = 0.28;
      }
      if (trainHeadlampLight) trainHeadlampLight.intensity = 0;
      if (lighthouseBeamMat) lighthouseBeamMat.opacity = 0.0;
      nightLights.forEach((l) => (l.intensity = 0));
      if (skyEnv) {
        // Rich azure-to-cyan EYEZMAZE sky with gentle golden afternoon sun warmth in upper right!
        skyEnv.skyMat.uniforms.uZenithColor.value.setHex(0x0088e6);
        skyEnv.skyMat.uniforms.uMidSkyColor.value.setHex(0x10b2f5);
        skyEnv.skyMat.uniforms.uHorizonColor.value.setHex(0x4dd6ff);
        skyEnv.sunGroup.visible = true;
        skyEnv.sunGroup.position.set(16.8, 0.9, -46);
        skyEnv.sunGroup.scale.setScalar(0.52); // Tasteful compact storybook sun framed inside upper-right sky band!
        skyEnv.sunCoreMat.color.setHex(0xfffbe0);
        skyEnv.sunHaloMat.color.setHex(0xffe8a3);
        skyEnv.sunHaloMat.opacity = 0.58;
        skyEnv.moonGroup.visible = false;
        skyEnv.starsGroup.visible = false;
        skyEnv.auroraMesh.visible = false;
        skyEnv.clouds.forEach((c) => (c.visible = true));
      }
      if (dynamicRefs.current.firefliesGroup) {
        dynamicRefs.current.firefliesGroup.visible = false;
      }
      if (oceanMat) {
        // Authentic EYEZMAZE GROW Island vibrant cobalt-royal blue sea + crisp white bubbly foam!
        oceanMat.uniforms.uSunDir.value.set(0.32, 0.28, -0.9).normalize();
        oceanMat.uniforms.uShallowColor.value.setHex(0x36adf8);
        oceanMat.uniforms.uMidColor.value.setHex(0x187ae3);
        oceanMat.uniforms.uDeepColor.value.setHex(0x1066cc);
        oceanMat.uniforms.uFoamColor.value.setHex(0xffffff);
        oceanMat.uniforms.uSunColor.value.setHex(0xfffbe0);
        oceanMat.uniforms.uSkyHorizonColor.value.setHex(0x14dbf7);
      }
    }

    // Sync micro-atmosphere mote palette to current island archetype & time-of-day!
    const motes = dynamicRefs.current.ambientMotes;
    const arch = island.archetype;
    if (motes.length > 0) {
      const palette: number[] =
        effectiveSky === "aurora"
          ? [0x6ee7b7, 0x93c5fd, 0xfef08a]
          : arch === "winter-glacier"
          ? [0xffffff, 0xe0f2fe]
          : arch === "floating-cloud"
          ? [0xffffff, 0xfef9c3]
          : arch === "volcanic-hotspring"
          ? effectiveSky === "sunset"
            ? [0xfdba74, 0xfde047]
            : [0xffffff, 0xfed7aa]
          : arch === "desert-oasis"
          ? [0xfde68a, 0xfef3c7]
          : [0xffccd5, 0xfef08a, 0xffffff];
      motes.forEach((m, i) => {
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.color.setHex(palette[i % palette.length]);
        mat.opacity = effectiveSky === "aurora" ? 0.82 : arch === "winter-glacier" ? 0.85 : 0.62;
      });
    }
    // Sync 2-tone flat-cel cloud palette (horizon clouds & Floating-Cloud Sea of Clouds) to time-of-day!
    const cloudTopHex =
      effectiveSky === "aurora" ? 0x3b6396 : effectiveSky === "sunset" ? 0xfff5e4 : 0xffffff;
    const cloudBaseHex =
      effectiveSky === "aurora" ? 0x203a60 : effectiveSky === "sunset" ? 0xffd2b8 : 0xd6eeff;
    const tintCloudGroup = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const m = obj as THREE.Mesh;
        if (!(m.material instanceof THREE.MeshBasicMaterial)) return;
        // Identify base belly cushion by its flattened Y scale (< 0.42) vs puffy top lobes (>= 0.55)
        if (m.scale.y > 0.25 && m.scale.y < 0.42 && m.scale.x > 1.35) {
          m.material.color.setHex(cloudBaseHex);
        } else if (m.scale.y >= 0.55 && m.scale.x >= 1.0) {
          m.material.color.setHex(cloudTopHex);
        }
      });
    };
    if (skyEnv) {
      skyEnv.clouds.forEach(tintCloudGroup);
    }
    if (island.archetype === "floating-cloud" && dynamicRefs.current.surroundingsGroup) {
      dynamicRefs.current.surroundingBobbers.forEach((b) => {
        // Companion sky-islets have MeshToonMaterial cliffs; cloud banks are pure MeshBasicMaterial groups
        let hasToon = false;
        b.traverse((o) => {
          if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material instanceof THREE.MeshToonMaterial) {
            hasToon = true;
          }
        });
        if (!hasToon) tintCloudGroup(b);
      });
    }

    if (dynamicRefs.current.lampHalosGroup) {
      dynamicRefs.current.lampHalosGroup.visible =
        effectiveSky === "sunset" || effectiveSky === "aurora";
    }

    // Sync unlit water / waterfall / plunge-mist / Tianchi / pond & Mini-UFO beam to time-of-day so Sunset & Aurora never show harsh daytime neon cyan!
    const waterHex =
      effectiveSky === "aurora" ? 0x1a8ca8 : effectiveSky === "sunset" ? 0x4eb8cc : 0x24caf8;
    const crestHex =
      effectiveSky === "aurora" ? 0x56cfe1 : effectiveSky === "sunset" ? 0x9de2e6 : 0x7beeff;
    const foamHex =
      effectiveSky === "aurora" ? 0xd8f3dc : effectiveSky === "sunset" ? 0xfff0dc : 0xffffff;
    const mistTopHex =
      effectiveSky === "aurora" ? 0x3b6396 : effectiveSky === "sunset" ? 0xfff3e2 : 0xffffff;
    const mistBaseHex =
      effectiveSky === "aurora" ? 0x203a60 : effectiveSky === "sunset" ? 0xffcfb5 : 0xd6f0ff;

    const tintWaterHierarchy = (root: THREE.Object3D | null | undefined) => {
      if (!root) return;
      root.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const m = obj as THREE.Mesh;
        if (!(m.material instanceof THREE.MeshBasicMaterial)) return;
        const role = m.material.userData?.waterRole ?? m.userData?.waterRole;
        if (role === "water") m.material.color.setHex(waterHex);
        else if (role === "crest") m.material.color.setHex(crestHex);
        else if (role === "foam") m.material.color.setHex(foamHex);
        else if (role === "mistTop") m.material.color.setHex(mistTopHex);
        else if (role === "mistBase") m.material.color.setHex(mistBaseHex);
      });
    };
    tintWaterHierarchy(terrainContainerRef.current);
    tintWaterHierarchy(dynamicRefs.current.surroundingsGroup);
    tintWaterHierarchy(tripModelsGroupRef.current);
    if (biomeGroupsRef.current) {
      Object.values(biomeGroupsRef.current).forEach(tintWaterHierarchy);
    }
    if (dynamicRefs.current.miniUfoBeam) {
      const bm = dynamicRefs.current.miniUfoBeam.material as THREE.MeshBasicMaterial;
      bm.color.setHex(
        effectiveSky === "sunset" ? 0xffcf85 : effectiveSky === "aurora" ? 0x5eead4 : 0x7dd3fc
      );
      bm.userData = { ...bm.userData, baseOpacity: effectiveSky === "sunset" ? 0.10 : 0.16 };
    }
  }, [effectiveSky, island.archetype, modelsLoaded]);

  // 4. Rebuild Biomes, Whimsical LV1-LV3 Props, Cross-Biome Combos & Secret Endings!
  useEffect(() => {
    const groups = biomeGroupsRef.current;
    const synergyGroup = synergyGroupRef.current;
    const comboGroup = comboGroupRef.current;
    const endingGroup = endingGroupRef.current;
    const cache = modelsCacheRef.current;
    if (!groups || !synergyGroup || !comboGroup || !endingGroup) return;

    const clearGroup = (g: THREE.Group) => {
      while (g.children.length > 0) g.remove(g.children[0]);
    };

    const getLatestPhoto = (b: BiomeType): string | undefined => {
      const ts = island.biomes[b].trips;
      const rawUrl = ts[ts.length - 1]?.photos[0]?.url;
      return rawUrl ? withBasePath(rawUrl) : undefined;
    };

    const getRegionForBiome = (b: BiomeType): RegionStyle => {
      const bTrips = island.biomes[b].trips;
      const latest = bTrips[bTrips.length - 1];
      if (!latest) return "east-asia";
      return latest.regionStyle || detectRegionStyle(latest.location, b);
    };

    const getClayLandmarkForBiome = (b: BiomeType): ClayLandmarkId => {
      if (!hybridMode) return "none";
      const bTrips = island.biomes[b].trips;
      const latest = bTrips[bTrips.length - 1];
      if (!latest) return "none";
      if (latest.landmarkSprite) return latest.landmarkSprite;
      return detectClayLandmark(latest.location, b);
    };

    const getCustomModelUrlForBiome = (b: BiomeType): string | undefined => {
      const bTrips = island.biomes[b].trips;
      return bTrips[bTrips.length - 1]?.customModelUrl;
    };

    const getCustomAssetForBiome = (b: BiomeType): ProceduralAssetRecipe | undefined => {
      // Pick the MOST RECENTLY CREATED trip with a customAsset (so adding an earlier travel date still shows immediately!)
      const withCustom = island.biomes[b].trips
        .filter((t) => Boolean(t.customAsset))
        .sort((a, bTrip) => (bTrip.createdAt || 0) - (a.createdAt || 0));
      return withCustom[0]?.customAsset;
    };

    /**
     * DUAL-SLOT SHOWCASE HELPER:
     * When a user uploads multiple diverse photos into the SAME biome, return the second-most-recent
     * distinct customAsset so BOTH landmarks stay visible side-by-side instead of erasing the earlier trip!
     */
    const getSecondaryCustomAssetForBiome = (b: BiomeType): ProceduralAssetRecipe | undefined => {
      const withCustom = island.biomes[b].trips
        .filter((t) => Boolean(t.customAsset))
        .sort((a, bTrip) => (bTrip.createdAt || 0) - (a.createdAt || 0));
      if (withCustom.length < 2) return undefined;
      const latest = withCustom[0];
      for (let i = 1; i < withCustom.length; i++) {
        const candidate = withCustom[i].customAsset;
        if (
          candidate &&
          (!latest.customAsset ||
            candidate.label !== latest.customAsset.label ||
            withCustom[i].id !== latest.id)
        ) {
          return candidate;
        }
      }
      return undefined;
    };

    // True 3D Sculpted Clay Landmark Builder (supports Photo-to-3D Custom Recipe & GLB Assets!)
    const spawnClayLandmark = (
      id: Exclude<ClayLandmarkId, "none">,
      x: number,
      y: number,
      z: number,
      scaleOverride?: number,
      customGlbUrl?: string,
      customRecipe?: ProceduralAssetRecipe
    ): THREE.Group | null => {
      if (customGlbUrl) {
        const holder = new THREE.Group();
        holder.position.set(x, y, z);
        holder.rotation.y = Math.atan2(x, z) * 0.25;
        const targetH = scaleOverride ?? 1.55;
        if (cache[customGlbUrl]) {
          holder.add(normalizeModel(cache[customGlbUrl], targetH));
        } else {
          const gltfLoader = new GLTFLoader();
          gltfLoader.load(withBasePath(customGlbUrl), (gltf) => {
            cache[customGlbUrl] = gltf.scene;
            holder.add(normalizeModel(gltf.scene, targetH));
          });
        }
        return holder;
      }

      if (customRecipe) {
        const customObj = buildCustomRecipeAsset3D(customRecipe);
        const baseScale = scaleOverride ? scaleOverride / 1.5 : 1.0;
        customObj.scale.setScalar(baseScale);
        customObj.position.set(x, y, z);
        customObj.rotation.y = Math.atan2(x, z) * 0.25;
        return customObj;
      }

      const sculpted = buildSculptedLandmark3D(id);
      const baseScale = scaleOverride ? scaleOverride / 1.55 : 1.0;
      sculpted.scale.setScalar(baseScale);
      sculpted.position.set(x, y, z);
      // Orient gently toward the island's outer view
      sculpted.rotation.y = Math.atan2(x, z) * 0.25;
      return sculpted;
    };

    const triggerSpringIfChanged = (b: BiomeType, key: string) => {
      const entry = springAnimRef.current[b];
      if (entry.prevKey !== key) {
        entry.prevKey = key;
        if (island.biomes[b].level > 0) {
          entry.spring.impulse(9.5, 0.18);
          const [sx, sy, sz] = ONKY_SPOTS_3D[b];
          particleSysRef.current?.emitBurst(new THREE.Vector3(sx, sy + 0.1, sz), 8, 0xffffff, {
            speed: 1.6,
            upSpeed: 2.3,
            floorY: sy,
            bounce: 0.4,
            scale: 0.8,
            life: 0.72,
          });
        }
      }
    };

    // Reset Physical Collision World and register every solid footprint from THIS island's unique blueprint!
    const bp = getIslandBlueprint(island.archetype);
    const sl = bp.slots;
    const colWorld = collisionWorldRef.current;
    colWorld.clear();
    bp.streetLamps.forEach((l) => {
      colWorld.register({ id: l.id, x: l.x, z: l.z, radius: l.radius + 0.08 });
    });
    colWorld.register({ id: "coast-palm", x: sl.coastPalm.x, z: sl.coastPalm.z, radius: 0.26 });
    // Register exposed railway corridor samples ONLY in the dedicated rest-spot resolver (Onkys may still hop across rails in transit,
    // but are NEVER parked on the tracks). Kept out of the steering world so walking paths stay straight & smooth.

    const spawn = (
      key: keyof typeof CC0_MODELS,
      height: number,
      x: number,
      y: number,
      z: number,
      rotY = 0
    ): THREE.Group | null => {
      const raw = cache[key];
      if (!raw) return null;
      const m = normalizeModel(raw, height);
      m.position.set(x, y, z);
      m.rotation.y = rotY;
      return m;
    };

    // ---- 0. INDIVIDUAL PER-TRIP 3D MODELS LAYER (12 Collision-Safe Slots + Smart Cross-Biome Borrowing!) ----
    const tripModelsGroup = tripModelsGroupRef.current;
    const occupiedSlots = island.slotAllocation.bySlotId;
    if (tripModelsGroup) {
      clearGroup(tripModelsGroup);
      const activeIds = new Set<string>();

      island.slotAllocation.placed.forEach(({ trip, slot }) => {
        activeIds.add(trip.id);
        const holder = new THREE.Group();
        holder.position.set(slot.x, slot.y, slot.z);
        holder.userData.tripId = trip.id;
        holder.userData.biome = trip.biome;
        holder.userData.baseY = slot.y;
        holder.userData.slotPos = [slot.x, slot.y, slot.z];

        const tripClayId: ClayLandmarkId = hybridMode
          ? trip.landmarkSprite || detectClayLandmark(trip.location, trip.biome)
          : "none";
        const lv = island.biomes[trip.biome].level;

        let visualObj: THREE.Object3D | null = null;
        if (trip.customModelUrl) {
          const glbObj = spawnClayLandmark("pavilion-china", 0, 0, 0, 1.45 * slot.scale, trip.customModelUrl, undefined);
          if (glbObj) {
            glbObj.rotation.y = slot.rotY;
            visualObj = glbObj;
          }
        } else if (trip.customAsset) {
          const customObj = buildCustomRecipeAsset3D(trip.customAsset);
          customObj.scale.setScalar(slot.scale);
          customObj.rotation.y = slot.rotY;
          visualObj = customObj;
        } else if (tripClayId !== "none") {
          const sc = buildSculptedLandmark3D(tripClayId);
          const targetMult = (lv >= 3 ? 1.05 : 0.88) * slot.scale;
          sc.scale.setScalar(targetMult);
          sc.rotation.y = slot.rotY;
          visualObj = sc;
        } else {
          // Authentic EYEZMAZE biome fallback landmark for seed/minimal trips without customAsset!
          if (trip.biome === "mountain") {
            visualObj = spawn("townHouse", 0.72, 0, 0, 0, slot.rotY);
          } else if (trip.biome === "heritage") {
            const hObj = lv >= 3 ? buildPagoda3D() : buildTorii3D();
            if (lv < 3) hObj.scale.setScalar(0.82);
            hObj.rotation.y = slot.rotY;
            visualObj = hObj;
          } else if (trip.biome === "city") {
            const cObj =
              lv === 1
                ? spawn("cityShop", 0.82, 0, 0, 0, slot.rotY)
                : buildClaySkyscraper3D(lv >= 3 ? 1.88 : 1.52, 0x93c5fd, 0xfef3c7);
            if (cObj) cObj.rotation.y = slot.rotY;
            visualObj = cObj;
          } else if (trip.biome === "forest") {
            const mObj = buildMushroomTent();
            mObj.scale.setScalar(slot.scale);
            visualObj = mObj;
          } else if (trip.biome === "coast") {
            visualObj = spawn("townVilla", 0.78, 0, 0, 0, slot.rotY);
          } else {
            const oObj = lv >= 2 ? buildObservatory3D() : spawn("tent", 0.56, 0, 0, 0, slot.rotY);
            visualObj = oObj;
          }
        }

        if (visualObj) {
          // If placed on an outer Satellite Showcase Islet (`islet-1`..`islet-4`), render its cute floating pedestal right beneath!
          if (slot.tier === "satellite") {
            holder.add(buildSatelliteShowcaseIslet3D(island.archetype));
          }
          holder.add(visualObj);
          const sh = createContactShadowDisc(slot.radius * 1.15, slot.radius * 0.95, 0.18);
          sh.position.set(0, 0.012, 0);
          holder.add(sh);
          tripModelsGroup.add(holder);
          if (slot.tier !== "satellite") {
            colWorld.register({ id: `trip-${trip.id}`, x: slot.x, z: slot.z, radius: slot.radius });
          }

          // Individual per-trip spring pop-in animation (fires ONLY when this specific model newly builds or changes!)
          const seenKey = `${island.year}-${island.archetype}-${trip.id}-${slot.slotId}-${trip.customAsset?.label || ""}-${trip.customAsset?.aiParts?.length || 0}`;
          const prev = tripSpringsRef.current[trip.id];
          if (!prev) {
            const sp = new SpringDamper(1);
            sp.impulse(11.8, 0.08);
            tripSpringsRef.current[trip.id] = { spring: sp, seenKey };
            if (hasMountedTripsRef.current) {
              particleSysRef.current?.emitBurst(new THREE.Vector3(slot.x, slot.y + 0.16, slot.z), 10, 0xffffff, {
                speed: 1.7,
                upSpeed: 2.6,
                floorY: slot.y,
                bounce: 0.42,
                scale: 0.85,
                life: 0.82,
              });
              particleSysRef.current?.emitBurst(new THREE.Vector3(slot.x, slot.y + 0.28, slot.z), 8, 0xffe44d, {
                speed: 2.0,
                upSpeed: 3.1,
                floorY: slot.y,
                bounce: 0.45,
                scale: 0.88,
                life: 0.92,
              });
              const beacon = dynamicRefs.current.buildBeacon;
              if (beacon) {
                beacon.group.position.set(slot.x, slot.y + 0.03, slot.z);
                beacon.group.visible = true;
                beacon.age = 0;
                beacon.maxAge = 2.4;
                beacon.active = true;
              }
              const ripple = dynamicRefs.current.clickRipple;
              if (ripple) {
                ripple.mesh.position.set(slot.x, slot.y + 0.03, slot.z);
                ripple.mesh.scale.setScalar(0.55);
                ripple.mesh.visible = true;
                ripple.age = 0;
                ripple.maxAge = 0.65;
                ripple.active = true;
              }
            }
          } else if (prev.seenKey !== seenKey) {
            prev.seenKey = seenKey;
            prev.spring.impulse(10.5, 0.16);
          }
        }
      });

      // Clean up springs for trips no longer visible (so chronological playback re-triggers pop-in on every replay!)
      Object.keys(tripSpringsRef.current).forEach((tid) => {
        if (!activeIds.has(tid)) delete tripSpringsRef.current[tid];
      });
      hasMountedTripsRef.current = true;
    }

    // ---- 1. MOUNTAIN (Ambient Archetype Peak + Gondola + Summit Crown; Trips rendered individually above!) ----
    {
      const g = groups.mountain;
      clearGroup(g);
      const lv = island.biomes.mountain.level;
      const extra = island.biomes.mountain.extraCount;
      triggerSpringIfChanged("mountain", `${island.year}-${island.archetype}-${lv}-${modelsLoaded}`);
      dynamicRefs.current.gondola = null;
      dynamicRefs.current.waterfallDrops = [];

      // Always mount THIS island's signature geological peak & Tianchi spring even at LV.0 (matching original EYEZMAZE Ref 3 starting island!)
      const mtn = buildArchetypeMountain3D(island.archetype, lv >= 2);
      mtn.position.set(bp.mountain.x, bp.highland.topY, bp.mountain.z);
      g.add(mtn);
      colWorld.register({ id: "mountain", x: bp.mountain.x, z: bp.mountain.z, radius: bp.mountain.baseRadius });

      if (lv > 0) {
        // Dedicated Mountain LV.2 Storybook Cottage ONLY when upper-terrace mountain trip slots aren't already full (prevents crowding volcano SE flank!)
        if (lv >= 2 && !(occupiedSlots["mountain-1"] && occupiedSlots["mountain-2"])) {
          const ch = bp.upgradeAnchors.chalet;
          const chalet = buildEyezmazeChalet3D(0.84);
          chalet.position.set(ch.x, bp.highland.topY, ch.z);
          chalet.rotation.y = 0.25;
          g.add(chalet);
          colWorld.register({ id: "upgrade-chalet", x: ch.x, z: ch.z, radius: ch.radius + 0.04 });
        }

        if (lv >= 2) {
          const gCfg = bp.gondola;
          // Terminate upper cable station on the rocky mountain shoulder cleanly BELOW and OUTSIDE the summit crater!
          const topStationY = gCfg.end.y - 0.14;
          const cableCurve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(gCfg.start.x, gCfg.start.y + 0.10, gCfg.start.z),
            new THREE.Vector3(
              (gCfg.start.x + gCfg.end.x) * 0.5,
              (gCfg.start.y + topStationY) * 0.5 + 0.10 - gCfg.sag,
              (gCfg.start.z + gCfg.end.z) * 0.5
            ),
            new THREE.Vector3(gCfg.end.x, topStationY + 0.10, gCfg.end.z)
          );
          const cableTube = new THREE.Mesh(
            new THREE.TubeGeometry(cableCurve, 16, 0.011, 6, false),
            new THREE.MeshBasicMaterial({ color: 0x334155 })
          );
          disableOutlineOnObject(cableTube);
          g.add(cableTube);

          const mastMat = new THREE.MeshToonMaterial({ color: 0xf8f4e8, gradientMap: getEyezmazeToonGradient() });
          const wheelMat = new THREE.MeshToonMaterial({ color: 0xef4444, gradientMap: getEyezmazeToonGradient() });
          const lowH = gCfg.start.y + 0.12 - bp.highland.topY;
          const lowMast = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, lowH, 8), mastMat);
          lowMast.position.set(gCfg.start.x, bp.highland.topY + lowH / 2, gCfg.start.z);
          lowMast.castShadow = true;
          const lowWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.03, 12), wheelMat);
          lowWheel.position.set(gCfg.start.x, gCfg.start.y + 0.10, gCfg.start.z);

          const upMast = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.044, 0.34, 8), mastMat);
          upMast.position.set(gCfg.end.x, topStationY - 0.05, gCfg.end.z);
          const bullWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.03, 12), wheelMat);
          bullWheel.position.set(gCfg.end.x, topStationY + 0.10, gCfg.end.z);
          g.add(lowMast, lowWheel, upMast, bullWheel);

          const suitcase = buildSuitcaseGondola();
          g.add(suitcase);
          dynamicRefs.current.gondola = suitcase;
        }

        if (
          lv >= 3 &&
          bp.mountainShape !== "volcano-crater" &&
          bp.mountainShape !== "caldera-lava" &&
          bp.mountainShape !== "sky-crystal" &&
          bp.mountainShape !== "red-butte"
        ) {
          const hood = buildLensHoodSummit();
          hood.position.set(bp.mountain.x, bp.highland.topY + bp.mountain.height + 0.04, bp.mountain.z);
          g.add(hood);
        }
      }
    }

    // ---- 2. HERITAGE (Ambient Rounded EYEZMAZE Autumn Tree — ZERO raw CC0 Cube Tree!; Trips in tripModelsGroup!) ----
    {
      const g = groups.heritage;
      clearGroup(g);
      const lv = island.biomes.heritage.level;
      const reg = getRegionForBiome("heritage");
      triggerSpringIfChanged("heritage", `${island.year}-${island.archetype}-${lv}-${modelsLoaded}`);

      if (lv > 0) {
        if (reg === "desert" || island.archetype === "desert-oasis") {
          const m1 = spawn("cactus", 0.72, sl.heritageTree.x, 0.45, sl.heritageTree.z);
          if (m1) g.add(m1);
        } else {
          const autumnTree = buildEyezmazeTree3D("autumn", 0.80);
          autumnTree.position.set(sl.heritageTree.x, 0.45, sl.heritageTree.z);
          g.add(autumnTree);
        }
      }
    }

    // ---- 3. CITY (Ambient LV.3 Sky-Blue Tower ONLY when custom city slots aren't already filled; zero clutter in front of Miami Port!) ----
    {
      const g = groups.city;
      clearGroup(g);
      const lv = island.biomes.city.level;
      triggerSpringIfChanged("city", `${island.year}-${island.archetype}-${lv}-${modelsLoaded}`);
      if (lv >= 3 && !(occupiedSlots["city-1"] && occupiedSlots["city-3"])) {
        const sk = bp.upgradeAnchors.skyscraper;
        const skyA = buildClaySkyscraper3D(1.24, 0x7dd3fc, 0xfef3c7);
        skyA.scale.set(0.70, 0.82, 0.70);
        skyA.position.set(sk.x, 0.45, sk.z);
        skyA.rotation.y = -0.4;
        g.add(skyA);
        colWorld.register({ id: "upgrade-skyscraper", x: sk.x, z: sk.z, radius: sk.radius + 0.04 });
      }
    }

    // ---- 4. FOREST (Compact EYEZMAZE Emerald Trees + Stone-Rimmed Pond + Polka-Dot Mushroom Cottage + Gramophone Stump!) ----
    {
      const g = groups.forest;
      clearGroup(g);
      const lv = island.biomes.forest.level;
      const extra = island.biomes.forest.extraCount;
      triggerSpringIfChanged("forest", `${island.year}-${island.archetype}-${lv}-${modelsLoaded}`);
      dynamicRefs.current.balloon = null;
      dynamicRefs.current.vinylDisc = null;

      if (lv > 0) {
        const t1 =
          island.archetype === "desert-oasis"
            ? spawn("palm", 0.72, sl.treePine.x, 0.45, sl.treePine.z)
            : (() => {
                const tr = buildEyezmazeTree3D("emerald", 0.72);
                tr.position.set(sl.treePine.x, 0.45, sl.treePine.z);
                return tr;
              })();
        const t2 =
          island.archetype === "desert-oasis"
            ? spawn("palm", 0.70, sl.treeOak.x, 0.45, sl.treeOak.z)
            : (() => {
                const tr = buildEyezmazeTree3D("meadow", 0.70);
                tr.position.set(sl.treeOak.x, 0.45, sl.treeOak.z);
                tr.rotation.y = 1.2;
                return tr;
              })();
        if (t1) {
          g.add(t1);
          colWorld.register({ id: "pine", x: sl.treePine.x, z: sl.treePine.z, radius: 0.22 });
        }
        if (t2) {
          g.add(t2);
          colWorld.register({ id: "oak", x: sl.treeOak.x, z: sl.treeOak.z, radius: 0.22 });
        }

        if (lv >= 2) {
          const mu = bp.upgradeAnchors.mushroom;
          const mush = buildMushroomTent();
          mush.scale.setScalar(0.56);
          mush.position.set(mu.x, 0.45, mu.z);
          g.add(mush);
          colWorld.register({ id: "upgrade-mushroom", x: mu.x, z: mu.z, radius: mu.radius + 0.04 });

          const pondColor =
            island.archetype === "desert-oasis"
              ? 0x10b981
              : island.archetype === "winter-glacier"
              ? 0xbae6fd
              : 0x29ccf8;
          const lakeRim = new THREE.Mesh(
            new THREE.TorusGeometry(sl.pond.radius, 0.038, 8, 24),
            new THREE.MeshToonMaterial({ color: 0xb97c46, gradientMap: getEyezmazeToonGradient() })
          );
          lakeRim.rotation.x = Math.PI / 2;
          lakeRim.scale.set(1.10, 0.84, 1);
          lakeRim.position.set(sl.pond.x, 0.458, sl.pond.z);
          const lake = new THREE.Mesh(
            new THREE.CylinderGeometry(sl.pond.radius - 0.02, sl.pond.radius - 0.02, 0.04, 24),
            new THREE.MeshBasicMaterial({
              color:
                effectiveSky === "sunset"
                  ? 0x4eb8cc
                  : effectiveSky === "aurora"
                  ? 0x1a8ca8
                  : pondColor,
            })
          );
          (lake.material as THREE.Material).userData = {
            waterRole: island.archetype === "desert-oasis" ? undefined : "water",
            outlineParameters: { visible: false },
          };
          lake.userData = { outlineParameters: { visible: false } };
          lake.position.set(sl.pond.x, 0.448, sl.pond.z);
          lake.scale.set(1.10, 1, 0.84);
          g.add(lakeRim, lake);
          colWorld.register({ id: "lake", x: sl.pond.x, z: sl.pond.z, radius: sl.pond.radius + 0.06 });
        }

        if (extra >= 1 && !occupiedSlots["forest-1"]) {
          const fire = spawn("campfire", 0.24, sl.pond.x - 0.36, 0.45, sl.pond.z + 0.62);
          if (fire) g.add(fire);
        }

        if (lv >= 3) {
          const vn = bp.upgradeAnchors.vinyl;
          const { group: vinyl, disc } = buildVinylStump();
          vinyl.scale.setScalar(0.56);
          vinyl.position.set(vn.x, 0.45, vn.z);
          g.add(vinyl);
          colWorld.register({ id: "upgrade-vinyl", x: vn.x, z: vn.z, radius: vn.radius + 0.04 });
          dynamicRefs.current.vinylDisc = disc;
        }
      }
    }

    // ---- 5. COAST (Hand-Sculpted EYEZMAZE Docks Across All 8 Worlds + Compact Outward Palm + Clear-Sightline Lighthouse + Sailboat) ----
    {
      const g = groups.coast;
      clearGroup(g);
      const lv = island.biomes.coast.level;
      triggerSpringIfChanged("coast", `${island.year}-${island.archetype}-${lv}-${modelsLoaded}`);
      dynamicRefs.current.sailBoat = null;
      dynamicRefs.current.lighthouseBeam = null;
      dynamicRefs.current.lighthouseBeamMat = null;

      if (lv > 0) {
        const customDock = buildCustomDock3D(island.archetype);
        if (customDock) {
          g.add(customDock);
        }

        const palm =
          island.archetype === "winter-glacier"
            ? (() => {
                const tr = buildEyezmazeTree3D("emerald", 0.82);
                tr.position.set(sl.coastPalm.x, 0.45, sl.coastPalm.z);
                return tr;
              })()
            : spawn("palm", 0.76, sl.coastPalm.x, 0.45, sl.coastPalm.z, -0.78);
        if (palm) g.add(palm);

        if (lv >= 3) {
          const { group: lh, beamPivot, beamMat, nightLight } = buildLighthouse3D();
          lh.scale.setScalar(0.78);
          lh.position.set(sl.lighthouse.x, 0.45, sl.lighthouse.z);
          beamMat.opacity =
            effectiveSky === "aurora" ? 0.58 : effectiveSky === "sunset" ? 0.34 : 0.0;
          nightLight.intensity = effectiveSky === "aurora" ? 2.8 : 0;
          g.add(lh);
          colWorld.register({ id: "lighthouse", x: sl.lighthouse.x, z: sl.lighthouse.z, radius: 0.38 });
          dynamicRefs.current.lighthouseBeam = beamPivot;
          dynamicRefs.current.lighthouseBeamMat = beamMat;

          if (bp.surroundings !== "sky" && bp.surroundings !== "desert") {
            const boat = spawn("boatSail", 1.15, 0, -0.22, 5.15, Math.PI / 2);
            if (boat) {
              const screen = buildSailboatCinemaScreen(getLatestPhoto("coast"));
              boat.add(screen);
              g.add(boat);
              dynamicRefs.current.sailBoat = boat;
            }
          }
        }
      }
    }

    // ---- 6. WONDER (Floating Armillary Rings ONLY when wonder-1 slot is unoccupied so it NEVER stacks atop World Cup Trophy!) ----
    {
      const g = groups.wonder;
      clearGroup(g);
      const lv = island.biomes.wonder.level;
      triggerSpringIfChanged("wonder", `${island.year}-${island.archetype}-${lv}-${modelsLoaded}`);
      dynamicRefs.current.armillaryRings = [];
      dynamicRefs.current.magicCarpet = null;

      if (lv >= 3 && !occupiedSlots["wonder-1"]) {
        const { group: arm, rings } = buildArmillaryWonder();
        arm.position.set(sl.wonder.x, bp.highland.topY, sl.wonder.z);
        g.add(arm);
        dynamicRefs.current.armillaryRings = rings;
      }
    }

    // ---- TINY-GLADE CONTEXTUAL MICRO-DECORATIONS (Wildflowers, Warm Streetlamps, Beach Pebbles) ----
    {
      const decorGroup = decorGroupRef.current;
      if (decorGroup) {
        clearGroup(decorGroup);
        decorGroup.add(
          buildContextualMicroDecor3D({
            hasWildflowers: island.diversity.hasWildflowers,
            hasStreetLamps: island.diversity.hasStreetLamps,
            hasBeachDetails: island.diversity.hasBeachDetails,
            hasFestiveBunting: island.diversity.hasFestiveBunting,
            isNightOrSunset: effectiveSky === "aurora" || effectiveSky === "sunset",
            streetLamps: bp.streetLamps,
          })
        );
      }
      // Rebuild cozy warm dusk/night street-lamp glow halos matching THIS island's street lamp coordinates!
      const halosGroup = dynamicRefs.current.lampHalosGroup;
      if (halosGroup) {
        clearGroup(halosGroup);
        if (island.diversity.hasStreetLamps) {
          const haloGeo = new THREE.SphereGeometry(0.24, 12, 10);
          bp.streetLamps.forEach((l) => {
            const ly = getTerrainHeight(l.x, l.z, island.archetype);
            const haloMat = new THREE.MeshBasicMaterial({
              color: effectiveSky === "aurora" ? 0xffe58f : 0xffbe5c,
              transparent: true,
              opacity: effectiveSky === "aurora" ? 0.42 : 0.3,
              depthWrite: false,
            });
            const orb = new THREE.Mesh(haloGeo, haloMat);
            orb.position.set(l.x, ly + 0.50, l.z);
            halosGroup.add(orb);
          });
          disableOutlineOnObject(halosGroup);
        }
        halosGroup.visible = effectiveSky === "sunset" || effectiveSky === "aurora";
      }
    }

    // ---- SINGLE UNIFIED WATER-FREE 3-STAGE RAIL TRANSPORT + 4-AXIS DNA SKY EVOLUTIONS! ----
    {
      clearGroup(synergyGroup);
      dynamicRefs.current.trainLoco = null;
      dynamicRefs.current.trainCar = null;
      dynamicRefs.current.trainWheels = [];
      dynamicRefs.current.trainChimneyTip = null;
      dynamicRefs.current.trainHeadlampLight = null;
      dynamicRefs.current.paperPlanes = [];
      dynamicRefs.current.skyLanterns = [];
      dynamicRefs.current.propPlaneRoot = null;
      dynamicRefs.current.propPlaneProp = null;
      dynamicRefs.current.propPlanePuffs = [];
      dynamicRefs.current.miniUfoRoot = null;
      dynamicRefs.current.miniUfoRing = null;
      dynamicRefs.current.miniUfoBeam = null;

      const isNightOrSunset = effectiveSky === "aurora" || effectiveSky === "sunset";
      const effectiveRailTier: TrainTier = trainTierOverride ?? island.diversity.trainTier;

      if (effectiveRailTier !== "none" && activeCombo !== "film-coaster") {
        // Twin metallic rails + miniature wooden sleepers along the entire ground route!
        synergyGroup.add(buildRailwayTrack3D(island.archetype));

        // Real visible chunky stone arch tunnel portals mounted directly on the northern cliff faces!
        synergyGroup.add(buildTrainTunnelPortals(island.archetype));

        const startPt = getRailwayPoint(0.8, island.archetype);
        let loco: THREE.Group;
        let car: THREE.Group | null = null;
        let allWheels: THREE.Mesh[] = [];
        let chimneyTip: THREE.Vector3 | null = null;

        if (effectiveRailTier === "trolley") {
          const built = buildBlueTrolley3D();
          loco = built.group;
          allWheels = built.wheels;
          chimneyTip = built.chimneyTip;
        } else if (effectiveRailTier === "express") {
          const builtLoco = buildBulletExpressLoco3D(isNightOrSunset);
          const builtCar = buildBulletExpressCar3D(isNightOrSunset);
          loco = builtLoco.group;
          car = builtCar.group;
          allWheels = [...builtLoco.wheels, ...builtCar.wheels];
          chimneyTip = builtLoco.chimneyTip;
        } else {
          const builtLoco = buildClayTrainLoco3D();
          const builtCar = buildClayTrainCar3D();
          loco = builtLoco.group;
          car = builtCar.group;
          allWheels = [...builtLoco.wheels, ...builtCar.wheels];
          chimneyTip = builtLoco.chimneyTip;
        }

        // Real moving headlamp PointLight attached to the vehicle nose!
        const headlampLight = new THREE.PointLight(
          effectiveRailTier === "express" ? 0xbae6fd : 0xffdf8e,
          effectiveSky === "aurora" ? 3.2 : effectiveSky === "sunset" ? 1.4 : 0,
          4.8,
          1.6
        );
        headlampLight.position.set(0, 0.26, 0.44);
        loco.add(headlampLight);

        loco.position.set(startPt.x, startPt.y + 0.015, startPt.z);
        synergyGroup.add(loco);
        if (car) {
          car.position.set(startPt.x, startPt.y + 0.015, startPt.z);
          synergyGroup.add(car);
        }

        dynamicRefs.current.trainLoco = loco;
        dynamicRefs.current.trainCar = car;
        dynamicRefs.current.trainWheels = allWheels;
        dynamicRefs.current.trainChimneyTip = chimneyTip;
        dynamicRefs.current.trainHeadlampLight = headlampLight;
      }

      // 4-Axis Evolution B: Wilderness / National Parks Pastel Rainbow Arch — pushed BEHIND the highland & raised so its
      // cloud-cushioned bases float cleanly above & behind tall upper-plateau landmarks (ZERO trophy clipping!)
      if (island.diversity.hasWaterfallRainbow) {
        const rb = buildWaterfallRainbow3D();
        rb.position.set(bp.mountain.x * 0.3, bp.highland.topY + 1.32, bp.mountain.z - 1.05);
        rb.rotation.y = -bp.mountain.x * 0.10;
        synergyGroup.add(rb);
      }

      // 4-Axis Evolution C: Story / Campus Memory Gliding Origami Paper Planes + Dusk/Aurora Sky Lanterns!
      if (island.diversity.hasPaperPlanes) {
        const { group: ppGroup, planes, lanterns } = buildPaperPlanesAndLanterns3D(isNightOrSunset);
        synergyGroup.add(ppGroup);
        dynamicRefs.current.paperPlanes = planes;
        dynamicRefs.current.skyLanterns = lanterns;
      }

      // 4-Axis Evolution D1: Voyage / Globe-Trotter Vintage Red Propeller Biplane w/ Cloud Trail!
      if (island.diversity.hasPropellerPlane) {
        const { group: apGroup, planeRoot, propeller, puffs } = buildPropellerPlane3D();
        synergyGroup.add(apGroup);
        dynamicRefs.current.propPlaneRoot = planeRoot;
        dynamicRefs.current.propPlaneProp = propeller;
        dynamicRefs.current.propPlanePuffs = puffs;
      }

      // 4-Axis Evolution D2: 6/6 Secret Recipes / LV.18 MAX Classic EYEZMAZE Mini UFO Tribute!
      if (island.diversity.hasMiniUfo && activeEnding !== "ufo-tourists") {
        const { group: ufoGroup, ring, beam } = buildMiniUfo3D();
        const bm = beam.material as THREE.MeshBasicMaterial;
        bm.color.setHex(
          effectiveSky === "sunset" ? 0xffcf85 : effectiveSky === "aurora" ? 0x5eead4 : 0x7dd3fc
        );
        bm.userData = { ...bm.userData, baseOpacity: effectiveSky === "sunset" ? 0.10 : 0.16 };
        synergyGroup.add(ufoGroup);
        dynamicRefs.current.miniUfoRoot = ufoGroup;
        dynamicRefs.current.miniUfoRing = ring;
        dynamicRefs.current.miniUfoBeam = beam;
      }
    }

    // ---- ON-DEMAND SINGLE COMBO THEATER (Clean by default; plays only the clicked passport stamp!) ----
    {
      clearGroup(comboGroup);
      const sampleUrls = island.tripsOnIsland
        .map((t) => t.photos[0]?.url)
        .filter(Boolean) as string[];
      const { group: cg, refs } = buildCombos3D(
        activeCombo ? [activeCombo] : [],
        sampleUrls,
        island.archetype
      );
      comboGroup.add(cg);
      comboAnimRef.current = refs;
    }

    // ---- ON-DEMAND SECRET ENDING (Clean by default; plays when user triggers secret ending!) ----
    {
      clearGroup(endingGroup);
      const sampleUrls = island.tripsOnIsland
        .map((t) => t.photos[0]?.url)
        .filter(Boolean) as string[];
      const { group: eg, refs } = buildSecretEnding3D(
        activeEnding,
        island.year,
        sampleUrls
      );
      endingGroup.add(eg);
      endingAnimRef.current = refs;
    }

    // Dedicated lighthouse contact shadow (every placed trip already gets its own exact shadow in tripModelsGroup!)
    const addContactShadow = (grp: THREE.Group, x: number, y: number, z: number, r: number) => {
      const sh = createContactShadowDisc(r, r * 0.85, 0.18);
      sh.position.set(x, y + 0.012, z);
      grp.add(sh);
    };
    if (island.biomes.coast.level >= 3) {
      addContactShadow(groups.coast, sl.lighthouse.x, 0.45, sl.lighthouse.z, 0.46);
    }

    // Enable gentle shadow casting & receiving across all sculpted landmarks + apply silky Ghibli-EYEZMAZE cel shading!
    const enableCozyShadows = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          const mat = Array.isArray(m.material) ? m.material[0] : m.material;
          if (mat && !mat.transparent) {
            m.castShadow = true;
            m.receiveShadow = true;
          }
        }
      });
    };
    BIOME_ORDER.forEach((b) => {
      enableCozyShadows(groups[b]);
      applyEyezmazeToonStyle(groups[b], 0.0034);
    });
    if (tripModelsGroup) {
      enableCozyShadows(tripModelsGroup);
      applyEyezmazeToonStyle(tripModelsGroup, 0.0034);
    }
    // Note: train & vehicles already cast shadows; skip shadow casting on ~100 tiny sleepers/sky FX in synergyGroup!
    applyEyezmazeToonStyle(synergyGroup, 0.003);
    if (decorGroupRef.current) applyEyezmazeToonStyle(decorGroupRef.current, 0.0024);
    applyEyezmazeToonStyle(comboGroup, 0.003);
    applyEyezmazeToonStyle(endingGroup, 0.0032);
  }, [island, activeCombo, activeEnding, modelsLoaded, hybridMode, effectiveSky, trainTierOverride]);

  const bgGradient =
    effectiveSky === "aurora"
      ? "linear-gradient(180deg, #0b1938 0%, #16325e 52%, #133b63 100%)"
      : effectiveSky === "sunset"
      ? "linear-gradient(180deg, #f99652 0%, #f59ea0 38%, #59b6e6 74%, #2686c4 100%)"
      : island.archetype === "floating-cloud"
      ? "linear-gradient(180deg, #0694f2 0%, #3ec7ff 48%, #a6e8ff 100%)"
      : island.archetype === "desert-oasis"
      ? "linear-gradient(180deg, #27b9f5 0%, #86e0ff 42%, #f5d27a 72%, #d99b4e 100%)"
      : "linear-gradient(180deg, #32d2d8 0%, #5ee0e4 30%, #2478d6 60%, #1b5fb8 100%)";

  return (
    <div
      className="w-full h-full relative overflow-hidden"
      style={{ background: bgGradient, transition: "background 1s ease" }}
    >
      {/* Silky Aurora & Starfield Backdrop */}
      {effectiveSky === "aurora" && (
        <svg
          viewBox="0 0 900 220"
          className="absolute top-0 left-0 right-0 w-full h-[42%] z-0 pointer-events-none select-none"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="bgAurora3d" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0" />
              <stop offset="28%" stopColor="#34d399" stopOpacity="0.62" />
              <stop offset="62%" stopColor="#38bdf8" stopOpacity="0.52" />
              <stop offset="86%" stopColor="#a78bfa" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#c084fc" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[
            [68, 42, 2.2],
            [154, 28, 1.8],
            [248, 56, 2.5],
            [365, 26, 2.0],
            [495, 44, 2.3],
            [618, 30, 1.9],
            [726, 52, 2.4],
            [828, 36, 1.8],
          ].map(([sx, sy, sr], idx) => (
            <circle
              key={idx}
              cx={sx}
              cy={sy}
              r={sr}
              fill={idx % 2 === 0 ? "#fef9c3" : "#e0f2fe"}
              className="star-blink"
              style={{ animationDelay: `${idx * 0.32}s` }}
            />
          ))}
          <path d="M808,38 A15,15 0 1,0 828,58 A12,12 0 1,1 808,38 Z" fill="#fef9c3" />
          <g className="aurora-anim">
            <path
              d="M20,95 Q230,22 440,78 T880,48 L880,122 Q630,154 415,108 T20,142 Z"
              fill="url(#bgAurora3d)"
            />
          </g>
        </svg>
      )}

      {/* Full-Viewport Three.js Canvas (Clean default cursor; pointer/grab ONLY on interactive toys!) */}
      <div
        ref={mountRef}
        className="absolute inset-0 z-10 cursor-default"
        onMouseLeave={() => {
          hoveredBiomeRef.current = null;
          hoveredOnkyIdxRef.current = null;
          setHoverTip(null);
        }}
      />

      {/* Whisper-Light EYEZMAZE Cream-Ink Hover Label Above Dock */}
      <div
        className={`fixed bottom-[76px] left-1/2 -translate-x-1/2 z-30 pointer-events-none transition-all duration-200 ${
          hoverTip ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1.5"
        }`}
      >
        {hoverTip && (
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-2xl bg-[#fffef7] border-2 border-[#2b1f16] text-[#2b1f16] shadow-[0_3px_0_#2b1f16] whitespace-nowrap">
            <span className="text-sm leading-none">{hoverTip.icon}</span>
            <span className="text-xs font-extrabold tracking-tight">{hoverTip.title}</span>
            <span className="text-[#c5b6a0] text-xs">·</span>
            <span className="text-[11px] text-[#6d5947] font-semibold">{hoverTip.subtitle}</span>
          </div>
        )}
      </div>
    </div>
  );
}
