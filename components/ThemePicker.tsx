"use client";

import { useEffect, useState } from "react";
import { type ThemeId, themes } from "@/content/themes";

export function ThemePicker({ className = "" }: { className?: string }) {
  const [theme, setTheme] = useState<ThemeId | null>(null);

  useEffect(() => {
    const read = () => setTheme((document.documentElement.dataset.theme as ThemeId) || themes[0].id);
    read();
    addEventListener("themechange", read);
    return () => removeEventListener("themechange", read);
  }, []);

  const choose = (id: ThemeId) => {
    const apply = () => {
      document.documentElement.dataset.theme = id;
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(document.documentElement).getPropertyValue("--page").trim());
      dispatchEvent(new Event("themechange"));
    };
    try { localStorage.setItem("theme", id); } catch { /* private browsing: the choice lasts for this page */ }
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(apply);
    else apply();
  };

  return (
    <div role="group" aria-label="Color theme" className={`flex items-center ${className}`}>
      {themes.map((t) => (
        <button key={t.id} type="button" title={t.name} aria-label={`${t.name} colors`} aria-pressed={theme === t.id} onClick={() => choose(t.id)} className="grid h-11 w-9 max-[359px]:w-8 place-items-center rounded-full">
          <span
            className={`block h-6 w-6 overflow-hidden rounded-full border-2 transition-transform duration-200 ${theme === t.id ? "scale-115 border-strong" : "border-ink/40"}`}
            style={{ background: `linear-gradient(135deg, ${t.swatch[0]} 0 38%, ${t.swatch[1]} 38% 68%, ${t.swatch[2]} 68%)` }}
          />
        </button>
      ))}
    </div>
  );
}
