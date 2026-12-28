import type { Schematic, SchematicPart, SchematicPin } from "@/lib/types";

const STUB = 22; // length of the line that leaves each pin
type Side = "left" | "right" | "top" | "bottom";
const SIDES: Side[] = ["left", "right", "top", "bottom"];
const isSupply = (net: string) => net === "GND" || net.startsWith("+");

/** Where a pin leaves its part and where its stub ends */
function place({ box: [x, y, w, h] }: SchematicPart, side: Side, pin: SchematicPin) {
  if (side === "left") return { x, y: y + pin.at, ex: x - STUB, ey: y + pin.at };
  if (side === "right") return { x: x + w, y: y + pin.at, ex: x + w + STUB, ey: y + pin.at };
  if (side === "top") return { x: x + pin.at, y, ex: x + pin.at, ey: y - STUB };
  return { x: x + pin.at, y: y + h, ex: x + pin.at, ey: y + h + STUB };
}

/** The project's wiring as a schematic. It's plain SVG made at build time, so it needs no script. */
export function SchematicSheet({ schematic: s, title }: { schematic: Schematic; title: string }) {
  const [width, height] = s.size;
  const pins = new Map<string, ReturnType<typeof place> & { net: string }>(s.parts.flatMap((part) => SIDES.flatMap((side) => (part[side] ?? []).map((pin) => [`${part.id}.${pin.id}`, { ...place(part, side, pin), net: pin.net }] as const))));
  const end = (name: string) => {
    const pin = pins.get(name);
    if (!pin) throw new Error(`The schematic for "${title}" has a wire to "${name}", which isn't a pin.`);
    return pin;
  };

  return (
    <section id="schematic" className="wrap mt-20 scroll-mt-20" aria-labelledby="schematic-title">
      <h2 id="schematic-title" className="h-item">Schematic diagram</h2>
      <p className="mt-3 max-w-[66ch] text-lg leading-relaxed">{s.note}</p>
      <div className="tone-paper mt-6 overflow-x-auto rounded-[20px]" tabIndex={0} role="region" aria-label="Schematic diagram, scrolls sideways on small screens">
        <svg viewBox={`0 0 ${width} ${height}`} className="schematic" role="img" aria-label={s.alt}>
          <rect className="sch-sheet" x="14" y="14" width={width - 28} height={height - 28} />
          {s.frames?.map(({ label, box: [x, y, w, h] }) => (
            <g key={label}><rect className="sch-frame" x={x} y={y} width={w} height={h} rx="10" /><text className="sch-name" x={x + 12} y={y + 22}>{label}</text></g>
          ))}

          {s.wires.map(({ from, to, via, assumed }) => {
            const [a, b] = [end(from), end(to)];
            if (a.net !== b.net) throw new Error(`The schematic for "${title}" joins "${from}" and "${to}", which are on different nets.`);
            const turn = via ?? (a.ex + b.ex) / 2;
            const d = a.ey === b.ey ? `M${a.ex} ${a.ey}H${b.ex}` : `M${a.ex} ${a.ey}H${turn}V${b.ey}H${b.ex}`;
            return (
              <g key={`${from} ${to}`} className="sch-wire" data-assumed={assumed || undefined}>
                <title>{a.net}</title>
                <path className="sch-hit" d={d} /><path d={d} />
              </g>
            );
          })}

          {s.parts.map((part) => <Part key={part.id} part={part} />)}

          <g transform={`translate(${width - 374} ${height - 84})`}>
            <path className="sch-sheet" d="M0 70V0H360M0 35H360M250 35V70" />
            <text className="sch-ref" x="12" y="24">{title}</text>
            <text className="sch-name" x="12" y="58">Module-level schematic</text>
            <text className="sch-name" x="262" y="58">Sheet 1 of 1</text>
          </g>
        </svg>
      </div>
      <p className="quiet mt-3 text-[0.9375rem]">Dashed parts and wires are assumed or proposed. Points with the same supply name are connected.<span className="lg:hidden"> Swipe the drawing sideways to see the rest.</span></p>
    </section>
  );
}

