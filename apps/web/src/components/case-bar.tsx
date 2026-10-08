"use client";

import { useState, type Dispatch } from "react";
import { PRESETS, UNITS, formatCount, outputUnitFor, unitsOf, type Case, type OutputUnit, type PresetId } from "@poros/engine";
import type { CaseAction } from "@/lib/case-state";
import { Bookmark, Check, Download, Edited, ErrorMark, Play, SAMPLING_MARKS, Share, Spinner } from "./icons";
import { MenuButton } from "./menu";

export type Status =
  | { kind: "current" }
  | { kind: "running" }
  | { kind: "pending" }
  | { kind: "waiting" }
  | { kind: "invalid"; count: number }
  | { kind: "crashed"; message: string };

type CaseBarProps = {
  value: Case;
  dispatch: Dispatch<CaseAction>;
  status: Status;
  canRun: boolean;
  onRun: () => void;
  onShare: () => void;
  onSave: () => void;
  onExport: (kind: "case" | "runs" | "report") => void;
  onEditSettings: () => void;
  exporting: boolean;
  canExportRuns: boolean;
  onShowErrors: () => void;
};

const SAMPLING = { lhs: "Latin Hypercube", mc: "Monte Carlo" } as const;

export function presetSummary(preset: PresetId): string {
  const { area, length } = PRESETS[preset].inputs;
  return `${UNITS[area].label} · ${UNITS[length].label}`;
}

export function CaseBar({
  value,
  dispatch,
  status,
  canRun,
  onRun,
  onShare,
  onSave,
  onExport,
  onEditSettings,
  exporting,
  canExportRuns,
  onShowErrors,
}: CaseBarProps) {
  const output = outputUnitFor(value.units.preset, value.units.output);
  const outputOptions = [
    ...unitsOf("volume").map((unit) => ({ value: unit.id as OutputUnit, label: unit.name, detail: unit.label, group: "Volume" })),
    ...unitsOf("mass")
      .filter((unit) => value.inputs.density || unit.id === output)
      .map((unit) => ({ value: unit.id as OutputUnit, label: unit.name, detail: unit.label, group: "Mass" })),
  ];
  const { runs, seed, sampling } = value.simulation;
  const runsText = Number.isFinite(runs) ? `${formatCount(runs)} runs` : "Runs not set";
  const seedText = Number.isFinite(seed) ? `Seed ${seed}` : "Seed not set";
  const Mark = SAMPLING_MARKS[sampling];
  return (
    <section
      aria-label="Case"
      className="flex flex-wrap items-center justify-between gap-4 border-b border-line-1 bg-ground px-4 py-4 sm:px-8 lg:sticky lg:top-[var(--site-header-h,0px)] lg:z-[35]"
      data-case-bar
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-[18px] gap-y-2.5">
        <CaseName value={value} dispatch={dispatch} />
        <div className="flex flex-wrap items-center gap-2" data-group="units">
          <MenuButton
            ariaLabel={`Unit preset: ${PRESETS[value.units.preset].label} ${presetSummary(value.units.preset)}`}
            value={value.units.preset}
            options={(Object.keys(PRESETS) as PresetId[]).map((id) => ({
              value: id,
              label: PRESETS[id].label,
              detail: `${presetSummary(id)} · ${UNITS[PRESETS[id].volume].label}`,
              note: `Standard conditions ${PRESETS[id].standardConditions}`,
            }))}
            onSelect={(preset) => dispatch({ type: "preset", preset })}
          >
            {PRESETS[value.units.preset].label}{" "}
            <span className="sub" data-preset-units>
              {presetSummary(value.units.preset)}
            </span>
          </MenuButton>
          <MenuButton
            ariaLabel={`Output ${UNITS[output].label}: ${UNITS[output].name}`}
            value={output}
            options={outputOptions}
            onSelect={(unit) => dispatch({ type: "output", unit })}
            title={UNITS[output].name}
          >
            Output <span className="num text-[11.5px]">{UNITS[output].label}</span>
          </MenuButton>
        </div>
        <button
          type="button"
          className="settings"
          onClick={onEditSettings}
          aria-label={`${runsText} ${seedText} ${SAMPLING[sampling]}: edit in the Simulation card`}
          data-group="settings"
        >
          <span className="part num">{runsText}</span> <span className="rule" aria-hidden="true" />
          <span className="part num">{seedText}</span> <span className="rule" aria-hidden="true" />
          <span className="part method" data-sampling={sampling}>
            <Mark size={14} />
            {SAMPLING[sampling]}
          </span>
        </button>
      </div>
      <div className="flex w-full flex-wrap items-center gap-2 min-[1500px]:w-auto" data-group="actions">
        <span className="flex w-full sm:w-auto sm:min-w-[168px] min-[1500px]:justify-end" data-status-slot>
          <StatusText status={status} runs={runs} onShowErrors={onShowErrors} />
        </span>
        <button type="button" className="cta h-11 basis-full sm:h-[34px] sm:basis-auto" onClick={onRun} disabled={!canRun}>
          {status.kind === "running" ? <Spinner size={12} /> : <Play />}
          Run
        </button>
        <button type="button" className="ghost h-11 flex-1 sm:h-[34px] sm:flex-none" onClick={onShare} disabled={!canRun}>
          <Share />
          Share
        </button>
        <button
          type="button"
          className="ghost h-11 flex-1 sm:h-[34px] sm:flex-none"
          onClick={onSave}
          disabled={!canRun}
          title="Keep this case for the Compare page"
        >
          <Bookmark />
          Save
        </button>
        <MenuButton
          className="ghost h-11 flex-1 sm:h-[34px] sm:flex-none"
          ariaLabel="Export"
          value={null}
          align="right"
          options={[
            { value: "case", label: "Case file", detail: ".json", disabled: !canRun, note: "Reopens this exact case" },
            {
              value: "runs",
              label: exporting ? "Preparing runs" : "All runs",
              detail: ".csv",
              disabled: !canExportRuns || exporting,
              note: "Every input and result, one row per run",
            },
            {
              value: "report",
              label: "Printable report",
              detail: "print",
              disabled: !canExportRuns,
              note: "Results, inputs and charts, ready to print or save as PDF",
            },
          ]}
          onSelect={onExport}
        >
          <Download />
          Export
        </MenuButton>
      </div>
    </section>
  );
}

