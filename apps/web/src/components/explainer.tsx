"use client";

import { useCallback, useId, useRef, useState } from "react";
import { TERMS, type TermId } from "@/lib/explainers";
import { Info } from "./icons";
import { useDismiss, useKeepInView } from "./menu";

type InfoButtonProps = { label: string; text: string; term?: TermId; align?: "left" | "right" };

export function InfoButton({ label, text, term, align = "left" }: InfoButtonProps) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLSpanElement>(null);
  const popover = useRef<HTMLSpanElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, [wrapper]);
  useKeepInView(open, popover);
  return (
    <span ref={wrapper} className="relative inline-flex" data-term={term}>
      <button type="button" className="info" aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <Info />
      </button>
      <span ref={popover} id={id} role="note" className="popover" hidden={!open} style={{ top: "calc(100% + 6px)", [align]: -6 }}>
        {text}
      </span>
    </span>
  );
}

export function Explainer({ term, align }: { term: TermId; align?: "left" | "right" }) {
  const entry = TERMS[term];
  return <InfoButton term={term} label={entry.label} text={entry.text} align={align} />;
}

export function TermText({ term, className = "" }: { term: TermId; className?: string }) {
  return (
    <p data-term={term} className={`m-0 text-[12px] text-ink-3 ${className}`} style={{ textWrap: "pretty" }}>
      {TERMS[term].text}
    </p>
  );
}
