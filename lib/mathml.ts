// Small helpers that write equations as MathML, which browsers typeset themselves. No library and no pictures.

const wrap = (tag: string, ...parts: string[]) => `<${tag}>${parts.join("")}</${tag}>`;
export const row = (...parts: string[]) => wrap("mrow", ...parts);
export const v = (name: string) => `<mi>${name}</mi>`;
/** A bold upright letter or digit, for vectors and matrices */
export const bold = (sign: string) => {
  const code = sign.charCodeAt(0);
  const first = code < 58 ? 0x1d7ce - 48 : code < 91 ? 0x1d400 - 65 : 0x1d41a - 97;
  return `<mi>${sign === "ω" ? "𝛚" : String.fromCodePoint(first + code)}</mi>`;
};
/** Upright text inside an equation, such as the "act" in d_act */
export const word = (text: string) => `<mtext>${text}</mtext>`;
export const num = (n: number | string) => `<mn>${n}</mn>`;
/** Brackets keep their size. Use fenced() for ones that grow with what is inside. */
export const op = (sign: string) => ("()‖|".includes(sign) ? `<mo stretchy="false" lspace="0" rspace="0">${sign}</mo>` : `<mo>${sign}</mo>`);
export const sub = (base: string, below: string) => wrap("msub", base, below);
export const sup = (base: string, above: string) => wrap("msup", base, above);
export const both = (base: string, below: string, above: string) => wrap("msubsup", base, below, above);
export const frac = (top: string, bottom: string) => wrap("mfrac", top, bottom);
export const dotted = (base: string) => `<mover accent="true">${base}<mo stretchy="false">˙</mo></mover>`;
export const turned = (base: string) => sup(base, `<mi mathvariant="normal">T</mi>`);
export const sumOver = (index: string) => `<munder><mo>∑</mo>${index}</munder>`;
export const fenced = (open: string, inside: string, close: string) => row(`<mo stretchy="true">${open}</mo>`, inside, `<mo stretchy="true">${close}</mo>`);
export const matrix = (...rows: string[][]) => fenced("[", `<mtable>${rows.map((r) => `<mtr>${r.map((c) => `<mtd>${c}</mtd>`).join("")}</mtr>`).join("")}</mtable>`, "]");
/** A curly brace under a part of the equation, with a few words on what that part does */
export const brace = (kind: "task" | "self", inside: string, says: string) =>
  `<munder class="eq-${kind}"><munder><mrow><mspace width="0.25em"/>${inside}<mspace width="0.25em"/></mrow><mo stretchy="true">⏟</mo></munder><mtext class="eq-says">${says}</mtext></munder>`;
export const equation = (...parts: string[]) => `<math display="block">${parts.join("")}</math>`;
