"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { DEMO_CASE, validateCase, type Case } from "@poros/engine";
import { caseReducer } from "@/lib/case-state";
import { caseFileName, caseJson, download, runsCsvParts, runsFileName } from "@/lib/export";
import { workerRunner } from "@/lib/runner";
import { addScenario, readScenarios, saveMessage, saveTone, writeCurrent, writeScenarios } from "@/lib/scenarios";
import { provenanceLines } from "@/lib/labels";
import { caseFromHash, hashFor, shareUrl } from "@/lib/share";
import { useEngine } from "@/lib/use-engine";
import { CaseBar, CaseStrip, type Status } from "./case-bar";
import { Drawer } from "./drawer";
import { ChevronRight } from "./icons";
import { InputsPanel } from "./inputs-panel";
import { ErrorBox, Toast, type ToastMessage } from "./messages";
import { Results, type ResultsNotice } from "./results";
import { useTheme } from "./site-shell";

export function Workspace() {
  const [value, dispatch] = useReducer(caseReducer, DEMO_CASE);
  const [ready, setReady] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const { theme } = useTheme();
  const [drawer, setDrawer] = useState(false);
  const [drawerFocus, setDrawerFocus] = useState<string | undefined>(undefined);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [fallbackLink, setFallbackLink] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [strip, setStrip] = useState(false);
  const initial = useRef<Case>(DEMO_CASE);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = root.current?.querySelector<HTMLElement>("[data-case-bar]");
    if (!bar) return;
    const pane = root.current?.querySelector<HTMLElement>("[data-pane=inputs]");
    const header = document.querySelector<HTMLElement>("[data-site-header]");
    const stripElement = root.current?.querySelector<HTMLElement>("[data-case-strip]");
    let headerHeight = 0;
    const measure = () => {
      const host = root.current;
      if (!host) return;
      const barHeight = Math.round(bar.getBoundingClientRect().height);
      host.style.setProperty("--case-bar-h", `${barHeight}px`);
      const pinned = header !== null && getComputedStyle(header).position === "sticky";
      headerHeight = pinned ? Math.round(header.getBoundingClientRect().height) : 0;
      host.style.setProperty("--site-header-h", `${headerHeight}px`);
      const below = getComputedStyle(bar).position === "sticky" ? barHeight : (stripElement?.offsetHeight ?? 0);
      document.documentElement.style.scrollPaddingTop = `${headerHeight + below + 8}px`;
    };
    const reveal = () => setStrip(bar.getBoundingClientRect().bottom <= headerHeight + 0.5);
    const edges = () => {
      if (!pane) return;
      pane.toggleAttribute("data-more-above", pane.scrollTop > 1);
      pane.toggleAttribute("data-more-below", pane.scrollTop + pane.clientHeight < pane.scrollHeight - 1);
    };
    const room = () => {
      const host = root.current;
      if (!pane || !host) return;
      const style = getComputedStyle(pane);
      if (style.position !== "sticky") {
        host.style.removeProperty("--pane-room");
        return;
      }
      const top = Math.max(pane.getBoundingClientRect().top, parseFloat(style.top) || 0);
      let bottom = window.innerHeight - 24;
      const column = pane.parentElement;
      if (column) bottom = Math.min(bottom, column.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(column).paddingBottom) || 0));
      const value = `${Math.max(240, Math.floor(bottom - top))}px`;
      if (host.style.getPropertyValue("--pane-room") !== value) host.style.setProperty("--pane-room", value);
    };
    const update = () => {
      measure();
      room();
      edges();
      reveal();
    };
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        room();
        edges();
        reveal();
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    if (header) observer.observe(header);
    if (pane) {
      observer.observe(pane);
      if (pane.firstElementChild) observer.observe(pane.firstElementChild);
      pane.addEventListener("scroll", edges, { passive: true });
    }
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      pane?.removeEventListener("scroll", edges);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", update);
      document.documentElement.style.removeProperty("scroll-padding-top");
    };
  }, []);

  useEffect(() => {
    const parsed = caseFromHash(window.location.hash);
    if (parsed.kind === "case") {
      initial.current = parsed.value;
      dispatch({ type: "load", value: parsed.value });
    } else if (parsed.kind === "error") {
      setLinkError(parsed.message);
    }
    setReady(true);
  }, []);

  const validation = useMemo(() => validateCase(value), [value]);
  const engine = useEngine(value, validation.ok && ready, workerRunner);
  const resultValidation = useMemo(() => (engine.resultCase ? validateCase(engine.resultCase) : null), [engine.resultCase]);
  const exportMeta = useMemo(
    () =>
      engine.result && engine.resultCase
        ? { caseName: engine.result.name, lines: provenanceLines(engine.result), link: shareUrl(engine.resultCase, window.location) }
        : null,
    [engine.result, engine.resultCase],
  );

  useEffect(() => {
    if (!ready || !validation.ok) return;
    const timer = setTimeout(() => {
      writeCurrent(value);
      if (value !== initial.current) window.history.replaceState(null, "", hashFor(value));
    }, 300);
    return () => clearTimeout(timer);
  }, [value, ready, validation.ok]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  const share = async () => {
    const link = shareUrl(value, window.location);
    window.history.replaceState(null, "", hashFor(value));
    try {
      await navigator.clipboard.writeText(link);
      setToast({ text: "Link copied", tone: "good" });
    } catch {
      setFallbackLink(link);
    }
  };

  const save = () => {
    const outcome = addScenario(readScenarios(), value);
    if (outcome.kind === "saved" && !writeScenarios(outcome.list)) {
      setToast({ text: "This browser is not keeping saved cases, so Compare cannot hold them.", tone: "warning" });
      return;
    }
    setToast({ text: saveMessage(outcome), tone: saveTone(outcome) });
  };

  const exportFile = async (kind: "case" | "runs" | "report") => {
    if (kind === "report") {
      if (engine.resultCase) window.open(`/report${hashFor(engine.resultCase)}`, "_blank", "noopener");
      return;
    }
    if (kind === "case") {
      download([caseJson(value)], "application/json", caseFileName(value));
      return;
    }
    const source = engine.resultCase;
    if (!source) return;
    setExporting(true);
    const runner = workerRunner();
    try {
      const outcome = await runner.run(source, { columns: true });
      if (outcome.ok) download(runsCsvParts(outcome), "text/csv", runsFileName(outcome));
    } finally {
      runner.dispose();
      setExporting(false);
    }
  };

  const showErrors = useCallback(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      const target = document.querySelector<HTMLElement>("[data-panel-inputs] [aria-invalid=true], [data-panel-inputs] .message.error");
      target?.scrollIntoView({ block: "center", behavior: "smooth" });
      if (target instanceof HTMLInputElement) target.focus({ preventScroll: true });
    } else {
      setDrawerFocus("[aria-invalid=true]");
      setDrawer(true);
    }
  }, []);

  const editSettings = useCallback(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      const target = document.querySelector<HTMLInputElement>("aside[data-panel-inputs] [data-simulation] input");
      target?.scrollIntoView({ block: "center", behavior: "smooth" });
      target?.focus({ preventScroll: true });
    } else {
      setDrawerFocus("[data-simulation] input");
      setDrawer(true);
    }
  }, []);

  const status: Status = engine.crashed
    ? { kind: "crashed", message: engine.crashed }
    : !validation.ok
      ? { kind: "invalid", count: validation.errors.length }
      : engine.running
        ? { kind: "running" }
        : engine.upToDate
          ? { kind: "current" }
          : engine.live
            ? { kind: "waiting" }
            : { kind: "pending" };

  const notice: ResultsNotice = !engine.result
    ? null
    : !validation.ok
      ? { tone: "invalid", text: "These results belong to the last valid case." }
      : engine.running || (!engine.upToDate && engine.live)
        ? { tone: "running", text: "Updating results" }
        : !engine.upToDate
          ? { tone: "stale", text: "These results are from before your edits." }
          : null;

  const panel = <InputsPanel value={value} validation={validation} result={engine.result} resultCase={engine.resultCase} dispatch={dispatch} />;

  return (
    <div ref={root} className="flex flex-1 flex-col" data-workspace>
      {linkError && (
        <ErrorBox className="mx-4 mt-4 sm:mx-8" lines={[{ text: `This link could not be read (${linkError}). Showing the Volve case instead.` }]} />
      )}
      <CaseBar
        value={value}
        dispatch={dispatch}
        status={status}
        canRun={validation.ok && ready}
        onRun={engine.run}
        onShare={share}
        onSave={save}
        onExport={exportFile}
        onEditSettings={editSettings}
        exporting={exporting}
        canExportRuns={engine.resultCase !== null}
        onShowErrors={showErrors}
      />
      <CaseStrip
        shown={strip}
        status={status}
        runs={value.simulation.runs}
        canRun={validation.ok && ready}
        onRun={engine.run}
        onInputs={() => setDrawer(true)}
        onShowErrors={showErrors}
      />
      <div className="px-4 pt-4 sm:px-8 lg:hidden">
        <button
          type="button"
          className="flex min-h-[52px] w-full items-center justify-between rounded-[14px] border border-line-2 bg-transparent px-3.5 py-2 text-left"
          onClick={() => setDrawer(true)}
          aria-haspopup="dialog"
        >
          <span>
            <span className="block text-[14px]">Edit inputs</span>
            <span className="block text-[12px] text-ink-3">{inputSummary(value, validation.errors.length)}</span>
          </span>
          <ChevronRight />
        </button>
      </div>
      <main className="flex min-h-[100svh] flex-1 items-start gap-6 px-4 pb-12 pt-4 sm:px-8 lg:pt-6">
        <aside aria-label="Inputs" className="pane hidden w-[376px] shrink-0 lg:block xl:w-[416px]" data-panel-inputs data-pane="inputs">
          {panel}
        </aside>
        <div className="min-w-0 flex-1">
          {engine.result ? (
            <Results
              result={engine.result}
              prepared={resultValidation?.prepared ?? null}
              notice={notice}
              theme={theme}
              exportMeta={exportMeta}
              onRun={engine.run}
              onShowErrors={showErrors}
            />
          ) : (
            <FirstRun failed={!validation.ok} crashed={engine.crashed} />
          )}
        </div>
      </main>
      {drawer && (
        <Drawer
          onClose={() => {
            setDrawer(false);
            setDrawerFocus(undefined);
          }}
          title="Inputs"
          initialFocus={drawerFocus}
        >
          <div data-panel-inputs>{panel}</div>
        </Drawer>
      )}
      {toast && <Toast message={toast} />}
      {fallbackLink && (
        <Drawer onClose={() => setFallbackLink(null)} title="Share this case">
          <p className="m-0 text-[13px] text-ink-2">Copying is blocked in this browser. Select the link and copy it yourself.</p>
          <textarea
            readOnly
            className="field mt-3 h-40 w-full"
            value={fallbackLink}
            onFocus={(event) => event.currentTarget.select()}
            aria-label="Share link"
          />
        </Drawer>
      )}
    </div>
  );
}

function inputSummary(value: Case, errors: number): string {
  const pairs = value.correlations.length;
  const parts = ["6 inputs set", pairs === 1 ? "1 correlation" : `${pairs} correlations`, value.inputs.density ? "density on" : "density off"];
  if (errors > 0) parts.push(errors === 1 ? "1 entry to fix" : `${errors} entries to fix`);
  return parts.join(", ");
}

function FirstRun({ failed, crashed }: { failed: boolean; crashed: string | null }) {
  return (
    <div className="card flex min-h-[240px] flex-col items-center justify-center gap-2 p-8 text-center" role="status" data-first-run>
      <p className="m-0 text-[14px]">
        {crashed ? "The engine stopped before finishing." : failed ? "Fix the highlighted entries to run the case." : "Running the case"}
      </p>
      <p className="m-0 text-[12px] text-ink-3">
        {crashed ?? (failed ? "Results appear as soon as the case is valid." : "The simulation runs in your browser.")}
      </p>
    </div>
  );
}
