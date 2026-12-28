"use client";

import { extend, useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  BackSide, Box3, BoxGeometry, CanvasTexture, Color, type Group, InstancedMesh, Mesh, LineBasicMaterial, LineSegments, Matrix4, MeshBasicMaterial,
  MeshStandardMaterial, NeutralToneMapping, PlaneGeometry, Raycaster, SphereGeometry, SRGBColorSpace, Vector2, Vector3, BufferGeometry, Float32BufferAttribute,
} from "three";
import type { Circuit, CircuitCable, CircuitPart, WireJob } from "@/lib/types";
import { PANEL, Reflections, useOnScreen } from "../demos/cad";
import { DemoCanvas, DemoLayout, type DemoProps, Label, readPaint, Status, Studio, useReducedMotion } from "../demos/kit";
import { Builder } from "./builder";
import { models } from "./models";
import { JOBS, layWires, type Wire } from "./wires";

extend({ InstancedMesh, LineSegments });

/** How the visitor looks at a shield that covers another board */
type View = "plugged" | "clear" | "lifted";
const LIFT = 42; // millimeters

/** What the visitor has picked: a component, a kind of wire, or nothing */
type Pick = { part?: string; job?: WireJob };

const UP = new Vector3(0, 1, 0);
const PULSE_GAP = 46; // millimeters between two pulses on a wire
const PULSE_SPEED = 62; // millimeters each second

/** One material that reads color and metal from every point of a part, so each component is a single draw. */
function partMaterial() {
  const material = new MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.55 });
  material.onBeforeCompile = (shader) => {
    // The fourth color value is the metal amount, so transparency has to come from the material alone.
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a = opacity;").replace(
      "#include <metalnessmap_fragment>",
      "#include <metalnessmap_fragment>\nmetalnessFactor = vColor.a;\nroughnessFactor = mix(roughnessFactor, 0.3, vColor.a);",
    );
  };
  return material;
}