function CaseName({ value, dispatch }: { value: Case; dispatch: Dispatch<CaseAction> }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <input
        autoFocus
        aria-label="Case name"
        className="field mr-2 w-[min(320px,80vw)] font-sans text-[16px]"
        defaultValue={value.meta.name}
        onBlur={(event) => {
          const name = event.target.value.trim();
          if (name) dispatch({ type: "rename", name });
          setEditing(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") setEditing(false);
        }}
      />
    );
  }
  return (
    <h1 className="m-0 mr-2 flex min-w-0 items-center gap-1 text-[19px] font-medium sm:text-[20px]">
      <span className="truncate">{value.meta.name}</span>
      <button type="button" className="info" aria-label="Rename the case" onClick={() => setEditing(true)}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
          <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />
        </svg>
      </button>
    </h1>
  );
}

type CaseStripProps = {
  shown: boolean;
  status: Status;
  runs: number;
  canRun: boolean;
  onRun: () => void;
  onInputs: () => void;
  onShowErrors: () => void;
};

export function CaseStrip({ shown, status, runs, canRun, onRun, onInputs, onShowErrors }: CaseStripProps) {
  return (
    <div className="case-strip" data-case-strip data-shown={shown ? "" : undefined} aria-hidden={!shown} inert={!shown}>
      <span className="flex min-w-0 flex-1">
        <StatusText status={status} runs={runs} onShowErrors={onShowErrors} live={false} />
      </span>
      <button type="button" className="ghost h-9 shrink-0 px-3.5" onClick={onInputs} aria-haspopup="dialog">
        Inputs
      </button>
      <button type="button" className="cta h-9 shrink-0 px-4" onClick={onRun} disabled={!canRun}>
        {status.kind === "running" ? <Spinner size={12} /> : <Play />}
        Run
      </button>
    </div>
  );
}

function StatusText({ status, runs, onShowErrors, live = true }: { status: Status; runs: number; onShowErrors: () => void; live?: boolean }) {
  const base = live ? "mr-1.5 inline-flex w-full items-center gap-2 text-[12.5px] sm:w-auto" : "inline-flex min-w-0 items-center gap-2 text-[12.5px]";
  const mark = (kind: Status["kind"], role: "status" | "alert" = "status") => (live ? { role, "data-status": kind } : {});
  const label = (text: string) => (live ? text : <span className="truncate">{text}</span>);
  switch (status.kind) {
    case "current":
      return (
        <span className={`${base} text-ink-3`} {...mark("current")}>
          <Check style={{ color: "var(--good)" }} />
          {label("Up to date")}
        </span>
      );
    case "running":
      return (
        <span className={`${base} text-ink-2`} {...mark("running")}>
          <Spinner />
          {label(Number.isFinite(runs) ? `Running ${formatCount(runs)} runs` : "Running")}
        </span>
      );
    case "pending":
      return (
        <span className={`${base} text-ink-1`} {...mark("pending")}>
          <Edited />
          {label("Edited since the last run")}
        </span>
      );
    case "waiting":
      return (
        <span className={`${base} text-ink-2`} {...mark("waiting")}>
          <Spinner />
          {label("Updating shortly")}
        </span>
      );
    case "invalid":
      return (
        <button type="button" className={live ? "fix mr-1.5" : "fix min-w-0"} data-status={live ? "invalid" : undefined} onClick={onShowErrors}>
          <ErrorMark style={{ color: "var(--bad)" }} />
          {label(status.count === 1 ? "1 entry to fix" : `${status.count} entries to fix`)}
        </button>
      );
    case "crashed":
      return (
        <span className={`${base} text-ink-1`} {...mark("crashed", "alert")}>
          <ErrorMark style={{ color: "var(--bad)" }} />
          {label(`The engine stopped: ${status.message}`)}
        </span>
      );
  }
}
