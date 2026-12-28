"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { createContext, type ReactNode, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { type Group, Vector3 } from "three";

/*
  Part labels: a text bubble at the side of the picture with an arrow to the part.
  Put <Label text="Ring gear" /> inside the group of a part and the arrow follows it as it moves.
*/

type Pin = { id: string; text: string; anchor: Group };

/** The labels of one scene. The scene adds pins, the page draws their bubbles. */
export class PinBoard {
  pins: Pin[] = [];
  shown = false;
  /** Set by the page. Positions the bubbles and arrows for the current frame and says whether they still move. */
  place: ((dt: number, spots: Map<string, Vector3>, width: number, height: number, turned: boolean) => boolean) | null = null;
  /** Set by the scene. Asks for a new frame. */
  redraw: () => void = () => {};
  private listeners = new Set<() => void>();
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  list = () => this.pins;
  add(pin: Pin) { this.update([...this.pins, pin]); }
  remove(id: string) { this.update(this.pins.filter((p) => p.id !== id)); }
  private update(pins: Pin[]) { this.pins = pins; this.listeners.forEach((l) => l()); }
}

const Board = createContext<PinBoard | null>(null);

/** Names the part it sits in. `position` is the exact spot the arrow points at, inside the part's own group. */
export function Label({ text, position }: { text: string; position?: [number, number, number] }) {
  const board = useContext(Board);
  const anchor = useRef<Group>(null);
  const id = useId();
  useEffect(() => {
    if (!board || !anchor.current) return;
    board.add({ id, text, anchor: anchor.current });
    return () => board.remove(id);
  }, [board, id, text]);
  return <group ref={anchor} position={position} />;
}

/** Wrap a scene in this so its labels reach the page. */
export function LabelScene({ board, children }: { board: PinBoard; children: ReactNode }) {
  return <Board.Provider value={board}>{children}<Driver board={board} /></Board.Provider>;
}

/** Works out where every labeled part is on screen, after the scene has moved. */
function Driver({ board }: { board: PinBoard }) {
  const invalidate = useThree((s) => s.invalidate);
  const spots = useMemo(() => new Map<string, Vector3>(), []);
  const lastView = useRef("");
  useEffect(() => { board.redraw = () => invalidate(); invalidate(); }, [board, invalidate]);
  useFrame(({ camera, size }, dt) => {
    if (!board.shown || !board.place) return;
    camera.updateMatrixWorld();
    spots.clear();
    for (const { id, anchor } of board.pins) spots.set(id, anchor.getWorldPosition(new Vector3()).project(camera));
    const view = camera.matrixWorld.elements.map((n) => n.toFixed(2)).join();
    const turned = view !== lastView.current;
    lastView.current = view;
    if (board.place(Math.min(dt, 1 / 30), spots, size.width, size.height, turned)) invalidate();
  });
  return null;
}

const GAP = 8;
const EDGE = 12;
const ARROW = 90; // shortest arrow beside the model, in pixels
const FLOOR = 68; // keeps the bubbles clear of the buttons at the bottom of the picture

type Bubble = { x: number; y: number; toX: number; toY: number; exit: "left" | "right" | "top" | "bottom"; w: number; h: number };
type Item = { id: string; at: { x: number; y: number }; w: number; h: number };

