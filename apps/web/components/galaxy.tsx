"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Every company that files with Supersociedades, as a point. Points gather
 * by economic sector; a search lights up the sectors it found. One Points
 * object with per-vertex colour, so 44,000 points cost a single draw call.
 */

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BASE = new THREE.Color("#46564e");
const LIT = new THREE.Color("#c8f135");
const DIM = new THREE.Color("#1f2724");

export function Galaxy({
  counts,
  highlight,
}: {
  counts: Readonly<Record<string, number>>;
  highlight: readonly string[];
}) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef<{ setHighlight: (s: readonly string[]) => void } | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
    camera.position.set(0, 13, 11);
    camera.lookAt(0, 0, 0);

    const sections = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const total = sections.reduce((s, [, n]) => s + n, 0);
    const positions = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);
    const sectionOf: string[] = [];
    const rand = rng(7);
    let i = 0;
    sections.forEach(([section, n], k) => {
      // Spiral arms: bigger sectors nearer the centre.
      const angle = k * 2.4;
      const radius = 1.2 + k * 0.5;
      const cx = Math.cos(angle) * radius;
      const cz = Math.sin(angle) * radius;
      const spread = 0.35 + Math.sqrt(n) / 70;
      for (let j = 0; j < n; j++) {
        const r = spread * Math.sqrt(-2 * Math.log(rand() + 1e-9));
        const t = rand() * Math.PI * 2;
        positions[i * 3] = cx + Math.cos(t) * r;
        positions[i * 3 + 1] = (rand() - 0.5) * spread * 0.5;
        positions[i * 3 + 2] = cz + Math.sin(t) * r;
        sectionOf.push(section);
        i++;
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const colorAttr = new THREE.BufferAttribute(colors, 3);
    geometry.setAttribute("color", colorAttr);
    const material = new THREE.PointsMaterial({
      size: 0.06,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      // Glow on a dark sky.
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geometry, material);
    scene.add(points);

    let target = new Set<string>();
    const current = new Float32Array(total * 3);
    const paint = (instant: boolean) => {
      const c = new THREE.Color();
      for (let p = 0; p < total; p++) {
        const s = sectionOf[p] ?? "";
        c.copy(target.size === 0 ? BASE : target.has(s) ? LIT : DIM);
        for (let a = 0; a < 3; a++) {
          const want = [c.r, c.g, c.b][a] ?? 0;
          const v = instant
            ? want
            : (current[p * 3 + a] ?? 0) + (want - (current[p * 3 + a] ?? 0)) * 0.12;
          current[p * 3 + a] = v;
          colors[p * 3 + a] = v;
        }
      }
      colorAttr.needsUpdate = true;
    };
    paint(true);
    let fading = 0;
    state.current = {
      setHighlight: (s) => {
        target = new Set(s);
        fading = 30;
      },
    };

    const pointer = { x: 0, y: 0 };
    const onPointer = (e: PointerEvent) => {
      pointer.x = e.clientX / window.innerWidth - 0.5;
      pointer.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    const resize = () => {
      renderer.setSize(el.clientWidth, el.clientHeight, false);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    let visible = true;
    const io = new IntersectionObserver(([e]) => {
      visible = e?.isIntersecting ?? true;
    });
    io.observe(el);

    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (!visible) return;
      if (fading > 0) {
        paint(fading === 1);
        fading--;
      }
      if (!reduced) {
        points.rotation.y += 0.0009;
        camera.position.x += (pointer.x * 4 - camera.position.x) * 0.03;
        camera.position.y += (13 - pointer.y * 3 - camera.position.y) * 0.03;
        camera.lookAt(0, 0, 0);
      }
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onPointer);
      ro.disconnect();
      io.disconnect();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      state.current = null;
    };
  }, [counts]);

  useEffect(() => {
    state.current?.setHighlight(highlight);
  }, [highlight]);

  return (
    <div ref={host} className="h-full w-full [&>canvas]:h-full [&>canvas]:w-full" aria-hidden />
  );
}