function Part({ part }: { part: SchematicPart }) {
  const { ref, name, kind = "box", box: [x, y, w, h], assumed } = part;
  const round = kind === "motor" || kind === "stepper";
  const [cx, cy] = [x + w / 2, y + h / 2];
  const coil = "a5 5 0 0 1 0 10a5 5 0 0 1 0 10";
  const dots = (...at: [number, number][]) => at.map(([dx, dy]) => <circle key={`${dx} ${dy}`} className="sch-dot" cx={x + dx} cy={y + dy} r="3.5" />);
  const crowded = Boolean(part.top?.length);
  return (
    <g className="sch-part" data-assumed={assumed || undefined}>
      {round ? <circle cx={cx} cy={cy} r={w / 2} /> : <rect x={x} y={y} width={w} height={h} rx="3" />}
      {kind === "motor" && <text className="sch-letter" x={cx} y={cy + 8}>M</text>}
      {kind === "stepper" && <><path d={`M${x + 24} ${y + 12}${coil}M${x + 24} ${y + 52}${coil}`} /><text className="sch-letter" x={cx + 14} y={cy + 8}>M</text></>}
      {kind === "relay" && <><path d={`M${x + 34} ${y + 47}h24v18h-24zM${x + 58} ${y + 47}l-24 18M${x + 110} ${y}V${y + 32}L${x + 94} ${y + 56}M${x + 110} ${y + 60}H${x + w}`} /><path className="sch-link" d={`M${x + 62} ${y + 56}H${x + 90}`} />{dots([110, 32], [110, 60])}</>}
      {kind === "switch" && <><path d={`M${x + 22} ${cy}h12l28 -13M${x + 66} ${cy}H${x + w}`} />{dots([34, h / 2], [66, h / 2])}</>}
      {kind === "solenoid" && <path d={`M${x} ${y + h}L${x + w} ${y}`} />}

      {round ? (
        <RoundName part={part} />
      ) : crowded ? (
        <g><text className="sch-ref" x={x} y={y + h + 19}>{ref}</text>{name.map((line, i) => <text key={line} className="sch-name" x={x} y={y + h + 37 + i * 17}>{line}</text>)}</g>
      ) : (
        <g><text className="sch-ref" x={x} y={y - 11 - name.length * 17}>{ref}</text>{name.map((line, i) => <text key={line} className="sch-name" x={x} y={y - 9 - (name.length - 1 - i) * 17}>{line}</text>)}</g>
      )}

      {SIDES.flatMap((side) => (part[side] ?? []).map((pin) => <Pin key={pin.id} part={part} side={side} pin={pin} round={round} />))}
    </g>
  );
}

/** The name goes where no pin leaves the circle. */
function RoundName({ part: { ref, name, box: [x, y, w, h], top, bottom } }: { part: SchematicPart }) {
  const beside = bottom?.length;
  const at = beside ? { x: x + w + 12, y: y + h / 2 - 3 } : { x: x + w / 2, y: top?.length ? y + h + 19 : y - 12 - name.length * 17 };
  return (
    <g textAnchor={beside ? "start" : "middle"}>
      <text className="sch-ref" {...at}>{ref}</text>
      {name.map((line, i) => <text key={line} className="sch-name" x={at.x} y={at.y + (i + 1) * 17}>{line}</text>)}
    </g>
  );
}

function Pin({ part, side, pin, round }: { part: SchematicPart; side: Side; pin: SchematicPin; round: boolean }) {
  const p = place(part, side, pin);
  const label = pin.label ?? pin.id;
  // Pins of a round part start on the circle, not on the square around it.
  const inset = round && (side === "left" || side === "right") ? part.box[2] / 2 - Math.sqrt(Math.max(0, (part.box[2] / 2) ** 2 - (pin.at - part.box[3] / 2) ** 2)) : 0;
  const startX = part.kind === "stepper" ? p.x + 24 : p.x + (side === "left" ? inset : -inset);
  return (
    <g>
      <path d={`M${startX} ${p.y}L${p.ex} ${p.ey}`} />
      {!round && label && (
        <text
          className="sch-pin"
          x={side === "left" ? p.x + 7 : side === "right" ? p.x - 7 : p.x}
          y={side === "top" ? p.y + 17 : side === "bottom" ? p.y - 7 : p.y + 5}
          textAnchor={side === "left" ? "start" : side === "right" ? "end" : "middle"}
        >{label}</text>
      )}
      {isSupply(pin.net) && (side === "top" || side === "bottom") && (
        pin.net === "GND"
          ? <path className="sch-supply" d={`M${p.ex - 13} ${p.ey}h26M${p.ex - 8} ${p.ey + 6}h16M${p.ex - 3} ${p.ey + 12}h6`} />
          : <g className="sch-supply"><path d={`M${p.ex - 13} ${p.ey}h26`} /><text x={p.ex} y={p.ey - 7} textAnchor="middle">{pin.net}</text></g>
      )}
    </g>
  );
}