/** The bubbles, the arrows and the button that shows or hides them. Goes on top of the canvas. */
export function LabelLayer({ board, top = EDGE }: { board: PinBoard; top?: number }) {
  const pins = useSyncExternalStore(board.subscribe, board.list, board.list);
  const [shown, setShown] = useState(false);
  const texts = useRef(new Map<string, HTMLSpanElement>());
  const arrows = useRef(new Map<string, SVGGElement>());
  const bubbles = useRef(new Map<string, Bubble>());

  // Bubbles start visible where there is room beside the model
  useEffect(() => { if (matchMedia("(min-width: 1024px)").matches) setShown(true); }, []);

  useLayoutEffect(() => {
    const placed = bubbles.current;
    let sinceArranged = Infinity;
    let lastSize = "";

    const pixels = (spot: Vector3, width: number, height: number) => ({ x: ((spot.x + 1) / 2) * width, y: ((1 - spot.y) / 2) * height });

    /** Wide pictures: half of the bubbles go on each side, in the order of their parts, so the arrows don't cross. */
    const inColumns = (items: Item[], width: number, height: number) => {
      items.sort((a, b) => a.at.x - b.at.x);
      const half = Math.ceil(items.length / 2);
      for (const left of [true, false]) {
        const side = (left ? items.slice(0, half) : items.slice(half)).sort((a, b) => a.at.y - b.at.y);
        const nearest = left ? Math.min(...side.map((i) => i.at.x)) - ARROW : Math.max(...side.map((i) => i.at.x)) + ARROW;
        const y = side.map((i) => i.at.y - i.h / 2);
        for (let i = 0; i < y.length; i++) y[i] = Math.max(y[i], i ? y[i - 1] + side[i - 1].h + GAP : top);
        for (let i = y.length - 1; i >= 0; i--) y[i] = Math.min(y[i], (i < y.length - 1 ? y[i + 1] - GAP : height - FLOOR) - side[i].h);
        side.forEach((item, i) => moveTo(item, left ? Math.max(EDGE, nearest - item.w) : Math.min(width - EDGE - item.w, nearest), y[i], left ? "right" : "left"));
      }
    };

    /** Narrow pictures: bubbles go in rows above and below the model, where a phone has space. */
    const inRows = (items: Item[], width: number, height: number) => {
      items.sort((a, b) => a.at.y - b.at.y);
      const half = Math.ceil(items.length / 2);
      for (const above of [true, false]) {
        const rows: Item[][] = [];
        for (const item of above ? items.slice(0, half) : items.slice(half)) {
          const row = rows[rows.length - 1];
          const used = row?.reduce((sum, i) => sum + i.w + GAP, 0) ?? Infinity;
          if (used + item.w > width - 2 * EDGE) rows.push([item]); else row.push(item);
        }
        const rowHeight = (row: Item[]) => Math.max(...row.map((i) => i.h));
        let y = above ? top : height - FLOOR + GAP - rows.reduce((sum, row) => sum + rowHeight(row) + GAP, 0);
        for (const row of rows) {
          row.sort((a, b) => a.at.x - b.at.x);
          const spare = width - 2 * EDGE - row.reduce((sum, i) => sum + i.w, 0);
          let x = EDGE + (row.length === 1 ? Math.min(spare, Math.max(0, row[0].at.x - row[0].w / 2 - EDGE)) : 0);
          for (const item of row) {
            moveTo(item, x, y, above ? "bottom" : "top");
            x += item.w + spare / Math.max(1, row.length - 1);
          }
          y += rowHeight(row) + GAP;
        }
      }
    };

    const moveTo = ({ id, w, h }: Item, toX: number, toY: number, exit: Bubble["exit"]) => {
      const now = placed.get(id);
      placed.set(id, { x: now?.x ?? toX, y: now?.y ?? toY, toX, toY, exit, w, h });
    };

    const arrange = (spots: Map<string, Vector3>, width: number, height: number) => {
      const items = pins.filter(({ id }) => spots.has(id)).map(({ id }) => {
        const text = texts.current.get(id);
        return { id, at: pixels(spots.get(id)!, width, height), w: text?.offsetWidth ?? 0, h: text?.offsetHeight ?? 0 };
      });
      if (width < 640) inRows(items, width, height); else inColumns(items, width, height);
    };

    board.shown = shown;
    board.place = (dt, spots, width, height, turned) => {
      sinceArranged += dt;
      const size = `${width}x${height}`;
      if (size !== lastSize) placed.clear();
      if (size !== lastSize || (turned && sinceArranged > 0.5) || pins.some(({ id }) => !placed.has(id))) {
        arrange(spots, width, height);
        sinceArranged = 0;
        lastSize = size;
      }
      let moving = turned;
      const ease = 1 - Math.exp(-14 * dt);
      for (const { id } of pins) {
        const b = placed.get(id);
        const spot = spots.get(id);
        const text = texts.current.get(id);
        const arrow = arrows.current.get(id);
        if (!b || !spot || !text || !arrow) continue;
        b.x += (b.toX - b.x) * ease;
        b.y += (b.toY - b.y) * ease;
        if (Math.abs(b.toX - b.x) + Math.abs(b.toY - b.y) > 0.4) moving = true;
        const tip = pixels(spot, width, height);
        const visible = spot.z < 1 && Math.abs(spot.x) < 1 && Math.abs(spot.y) < 1;
        text.style.transform = `translate(${b.x}px, ${b.y}px)`;
        text.style.opacity = arrow.style.opacity = visible ? "1" : "0";
        const from = {
          x: b.exit === "right" ? b.x + b.w : b.exit === "left" ? b.x : b.x + b.w / 2,
          y: b.exit === "bottom" ? b.y + b.h : b.exit === "top" ? b.y : b.y + b.h / 2,
        };
        const turn = Math.atan2(tip.y - from.y, tip.x - from.x);
        const neck = { x: tip.x - 9 * Math.cos(turn), y: tip.y - 9 * Math.sin(turn) };
        const line = `M${from.x} ${from.y}L${neck.x} ${neck.y}`;
        arrow.children[0].setAttribute("d", line);
        arrow.children[1].setAttribute("d", line);
        arrow.children[2].setAttribute("transform", `translate(${tip.x} ${tip.y}) rotate(${(turn * 180) / Math.PI})`);
      }
      return moving;
    };
    board.redraw();
    return () => { board.place = null; };
  }, [board, pins, shown, top]);

  if (!pins.length) return null;
  return (
    <>
      <div className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-200 [&_*]:[transition-property:none] ${shown ? "" : "opacity-0"}`} aria-hidden="true">
        <svg className="absolute inset-0 h-full w-full">
          {pins.map(({ id }) => (
            <g key={id} ref={(el) => { if (el) arrows.current.set(id, el); else arrows.current.delete(id); }} opacity="0">
              <path stroke="#1b1931" strokeOpacity="0.7" strokeWidth="5" strokeLinecap="round" />
              <path stroke="#fff" strokeWidth="2" strokeLinecap="round" />
              <path d="M0 0L-13 -6L-13 6Z" fill="#fff" stroke="#1b1931" strokeOpacity="0.7" strokeWidth="1.5" strokeLinejoin="round" />
            </g>
          ))}
        </svg>
        {pins.map(({ id, text }) => (
          <span
            key={id}
            ref={(el) => { if (el) texts.current.set(id, el); else texts.current.delete(id); }}
            className="absolute left-0 top-0 w-max max-w-[min(45%,14rem)] rounded-xl bg-white px-3 py-1 text-[0.9375rem] font-semibold leading-snug text-[#1b1931] opacity-0 shadow-lg shadow-black/30"
          >
            {text}
          </span>
        ))}
      </div>
      <button type="button" className="absolute bottom-3 right-3 min-h-11 rounded-full bg-scrim px-4 font-semibold text-white" aria-pressed={shown} onClick={() => setShown(!shown)}>
        {shown ? "Hide labels" : "Show labels"}
      </button>
    </>
  );
}

/** One board for each demo */
export const useLabels = (): PinBoard => useState(() => new PinBoard())[0];
