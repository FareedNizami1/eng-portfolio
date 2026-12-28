"use client";

import { extend, useThree } from "@react-three/fiber";
import { type ReactNode, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import {
  BoxGeometry, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial,
  PlaneGeometry, ShadowMaterial, SphereGeometry, Vector3,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { useThreeRoot } from "../three/useThreeRoot";
import { LabelLayer, LabelScene, useLabels } from "./labels";

export { Label } from "./labels";

// Everything a demo needs in common, so that they look alike and share one download.
// A scene that uses another Three.js class as a tag has to extend() it first.
extend({ BoxGeometry, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, PlaneGeometry, ShadowMaterial, SphereGeometry });

/** What every demo component receives. Call onReady after the first frame has been drawn. */
export type DemoProps = { onReady: () => void; onError: () => void };

type Paint = { main: string; dark: string; light: string; accent: string; floor: string };

/** The current theme's colors for 3D parts. */
export function readPaint(): Paint {
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(name).trim();
  return { main: color("--arm"), dark: color("--arm-dark"), light: color("--arm-light"), accent: color("--arm-block"), floor: color("--floor") };
}

/** Shared materials that change color with the theme. Use these for most parts, and fixed colors only where the real object has one. */
export function useMaterials() {
  const invalidate = useThree((s) => s.invalidate);
  const materials = useMemo(() => ({
    main: new MeshStandardMaterial({ metalness: 0.35, roughness: 0.42 }),
    dark: new MeshStandardMaterial({ metalness: 0.3, roughness: 0.5 }),
    light: new MeshStandardMaterial({ metalness: 0.05, roughness: 0.6 }),
    accent: new MeshStandardMaterial({ metalness: 0.05, roughness: 0.55 }),
    steel: new MeshStandardMaterial({ color: "#d5cdd4", metalness: 0.75, roughness: 0.3 }),
  }), []);
  useEffect(() => {
    const repaint = () => {
      const paint = readPaint();
      materials.main.color.set(paint.main);
      materials.dark.color.set(paint.dark);
      materials.light.color.set(paint.light);
      materials.accent.color.set(paint.accent);
      invalidate();
    };
    repaint();
    addEventListener("themechange", repaint);
    return () => {
      removeEventListener("themechange", repaint);
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials, invalidate]);
  return materials;
}

/** The light and the floor shadow used in every demo. `size` is about half the width of the scene. */
export function Studio({ size = 5, floor = 0, bias = -0.0008 }: { size?: number; floor?: number; bias?: number }) {
  return (
    <>
      <hemisphereLight args={["#fff4ef", "#5a3a63", 1.7]} />
      <directionalLight
        position={[-size * 0.7, size * 1.4, size * 1.2]} intensity={2.6} color="#fff1e6" castShadow
        shadow-mapSize={[1024, 1024]} shadow-camera-left={-size} shadow-camera-right={size} shadow-camera-top={size} shadow-camera-bottom={-size}
        shadow-camera-far={size * 5} shadow-radius={5} shadow-bias={bias} shadow-normalBias={0.02}
      />
      <directionalLight position={[size * 0.4, size * 0.5, -size * 1.2]} intensity={2.6} color="#ed9e59" />
      <mesh rotation-x={-Math.PI / 2} position-y={floor} receiveShadow>
        <planeGeometry args={[size * 8, size * 8]} />
        <shadowMaterial color="#080614" opacity={0.5} transparent />
      </mesh>
    </>
  );
}

type OrbitProps = { target: [number, number, number]; range: number };

/** Drag sideways to look around. Vertical swipes still scroll the page, and zoom stays off for the same reason. */
function Orbit({ target, range }: OrbitProps) {
  const { camera, gl, invalidate } = useThree();
  const [x, y, z] = target;
  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.target.set(x, y, z);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minAzimuthAngle = controls.getAzimuthalAngle() - range;
    controls.maxAzimuthAngle = controls.getAzimuthalAngle() + range;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    const changed = () => invalidate();
    controls.addEventListener("change", changed);
    gl.domElement.style.touchAction = "pan-y";
    controls.update();
    return () => controls.dispose();
  }, [camera, gl, invalidate, x, y, z, range]);
  return null;
}

type CanvasProps = {
  children: ReactNode;
  /** Describes the scene for screen readers */
  label: string;
  /** Where the camera stands when the view is at least as wide as `aspect` */
  position: [number, number, number];
  target?: [number, number, number];
  fov?: number;
  /** Narrower views step back so the scene still fits from side to side */
  aspect?: number;
  /** How far visitors can turn the view each way, in radians. 0 turns it off. */
  orbit?: number;
  /** Space to keep free above the part labels, in pixels, when something else sits in a top corner */
  labelTop?: number;
  onError: () => void;
};

/**
 * A 3D view that draws only when something changes: call invalidate() from useThree() to ask for a
 * frame, and keep calling it inside useFrame() while things move.
 * State from the page reaches the scene as ordinary props.
 */
export function DemoCanvas({ children, label, position, target = [0, 0, 0], fov = 32, aspect = 1.6, orbit = 0.9, labelTop, onError }: CanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const lastBack = useRef(0);
  const labels = useLabels();
  const scene = (
    <LabelScene board={labels}>
      {children}
      {orbit > 0 && <Orbit target={target} range={orbit} />}
    </LabelScene>
  );
  useThreeRoot(canvas, scene, {
    fov, position, shadows: true, onError,
    onFrameSize: (camera, width, height) => {
      const back = Math.max(1, (aspect * height) / width);
      camera.aspect = width / height;
      if (back !== lastBack.current) {
        lastBack.current = back;
        const at = new Vector3(...target);
        camera.position.set(...position).sub(at).multiplyScalar(back).add(at);
        camera.lookAt(at);
      }
      camera.updateProjectionMatrix();
    },
  });
  return (
    <>
      <div className="absolute inset-0" role="img" aria-label={label}>
        <canvas ref={canvas} className={`block h-full w-full ${orbit > 0 ? "cursor-grab active:cursor-grabbing" : ""}`} />
      </div>
      <LabelLayer board={labels} top={labelTop} />
    </>
  );
}

/** The picture on top and the controls below it. The panel's text colors are safe on its background in every theme. */
export function DemoLayout({ stage, panel, tall = false }: { stage: ReactNode; panel: ReactNode; tall?: boolean }) {
  return (
    <>
      <div className={`demo-sky relative overflow-hidden ${tall ? "h-[clamp(22rem,68svh,44rem)]" : "h-[clamp(20rem,58svh,38rem)]"}`}>{stage}</div>
      <div className="tone-a p-5 md:p-7">{panel}</div>
    </>
  );
}

/** Announces what the machine is doing and shows it as a line of text. */
export function Status({ children }: { children: ReactNode }) {
  return <p role="status" className="min-h-[1.6em] font-semibold text-strong">{children}</p>;
}

const query = "(prefers-reduced-motion: reduce)";
const subscribe = (changed: () => void) => {
  const media = matchMedia(query);
  media.addEventListener("change", changed);
  return () => media.removeEventListener("change", changed);
};
/** With reduced motion on, nothing should start by itself. Motion the visitor asks for is fine. */
export const useReducedMotion = () => useSyncExternalStore(subscribe, () => matchMedia(query).matches, () => false);


