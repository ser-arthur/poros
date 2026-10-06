"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Close } from "./icons";

export function Drawer({ title, onClose, children, initialFocus }: { title: string; onClose: () => void; children: ReactNode; initialFocus?: string }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const target = initialFocus ? panel.current?.querySelector<HTMLElement>(initialFocus) : null;
    if (target) {
      target.scrollIntoView({ block: "center" });
      target.focus({ preventScroll: true });
    } else {
      panel.current?.querySelector<HTMLElement>("button")?.focus();
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
      if (event.key === "Tab" && panel.current) {
        const focusable = panel.current.querySelectorAll<HTMLElement>("button, input, select, textarea, a[href], [tabindex]:not([tabindex='-1'])");
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <div ref={panel} className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="flex items-center justify-between border-b border-line-1 px-4 py-2">
          <h2 className="m-0 text-[15px] font-medium">{title}</h2>
          <button type="button" className="info m-0 h-11 w-11" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}>
            <Close size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {title === "Inputs" && (
          <div className="border-t border-line-1 p-3">
            <button type="button" className="cta h-11 w-full" onClick={onClose}>
              Show results
            </button>
          </div>
        )}
      </div>
    </>
  );
}
