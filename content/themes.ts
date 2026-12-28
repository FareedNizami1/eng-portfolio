// The colors themselves are in app/themes.css. The first theme is what new visitors see.
export const themes = [
  { id: "dusk", name: "Dusk", swatch: ["#1b1931", "#a34054", "#ed9e59"] },
  { id: "lavender", name: "Lavender Sapphire Mist", swatch: ["#f0dad5", "#6c739c", "#c56b62"] },
  { id: "amethyst", name: "Amethyst Wisteria Twilight", swatch: ["#f0f0f0", "#744b93", "#c889b5"] },
] as const;

export type ThemeId = (typeof themes)[number]["id"];