/** Everything the scene needs, built once for each circuit */
function assemble(circuit: Circuit) {
  const shapes = new Map(circuit.parts.map(({ model }) => {
    const builder = new Builder();
    models[model].build(builder);
    const shape = builder.done();
    shape.computeBoundingBox();
    return [model, shape] as const;
  }));
  const textures: CanvasTexture[] = [];
  const parts = circuit.parts.map((part) => {
    const material = partMaterial();
    const prints = (models[part.model].prints ?? []).map(({ size: [w, h], at, draw }) => {
      const canvas = document.createElement("canvas");
      const scale = Math.min(12, 1024 / w);
      [canvas.width, canvas.height] = [w * scale, h * scale];
      const ctx = canvas.getContext("2d")!;
      ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
      draw(ctx);
      const map = new CanvasTexture(canvas);
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 8;
      textures.push(map);
      return { at, shape: new PlaneGeometry(w, h).rotateX(-Math.PI / 2), material: new MeshStandardMaterial({ map, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1 }) };
    });
    const places = part.at.map(([x, z, turn = 0, lift = 0]) => {
      const matrix = new Matrix4().makeRotationY((turn * Math.PI) / 180).setPosition(x, lift, z);
      return { position: [x, lift, z] as const, turn: (turn * Math.PI) / 180, box: shapes.get(part.model)!.boundingBox!.clone().applyMatrix4(matrix) };
    });
    // A label points at the surface that the visitor sees in the middle of the part.
    const box = shapes.get(part.model)!.boundingBox!;
    const facing = new Vector3(0, 0.77, 0.64).applyAxisAngle(UP, -(part.at[0][2] ?? 0) * (Math.PI / 180));
    const middleOf = box.getCenter(new Vector3());
    const ray = new Raycaster(middleOf.clone().addScaledVector(facing, 400), facing.clone().negate());
    const tag = part.tag ?? models[part.model].tag ?? (ray.intersectObject(new Mesh(shapes.get(part.model)!))[0]?.point ?? middleOf).toArray();
    const moves = part.id === circuit.stack?.part || (part.on !== undefined && part.on === circuit.stack?.part);
    return { part, tag, moves, shape: shapes.get(part.model)!, material, prints, places };
  });

  const all = parts.reduce((box, p) => p.places.reduce((b, place) => b.union(place.box), box), new Box3());
  const size = all.getSize(new Vector3());
  const middle = all.getCenter(new Vector3()).setY(0);
  const mat = { w: size.x + 30, d: size.z + 30 };
  const { wires, skin, shell } = layWires(circuit);
  const movers = new Set(parts.filter((p) => p.moves).map((p) => p.part.id));
  const raised = circuit.stack && layWires(circuit, (id) => (movers.has(id) ? LIFT : 0));
  const flat = [skin, shell].map((g) => ["position", "normal"].map((name) => Float32Array.from(g.getAttribute(name).array)));

  // One thin guide for every pin, from the lifted shield down to its header
  const stacked = parts.find((p) => p.part.id === circuit.stack?.part);
  const guides = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(!stacked ? [] : (models[stacked.part.model].legs ?? []).flatMap(([x, z]) => {
    const [px, , pz] = stacked.places[0].position;
    return [px + x, 15.2, pz + z, px + x, 15.2 + LIFT - 7.6, pz + z];
  }), 3));

  // Grid lines every 20 mm, like a cutting mat
  const lines: number[] = [];
  for (let x = Math.ceil(-mat.w / 40) * 20; x <= mat.w / 2; x += 20) lines.push(x, 0.1, -mat.d / 2, x, 0.1, mat.d / 2);
  for (let z = Math.ceil(-mat.d / 40) * 20; z <= mat.d / 2; z += 20) lines.push(-mat.w / 2, 0.1, z, mat.w / 2, 0.1, z);
  const grid = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(lines, 3));

  // A dashed frame on the mat around parts that the original diagram leaves out
  const dashes = parts.filter((p) => p.part.extra).flatMap((p) => p.places.map(({ box }) => {
    const spots: number[] = [];
    const [x1, x2, z1, z2] = [box.min.x - 6, box.max.x + 6, box.min.z - 6, box.max.z + 6];
    for (let x = x1; x < x2; x += 8) for (const z of [z1, z2]) spots.push(x, 0.6, z, Math.min(x + 5, x2), 0.6, z);
    for (let z = z1; z < z2; z += 8) for (const x of [x1, x2]) spots.push(x, 0.6, z, x, 0.6, Math.min(z + 5, z2));
    return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(spots, 3));
  }));

  const pulses = wires.flatMap((wire, index) => {
    const count = wire.job === "plug" ? 0 : Math.max(1, Math.round(wire.length / PULSE_GAP));
    return Array.from({ length: count }, (_, i) => ({ wire, index, start: (i + index * 0.37) / count }));
  });

  const materials = {
    wire: new MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }),
    shell: new MeshBasicMaterial({ vertexColors: true, side: BackSide, toneMapped: false }),
    pulse: new MeshBasicMaterial({ toneMapped: false }),
    mat: new MeshStandardMaterial({ roughness: 0.9 }),
    grid: new LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.09 }),
    guide: new LineBasicMaterial({ color: "#ffd98a", transparent: true, opacity: 0 }),
    dash: new LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85 }),
  };
  const matShape = new BoxGeometry(mat.w, 4, mat.d).translate(0, -2.2, 0);
  const ball = new SphereGeometry(1.75, 10, 8);

  return {
    parts, wires, raised, flat, guides, skin, shell, grid, dashes, pulses, materials, matShape, ball, middle, mat,
    baseSkin: Float32Array.from(skin.getAttribute("color").array), baseShell: Float32Array.from(shell.getAttribute("color").array),
    dispose() {
      [...shapes.values(), ...parts.flatMap((p) => [p.material, ...p.prints.flatMap((q) => [q.shape, q.material])]), ...textures, skin, shell, ...(raised ? [raised.skin, raised.shell] : []), guides, grid, ...dashes, matShape, ball, ...Object.values(materials)]
        .forEach((thing) => thing.dispose());
    },
  };
}

type SceneProps = { circuit: Circuit; pick: Pick; flowing: boolean; on: boolean; view: View; onPick: (part?: string) => void; onReady: () => void };

