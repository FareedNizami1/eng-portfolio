import { themes } from "@/content/themes";

/** Runs before the first paint, so a returning visitor never sees the wrong colors. */
export const themeScript = `try{var t=localStorage.getItem("theme");if(${JSON.stringify(themes.map((t) => t.id))}.includes(t))document.documentElement.dataset.theme=t}catch(e){}`;
