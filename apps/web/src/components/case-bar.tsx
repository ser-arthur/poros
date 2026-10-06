"use client";

import { useState, type Dispatch } from "react";
import { PRESETS, UNITS, formatCount, outputUnitFor, unitsOf, type Case, type OutputUnit, type PresetId } from "@poros/engine";
import type { CaseAction } from "@/lib/case-state";
import { Alert, Bookmark, Check, Download, Play, Share, Spinner } from "./icons";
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
  exporting: boolean;
  canExportRuns: boolean;
  onShowErrors: () => void;
};

const SAMPLING = { lhs: "Latin Hypercube", mc: "Monte Carlo" } as const;

export function CaseBar({ value, dispatch, status, canRun, onRun, onShare, onSave, onExport, exporting, canExportRuns, onShowErrors }: CaseBarProps) {
  const output = outputUnitFor(value.units.preset, value.units.output);
  const outputOptions = [
    ...unitsOf("volume").map((unit) => ({ value: unit.id as OutputUnit, label: unit.name, detail: unit.label, group: "Volume" })),
    ...unitsOf("mass")
      .filter((unit) => value.inputs.density || unit.id === output)
      .map((unit) => ({ value: unit.id as OutputUnit, label: unit.name, detail: unit.label, group: "Mass" })),
  ];
  return (
    <section aria-label="Case" className="flex flex-wrap items-center justify-between gap-4 border-b border-line-1 px-4 py-4 sm:px-8">
      <div className="flex min-w-0 flex-wrap items-center gap-2.5">
        <CaseName value={value} dispatch={dispatch} />
        <MenuButton
          ariaLabel={`Unit preset: ${PRESETS[value.units.preset].label}`}
          value={value.units.preset}
          options={(Object.keys(PRESETS) as PresetId[]).map((id) => ({
            value: id,
            label: PRESETS[id].label,
            detail: UNITS[PRESETS[id].volume].label,
            note: `Standard conditions ${PRESETS[id].standardConditions}`,
          }))}
          onSelect={(preset) => dispatch({ type: "preset", preset })}
        >
          {PRESETS[value.units.preset].label} preset
        </MenuButton>
        <MenuButton
          ariaLabel={`Output unit: ${UNITS[output].name}`}
          value={output}
          options={outputOptions}
          onSelect={(unit) => dispatch({ type: "output", unit })}
          title={UNITS[output].name}
        >
          Output {UNITS[output].label}
        </MenuButton>
        <span className="chip num">{Number.isFinite(value.simulation.runs) ? `${formatCount(value.simulation.runs)} runs` : "Runs not set"}</span>
        <span className="chip num">Seed {Number.isFinite(value.simulation.seed) ? value.simulation.seed : "not set"}</span>
        <span className="chip">{SAMPLING[value.simulation.sampling]}</span>
      </div>
      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
        <StatusText status={status} onShowErrors={onShowErrors} />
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

function StatusText({ status, onShowErrors }: { status: Status; onShowErrors: () => void }) {
  const base = "mr-1.5 inline-flex w-full items-center gap-1.5 text-[12.5px] text-ink-3 sm:w-auto";
  switch (status.kind) {
    case "current":
      return (
        <span className={base} role="status" data-status="current">
          <Check style={{ color: "var(--good)" }} />
          Up to date
        </span>
      );
    case "running":
      return (
        <span className={base} role="status" data-status="running">
          <Spinner />
          Running
        </span>
      );
    case "pending":
      return (
        <span className={base} role="status" data-status="pending">
          <span className="inline-block h-2 w-2 rounded-full bg-ink-2" aria-hidden="true" />
          Edited: press Run to update
        </span>
      );
    case "waiting":
      return (
        <span className={base} role="status" data-status="waiting">
          <span className="inline-block h-2 w-2 rounded-full bg-ink-3" aria-hidden="true" />
          Updating shortly
        </span>
      );
    case "invalid":
      return (
        <button
          type="button"
          className={`${base} border-0 bg-transparent p-0 text-ink-1 underline decoration-line-5 underline-offset-4`}
          data-status="invalid"
          onClick={onShowErrors}
        >
          <Alert style={{ color: "var(--bad)" }} />
          {status.count === 1 ? "1 entry to fix" : `${status.count} entries to fix`}
        </button>
      );
    case "crashed":
      return (
        <span className={base} role="alert" data-status="crashed">
          <Alert style={{ color: "var(--bad)" }} />
          The engine stopped: {status.message}
        </span>
      );
  }
}
