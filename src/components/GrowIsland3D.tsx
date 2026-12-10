"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { ComputedIslandState } from "@/lib/islandEngine";
import {
  CC0_MODELS,
  CLAY_LANDMARKS,
  CLAY_LANDMARK_ORDER,
  detectClayLandmark,
  detectRegionStyle,
  REGION_STYLES,
} from "@/lib/regionAssets";
import {
  buildArmillaryWonder,
  buildClaySeagull3D,
  buildClaySkyscraper3D,
  buildClayTrainCar3D,
  buildClayTrainLoco3D,
  buildClearSkyAndSun3D,
  buildCombos3D,
  buildContextualMicroDecor3D,
  buildCustomRecipeAsset3D,
  buildIslandTerrain3D,
  buildLensHoodSummit,
  buildMushroomTent,
  buildNightFireflies3D,
  buildRailwayTrack3D,
  buildSailboatCinemaScreen,
  buildSculptedLandmark3D,
  buildSecretEnding3D,
  buildSuitcaseGondola,
  buildTrainTunnelPortals,
  buildVinylStump,
  ComboAnimatedRefs,
  createSoftFadeTexture,
  createStylizedOceanMaterial,
  getDockPlacement,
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
import { SCENE_LAYOUT } from "@/lib/collisionRules";
import { growSound } from "@/lib/soundFx";

export type SkyMode = "auto" | "day" | "sunset" | "aurora";

interface GrowIsland3DProps {
  island: ComputedIslandState;
  selectedBiome: BiomeType | null;
  activeCombo: ComboId | null;
  activeEnding: SecretEndingId | null;
  skyOverride: SkyMode;
  hybridMode: boolean;
  resetTrigger: number;
  captureSnapshotRef?: React.MutableRefObject<(() => string | null) | null>;
  onSelectBiome: (biome: BiomeType) => void;
  onInteractOnky?: (message: string) => void;
  onClickEmpty?: () => void;
}

interface OnkyRig {
  name: string;
  root: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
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
    new THREE.MeshPhysicalMaterial({
      color: 0xff4d8d,
      emissive: 0xe11d48,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      clearcoat: 0.65,
    }),
    new THREE.MeshPhysicalMaterial({
      color: 0xfb7185,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.3,
      roughness: 0.25,
      clearcoat: 0.6,
    }),
    new THREE.MeshPhysicalMaterial({
      color: 0xff8fab,
      emissive: 0xfb7185,
      emissiveIntensity: 0.28,
      roughness: 0.24,
      clearcoat: 0.6,
    }),
  ];

  emit(origin: THREE.Vector3, count = 4) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.geo, this.mats[i % this.mats.length]);
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.8;
      const spread = 0.08 + Math.random() * 0.14;
      m.position.set(
        origin.x + Math.cos(angle) * spread,
        origin.y + Math.random() * 0.14,
        origin.z + Math.sin(angle) * spread
      );
      m.scale.setScalar(0.01);
      this.group.add(m);
      this.hearts.push({
        mesh: m,
        vel: new THREE.Vector3(
          Math.cos(angle) * (0.28 + Math.random() * 0.25),
          0.78 + Math.random() * 0.42,
          Math.sin(angle) * (0.28 + Math.random() * 0.25)
        ),
        age: 0,
        maxLife: 1.05 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        targetScale: 0.82 + Math.random() * 0.42,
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

/** Authentic EYEZMAZE GROW faceless rounded-square ("圆方") glossy clay Onky! */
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

  const clayMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.26,
    metalness: 0.02,
    clearcoat: 0.46,
    clearcoatRoughness: 0.22,
  });

  // Pillowy rounded-square ("圆方") clay torso
  const torso = new THREE.Mesh(
    createRoundedSquareClayGeometry(0.245, 0.225, 0.205, 0.068),
    clayMat
  );
  torso.position.y = 0.22;
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Iconic EYEZMAZE pillowy rounded-square ("圆方") faceless marshmallow head!
  const head = new THREE.Mesh(
    createRoundedSquareClayGeometry(0.325, 0.285, 0.285, 0.088),
    clayMat
  );
  head.position.y = 0.465;
  head.castShadow = true;
  head.receiveShadow = true;
  body.add(head);

  // Chubby stubby rounded clay arms
  const armGeo = new THREE.CapsuleGeometry(0.046, 0.088, 8, 12);
  const leftArm = new THREE.Mesh(armGeo, clayMat);
  leftArm.position.set(-0.158, 0.25, 0);
  leftArm.rotation.z = 0.46;
  leftArm.castShadow = true;
  body.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, clayMat);
  rightArm.position.set(0.158, 0.25, 0);
  rightArm.rotation.z = -0.46;
  rightArm.castShadow = true;
  body.add(rightArm);

  // Chubby stubby clay legs
  const legGeo = new THREE.CapsuleGeometry(0.05, 0.072, 8, 12);
  const leftLeg = new THREE.Mesh(legGeo, clayMat);
  leftLeg.position.set(-0.066, 0.078, 0);
  leftLeg.castShadow = true;
  body.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, clayMat);
  rightLeg.position.set(0.066, 0.078, 0);
  rightLeg.castShadow = true;
  body.add(rightLeg);

  if (withCamera) {
    const camBody = new THREE.Mesh(
      createRoundedSquareClayGeometry(0.118, 0.08, 0.058, 0.016),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.36 })
    );
    camBody.position.set(0, 0.24, 0.135);
    camBody.castShadow = true;
    body.add(camBody);

    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.036, 14),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.4 })
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.24, 0.168);
    body.add(lens);
  }

  // Generous invisible grab hitbox so clicking/dragging Onkys feels effortless!
  const hitBox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 0.76, 10),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitBox.position.y = 0.36;
  body.add(hitBox);

  return {
    name,
    root,
    body,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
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
  beamPivot.add(new THREE.Mesh(beamGeo, beamMat));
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
  const burnerLight = new THREE.PointLight(0xffb703, 1.3, 3.2);
  burnerLight.position.y = 0.28;

  g.add(env, band, basket, flame, burnerLight);
  return g;
}

function buildSnowMountains3D(fullHeight: boolean): THREE.Group {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshPhysicalMaterial({
    color: 0x738aa3,
    roughness: 0.52,
    metalness: 0.02,
    clearcoat: 0.18,
  });
  const snowMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.3,
    metalness: 0.01,
    clearcoat: 0.38,
  });

  const h1 = fullHeight ? 2.15 : 1.05;
  const r1 = fullHeight ? 1.15 : 0.78;
  // Smooth 36-segment glossy clay snow cone!
  const peak1 = new THREE.Mesh(new THREE.ConeGeometry(r1, h1, 36), rockMat);
  peak1.position.set(0, h1 / 2, 0);
  peak1.castShadow = true;
  peak1.receiveShadow = true;
  g.add(peak1);

  if (fullHeight) {
    const cap1 = new THREE.Mesh(new THREE.ConeGeometry(r1 * 0.43, h1 * 0.42, 36), snowMat);
    cap1.position.set(0, h1 * 0.795, 0);
    g.add(cap1);

    // Soft creamy scalloped snow-cap drape beads along main snowline (zero harsh seam!)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), snowMat);
      puff.scale.set(1.15, 0.72, 1.15);
      puff.position.set(Math.cos(a) * r1 * 0.39, h1 * 0.59, Math.sin(a) * r1 * 0.39);
      g.add(puff);
    }

    const peak2 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.38, 32), rockMat);
    peak2.position.set(-0.92, 0.69, 0.25);
    peak2.castShadow = true;
    peak2.receiveShadow = true;
    const cap2 = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.56, 32), snowMat);
    cap2.position.set(-0.92, 1.11, 0.25);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), snowMat);
      p2.scale.set(1.1, 0.7, 1.1);
      p2.position.set(-0.92 + Math.cos(a) * 0.28, 0.84, 0.25 + Math.sin(a) * 0.28);
      g.add(p2);
    }
    g.add(peak2, cap2);
  }
  return g;
}

