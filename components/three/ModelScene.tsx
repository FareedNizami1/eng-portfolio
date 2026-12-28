"use client";

import { extend, useThree } from "@react-three/fiber";
import { type RefObject, useEffect, useRef } from "react";
import { Box3, DirectionalLight, type Group, HemisphereLight, type PerspectiveCamera, Vector3 } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { useThreeRoot } from "./useThreeRoot";

extend({ DirectionalLight, HemisphereLight });

type Props = { src: string; onProgress: (share: number) => void; onReady: () => void; onError: () => void };

function Model({ src, onProgress, onReady, onError }: Props) {
  const { scene, camera, gl, invalidate } = useThree();

  useEffect(() => {
    let model: Group | undefined;
    let ended = false;
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableZoom = false; // keeps page scrolling smooth
    controls.enablePan = false;
    controls.addEventListener("change", () => invalidate());
    gl.domElement.style.touchAction = "pan-y";

    new GLTFLoader().load(
      src,
      (gltf) => {
        if (ended) return;
        model = gltf.scene;
        const box = new Box3().setFromObject(model);
        const size = box.getSize(new Vector3()).length() || 1;
        model.position.sub(box.getCenter(new Vector3()));
        scene.add(model);
        const cam = camera as PerspectiveCamera;
        cam.position.set(size * 0.75, size * 0.55, size * 1.15);
        cam.near = size / 100;
        cam.far = size * 10;
        cam.updateProjectionMatrix();
        controls.update();
        invalidate();
        onReady();
      },
      (e) => e.total && onProgress(e.loaded / e.total),
      onError,
    );
    return () => {
      ended = true;
      controls.dispose();
      if (model) scene.remove(model);
    };
  }, [src, scene, camera, gl, invalidate, onProgress, onReady, onError]);

  return (
    <>
      <hemisphereLight args={["#ffffff", "#662249", 2.2]} />
      <directionalLight position={[4, 6, 5]} intensity={2.6} />
      <directionalLight position={[-4, 2, -5]} intensity={2} color="#ed9e59" />
    </>
  );
}

export default function ModelScene(props: Props) {
  const canvas: RefObject<HTMLCanvasElement | null> = useRef(null);
  useThreeRoot(canvas, <Model {...props} />, { fov: 35, position: [3, 2, 5], onError: props.onError });
  return <canvas ref={canvas} className="block h-full w-full cursor-grab active:cursor-grabbing" />;
}
