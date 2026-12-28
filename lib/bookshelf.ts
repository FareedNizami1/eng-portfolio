// Sizes, limits and woods of the bookshelf project, in inches, pounds and psi.

export const CASE = { width: 32, height: 34, depth: 13 };
/** What the project asked for */
export const LIMITS = { displacement: 0.1, stress: 1500, safety: 2 };

export const WOODS = [
  { id: "plywood", name: "Plywood", stiffness: 1.34e6, density: 0.0181, strength: 4500, color: "#d9ae7c", dark: "#b98a58" },
  { id: "pine", name: "Pond pine", stiffness: 1.75e6, density: 0.0202, strength: 7450, color: "#e3c088", dark: "#c0935a" },
  { id: "cherry", name: "Black cherry", stiffness: 1.491e6, density: 0.0181, strength: 7110, color: "#a65f3e", dark: "#7c3f27" },
] as const;
export type Wood = (typeof WOODS)[number];
