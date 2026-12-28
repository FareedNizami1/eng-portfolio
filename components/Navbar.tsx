"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { site } from "@/content/site";
import { navLinks } from "@/lib/nav";
import { ThemePicker } from "./ThemePicker";

export function Navbar({ hidden }: { hidden: string[] }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const shown = navLinks.filter((l) => !hidden.includes(l.id));

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setActive("");
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) setActive(e.target.id);
        else setActive((a) => (a === e.target.id ? "" : a));
      }),
      { rootMargin: "-45% 0px -54% 0px" },
    );
    document.querySelectorAll("main section[id]").forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      menuButton.current?.focus();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header
      className={`bar fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${scrolled || open ? "bg-page/90 backdrop-blur-xl backdrop-saturate-150" : ""}`}
      style={{ viewTransitionName: "navbar" }}
      onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <div className="wrap flex h-16 items-center justify-between gap-0.5 min-[360px]:gap-3 sm:gap-6">
        <Link prefetch={false} href="/" aria-label={site.name} className="nameplate" onClick={() => setOpen(false)}>
          {/* Two halves: side by side on a computer, two lines on a phone */}
          {[site.nameParts.slice(0, 2), site.nameParts.slice(2)].map((half) => (
            <span key={half[0].text}>{half.map(({ text, big }) => <span key={text} className={big ? "name-big" : undefined}>{text}</span>)}</span>
          ))}
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 xl:flex">
          {shown.map((l) => (
            <Link
              prefetch={false}
              key={l.id}
              href={`/#${l.id}`}
              aria-current={active === l.id ? "true" : undefined}
              className={`flex min-h-11 items-center rounded-full px-3 text-[0.9375rem] font-medium transition-colors hover:text-strong ${active === l.id ? "bg-btn text-btn-ink" : ""}`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-3">
          <ThemePicker />
          <a href="#contact" className="btn btn-fill hidden min-h-11! px-5! text-[0.9375rem]! xl:inline-flex">Contact</a>
          <button ref={menuButton} type="button" className="btn btn-line min-h-11! px-2.5! min-[360px]:px-3.5! sm:px-5! text-[0.9375rem]! xl:hidden" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </div>
      {open && (
        <nav id="menu" aria-label="Main" className="drop max-h-[calc(100svh-4rem)] overflow-y-auto xl:hidden">
          <ul className="wrap pb-6">
            {[...shown.map((l) => ({ href: `/#${l.id}`, label: l.label })), { href: "#contact", label: "Contact" }].map((l) => (
              <li key={l.href} className="border-t border-line">
                <Link prefetch={false} href={l.href} className="flex min-h-14 items-center font-display text-xl" onClick={() => setOpen(false)}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
