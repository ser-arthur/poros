"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ENGINE_VERSION } from "@poros/engine";
import { REPOSITORY } from "@/lib/site";
import { Moon, Sun, Wordmark } from "./icons";

export type Theme = "dark" | "light";

const ThemeContext = createContext<{ theme: Theme; toggle: () => void }>({ theme: "dark", toggle: () => {} });

export function useTheme() {
  return useContext(ThemeContext);
}

export const PAGES = [
  { href: "/workspace", label: "Workspace" },
  { href: "/compare", label: "Compare" },
  { href: "/benchmarks", label: "Benchmarks" },
  { href: "/methods", label: "Methods" },
] as const;

export function SiteShell({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
  }, []);

  const toggle = useCallback(() => {
    setTheme((current) => {
      const next: Theme = current === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try {
        window.localStorage.setItem("poros-theme", next);
      } catch {}
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggle }}>
      <div className="flex min-h-screen flex-col">
        <Header theme={theme} onTheme={toggle} />
        <div className="flex flex-1 flex-col">{children}</div>
        <Footer />
      </div>
    </ThemeContext.Provider>
  );
}

function Header({ theme, onTheme }: { theme: Theme; onTheme: () => void }) {
  const pathname = usePathname();
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const header = ref.current;
    if (!header) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--site-header-h", `${Math.round(header.getBoundingClientRect().height)}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--site-header-h");
    };
  }, []);

  return (
    <header
      ref={ref}
      className="no-print sticky top-0 z-40 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-line-1 bg-ground px-4 py-2 sm:px-8 sm:py-3 md:gap-y-0"
      data-site-header
    >
      <div className="flex items-center gap-3.5">
        <Link href="/" aria-label="Poros home" className="flex py-3 text-ink-1 sm:py-0">
          <Wordmark />
        </Link>
        <span className="hidden text-[12px] text-ink-3 lg:inline">Probabilistic volumetrics</span>
      </div>
      <nav aria-label="Main" className="nav order-last -mx-3 w-[calc(100%+24px)] flex-nowrap overflow-x-auto pb-1 md:order-none md:mx-0 md:w-auto md:pb-0">
        {PAGES.map((page) => (
          <Link key={page.href} href={page.href} aria-current={pathname === page.href ? "page" : undefined}>
            {page.label}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="info m-0 h-[34px] w-[34px] rounded-full border border-line-4"
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          onClick={onTheme}
        >
          {theme === "dark" ? <Sun /> : <Moon />}
        </button>
        <a href="https://sintim.studio" className="text-[12px]">
          sintim.studio
        </a>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="no-print flex flex-wrap justify-between gap-4 border-t border-line-1 px-4 py-[18px] text-[12px] text-ink-3 sm:px-8">
      <span>Poros. Results reproduce exactly from the case link and engine version.</span>
      <span className="flex flex-wrap gap-4">
        <Link href="/methods">Methods</Link>
        <Link href="/benchmarks">Benchmarks</Link>
        <a href={REPOSITORY}>Source code</a>
        <span className="num">Engine {ENGINE_VERSION}</span>
        <a href="https://sintim.studio">sintim.studio</a>
      </span>
    </footer>
  );
}
