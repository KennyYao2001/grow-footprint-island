"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { OutlineEffect } from "three/examples/jsm/effects/OutlineEffect.js";
import { ProceduralAssetRecipe } from "@/types/footprint";
import {
  applyEyezmazeToonStyle,
  buildCustomRecipeAsset3D,
  getEyezmazeToonGradient,
} from "@/lib/grow3dBuilders";

interface MiniAssetPreview3DProps {
  recipe: ProceduralAssetRecipe;
  className?: string;
}

/**
 * Interactive EYEZMAZE Cel-Shaded + Ink-Outlined 3D Turntable Preview!
 * Renders the EXACT AI-generated & chat-iterated 3D sculpture with drag-to-rotate 360°
 * so what you sculpt in the AI dialog is 100% what lands on your GROW Island.
 */
export default function MiniAssetPreview3D({
  recipe,
  className = "w-full h-[210px]",
}: MiniAssetPreview3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const holderRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const w = el.clientWidth || 240;
    const h = el.clientHeight || 210;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, w / h, 0.1, 30);
    camera.position.set(0, 2.05, 4.35);
    camera.lookAt(0, 0.65, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.LinearToneMapping;
    renderer.toneMappingExposure = 1.02;
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const outlineEffect = new OutlineEffect(renderer, {
      defaultThickness: 0.0042,
      defaultColor: [0.06, 0.04, 0.03],
      defaultAlpha: 1.0,
      defaultKeepAlive: false,
    });
    outlineEffect.autoClear = true;
    outlineEffect.setSize(w, h);

    const hemi = new THREE.HemisphereLight(0xd4f1ff, 0x7cb838, 1.0);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff2d6, 1.25);
    key.position.set(3.5, 5.5, 4.5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffdfa8, 0.42);
    rim.position.set(-4, 3, -3);
    scene.add(rim);

    // Mini EYEZMAZE grass island coaster with brown faceted base
    const coasterGroup = new THREE.Group();
    const cliff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.94, 1.02, 0.22, 14),
      new THREE.MeshToonMaterial({ color: 0xb67f4a, gradientMap: getEyezmazeToonGradient() })
    );
    cliff.position.y = -0.15;
    const grass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.98, 0.99, 0.1, 20),
      new THREE.MeshToonMaterial({ color: 0x8cd61e, gradientMap: getEyezmazeToonGradient() })
    );
    grass.position.y = -0.02;
    coasterGroup.add(cliff, grass);
    scene.add(coasterGroup);

    const holder = new THREE.Group();
    scene.add(holder);
    holderRef.current = holder;

    // Interactive horizontal drag-to-spin right inside the AI preview!
    let dragging = false;
    let lastX = 0;
    let userYaw = 0.22;
    let autoSpin = true;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      autoSpin = false;
      lastX = e.clientX;
      renderer.domElement.style.cursor = "grabbing";
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      userYaw += (e.clientX - lastX) * 0.014;
      lastX = e.clientX;
    };
    const onUp = () => {
      dragging = false;
      renderer.domElement.style.cursor = "grab";
    };

    renderer.domElement.style.cursor = "grab";
    renderer.domElement.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    const ro = new ResizeObserver(() => {
      const nw = el.clientWidth || 240;
      const nh = el.clientHeight || 210;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      outlineEffect.setSize(nw, nh);
    });
    ro.observe(el);

    let rafId = 0;
    let t = 0;
    const tick = () => {
      t += 0.016;
      if (autoSpin) userYaw += 0.008;
      holder.rotation.y = userYaw;
      coasterGroup.rotation.y = userYaw;
      holder.position.y = 0.03 + Math.sin(t * 2.2) * 0.02;
      renderer.clear();
      outlineEffect.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    // Deterministic multi-angle inspection hook for automated 360° visual self-check
    const win = window as unknown as {
      __setMiniPreviewView?: (yawRad: number, camY?: number, camZ?: number) => void;
    };
    win.__setMiniPreviewView = (yawRad: number, camY = 2.05, camZ = 4.35) => {
      autoSpin = false;
      userYaw = yawRad;
      camera.position.set(0, camY, camZ);
      camera.lookAt(0, 0.65, 0);
      holder.rotation.y = userYaw;
      coasterGroup.rotation.y = userYaw;
      holder.position.y = 0.03;
      renderer.clear();
      outlineEffect.render(scene, camera);
    };

    return () => {
      delete win.__setMiniPreviewView;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      holderRef.current = null;
      renderer.dispose();
    };
  }, []);

  // Re-build live 3D sculpture immediately on every AI generation or chat iteration turn!
  const partsSignature = JSON.stringify(recipe.aiParts || []);
  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;
    while (holder.children.length > 0) holder.remove(holder.children[0]);
    const model = buildCustomRecipeAsset3D(recipe);
    applyEyezmazeToonStyle(model, 0.0038);

    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z, 0.5);
    const sc = 1.52 / maxDim;
    model.scale.setScalar(sc);
    model.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
    holder.add(model);
  }, [recipe.kind, recipe.primaryColor, recipe.secondaryColor, recipe.accentColor, partsSignature]);

  return (
    <div
      ref={mountRef}
      className={`${className} rounded-2xl bg-gradient-to-b from-[#0eb2f5]/85 via-[#4dd6ff]/70 to-[#1678df]/85 border-2 border-[#2b1f16] shadow-inner overflow-hidden shrink-0 select-none`}
      title="按住拖动可 360° 旋转查看 AI 生成的 3D 模型"
    />
  );
}
