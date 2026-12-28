/** A line drawing in components/ArmDrawings.tsx */
export type Drawing = "arm-axes" | "arm-kinematics" | "arm-elbow";

export type Picture = {
  /** File name inside the project's media folder */
  file: string;
  /** Describes the picture for screen readers and search engines */
  alt: string;
  caption?: string;
  /** "contain" shows the whole drawing on white; "cover" fills the frame */
  fit?: "cover" | "contain";
  /** The part to keep in view when the frame cuts the picture, for example "50% 60%" */
  focus?: string;
};

/** A gallery shows pictures from the media folder and drawings made by the site. `wide` fills the whole row. */
export type DrawnPicture = { drawing: Drawing; alt: string; caption?: string };
export type GalleryPicture = (Picture | DrawnPicture) & { wide?: boolean };

export type Result = { value: string; label: string };

/** Charts draw themselves when they scroll into view. Use only numbers from the project's own results. */
export type ChartData =
  | {
      kind: "bars";
      title: string;
      note?: string;
      /** Written after each value, such as "mm" */
      unit?: string;
      /** Each group is a small set of bars. `text` replaces the value, or stands alone where there is no value. */
      groups: { name?: string; bars: { label: string; value?: number; text?: string; highlight?: boolean }[] }[];
    }
  | { kind: "ring"; title: string; note?: string; value: number; total: number; text: string; label: string }
  | {
      kind: "scatter";
      title: string;
      note?: string;
      x: { label: string; max: number; step: number };
      y: { label: string; max: number; step: number };
      points: { x: number; y: number; label: string; highlight?: boolean }[];
    };

export type Section =
  | { type: "text"; title: string; body: string[] }
  | { type: "list"; title: string; items: { title: string; body: string }[] }
  | { type: "specs"; title: string; items: { label: string; value: string }[] }
  | { type: "gallery"; title: string; images: GalleryPicture[] }
  | { type: "charts"; title: string; body?: string; charts: ChartData[] }
  | { type: "materials"; title: string; body?: string; items: { part: string; material: string; job: string }[] };

export type Demo = {
  /** One of the names in components/demos/registry.ts */
  id: "robot-arm" | "cocktail" | "ball-robot" | "avoidance" | "charging" | "engine" | "heat-exchanger" | "bookshelf" | "stapler";
  title: string;
  /** One or two sentences: what to press and what it shows */
  hint: string;
};

/** The 3D models a circuit can use. They live in components/circuit/models */
export type CircuitModel =
  | "mega" | "ramps" | "cnc-shield" | "driver" | "l298n" | "uln2003" | "relay" | "breadboard" | "breadboard-half"
  | "nema17" | "stepper-28byj" | "limit-switch" | "ir-sensor" | "ultrasonic" | "servo" | "dc-motor" | "pump" | "solenoid"
  | "keypad" | "power-supply" | "battery-pack" | "vehicle-pack" | "inductor" | "mosfet" | "diode" | "capacitor"
  | "current-sensor" | "thermal" | "controller" | "adapter" | "lcd";

export type CircuitPart = {
  id: string;
  model: CircuitModel;
  name: string;
  /** One plain sentence: what it does in this machine */
  job: string;
  /** Where each one stands on the mat, in millimeters: right, toward the viewer, turn in degrees, height above the mat */
  at: [x: number, z: number, turn?: number, lift?: number][];
  /** Text of its label in the picture. Leave it out to use the name. */
  short?: string;
  /** Minor parts get no label on a phone, where only about nine fit */
  minor?: boolean;
  /** Gives the part a dashed frame and says why, for example "Not on the original diagram" */
  extra?: string;
  /** The board this part is plugged onto. Its fourth place value is then its height on the mat. */
  on?: string;
  /** Where its label points, in millimeters from the part's center, when another part covers the usual spot */
  tag?: [x: number, y: number, z: number];
};

/** What a wire does, which also sets its color */
export type WireJob = "power" | "ground" | "control" | "sensor" | "drive" | "plug";

