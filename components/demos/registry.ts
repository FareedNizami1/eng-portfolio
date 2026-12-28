import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { DemoProps } from "./kit";

/**
 * Interactive demos, one file each. A project uses one with `demo: { id: "robot-arm", ... }`.
 * Each demo is its own download, fetched only when its page needs it.
 */
export const demos = {
  "robot-arm": dynamic(() => import("./RobotArm"), { ssr: false }),
  cocktail: dynamic(() => import("./Cocktail"), { ssr: false }),
  "ball-robot": dynamic(() => import("./BallRobot"), { ssr: false }),
  avoidance: dynamic(() => import("./Avoidance"), { ssr: false }),
  charging: dynamic(() => import("./Charging"), { ssr: false }),
  engine: dynamic(() => import("./Engine"), { ssr: false }),
  "heat-exchanger": dynamic(() => import("./HeatExchanger"), { ssr: false }),
  bookshelf: dynamic(() => import("./Bookshelf"), { ssr: false }),
  stapler: dynamic(() => import("./Stapler"), { ssr: false }),
} satisfies Record<string, ComponentType<DemoProps>>;