function Bench({ circuit, pick, flowing, on, view, onPick, onReady }: SceneProps) {
  const { invalidate, camera, gl, size: frame } = useThree();
  const upright = frame.width < frame.height; // a phone held upright
  const onScreen = useOnScreen();
  const bench = useRef<Group>(null);
  const movers = useRef<(Group | null)[]>([]);
  const pulseMesh = useRef<InstancedMesh>(null);
  const ready = useRef(false);
  const kit = useMemo(() => assemble(circuit), [circuit]);
  const scale = Math.min(4.7 / kit.mat.w, 3.4 / kit.mat.d);
  // Labels leave while the view moves to a pick. They return once it rests. A phone names only the pick and its neighbors.
  const [resting, setResting] = useState("");
  const target = pick.part ?? pick.job ?? "";
  const linked = (id: string) => circuit.cables.some((c) => endsOf(c).includes(id) && (!pick.part || endsOf(c).includes(pick.part)) && (!pick.job || c.wires.includes(pick.job)));
  const labeled = (part: CircuitPart) => resting === target && (frame.width >= 640 || (target ? part.id === pick.part || linked(part.id) : !part.minor));
  const sim = useRef({
    zoom: 0, center: new Vector3(), travelled: 0, partGlow: kit.parts.map(() => 1), wireGlow: kit.wires.map(() => 1), pulse: 0,
    matrix: new Matrix4(), color: new Color(), spot: new Vector3(), drawnGlow: "", lift: 0, clear: 1, other: new Vector3(),
  });

  useEffect(() => () => kit.dispose(), [kit]);
  useEffect(() => invalidate(), [invalidate, pick, flowing, on, view]);
  useEffect(() => {
    const repaint = () => {
      kit.materials.mat.color.set(readPaint().floor).multiplyScalar(0.8);
      invalidate();
    };
    repaint();
    addEventListener("themechange", repaint);
    return () => removeEventListener("themechange", repaint);
  }, [kit, invalidate]);

  // Nothing on the mat moves by itself, so the shadows are drawn once instead of in every frame.
  // This tone curve keeps the boards' colors as strong as they are in real life.
  useLayoutEffect(() => {
    gl.toneMapping = NeutralToneMapping;
    gl.toneMappingExposure = 0.64;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
  }, [gl]);

  // A tap picks the component under it. A drag turns the view instead.
  useEffect(() => {
    const canvas = gl.domElement;
    let from = [0, 0];
    const ray = new Raycaster();
    const hit = new Vector3();
    const find = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      ray.setFromCamera(new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
      ray.ray.applyMatrix4(bench.current!.matrixWorld.clone().invert());
      let [best, found] = [Infinity, undefined as string | undefined];
      for (const { part, places, moves } of kit.parts) for (const { box } of places) {
        if (moves && sim.current.clear < 0.6) continue;
        const place = moves ? box.clone().translate(new Vector3(0, sim.current.lift * LIFT, 0)) : box;
        if (!ray.ray.intersectBox(place, hit)) continue;
        const away = hit.distanceTo(ray.ray.origin);
        if (away < best) [best, found] = [away, part.id];
      }
      return found;
    };
    const down = (e: PointerEvent) => { from = [e.clientX, e.clientY]; };
    const up = (e: PointerEvent) => { if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 7) onPick(find(e)); };
    const move = (e: PointerEvent) => { if (!e.buttons && e.pointerType === "mouse") canvas.style.cursor = find(e) ? "pointer" : ""; };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointermove", move);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointermove", move);
    };
  }, [camera, gl, kit, onPick]);

  useFrame((_, elapsed) => {
    const s = sim.current;
    const dt = Math.min(elapsed, 1 / 30);
    let moving = false;
    const ease = (from: number, to: number, rate: number, close = 0.004) => {
      if (Math.abs(to - from) < close) return to;
      moving = true;
      return from + (to - from) * (1 - Math.exp(-rate * dt));
    };

    // Come closer to the picked component, but keep the rest of the bench in view.
    const chosen = kit.parts.find((p) => p.part.id === (pick.part ?? (view === "plugged" || pick.job ? undefined : circuit.stack?.part)));
    const goal = s.spot.set(0, 0, 0);
    if (chosen) {
      for (const { position: [x, , z] } of chosen.places) goal.add(new Vector3(x, 0, z).divideScalar(chosen.places.length));
      goal.sub(kit.middle).multiplyScalar(upright ? 0.85 : 0.6);
    }
    const before = s.zoom + s.center.x + s.center.z;
    s.zoom = ease(s.zoom, chosen ? (pick.part || upright ? 1 : 0.4) : 0, 6);
    s.center.set(ease(s.center.x, goal.x, 6, 0.1), 0, ease(s.center.z, goal.z, 6, 0.1));
    const size = scale * (1 + (upright ? 0.8 : 0.25) * s.zoom);
    bench.current!.scale.setScalar(size);
    bench.current!.position.set(-(kit.middle.x + s.center.x) * size, 0, -(kit.middle.z + s.center.z) * size);
    if (!moving && resting !== target) setResting(target);
    if (before !== s.zoom + s.center.x + s.center.z || !ready.current) gl.shadowMap.needsUpdate = true;

    // Lift the shield off its board, or let the board below show through it. Its wires go along.
    const lifted = s.lift;
    s.lift = ease(s.lift, view === "lifted" ? 1 : 0, 5, 0.002);
    if (s.lift !== lifted && kit.raised) {
      [kit.skin, kit.shell].forEach((shape, g) => ["position", "normal"].forEach((name, n) => {
        const [now, low, high] = [shape.getAttribute(name), kit.flat[g][n], (g ? kit.raised!.shell : kit.raised!.skin).getAttribute(name).array];
        for (let i = 0; i < low.length; i++) now.array[i] = low[i] + (high[i] - low[i]) * s.lift;
        now.needsUpdate = true;
      }));
      movers.current.forEach((group) => { if (group) group.position.y = s.lift * LIFT; });
      gl.shadowMap.needsUpdate = true;
    }
    kit.materials.guide.opacity = Math.max(0, s.lift * 1.6 - 0.8);
    s.clear = ease(s.clear, view === "clear" ? 0.22 : 1, 8);

    // Light up the pick and dim everything else.
    const touches = (wire: Wire) => (!pick.part || wire.ends.includes(pick.part)) && (!pick.job || wire.job === pick.job);
    const flow = (wire: Wire) => wire.cable.flow?.[on ? "on" : "off"] ?? 1;
    kit.wires.forEach((wire, i) => { s.wireGlow[i] = ease(s.wireGlow[i], touches(wire) ? (flow(wire) ? 1 : 0.3) : 0.16, 9); });
    kit.parts.forEach(({ part, material, prints, moves }, i) => {
      const free = !pick.part && !pick.job;
      s.partGlow[i] = ease(s.partGlow[i], free || pick.part === part.id ? 1 : linked(part.id) ? 0.5 : 0.16, 9);
      material.color.setScalar(s.partGlow[i]);
      material.envMapIntensity = s.partGlow[i];
      prints.forEach((p) => p.material.color.setScalar(s.partGlow[i]));
      if (!moves) return;
      const see = s.clear < 1;
      if (material.transparent !== see) Object.assign(material, { transparent: see, depthWrite: !see, needsUpdate: true });
      material.opacity = s.clear;
      prints.forEach((p) => { p.material.opacity = s.clear; });
    });
    const glow = s.wireGlow.join();
    if (glow !== s.drawnGlow) {
      s.drawnGlow = glow;
      const [skin, shell] = [kit.skin.getAttribute("color"), kit.shell.getAttribute("color")];
      let edge = 0;
      kit.wires.forEach(({ first, count, job }, i) => {
        for (let k = first * 3; k < (first + count) * 3; k++) skin.array[k] = kit.baseSkin[k] * s.wireGlow[i];
        if (job !== "ground") return;
        for (let k = 0; k < count * 3; k++, edge++) shell.array[edge] = kit.baseShell[edge] * s.wireGlow[i];
      });
      skin.needsUpdate = shell.needsUpdate = true;
    }

    // Pulses run along the wires that carry something right now.
    s.pulse = ease(s.pulse, flowing ? 1 : 0, 7, 0.01);
    if (flowing) { s.travelled += PULSE_SPEED * dt; moving = true; }
    kit.pulses.forEach(({ wire, index, start }, i) => {
      const way = flow(wire);
      const along = (((start + (way * s.travelled) / wire.length) % 1) + 1) % 1;
      const bright = s.wireGlow[index] > 0.6 && way ? s.pulse : 0;
      const fade = Math.min(1, along * 12, (1 - along) * 12);
      wire.curve.getPointAt(along, s.spot);
      if (s.lift && kit.raised) s.spot.lerp(kit.raised.wires[index].curve.getPointAt(along, s.other), s.lift);
      pulseMesh.current!.setMatrixAt(i, s.matrix.makeScale(bright * fade, bright * fade, bright * fade).setPosition(s.spot));
      pulseMesh.current!.setColorAt(i, s.color.set(wire.job === "ground" ? "#b9b2c9" : JOBS[wire.job].color).lerp(WHITE, 0.65));
    });
    pulseMesh.current!.instanceMatrix.needsUpdate = true;
    pulseMesh.current!.instanceColor!.needsUpdate = true;

    if (!ready.current) { ready.current = true; requestAnimationFrame(onReady); }
    if (moving && onScreen.current) invalidate();
  });

  return (
    // On an upright phone the bench tips toward the viewer, which fills the tall picture.
    <group rotation-x={upright ? 0.4 : 0} position-y={upright ? 0.75 : 0}><group ref={bench} scale={scale}>
      <mesh geometry={kit.matShape} material={kit.materials.mat} position={kit.middle} receiveShadow />
      <lineSegments geometry={kit.grid} material={kit.materials.grid} position={kit.middle} />
      <lineSegments geometry={kit.guides} material={kit.materials.guide} />
      {kit.dashes.map((shape) => <lineSegments key={shape.uuid} geometry={shape} material={kit.materials.dash} />)}
      {kit.parts.map(({ part, tag, moves, shape, material, prints, places }, n) => places.map(({ position, turn }, i) => (
        <group key={`${part.id}${i}`} ref={(g) => { if (moves) movers.current[n * 8 + i] = g; }}><group position={[...position]} rotation-y={turn}>
          <mesh geometry={shape} material={material} castShadow={!moves || view !== "clear"} receiveShadow />
          {prints.map((p) => <mesh key={p.shape.uuid} geometry={p.shape} material={p.material} position={[...p.at]} receiveShadow />)}
          {i === 0 && labeled(part) && <Label text={part.short ?? part.name} position={tag} />}
        </group></group>
      )))}
      <mesh geometry={kit.skin} material={kit.materials.wire} castShadow receiveShadow />
      <mesh geometry={kit.shell} material={kit.materials.shell} />
      <instancedMesh ref={pulseMesh} args={[kit.ball, kit.materials.pulse, kit.pulses.length]} frustumCulled={false} />
    </group></group>
  );
}

