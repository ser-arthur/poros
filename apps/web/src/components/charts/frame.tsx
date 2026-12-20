"use client";

import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from "react";
import { formatCount, formatNumber } from "@poros/engine";
import { chartSvg, svgToPng, tableCsv, type ExportMeta } from "@/lib/chart-export";
import type { TermId } from "@/lib/explainers";
import { download, slug } from "@/lib/export";
import { placeTooltip, type Box } from "@/lib/tooltip";
import { TermText } from "../explainer";
import { Download, Table } from "../icons";
import { MenuButton } from "../menu";

export function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = (value: number) => setWidth(Math.max(0, Math.floor(value)));
    measure(element.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => measure(entries[0].contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

export function localPoint(event: PointerEvent<Element>): { x: number; y: number } {
  const rect = (event.currentTarget as Element).getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

export function tick(value: number): string {
  return formatCount(Number(value.toPrecision(12)));
}

export function percentTick(share: number): string {
  return `${tick(share * 100)}%`;
}

export { formatNumber };

export const ExportContext = createContext<ExportMeta | null>(null);

type ExportKind = "svg" | "png" | "csv";

async function exportChart(figure: HTMLElement, kind: ExportKind, title: string, name: string, meta: ExportMeta) {
  if (kind === "csv") {
    const table = figure.querySelector("table");
    if (table) download([tableCsv(table, meta)], "text/csv", `${name}.csv`);
    return;
  }
  const { svg, width, height } = await chartSvg(figure, title, meta);
  if (kind === "svg") download([svg], "image/svg+xml", `${name}.svg`);
  else download([await svgToPng(svg, width, height)], "image/png", `${name}.png`);
}

type FigureProps = {
  title: string;
  term?: TermId;
  subtitle?: ReactNode;
  controls?: ReactNode;
  table: ReactNode;
  children: (width: number) => ReactNode;
  className?: string;
  height: number;
  id?: string;
};

export function ChartFigure({ title, term, subtitle, controls, table, children, className = "", height, id }: FigureProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [showTable, setShowTable] = useState(false);
  const [busy, setBusy] = useState(false);
  const figure = useRef<HTMLElement>(null);
  const meta = useContext(ExportContext);
  const tableId = useId();
  const onExport = async (kind: ExportKind) => {
    if (!figure.current || !meta) return;
    setBusy(true);
    try {
      await exportChart(figure.current, kind, title, `poros-${slug(meta.caseName)}-${id ?? slug(title)}`, meta);
    } finally {
      setBusy(false);
    }
  };
  return (
    <figure ref={figure} className={`figure ${className}`} data-chart={id}>
      <div className="figure-head">
        <div className="min-w-0 flex-[1_1_240px]">
          <figcaption className="text-[14px] font-medium">{title}</figcaption>
          {term && <TermText term={term} className="mt-0.5" />}
          {subtitle && <p className="m-0 mt-0.5 text-[12px] text-ink-3">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {controls}
          <button
            type="button"
            className="inline-flex h-7 items-center gap-1.5 rounded-full border border-line-4 bg-transparent px-2.5 text-[12px] text-ink-2 hover:text-ink-1"
            aria-pressed={showTable}
            aria-controls={tableId}
            onClick={() => setShowTable((value) => !value)}
          >
            <Table size={13} />
            {showTable ? "Hide data" : "View data"}
          </button>
          {meta && (
            <MenuButton
              className="no-print inline-flex h-7 items-center gap-1.5 rounded-full border border-line-4 bg-transparent px-2.5 text-[12px] text-ink-2 hover:text-ink-1"
              ariaLabel={`Export ${title.toLowerCase()}`}
              value={null}
              align="right"
              options={[
                { value: "svg" as const, label: busy ? "Preparing" : "SVG image", detail: ".svg", disabled: busy },
                { value: "png" as const, label: busy ? "Preparing" : "PNG image", detail: ".png", disabled: busy },
                { value: "csv" as const, label: "Data", detail: ".csv" },
              ]}
              onSelect={onExport}
            >
              <Download size={13} />
              Export
            </MenuButton>
          )}
        </div>
      </div>
      <div ref={ref} className="figure-body" style={{ minHeight: width > 0 ? undefined : height }}>
        {width > 0 && children(width)}
      </div>
      <div id={tableId} hidden={!showTable} className="overflow-x-auto border-t border-line-1 px-4 pb-3 pt-3">
        {table}
      </div>
    </figure>
  );
}

export function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box>({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const next = { width: element.offsetWidth, height: element.offsetHeight };
    setBox((held) => (held.width === next.width && held.height === next.height ? held : next));
  });
  return (
    <div ref={ref} className="tooltip" aria-hidden="true" style={{ ...placeTooltip(x, y, width, box), maxWidth: width }}>
      {children}
    </div>
  );
}