export default function GrowIsland3D({
  island,
  selectedBiome,
  activeCombo,
  activeEnding,
  skyOverride,
  hybridMode,
  resetTrigger,
  captureSnapshotRef,
  onSelectBiome,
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
  const hoveredOnkyIdxRef = useRef<number | null>(null);

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const modelsCacheRef = useRef<Record<string, THREE.Object3D>>({});
  const clayTexCacheRef = useRef<Record<string, THREE.Texture>>({});

  const terrainContainerRef = useRef<THREE.Group | null>(null);
  const decorGroupRef = useRef<THREE.Group | null>(null);
  const biomeGroupsRef = useRef<Record<BiomeType, THREE.Group> | null>(null);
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
  const physicsStateRef = useRef({
    slideU: 0,
    paraY: 3.6,
    paraVy: 0,
    paraState: "falling" as "falling" | "landed",
    paraRestTimer: 0,
    paraSpring: new SpringDamper(1),
    rocketSmokeTimer: 0,
    trainSteamTimer: 0,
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
    skyEnv: SkyEnvironmentRefs | null;
    seagulls: SeagullRig[];
    firefliesGroup: THREE.Group | null;
    fireflies: THREE.Mesh[];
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
    heroOnky: OnkyRig | null;
    coupleA: OnkyRig | null;
    coupleB: OnkyRig | null;
    babyOnky: OnkyRig | null;
    heartMesh: THREE.Mesh | null;
    flashLight: THREE.PointLight | null;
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
    skyEnv: null,
    seagulls: [],
    firefliesGroup: null,
    fireflies: [],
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
    heroOnky: null,
    coupleA: null,
    coupleB: null,
    babyOnky: null,
    heartMesh: null,
    flashLight: null,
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

  const onSelectBiomeRef = useRef(onSelectBiome);
  onSelectBiomeRef.current = onSelectBiome;

  const onInteractOnkyRef = useRef(onInteractOnky);
  onInteractOnkyRef.current = onInteractOnky;

  const onClickEmptyRef = useRef(onClickEmpty);
  onClickEmptyRef.current = onClickEmpty;

  const effectiveSky = skyOverride === "auto" ? island.skyMode : skyOverride;

  useEffect(() => {
    if (resetTrigger === 0 || !cameraRef.current || !controlsRef.current) return;
    camGlideRef.current = {
      pos: new THREE.Vector3(0, 6.9, 15.2),
      target: new THREE.Vector3(0, 1.15, -0.2),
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

  // Update Hero Onky target on landmark select
  useEffect(() => {
    if (!selectedBiome || !dynamicRefs.current.heroOnky) return;
    const [tx, ty, tz] = ONKY_SPOTS_3D[selectedBiome];
    dynamicRefs.current.heroOnky.target.set(tx, ty, tz);
    if (dynamicRefs.current.flashLight) {
      dynamicRefs.current.flashLight.position.set(tx, ty + 0.65, tz);
      dynamicRefs.current.flashLight.intensity = 4.5;
    }
  }, [selectedBiome]);

  // 1. Initialize Three.js Scene & Load 20 CC0 GLB Models + 6 Route-A Clay Sprites
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 740;
    const height = container.clientHeight || 500;

    const scene = new THREE.Scene();
    dynamicRefs.current.scene = scene;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 220);
    camera.position.set(0, 6.9, 15.2);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Procedural Studio IBL Environment Reflection (gives glossy clay clearcoat silky studio highlights!)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const studioEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(studioEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.42;
    studioEnv.dispose();

    if (captureSnapshotRef) {
      captureSnapshotRef.current = () => {
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL("image/png");
      };
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.rotateSpeed = 0.65;
    controls.zoomSpeed = 0.72;
    controls.enablePan = false;
    controls.minDistance = 10.5;
    controls.maxDistance = 24;
    controls.minPolarAngle = 0.45;
    controls.maxPolarAngle = 1.24;
    controls.target.set(0, 1.15, -0.2);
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

    // 3 Soaring Glossy Clay Seagulls gliding gracefully above the island & palm islet!
    const seagulls = [
      buildClaySeagull3D(5.2, 3.6, 0.34, 0.2),
      buildClaySeagull3D(6.4, 4.1, 0.27, 2.5),
      buildClaySeagull3D(4.6, 3.2, 0.38, 4.4),
    ];
    seagulls.forEach((sg) => scene.add(sg.group));
    dynamicRefs.current.seagulls = seagulls;

    // 14 Magical Golden Night Fireflies drifting above the central forest pond at sunset/night!
    const { group: ffGroup, flies } = buildNightFireflies3D();
    scene.add(ffGroup);
    dynamicRefs.current.firefliesGroup = ffGroup;
    dynamicRefs.current.fireflies = flies;

    // 5-Light Miniature Clay Studio Rig (Hemisphere + Tight-Frustum Key Sun + Rim + Ocean Turquoise Under-Bounce + Flash)
    const hemiLight = new THREE.HemisphereLight(0xdff4ff, 0x739c64, 0.88);
    scene.add(hemiLight);
    dynamicRefs.current.hemiLight = hemiLight;

    const sunLight = new THREE.DirectionalLight(0xfff7e6, 1.38);
    sunLight.position.set(8.5, 14, 9.5);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 3;
    sunLight.shadow.camera.far = 34;
    const d = 7.2; // Tightened frustum for razor-crisp soft clay diorama shadows!
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.025;
    sunLight.shadow.radius = 2.8;
    scene.add(sunLight);
    dynamicRefs.current.sunLight = sunLight;

    const rimLight = new THREE.DirectionalLight(0xa5d8ff, 0.46);
    rimLight.position.set(-9, 6.5, -8);
    scene.add(rimLight);
    dynamicRefs.current.rimLight = rimLight;

    // Subtle turquoise ocean under-bounce fill light (illuminates cliff & floating-island undersides!)
    const oceanBounceLight = new THREE.DirectionalLight(0x5eead4, 0.34);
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

    // Crystal-Clear Opaque Rolling-Wave 3D Ocean extending to a sharp horizon!
    const oceanGeo = new THREE.PlaneGeometry(115, 115, 140, 140);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = createStylizedOceanMaterial();
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.y = -0.24;
    scene.add(ocean);
    dynamicRefs.current.oceanGeo = oceanGeo;
    dynamicRefs.current.oceanMat = oceanMat;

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
    scene.add(isletGroup);

    // 3D Sculpted Floating Heart Particle System for Onky click & drag interactions!
    const heartSys = new FloatingHeartSystem();
    scene.add(heartSys.group);

    // Authentic Rounded-Square ("圆方") Faceless Glossy Clay Onky Family (ALL 4 placed via audited SCENE_LAYOUT!)
    const [hSpot, pSpot, ySpot, bSpot] = SCENE_LAYOUT.onkyHomeSpots;
    const heroOnky = buildFacelessOnky("相机小黄豆丁", 0xf8e45c, true, 1.0);
    heroOnky.pos.set(hSpot.x, 0.45, hSpot.z);
    heroOnky.target.copy(heroOnky.pos);
    heroOnky.root.position.copy(heroOnky.pos);
    heroOnky.root.userData.onkyIdx = 0;
    scene.add(heroOnky.root);
    dynamicRefs.current.heroOnky = heroOnky;

    const coupleA = buildFacelessOnky("粉粉豆丁", 0xff99b8, false, 0.96);
    coupleA.pos.set(pSpot.x, 0.45, pSpot.z);
    coupleA.target.copy(coupleA.pos);
    coupleA.root.position.copy(coupleA.pos);
    coupleA.root.rotation.y = 0.45;
    coupleA.root.userData.onkyIdx = 1;
    scene.add(coupleA.root);
    dynamicRefs.current.coupleA = coupleA;

    const coupleB = buildFacelessOnky("小黄豆丁", 0xf8e45c, false, 0.98);
    coupleB.pos.set(ySpot.x, 0.45, ySpot.z);
    coupleB.target.copy(coupleB.pos);
    coupleB.root.position.copy(coupleB.pos);
    coupleB.root.rotation.y = -0.5;
    coupleB.root.userData.onkyIdx = 2;
    scene.add(coupleB.root);
    dynamicRefs.current.coupleB = coupleB;

    const babyOnky = buildFacelessOnky("迷你橘豆丁", 0xffa94d, false, 0.68);
    babyOnky.pos.set(bSpot.x, 0.45, bSpot.z);
    babyOnky.target.copy(babyOnky.pos);
    babyOnky.root.position.copy(babyOnky.pos);
    babyOnky.root.rotation.y = 0.1;
    babyOnky.root.userData.onkyIdx = 3;
    scene.add(babyOnky.root);
    dynamicRefs.current.babyOnky = babyOnky;

    const allOnkys: OnkyRig[] = [heroOnky, coupleA, coupleB, babyOnky];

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
        url,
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
        url,
        (gltf) => {
          modelsCacheRef.current[key] = gltf.scene;
          if (key === "palm") {
            const palm = normalizeModel(gltf.scene, 1.25);
            palm.position.set(-0.15, 0.25, 0);
            isletGroup.add(palm);
          }
          if (key === "chest") {
            const chest = normalizeModel(gltf.scene, 0.32);
            chest.position.set(0.26, 0.26, 0.14);
            chest.rotation.y = -0.5;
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
          const bm = BIOMES[foundBiome];
          const nextTitle = latest ? latest.title : bm.short;
          setHoverTip((prev) =>
            prev?.title === nextTitle
              ? prev
              : {
                  icon: bm.icon,
                  title: nextTitle,
                  subtitle: latest ? `${latest.location} · 点击看原图 · 双击聚焦` : "点击点亮这片地貌",
                }
          );
          return;
        }
      }

      renderer.domElement.style.cursor = "";
      hoveredBiomeRef.current = null;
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
      const hits = raycaster.intersectObjects(Object.values(biomeGroups), true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj) {
          if (obj.userData && obj.userData.biome) {
            const clickedBiome = obj.userData.biome as BiomeType;
            const anchor = BIOME_RING_ANCHORS[clickedBiome];
            triggerClickRipple(anchor.x, anchor.y, anchor.z, 0.65);
            onSelectBiomeRef.current(clickedBiome);
            break;
          }
          obj = obj.parent;
        }
      } else {
        onClickEmptyRef.current?.();
      }
    };

    // Double-click landmark -> smooth camera focus glide; Double-click ocean -> smooth camera reset!
    const BIOME_RING_ANCHORS: Record<BiomeType, { x: number; y: number; z: number; scale: number }> = {
      mountain: { x: 0.25, y: 0.99, z: -1.58, scale: 1.38 },
      heritage: { x: -3.22, y: 0.48, z: 0.08, scale: 1.05 },
      city: { x: 3.22, y: 0.48, z: -0.05, scale: 1.08 },
      forest: { x: -0.08, y: 0.48, z: 0.35, scale: 1.18 },
      coast: { x: -1.5, y: 0.48, z: 2.82, scale: 1.02 },
      wonder: { x: -1.48, y: 0.99, z: -1.48, scale: 0.98 },
    };

    const onDoubleClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(Object.values(biomeGroups), true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj) {
          if (obj.userData && obj.userData.biome) {
            const b = obj.userData.biome as BiomeType;
            const anchor = BIOME_RING_ANCHORS[b];
            // Gently glide camera azimuth toward the focused district while keeping whole island visible
            const dirLen = Math.max(0.8, Math.hypot(anchor.x, anchor.z));
            const ux = anchor.x / dirLen;
            const uz = anchor.z / dirLen;
            camGlideRef.current = {
              pos: new THREE.Vector3(ux * 11.2 + anchor.x * 0.35, 6.2, uz * 11.2 + anchor.z * 0.35 + 2.4),
              target: new THREE.Vector3(anchor.x * 0.32, anchor.y + 0.55, anchor.z * 0.32),
            };
            onSelectBiomeRef.current(b);
            return;
          }
          obj = obj.parent;
        }
      } else {
        // Double-click empty ocean -> smooth glide back to hero diorama framing!
        camGlideRef.current = {
          pos: new THREE.Vector3(0, 6.9, 15.2),
          target: new THREE.Vector3(0, 1.15, -0.2),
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
    });
    ro.observe(container);

    // 60FPS Real Physics & Living Diorama Animation Loop
    let rafId = 0;
    let time = 0;
    let lastTs = performance.now();

    const animate = (nowTs: number) => {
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
        const hb = hoveredBiomeRef.current;
        const haloMat = dynamicRefs.current.hoverRing.material as THREE.MeshBasicMaterial;
        if (hb && !activeDragOnky && !isOrbiting) {
          const anchor = BIOME_RING_ANCHORS[hb];
          dynamicRefs.current.hoverRing.visible = true;
          dynamicRefs.current.hoverRing.position.lerp(
            new THREE.Vector3(anchor.x, anchor.y + 0.012, anchor.z),
            1 - Math.exp(-14 * dt)
          );
          const breathe = anchor.scale * (1.02 + Math.sin(time * 3.2) * 0.045);
          dynamicRefs.current.hoverRing.scale.setScalar(breathe);
          haloMat.opacity += (0.85 - haloMat.opacity) * (1 - Math.exp(-10 * dt));

          dynamicRefs.current.hoverSpotLight.position.lerp(
            new THREE.Vector3(anchor.x, anchor.y + 1.55, anchor.z + 0.35),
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

      // Step ballistic 3D clay particles & 3D floating love hearts!
      particleSys.update(dt);
      heartSys.update(dt, time);
      if (dragHeartCooldown > 0) dragHeartCooldown -= dt;

      // 1. GPU Rolling Ocean Waves + Drifting Summer Clouds + Soaring Seagulls + Night Fireflies
      if (dynamicRefs.current.oceanMat) {
        dynamicRefs.current.oceanMat.uniforms.uTime.value = time;
      }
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
        const x = Math.cos(a) * sg.orbitR + 0.6;
        const z = Math.sin(a) * (sg.orbitR * 0.78) - 0.5;
        const y = sg.orbitY + Math.sin(time * 1.4 + idx * 1.9) * 0.22;
        sg.group.position.set(x, y, z);
        sg.group.rotation.y = Math.atan2(-Math.sin(a) * sg.orbitR, Math.cos(a) * sg.orbitR * 0.78);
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
        const s = Math.max(0.05, entry.spring.step(dt, 185, 13));
        const stretchY = s;
        const squashXZ = s < 1 ? s : 1 / Math.sqrt(Math.max(0.6, s));
        grp.scale.set(
          Math.max(0.05, squashXZ * Math.min(1, s)),
          stretchY,
          Math.max(0.05, squashXZ * Math.min(1, s))
        );
        // Smooth vertical buoyancy lift on hover (never pushes outer buildings sideways!)
        const targetLift = hoveredBiomeRef.current === b && !activeDragOnky && !isOrbiting ? 0.065 : 0;
        grp.position.y += (targetLift - grp.position.y) * (1 - Math.exp(-12 * dt));
      });

      // 4. Unified Water-Free Glossy Clay Steam Train (spinning wheels, bridge pitch tilt & rising steam puffs!)
      const { trainLoco, trainCar, trainWheels, trainChimneyTip } = dynamicRefs.current;
      const curIsland = islandRef.current;
      if (curIsland.hasTrain && trainLoco && trainCar) {
        const place3DCar = (car: THREE.Object3D, lag: number) => {
          const ang = time * 0.56 - lag + 0.8;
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
          // Hide smoothly while inside the northern mountain tunnel between the two stone arch portals!
          car.visible = !(pt.z < -0.52 && pt.x > -2.2 && pt.x < 2.15);
        };
        place3DCar(trainLoco, 0);
        place3DCar(trainCar, 0.31);

        // Spin all 8 brass toy wheels!
        for (let i = 0; i < trainWheels.length; i++) {
          trainWheels[i].rotation.x += dt * 7.5;
        }

        // Emit soft rising white clay steam puffs from the locomotive smokestack when outside the tunnel!
        if (trainLoco.visible && trainChimneyTip) {
          physicsStateRef.current.trainSteamTimer += dt;
          if (physicsStateRef.current.trainSteamTimer > 0.28) {
            physicsStateRef.current.trainSteamTimer = 0;
            trainLoco.updateMatrixWorld();
            const worldChimney = trainChimneyTip.clone().applyMatrix4(trainLoco.matrixWorld);
            particleSys.emitBurst(worldChimney, 1, 0xf8fafc, {
              speed: 0.25,
              upSpeed: 1.35,
              gravity: 1.4,
              floorY: 0.45,
              bounce: 0.0,
              scale: 0.95,
              life: 0.85,
            });
          }
        }
      }

      // 5. Sailboat Cinema Yacht cleanly outside R=5.55 open sea (ZERO dock overlap on ALL 4 archetypes!)
      if (dynamicRefs.current.sailBoat) {
        const bAng = time * 0.34;
        const bx = Math.sin(bAng) * 3.05;
        const bz = 5.58 + Math.cos(bAng * 2) * 0.22;
        dynamicRefs.current.sailBoat.position.set(bx, -0.2 + Math.sin(time * 2.4) * 0.04, bz);
        dynamicRefs.current.sailBoat.rotation.y = Math.cos(bAng) > 0 ? Math.PI / 2 : -Math.PI / 2;
        dynamicRefs.current.sailBoat.rotation.z = Math.sin(time * 2.1) * 0.06;
      }

      // 6. Regular Hot-Air Balloon (West High Sky, smooth Cross-Year Arrival Landing!)
      if (dynamicRefs.current.balloon) {
        dynamicRefs.current.yearArrivalProgress = Math.min(
          1,
          dynamicRefs.current.yearArrivalProgress + dt * 0.85
        );
        const arrivalLift = (1 - dynamicRefs.current.yearArrivalProgress) * 3.8;
        dynamicRefs.current.balloon.position.set(
          -2.75 + Math.sin(time * 0.42) * 0.45,
          2.85 + arrivalLift + Math.cos(time * 0.9) * 0.2,
          -1.65 + Math.cos(time * 0.35) * 0.3
        );
        dynamicRefs.current.balloon.rotation.y = time * 0.25;
      }

      // 7. Suitcase Alpine Gondola (strictly follows collision-audited SCENE_LAYOUT.gondola!)
      if (dynamicRefs.current.gondola) {
        const gCfg = SCENE_LAYOUT.gondola;
        const p = (Math.sin(time * 0.6) + 1) / 2;
        dynamicRefs.current.gondola.position.set(
          gCfg.start.x + (gCfg.end.x - gCfg.start.x) * p,
          gCfg.start.y + (gCfg.end.y - gCfg.start.y) * p - Math.sin(p * Math.PI) * gCfg.sag,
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

      // 14. Unified Physics, Drag-Dangle, Gravity Drop & Happy Heart Animations for ALL 4 Clay Onkys!
      if (dynamicRefs.current.coupleA && dynamicRefs.current.coupleB && dynamicRefs.current.heartMesh) {
        const visibleCouple = curIsland.totalLevel >= 6;
        dynamicRefs.current.coupleA.root.visible = visibleCouple;
        dynamicRefs.current.coupleB.root.visible = visibleCouple;
        if (dynamicRefs.current.babyOnky) {
          dynamicRefs.current.babyOnky.root.visible = curIsland.totalLevel >= 12;
        }
        dynamicRefs.current.heartMesh.visible = visibleCouple;
        if (visibleCouple) {
          const midX = (dynamicRefs.current.coupleA.pos.x + dynamicRefs.current.coupleB.pos.x) * 0.5;
          const midZ = (dynamicRefs.current.coupleA.pos.z + dynamicRefs.current.coupleB.pos.z) * 0.5;
          const midY = Math.max(dynamicRefs.current.coupleA.pos.y, dynamicRefs.current.coupleB.pos.y);
          const hPhase = (time * 0.45) % 1;
          dynamicRefs.current.heartMesh.position.set(midX, midY + 0.72 + hPhase * 0.48, midZ);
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
          // Adorable dangling mid-air kick & inertial tilt while carried by user!
          const kick = Math.sin(time * 24 + idx);
          o.leftLeg.rotation.x = kick * 0.82;
          o.rightLeg.rotation.x = -kick * 0.82;
          o.leftArm.rotation.z = 2.45 + Math.sin(time * 18) * 0.35;
          o.rightArm.rotation.z = -2.45 - Math.sin(time * 18) * 0.35;
          o.leftArm.rotation.x = 0;
          o.rightArm.rotation.x = 0;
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

          if (idx === 0 && dist > 0.08) {
            // Hero Onky obstacle-avoidance steering + highland climb jump!
            const speed = Math.min(2.6, dist * 3.0) * dt;
            const desiredVx = (dx / dist) * speed;
            const desiredVz = (dz / dist) * speed;
            const steered = collisionWorldRef.current.steerAndResolveCharacter(
              o.pos,
              desiredVx,
              desiredVz,
              0.22
            );
            const nextGroundY = getTerrainHeight(steered.x, steered.z, curIsland.archetype);

            // Hard Runtime Safety Jump: climb highland OR leap cleanly OVER an approaching train!
            const nearMovingTrain =
              (trainLoco?.visible &&
                Math.hypot(trainLoco.position.x - steered.x, trainLoco.position.z - steered.z) < 0.98) ||
              (trainCar?.visible &&
                Math.hypot(trainCar.position.x - steered.x, trainCar.position.z - steered.z) < 0.98);
            if (o.grounded && (nextGroundY - o.pos.y > 0.16 || nearMovingTrain)) {
              o.vy = nearMovingTrain ? 5.1 : 4.6;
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

            o.pos.x = steered.x;
            o.pos.z = steered.z;
            o.root.rotation.y = Math.atan2(steered.vx, steered.vz);

            const stride = Math.sin(time * 16);
            o.leftLeg.rotation.x = stride * 0.68;
            o.rightLeg.rotation.x = -stride * 0.68;
            o.leftArm.rotation.x = -stride * 0.58;
            o.rightArm.rotation.x = stride * 0.58;
            o.leftArm.rotation.z = 0.46;
            o.rightArm.rotation.z = -0.46;
            o.body.position.y = o.grounded ? Math.abs(Math.sin(time * 16)) * 0.075 : 0;
          } else {
            o.leftLeg.rotation.x *= 0.84;
            o.rightLeg.rotation.x *= 0.84;
            if (o.happyTimer > 0) {
              // Excited overhead wave when tapped or dropped!
              o.leftArm.rotation.z = 2.4 + Math.sin(time * 18) * 0.38;
              o.rightArm.rotation.z = -2.4 - Math.sin(time * 18) * 0.38;
              o.leftArm.rotation.x = 0;
              o.rightArm.rotation.x = 0;
              o.body.position.y = o.grounded ? Math.abs(Math.sin(time * 10)) * 0.065 : 0;
            } else if (hoveredOnkyIdxRef.current === idx) {
              // Adorable subtle perk-up wiggle when cursor hovers over this clay Onky!
              o.leftArm.rotation.z += (1.15 - o.leftArm.rotation.z) * 0.2;
              o.rightArm.rotation.z += (-1.15 - o.rightArm.rotation.z) * 0.2;
              o.body.position.y = Math.abs(Math.sin(time * 9.5 + idx)) * 0.07;
            } else {
              o.leftArm.rotation.z += (0.46 - o.leftArm.rotation.z) * 0.18;
              o.rightArm.rotation.z += (-0.46 - o.rightArm.rotation.z) * 0.18;
              o.leftArm.rotation.x = Math.sin(time * 3 + idx) * 0.14;
              o.rightArm.rotation.x = -Math.sin(time * 3 + idx) * 0.14;
              o.body.position.y = Math.abs(Math.sin(time * (3.8 + idx * 0.4) + idx)) * 0.04;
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
        o.root.position.copy(o.pos);
      });

      if (dynamicRefs.current.flashLight && dynamicRefs.current.flashLight.intensity > 0.01) {
        dynamicRefs.current.flashLight.intensity *= 0.84;
      }

      renderer.render(scene, camera);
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
      controls.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  // 2. Rebuild Annual Island Terrain Archetype whenever Year / Archetype changes!
  useEffect(() => {
    const tc = terrainContainerRef.current;
    if (!tc) return;
    while (tc.children.length > 0) tc.remove(tc.children[0]);

    const { group, foamRing1, foamRing2, oceanColor } = buildIslandTerrain3D(
      island.archetype
    );
    tc.add(group);
    dynamicRefs.current.foamRing1 = foamRing1;
    dynamicRefs.current.foamRing2 = foamRing2;
    if (dynamicRefs.current.oceanMat) {
      dynamicRefs.current.oceanMat.uniforms.uMidColor.value.setHex(oceanColor);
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
      sunLight.color.setHex(0xffa463);
      sunLight.intensity = 1.48;
      hemiLight.color.setHex(0xffd6b8);
      hemiLight.groundColor.setHex(0x526b47);
      hemiLight.intensity = 0.86;
      if (rimLight) {
        rimLight.color.setHex(0xfda4af);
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
        skyEnv.skyMat.uniforms.uZenithColor.value.setHex(0x284b8e);
        skyEnv.skyMat.uniforms.uMidSkyColor.value.setHex(0xf27d6b);
        skyEnv.skyMat.uniforms.uHorizonColor.value.setHex(0xffcf87);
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
      if (scene) scene.environmentIntensity = 0.44;
      sunLight.color.setHex(0xfff9ed);
      sunLight.intensity = 1.4;
      hemiLight.color.setHex(0xe5f7ff);
      hemiLight.groundColor.setHex(0x739c64);
      hemiLight.intensity = 0.88;
      if (rimLight) {
        rimLight.color.setHex(0xa5d8ff);
        rimLight.intensity = 0.46;
      }
      if (oceanBounceLight) {
        oceanBounceLight.color.setHex(0x5eead4);
        oceanBounceLight.intensity = 0.34;
      }
      if (trainHeadlampLight) trainHeadlampLight.intensity = 0;
      if (lighthouseBeamMat) lighthouseBeamMat.opacity = 0.0;
      nightLights.forEach((l) => (l.intensity = 0));
      if (skyEnv) {
        skyEnv.skyMat.uniforms.uZenithColor.value.setHex(0x1080e8);
        skyEnv.skyMat.uniforms.uMidSkyColor.value.setHex(0x4ac2ff);
        skyEnv.skyMat.uniforms.uHorizonColor.value.setHex(0xb8eeff);
        skyEnv.sunGroup.visible = true;
        skyEnv.sunGroup.position.set(11.8, 0.35, -42);
        skyEnv.sunCoreMat.color.setHex(0xfffce0);
        skyEnv.sunHaloMat.color.setHex(0xffffff);
        skyEnv.moonGroup.visible = false;
        skyEnv.starsGroup.visible = false;
        skyEnv.auroraMesh.visible = false;
        skyEnv.clouds.forEach((c) => (c.visible = true));
      }
      if (dynamicRefs.current.firefliesGroup) {
        dynamicRefs.current.firefliesGroup.visible = false;
      }
      if (oceanMat) {
        oceanMat.uniforms.uSunDir.value.set(0.32, 0.28, -0.9).normalize();
        oceanMat.uniforms.uShallowColor.value.setHex(0x4beaf0);
        oceanMat.uniforms.uMidColor.value.setHex(0x289ef5);
        oceanMat.uniforms.uDeepColor.value.setHex(0x1b7de0);
        oceanMat.uniforms.uFoamColor.value.setHex(0xffffff);
        oceanMat.uniforms.uSunColor.value.setHex(0xfffbe0);
        oceanMat.uniforms.uSkyHorizonColor.value.setHex(0xaae8ff);
      }
    }
  }, [effectiveSky, modelsLoaded]);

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
      return ts[ts.length - 1]?.photos[0]?.url;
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
      const bTrips = island.biomes[b].trips;
      return bTrips[bTrips.length - 1]?.customAsset;
    };

    /**
     * DUAL-SLOT SHOWCASE HELPER:
     * When a user uploads multiple diverse photos into the SAME biome, return the second-most-recent
     * distinct customAsset so BOTH landmarks stay visible side-by-side instead of erasing the earlier trip!
     */
    const getSecondaryCustomAssetForBiome = (b: BiomeType): ProceduralAssetRecipe | undefined => {
      const bTrips = island.biomes[b].trips;
      if (bTrips.length < 2) return undefined;
      const latest = bTrips[bTrips.length - 1];
      for (let i = bTrips.length - 2; i >= 0; i--) {
        const candidate = bTrips[i].customAsset;
        if (candidate && (!latest.customAsset || candidate.kind !== latest.customAsset.kind || bTrips[i].id !== latest.id)) {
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
          gltfLoader.load(customGlbUrl, (gltf) => {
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

    // Reset Physical Collision World and register every solid footprint!
    const colWorld = collisionWorldRef.current;
    colWorld.clear();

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

    // ---- 1. MOUNTAIN (Clean Alpine Hero: Snow Peak + Chalet + Suitcase Gondola + Sun-Halo Crown) ----
    {
      const g = groups.mountain;
      clearGroup(g);
      const lv = island.biomes.mountain.level;
      const extra = island.biomes.mountain.extraCount;
      const customRecipe = getCustomAssetForBiome("mountain");
      triggerSpringIfChanged("mountain", `${island.year}-${lv}-${extra}-${customRecipe?.kind || ""}-${modelsLoaded}`);
      dynamicRefs.current.gondola = null;
      dynamicRefs.current.waterfallDrops = [];

      if (lv > 0) {
        const mtn = buildSnowMountains3D(lv >= 2);
        mtn.position.set(0.25, 0.96, -1.58);
        g.add(mtn);
        colWorld.register({ id: "mountain", x: 0.25, z: -1.58, radius: 1.1 });

        if (customRecipe) {
          const customObj = buildCustomRecipeAsset3D(customRecipe);
          customObj.scale.setScalar(0.82);
          customObj.position.set(1.38, 0.96, -1.35);
          g.add(customObj);
          colWorld.register({ id: "chalet", x: 1.38, z: -1.35, radius: 0.48 });
        } else if (lv >= 2) {
          const chalet = spawn("townHouse", 0.72, 1.38, 0.96, -1.35, -0.5);
          if (chalet) {
            g.add(chalet);
            colWorld.register({ id: "chalet", x: 1.38, z: -1.35, radius: 0.45 });
          }
        }

        if (extra >= 1) {
          const extraPine = spawn("treePine", 0.65, 1.85, 0.96, -1.55);
          if (extraPine) g.add(extraPine);
        }

        if (lv >= 2) {
          // Collision-audited Gondola Cable + physical lower & upper support masts (ZERO mountain clipping!)
          const gCfg = SCENE_LAYOUT.gondola;
          const cablePts = [
            new THREE.Vector3(gCfg.start.x, gCfg.start.y + 0.08, gCfg.start.z),
            new THREE.Vector3(gCfg.end.x, gCfg.end.y + 0.08, gCfg.end.z),
          ];
          g.add(
            new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(cablePts),
              new THREE.LineBasicMaterial({ color: 0x334155 })
            )
          );
          const mastMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5 });
          // Lower station pole anchored on northern highland grass
          const lowH = gCfg.start.y + 0.1 - 0.96;
          const lowMast = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, lowH, 8), mastMat);
          lowMast.position.set(gCfg.start.x, 0.96 + lowH / 2, gCfg.start.z);
          lowMast.castShadow = true;
          // Upper summit arm anchoring cable cleanly into the snow peak shoulder
          const armDir = new THREE.Vector3(0.25 - gCfg.end.x, 0, -1.58 - gCfg.end.z);
          const armLen = armDir.length();
          const topArm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, armLen, 8), mastMat);
          topArm.position.set(
            (gCfg.end.x + 0.25) / 2,
            gCfg.end.y + 0.08,
            (gCfg.end.z - 1.58) / 2
          );
          topArm.rotation.x = Math.PI / 2;
          topArm.rotation.z = -Math.atan2(armDir.x, armDir.z);
          g.add(lowMast, topArm);

          const suitcase = buildSuitcaseGondola();
          g.add(suitcase);
          dynamicRefs.current.gondola = suitcase;
        }

        if (lv >= 3) {
          const hood = buildLensHoodSummit();
          hood.position.set(0.25, 3.12, -1.58);
          g.add(hood);
        }
      }
    }

    // ---- 2. HERITAGE (One Clean Hero Landmark — Replace, NEVER Stack!) ----
    {
      const g = groups.heritage;
      clearGroup(g);
      const lv = island.biomes.heritage.level;
      const extra = island.biomes.heritage.extraCount;
      const reg = getRegionForBiome("heritage");
      const clayId = getClayLandmarkForBiome("heritage");
      const customRecipe = getCustomAssetForBiome("heritage");
      triggerSpringIfChanged("heritage", `${island.year}-${lv}-${extra}-${reg}-${clayId}-${customRecipe?.kind || ""}-${hybridMode}-${modelsLoaded}`);

      if (lv > 0) {
        colWorld.register({ id: "heritage", x: -3.22, z: 0.12, radius: 0.8 });

        const customGlb = getCustomModelUrlForBiome("heritage");
        if (customRecipe || customGlb || (clayId !== "none" && lv >= 2)) {
          const m1 = spawn(reg === "desert" ? "cactus" : "treeAutumn", 0.78, -3.55, 0.45, 0.88);
          if (m1) g.add(m1);
          const sprite = spawnClayLandmark(
            clayId === "none" ? "pavilion-china" : clayId,
            -3.22,
            0.45,
            0.08,
            lv >= 3 ? 1.62 : 1.28,
            customGlb,
            customRecipe
          );
          if (sprite) g.add(sprite);
        } else {
          const m1 = spawn("treeAutumn", 0.85, -3.48, 0.45, 0.72);
          if (m1) g.add(m1);
          if (lv === 2) {
            const torii = buildTorii3D();
            torii.scale.setScalar(0.8);
            torii.position.set(-3.18, 0.45, 0.15);
            torii.rotation.y = 0.55;
            g.add(torii);
          } else if (lv >= 3) {
            const pagoda = buildPagoda3D();
            pagoda.position.set(-3.18, 0.45, 0.05);
            g.add(pagoda);
          }
        }
        // More heritage trips -> Dual-Slot Showcase (show 2nd distinct landmark!) or extra autumn grove!
        const secHeritage = getSecondaryCustomAssetForBiome("heritage");
        if (secHeritage) {
          const secObj = buildCustomRecipeAsset3D(secHeritage);
          secObj.scale.setScalar(0.68);
          const hs = SCENE_LAYOUT.dualSlots.heritage;
          secObj.position.set(hs.x, 0.45, hs.z);
          secObj.rotation.y = 0.52;
          g.add(secObj);
          colWorld.register({ id: "heritage-secondary", x: hs.x, z: hs.z, radius: hs.radius });
        } else if (extra >= 1) {
          const extraTree = spawn("treeAutumn", 0.72, -3.35, 0.45, -0.82);
          if (extraTree) g.add(extraTree);
        }
      }
    }

    // ---- 3. CITY (One Clean East Skyline Hero — Replace, NEVER Stack!) ----
    {
      const g = groups.city;
      clearGroup(g);
      const lv = island.biomes.city.level;
      const extra = island.biomes.city.extraCount;
      const clayId = getClayLandmarkForBiome("city");
      const customRecipe = getCustomAssetForBiome("city");
      triggerSpringIfChanged("city", `${island.year}-${lv}-${extra}-${clayId}-${customRecipe?.kind || ""}-${hybridMode}-${modelsLoaded}`);

      if (lv > 0) {
        colWorld.register({ id: "city", x: 3.25, z: 0.15, radius: 0.9 });

        const customGlb = getCustomModelUrlForBiome("city");
        if (customRecipe || customGlb || (clayId !== "none" && lv >= 2)) {
          const sprite = spawnClayLandmark(
            clayId === "none" ? "liberty-nyc" : clayId,
            3.22,
            0.45,
            -0.05,
            lv >= 3 ? 1.85 : 1.42,
            customGlb,
            customRecipe
          );
          if (sprite) g.add(sprite);
          if (lv >= 3) {
            const skyA = buildClaySkyscraper3D(1.42, 0x7dd3fc, 0xfef3c7);
            skyA.position.set(3.42, 0.45, 0.96);
            skyA.rotation.y = -0.4;
            g.add(skyA);
          }
        } else {
          if (lv === 1) {
            const shop = spawn("cityShop", 0.82, 3.2, 0.45, 0.35, -0.5);
            if (shop) g.add(shop);
          } else if (lv === 2) {
            const skyA = buildClaySkyscraper3D(1.52, 0x7dd3fc, 0xfef3c7);
            skyA.position.set(3.28, 0.45, 0.25);
            skyA.rotation.y = -0.35;
            g.add(skyA);
          } else {
            const skyB = buildClaySkyscraper3D(1.92, 0x93c5fd, 0xfef3c7);
            skyB.position.set(3.22, 0.45, -0.15);
            skyB.rotation.y = -0.45;
            const skyA = buildClaySkyscraper3D(1.38, 0x67e8f9, 0xfffbeb);
            skyA.position.set(3.42, 0.45, 0.96);
            skyA.rotation.y = -0.35;
            g.add(skyB, skyA);
          }
        }

        // LOGICAL UPGRADE + DUAL-SLOT SHOWCASE: 2nd distinct city landmark or extra pastel skyscraper!
        const secCity = getSecondaryCustomAssetForBiome("city");
        if (secCity) {
          const secObj = buildCustomRecipeAsset3D(secCity);
          secObj.scale.setScalar(0.76);
          const cs = SCENE_LAYOUT.dualSlots.city;
          secObj.position.set(cs.x, 0.45, cs.z);
          secObj.rotation.y = -0.55;
          g.add(secObj);
          colWorld.register({ id: "city-secondary", x: cs.x, z: cs.z, radius: cs.radius });
        } else if (extra >= 1) {
          const extraTower = buildClaySkyscraper3D(1.66, 0xf9a8d4, 0xfffbeb);
          extraTower.position.set(3.05, 0.45, -1.05);
          extraTower.rotation.y = -0.55;
          g.add(extraTower);
        }
        if (extra >= 2) {
          const extraShop = spawn("cityShop", 0.78, 3.08, 0.45, 1.58, -0.6);
          if (extraShop) g.add(extraShop);
        }
      }
    }

    // ---- 4. FOREST (Clean Inner Meadow Pond — 100% Inside Railway Ring, ZERO Water-Train Clipping!) ----
    {
      const g = groups.forest;
      clearGroup(g);
      const lv = island.biomes.forest.level;
      const extra = island.biomes.forest.extraCount;
      const customRecipe = getCustomAssetForBiome("forest");
      triggerSpringIfChanged("forest", `${island.year}-${lv}-${extra}-${customRecipe?.kind || ""}-${modelsLoaded}`);
      dynamicRefs.current.balloon = null;
      dynamicRefs.current.vinylDisc = null;

      if (lv > 0) {
        const t1 = spawn("treePine", 0.86, -1.28, 0.45, 0.28);
        const t2 = spawn("treeOak", 0.82, 1.32, 0.45, 0.18);
        if (t1) {
          g.add(t1);
          colWorld.register({ id: "pine", x: -1.28, z: 0.28, radius: 0.32 });
        }
        if (t2) {
          g.add(t2);
          colWorld.register({ id: "oak", x: 1.32, z: 0.18, radius: 0.32 });
        }

        if (customRecipe) {
          const customObj = buildCustomRecipeAsset3D(customRecipe);
          customObj.scale.setScalar(0.86);
          customObj.position.set(-1.12, 0.45, 0.96);
          g.add(customObj);
          colWorld.register({ id: "mushroom", x: -1.12, z: 0.96, radius: 0.48 });
        } else if (lv >= 2) {
          const mush = buildMushroomTent();
          mush.position.set(-1.12, 0.45, 0.96);
          g.add(mush);
          colWorld.register({ id: "mushroom", x: -1.12, z: 0.96, radius: 0.42 });
        }

        if (lv >= 2) {
          // Tranquil central pond neatly contained inside the railway ring (z from -0.35 to +0.75)
          const lake = new THREE.Mesh(
            new THREE.CylinderGeometry(0.62, 0.62, 0.06, 32),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.18, metalness: 0.12 })
          );
          lake.position.set(-0.08, 0.44, 0.2);
          lake.scale.set(1.16, 1, 0.82);
          g.add(lake);
          colWorld.register({ id: "lake", x: -0.08, z: 0.2, radius: 0.74 });
        }

        // LOGICAL UPGRADE: More nature/outdoor trips grow richer forest groves & outdoor campfires!
        if (extra >= 1) {
          const t3 = spawn("treePine", 0.72, -1.62, 0.45, 0.58);
          const fire = spawn("campfire", 0.26, -0.58, 0.45, 1.15);
          if (t3) g.add(t3);
          if (fire) g.add(fire);
        }

        if (lv >= 3) {
          const { group: vinyl, disc } = buildVinylStump();
          vinyl.position.set(1.18, 0.45, 0.92);
          g.add(vinyl);
          colWorld.register({ id: "vinyl", x: 1.18, z: 0.92, radius: 0.44 });
          dynamicRefs.current.vinylDisc = disc;
        }
      }
    }

    // ---- 5. COAST (Clean South Bay Hero + Lighthouse + Outer Sea Sailboat) ----
    {
      const g = groups.coast;
      clearGroup(g);
      const lv = island.biomes.coast.level;
      const extra = island.biomes.coast.extraCount;
      const clayId = getClayLandmarkForBiome("coast");
      const customRecipe = getCustomAssetForBiome("coast");
      triggerSpringIfChanged("coast", `${island.year}-${lv}-${extra}-${clayId}-${customRecipe?.kind || ""}-${hybridMode}-${modelsLoaded}`);
      dynamicRefs.current.sailBoat = null;
      dynamicRefs.current.lighthouseBeam = null;
      dynamicRefs.current.lighthouseBeamMat = null;

      if (lv > 0) {
        const dp = getDockPlacement(island.archetype);
        const dock = spawn("dock", dp.scale, dp.x, dp.y, dp.z, dp.rotY);
        if (dock) g.add(dock);

        if (lv >= 2 || customRecipe) {
          const customGlb = getCustomModelUrlForBiome("coast");
          if (customRecipe || customGlb || clayId !== "none") {
            const sprite = spawnClayLandmark(
              clayId === "none" ? "eiffel-paris" : clayId,
              -1.5,
              0.45,
              2.82,
              lv >= 3 ? 1.56 : 1.24,
              customGlb,
              customRecipe
            );
            if (sprite) g.add(sprite);
          } else {
            const villa = spawn("townVilla", 0.78, -1.38, 0.45, 2.88, 0.25);
            if (villa) g.add(villa);
          }
          colWorld.register({ id: "coast-main", x: -1.5, z: 2.82, radius: 0.72 });

          const palm = spawn("palm", 0.95, -2.35, 0.45, 2.58, 0.7);
          if (palm) g.add(palm);
        }
        // Dual-Slot Coast Showcase (show 2nd distinct coastal landmark!) or extra palm
        const secCoast = getSecondaryCustomAssetForBiome("coast");
        if (secCoast) {
          const secObj = buildCustomRecipeAsset3D(secCoast);
          secObj.scale.setScalar(0.72);
          const cos = SCENE_LAYOUT.dualSlots.coast;
          secObj.position.set(cos.x, 0.45, cos.z);
          secObj.rotation.y = -0.45;
          g.add(secObj);
          colWorld.register({ id: "coast-secondary", x: cos.x, z: cos.z, radius: cos.radius });
        } else if (extra >= 1) {
          const palm2 = spawn("palm", 0.85, 2.55, 0.45, 2.48, -0.6);
          if (palm2) g.add(palm2);
        }

        if (lv >= 3) {
          const { group: lh, beamPivot, beamMat, nightLight } = buildLighthouse3D();
          lh.position.set(1.96, 0.45, 2.72);
          beamMat.opacity =
            effectiveSky === "aurora" ? 0.58 : effectiveSky === "sunset" ? 0.34 : 0.0;
          nightLight.intensity = effectiveSky === "aurora" ? 2.8 : 0;
          g.add(lh);
          colWorld.register({ id: "lighthouse", x: 1.96, z: 2.72, radius: 0.42 });
          dynamicRefs.current.lighthouseBeam = beamPivot;
          dynamicRefs.current.lighthouseBeamMat = beamMat;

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

    // ---- 6. WONDER (Clean NW Highland Hero + Floating Armillary Rings) ----
    {
      const g = groups.wonder;
      clearGroup(g);
      const lv = island.biomes.wonder.level;
      const clayId = getClayLandmarkForBiome("wonder");
      const customRecipe = getCustomAssetForBiome("wonder");
      triggerSpringIfChanged("wonder", `${island.year}-${lv}-${clayId}-${customRecipe?.kind || ""}-${hybridMode}-${modelsLoaded}`);
      dynamicRefs.current.armillaryRings = [];
      dynamicRefs.current.magicCarpet = null;

      if (lv > 0) {
        colWorld.register({ id: "wonder", x: -1.48, z: -1.48, radius: 0.68 });
        if (lv === 1 && !customRecipe) {
          const tent = spawn("tent", 0.56, -1.52, 0.96, -1.45, 0.45);
          if (tent) g.add(tent);
        } else {
          const customGlb = getCustomModelUrlForBiome("wonder");
          if (customRecipe || customGlb || clayId !== "none") {
            const sp = spawnClayLandmark(
              clayId === "none" ? "pyramid-egypt" : clayId,
              -1.48,
              0.96,
              -1.48,
              1.38,
              customGlb,
              customRecipe
            );
            if (sp) g.add(sp);
          } else {
            const obs = buildObservatory3D();
            obs.position.set(-1.48, 0.96, -1.48);
            g.add(obs);
          }
        }

        if (lv >= 3) {
          const { group: arm, rings } = buildArmillaryWonder();
          arm.position.set(-1.48, 0.96, -1.48);
          g.add(arm);
          dynamicRefs.current.armillaryRings = rings;
        }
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
            isNightOrSunset: effectiveSky === "aurora" || effectiveSky === "sunset",
          })
        );
      }
    }

    // ---- SINGLE UNIFIED WATER-FREE CLAY STEAM RAILWAY (Twin rails + sleepers + tunnels + clay train + real moving headlamp!) ----
    {
      clearGroup(synergyGroup);
      dynamicRefs.current.trainLoco = null;
      dynamicRefs.current.trainCar = null;
      dynamicRefs.current.trainWheels = [];
      dynamicRefs.current.trainChimneyTip = null;
      dynamicRefs.current.trainHeadlampLight = null;

      if (island.hasTrain && activeCombo !== "film-coaster") {
        // Twin metallic rails + miniature wooden sleepers along the entire ground route!
        synergyGroup.add(buildRailwayTrack3D(island.archetype));

        // Real visible chunky stone arch tunnel portals mounted directly on the northern cliff faces!
        synergyGroup.add(buildTrainTunnelPortals(island.archetype));

        const startPt = getRailwayPoint(0.8, island.archetype);
        const { group: loco, wheels: locoWheels, chimneyTip } = buildClayTrainLoco3D();
        const { group: car, wheels: carWheels } = buildClayTrainCar3D();

        // Real moving warm headlamp PointLight attached to the locomotive nose!
        const headlampLight = new THREE.PointLight(
          0xffdf8e,
          effectiveSky === "aurora" ? 3.2 : effectiveSky === "sunset" ? 1.4 : 0,
          4.8,
          1.6
        );
        headlampLight.position.set(0, 0.28, 0.48);
        loco.add(headlampLight);

        loco.position.set(startPt.x, startPt.y + 0.015, startPt.z);
        car.position.set(startPt.x, startPt.y + 0.015, startPt.z);

        synergyGroup.add(loco, car);
        dynamicRefs.current.trainLoco = loco;
        dynamicRefs.current.trainCar = car;
        dynamicRefs.current.trainWheels = [...locoWheels, ...carWheels];
        dynamicRefs.current.trainChimneyTip = chimneyTip;
        dynamicRefs.current.trainHeadlampLight = headlampLight;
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
  }, [island, activeCombo, activeEnding, modelsLoaded, hybridMode, effectiveSky]);

  const bgGradient =
    effectiveSky === "aurora"
      ? "linear-gradient(180deg, #0b1938 0%, #16325e 52%, #133b63 100%)"
      : effectiveSky === "sunset"
      ? "linear-gradient(180deg, #f99652 0%, #f59ea0 38%, #59b6e6 74%, #2686c4 100%)"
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

      {/* Whisper-Light Frosted Pill Above Dock (ZERO scene obstruction, ZERO cursor-chasing black box!) */}
      <div
        className={`fixed bottom-[74px] left-1/2 -translate-x-1/2 z-30 pointer-events-none transition-all duration-200 ${
          hoverTip ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1.5"
        }`}
      >
        {hoverTip && (
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/85 backdrop-blur-xl border border-white/90 text-slate-800 shadow-[0_8px_28px_rgba(15,23,42,0.16)] whitespace-nowrap">
            <span className="text-sm leading-none">{hoverTip.icon}</span>
            <span className="text-xs font-bold tracking-tight">{hoverTip.title}</span>
            <span className="text-slate-300 text-xs">·</span>
            <span className="text-[11px] text-slate-500 font-medium">{hoverTip.subtitle}</span>
          </div>
        )}
      </div>
    </div>
  );
}
