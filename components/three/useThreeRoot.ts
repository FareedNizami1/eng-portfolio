"use client";

import { createRoot, type ReconcilerRoot } from "@react-three/fiber";
import { type ReactNode, type RefObject, useEffect, useRef } from "react";
import { PCFShadowMap, type PerspectiveCamera } from "three";

type Options = {
  fov: number;
  position: [number, number, number];
  shadows?: boolean;
  onFrameSize?: (camera: PerspectiveCamera, width: number, height: number) => void;
  onError?: () => void;
};

/**
 * A small stand-in for React Three Fiber's <Canvas>. It only includes the Three.js classes
 * a scene registers with extend(), and it draws a frame only when something changes.
 */
export function useThreeRoot(canvas: RefObject<HTMLCanvasElement | null>, scene: ReactNode, options: Options) {
  const root = useRef<ReconcilerRoot<HTMLCanvasElement> | null>(null);
  const configured = useRef(false);
  const latest = useRef({ scene, options });
  latest.current = { scene, options };

  // Scenes are ordinary React: new props from the page reach them here.
  useEffect(() => {
    if (configured.current) root.current?.render(scene);
  }, [scene]);

  useEffect(() => {
    const el = canvas.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    let ended = false;
    // Waiting a tick keeps React's development double-mount from creating two WebGL contexts.
    const start = setTimeout(() => {
      if (ended) return;
      try {
        root.current = createRoot(el);
        resize();
        observer.observe(box);
        el.addEventListener("webglcontextrestored", resize);
      } catch {
        latest.current.options.onError?.();
      }
    });
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = box;
      if (!root.current || !width || !height) return;
      const { fov, position, shadows, onFrameSize } = latest.current.options;
      root.current.configure({
        frameloop: "demand",
        dpr: Math.min(devicePixelRatio, 1.75),
        size: { width, height, top: 0, left: 0 },
        shadows: shadows ? { type: PCFShadowMap } : false,
        gl: { antialias: true, alpha: true, powerPreference: "low-power" },
        camera: { fov, position },
        onCreated: ({ camera }) => onFrameSize?.(camera as PerspectiveCamera, width, height),
      });
      configured.current = true;
      const store = root.current.render(latest.current.scene);
      const { camera, invalidate } = store.getState();
      onFrameSize?.(camera as PerspectiveCamera, width, height);
      invalidate();
    };
    const observer = new ResizeObserver(resize);
    return () => {
      ended = true;
      clearTimeout(start);
      observer.disconnect();
      el.removeEventListener("webglcontextrestored", resize);
      configured.current = false;
      root.current?.unmount();
      root.current = null;
    };
  }, [canvas]);
}