const WHITE = new Color("#ffffff");

/** The two components a cable joins */
const endsOf = (cable: CircuitCable) => [cable.from, cable.to].map((end) => end.split(/[.:]/)[0]);
const countOf = (part: CircuitPart) => (part.at.length > 1 ? `, ${part.at.length} pieces` : "");

export default function CircuitScene({ circuit, onReady, onError }: DemoProps & { circuit: Circuit }) {
  const calm = useReducedMotion();
  const [pick, setPick] = useState<Pick>({});
  const [flowing, setFlowing] = useState(!calm);
  const [on, setOn] = useState(true);
  const [view, setView] = useState<View>("plugged");
  useEffect(() => { if (calm) setFlowing(false); }, [calm]);

  const togglePart = useCallback((part?: string) => setPick((old) => (!part || old.part === part ? {} : { part })), []);
  const toggleJob = (job: WireJob) => setPick((old) => (old.job === job ? {} : { job }));

  const part = circuit.parts.find((p) => p.id === pick.part);
  const jobs = (Object.keys(JOBS) as WireJob[]).filter((job) => circuit.cables.some((c) => c.wires.includes(job)));
  const shown = circuit.cables.filter((c) => (part ? endsOf(c).includes(part.id) : pick.job && c.wires.includes(pick.job)));
  const connections = [...new Set(shown.map((c) => c.text))];

  const stage = (
    <>
      <DemoCanvas
        label={`3D view of the circuit: ${circuit.parts.map((p) => p.name).join(", ")}`} onError={onError}
        position={[0, 5.6, 4.7]} target={[0, 0.12, 0]} fov={28.5} aspect={1.5} orbit={0.7} labelTop={part ? 64 : undefined}
      >
        <Studio size={3} floor={-0.06} />
        <Reflections strength={0.55} />
        <Bench {...{ circuit, pick, flowing, on, view, onReady }} onPick={togglePart} />
      </DemoCanvas>
      {part && <p className="pointer-events-none absolute left-3 top-3 rounded-full bg-scrim px-4 py-1.5 font-semibold text-white">{part.name}{countOf(part)}</p>}
    </>
  );

  const panel = (
    <div className={`grid gap-x-14 gap-y-9 lg:grid-cols-2 ${PANEL}`}>
      {circuit.toggle && (
        <div className="lg:col-span-2">
          <button type="button" role="switch" aria-checked={on} className={`btn ${on ? "btn-fill" : "btn-line"}`} onClick={() => setOn(!on)}>{circuit.toggle.label} {on ? "on" : "off"}</button>
          <div className="mt-3 max-w-[70ch]"><Status>{on ? circuit.toggle.on : circuit.toggle.off}</Status></div>
        </div>
      )}
      {circuit.stack && (
        <div className="lg:col-span-2">
          <div role="group" aria-label={`Ways to look at the ${circuit.stack.name}`} className="flex flex-wrap gap-2.5">
            {([["clear", `See through the ${circuit.stack.name}`], ["lifted", `Lift the ${circuit.stack.name} off`]] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={view === id} className={`btn ${view === id ? "btn-fill" : "btn-line"}`} onClick={() => setView(view === id ? "plugged" : id)}>{label}</button>
            ))}
          </div>
          <p className="mt-3 max-w-[70ch]">{circuit.stack.note}</p>
        </div>
      )}
      <div>
        <p id="circuit-parts" className="font-semibold text-strong">Components</p>
        <div role="group" aria-labelledby="circuit-parts" className="mt-3 flex flex-wrap gap-2.5">
          {circuit.parts.map((p) => (
            <button key={p.id} type="button" aria-pressed={pick.part === p.id} className={`btn whitespace-normal! ${pick.part === p.id ? "btn-fill" : "btn-line"}`} onClick={() => togglePart(p.id)}>
              {p.name}{p.at.length > 1 && <span>× {p.at.length}</span>}
            </button>
          ))}
        </div>
      </div>
      <div aria-live="polite" className="min-h-40">
        <p className="text-xl font-semibold text-strong">{part ? `${part.name}${countOf(part)}` : pick.job ? JOBS[pick.job].name : "Pick a component or a kind of wire"}</p>
        {part?.extra && <p className="mt-2 font-semibold text-accent">{part.extra}</p>}
        <p className="mt-2 max-w-[60ch]">{part ? part.job : pick.job ? "These wires are lit up in the picture:" : "Click it in the picture or use the buttons. Its wires light up and the rest fades."}</p>
        {connections.length > 0 && (
          <ul className="mt-3 list-disc space-y-1 pl-5">{connections.map((text) => <li key={text}>{text}</li>)}</ul>
        )}
      </div>
      <div className="lg:col-span-2">
        <p id="circuit-wires" className="font-semibold text-strong">Wires, colored by their job</p>
        <div role="group" aria-labelledby="circuit-wires" className="mt-3 flex flex-wrap gap-2.5">
          {jobs.map((job) => (
            <button key={job} type="button" aria-pressed={pick.job === job} className={`btn whitespace-normal! ${pick.job === job ? "btn-fill" : "btn-line"}`} onClick={() => toggleJob(job)}>
              <span aria-hidden className="h-2.5 w-8 shrink-0 rounded-full border-2 border-white" style={{ background: JOBS[job].color }} />
              {JOBS[job].name}
            </button>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" aria-pressed={flowing} className={`btn ${flowing ? "btn-fill" : "btn-line"}`} onClick={() => setFlowing(!flowing)}>Moving pulses</button>
          <button type="button" className="btn btn-line" onClick={() => { setPick({}); setOn(true); setView("plugged"); }}>Show everything</button>
        </div>
      </div>
    </div>
  );

  return <DemoLayout tall stage={stage} panel={panel} />;
}
