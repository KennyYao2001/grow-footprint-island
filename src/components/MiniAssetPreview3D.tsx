"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { ProceduralAssetRecipe } from "@/types/footprint";
import { buildCustomRecipeAsset3D } from "@/lib/grow3dBuilders";

interface MiniAssetPreview3DProps {
  recipe: ProceduralAssetRecipe;
}

/**
 * Live 3D Spinning Clay Turntable Preview inside the Photo Importer!
 * Uses the EXACT same buildCustomRecipeAsset3D() builder as the main island,
 * so changing the model shape or photo-extracted color swatches updates the
 * real 3D clay miniature in real time before planting it on the island.
 */
export default function MiniAssetPreview3D({ recipe }: MiniAssetPreview3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const holderRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const w = el.clientWidth || 108;
    const h = el.clientHeight || 108;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 30);
    camera.position.set(0, 1.9, 3.6);
    camera.lookAt(0, 0.68, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xeef9ff, 0x86c97a, 1.05);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff7e6, 1.45);
    key.position.set(3.5, 5.5, 4.5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x93c5fd, 0.45);
    rim.position.set(-4, 3, -3);
    scene.add(rim);

    // Cute miniature grass coaster under the spinning 3D clay asset
    const coaster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.92, 0.14, 24),
      new THREE.MeshStandardMaterial({ color: 0x95db2e, roughness: 0.68 })
    );
    coaster.position.y = -0.07;
    scene.add(coaster);

    const holder = new THREE.Group();
    scene.add(holder);
    holderRef.current = holder;

    let rafId = 0;
    let t = 0;
    const tick = () => {
      t += 0.016;
      holder.rotation.y = t * 0.85;
      holder.position.y = Math.sin(t * 2.2) * 0.035;
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      holderRef.current = null;
      renderer.dispose();
    };
  }, []);

  // Instantly morph & recolor the live 3D miniature whenever shape or swatches change!
  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;
    while (holder.children.length > 0) holder.remove(holder.children[0]);
    const model = buildCustomRecipeAsset3D(recipe);
    // Normalize scale cleanly into the turntable view
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 0.5);
    const sc = 1.48 / maxDim;
    model.scale.setScalar(sc);
    model.position.y = -box.min.y * sc;
    holder.add(model);
  }, [recipe.kind, recipe.primaryColor, recipe.secondaryColor, recipe.accentColor]);

  return (
    <div
      ref={mountRef}
      className="w-[104px] h-[104px] rounded-2xl bg-gradient-to-b from-sky-200/75 via-sky-100/70 to-emerald-100/70 border border-white/90 shadow-inner overflow-hidden shrink-0"
      title="实时 3D 黏土实模预览"
    />
  );
}
