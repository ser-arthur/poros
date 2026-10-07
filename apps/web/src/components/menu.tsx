"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronDown } from "./icons";

export type MenuOption<T extends string> = {
  value: T;
  label: string;
  detail?: string;
  disabled?: boolean;
  note?: string;
  group?: string;
  icon?: ReactNode;
};

export function useDismiss(open: boolean, close: () => void, refs: React.RefObject<HTMLElement | null>[]) {
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (refs.some((ref) => ref.current?.contains(event.target as Node))) return;
      close();
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close, refs]);
}

export function useKeepInView(open: boolean, ref: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!open || !element) return;
    element.style.transform = "";
    const rect = element.getBoundingClientRect();
    const pane = element.closest<HTMLElement>("[data-pane]");
    const box = pane && getComputedStyle(pane).overflowY !== "visible" ? pane.getBoundingClientRect() : null;
    const margin = box ? 8 : 16;
    const left = box ? box.left + margin : margin;
    const right = box ? Math.min(box.right - margin, window.innerWidth - 16) : window.innerWidth - margin;
    let shift = 0;
    if (rect.right > right) shift = right - rect.right;
    if (rect.left + shift < left) shift = left - rect.left;
    let lift = 0;
    if (box && rect.bottom > Math.min(box.bottom, window.innerHeight) - margin) {
      const anchor = element.parentElement?.getBoundingClientRect().height ?? 0;
      const above = rect.top - anchor - 12 - rect.height;
      if (above >= Math.max(box.top, 0) + margin) lift = -(rect.height + anchor + 12);
    }
    if (shift !== 0 || lift !== 0) element.style.transform = `translate(${Math.round(shift)}px, ${Math.round(lift)}px)`;
  }, [open, ref]);
}

type MenuButtonProps<T extends string> = {
  value: T | null;
  options: MenuOption<T>[];
  onSelect: (value: T) => void;
  ariaLabel: string;
  children: ReactNode;
  className?: string;
  align?: "left" | "right";
  title?: string;
};

export function MenuButton<T extends string>({ value, options, onSelect, ariaLabel, children, className = "chip", align = "left", title }: MenuButtonProps<T>) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const wrapper = useRef<HTMLSpanElement>(null);
  const id = useId();
  const close = () => setOpen(false);
  useDismiss(open, close, [wrapper]);
  useKeepInView(open, menu);

  useEffect(() => {
    if (!open) return;
    const items = menu.current?.querySelectorAll<HTMLButtonElement>("[role^=menuitem]:not([aria-disabled=true])");
    const checked = menu.current?.querySelector<HTMLButtonElement>("[aria-checked=true]");
    (checked ?? items?.[0])?.focus();
  }, [open]);

  const onMenuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>("[role^=menuitem]:not([aria-disabled=true])") ?? []);
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      items[(index + step + items.length) % items.length]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      items[event.key === "Home" ? 0 : items.length - 1]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      button.current?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  let lastGroup: string | undefined;
  return (
    <span ref={wrapper} className="relative inline-flex">
      <button
        ref={button}
        type="button"
        className={className}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={ariaLabel}
        title={title}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        {children}
        <ChevronDown />
      </button>
      {open && (
        <div ref={menu} id={id} role="menu" aria-label={ariaLabel} className="menu" style={{ top: "calc(100% + 6px)", [align]: 0 }} onKeyDown={onMenuKey}>
          {options.map((option) => {
            const heading = option.group && option.group !== lastGroup ? option.group : null;
            lastGroup = option.group;
            return (
              <div key={option.value} role="none">
                {heading && (
                  <div className="group" role="presentation">
                    {heading}
                  </div>
                )}
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={option.value === value}
                  aria-disabled={option.disabled || undefined}
                  title={option.note}
                  onClick={() => {
                    if (option.disabled) return;
                    onSelect(option.value);
                    setOpen(false);
                    button.current?.focus();
                  }}
                >
                  <span className={option.icon ? "inline-flex items-center gap-2.5" : undefined}>
                    {option.icon}
                    <span>
                      {option.label}
                      {option.note && <span className="block text-[11.5px] text-ink-3">{option.note}</span>}
                    </span>
                  </span>
                  {option.detail && <span className="unit">{option.detail}</span>}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </span>
  );
}