export type CircuitCable = {
  /** "part.port", or "part:2.port" for the second one of several */
  from: string;
  to: string;
  /** One entry for each wire in the cable */
  wires: WireJob[];
  /** Says in words what is connected */
  text: string;
  /** Which way current moves when the circuit's switch is on and off: 1 forward, -1 backward, 0 not at all. Leave out for always forward. */
  flow?: { on: 1 | -1 | 0; off: 1 | -1 | 0 };
};

export type Circuit = {
  title: string;
  /** Where the wiring comes from, shown under the title */
  source: string;
  /** Anything the visitor should know about gaps in the diagram */
  note?: string;
  parts: CircuitPart[];
  cables: CircuitCable[];
  /** A switch that changes the path of the current */
  toggle?: { label: string; on: string; off: string };
  /** A shield that visitors can see through or lift off the board below it */
  stack?: { part: string; name: string; note: string };
};

/** One connection point of a part. Pins that share a net name are joined, whether or not a wire is drawn between them. */
export type SchematicPin = { id: string; label?: string; net: string; /** Distance along the side, in drawing units */ at: number };

export type SchematicPart = {
  id: string;
  /** Its reference on the drawing, for example "U1" */
  ref: string;
  name: string[];
  /** "box" is any module, "motor" a DC motor or pump, "stepper" a two-coil motor */
  kind?: "box" | "motor" | "stepper" | "relay" | "switch" | "solenoid";
  box: [x: number, y: number, width: number, height: number];
  left?: SchematicPin[];
  right?: SchematicPin[];
  /** Pins on the top and bottom end in a supply or ground symbol */
  top?: SchematicPin[];
  bottom?: SchematicPin[];
  /** Dashed: assumed or proposed, not confirmed */
  assumed?: boolean;
};

export type Schematic = {
  /** Says how far the drawing can be trusted */
  note: string;
  /** Describes the drawing for screen readers */
  alt: string;
  size: [width: number, height: number];
  parts: SchematicPart[];
  /** Drawn wires, from "part.pin" to "part.pin". `via` is where a bent wire turns. */
  wires: { from: string; to: string; via?: number; assumed?: boolean }[];
  /** A dashed frame around parts that sit on one board */
  frames?: { label: string; box: [x: number, y: number, width: number, height: number] }[];
};

export type ProjectContent = {
  /** Drafts show while you work and in previews, and are left out of the live site */
  draft?: boolean;
  /** "build" gets a full showcase on the home page; "cad" goes in the CAD viewer */
  kind: "build" | "cad";
  order: number;
  title: string;
  summary: string;
  period?: string;
  tools: string[];
  results?: Result[];
  award?: string;
  cover?: Picture;
  /** Shows a live drawing in place of the cover picture. "converter" is the charging circuit in components/ConverterCircuit.tsx. */
  coverScene?: "converter";
  /** Up to two smaller pictures beside the cover on the home page */
  aside?: (Picture | DrawnPicture)[];
  /** CAD only: parts that visitors can step through */
  parts?: (Picture & { name: string })[];
  video?: { file: string; poster: string; title: string };
  /** A .glb file exported from CAD, shown in an interactive 3D viewer */
  model?: { file: string; title: string };
  /** An interactive demo built for this project */
  demo?: Demo;
  /** The wiring in 3D, kept in the project's circuit.ts */
  circuit?: Circuit;
  /** The same wiring as a schematic, kept in the project's schematic.ts */
  schematic?: Schematic;
  links?: { label: string; href: string }[];
  /** The method with live equations. "panda" is components/PandaMath.tsx */
  math?: "panda";
  papers?: Paper[];
  /** One line on books, lectures and data sheets, shown under the papers */
  alsoUsed?: string;
  sections: Section[];
};

/** A paper the project builds on. `used` says what the project took from it. */
export type Paper = { title: string; authors: string; where: string; year: number; href: string; used: string };

export type Project = ProjectContent & { slug: string };

export const defineProject = (project: ProjectContent) => project;

export type Job = {
  company: string;
  logo: string;
  role: string;
  place?: string;
  period: string;
  results?: Result[];
  points: string[];
};

export type School = {
  name: string;
  logo: string;
  degree: string;
  period: string;
  details: string[];
};

export type Course = { name: string; provider: string; date?: string; learned?: string };

export type Certificate = {
  name: string;
  issuer?: string;
  date?: string;
  /** Link to the online certificate */
  href?: string;
};
