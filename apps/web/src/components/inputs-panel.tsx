"use client";

import { useId, useMemo, useRef, useState, type Dispatch } from "react";
import {
  INPUT_KEYS,
  MAX_SEED,
  type Case,
  type CorrelatableKey,
  type Input,
  type Message,
  type PreparedInput,
  type RunResult,
  type Validation,
} from "@poros/engine";
import { messagesAt, suggestPair, type CaseAction } from "@/lib/case-state";
import { pairName, SHORT_NAMES } from "@/lib/labels";
import { countText, fieldText, signed } from "@/lib/number";
import { LIVE_RUN_LIMIT } from "@/lib/use-engine";
import { Explainer, TermText } from "./explainer";
import { Check, Close, Info, Plus, SAMPLING_MARKS } from "./icons";
import { InputCard } from "./input-card";
import { CorrelationMark } from "./marks";
import { ErrorBox, Note, WarningBox } from "./messages";
import { NumberField } from "./number-field";

type PanelProps = {
  value: Case;
  validation: Validation;
  result: RunResult | null;
  resultCase: Case | null;
  dispatch: Dispatch<CaseAction>;
};

export function InputsPanel({ value, validation, result, resultCase, dispatch }: PanelProps) {
  const messages = [...validation.errors, ...validation.warnings];
  const prepared = usePreparedInputs(value, validation);
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <div className="flex flex-col gap-1.5 px-0.5 pb-1.5">
        <div className="flex items-baseline justify-between">
          <h2 className="m-0 text-[15px] font-medium">Inputs</h2>
          <span className="text-[12px] text-ink-3">in formula order</span>
        </div>
        <code className="num text-[11.5px] text-ink-2">
          STOIIP = A · h · NTG · <span className="sans">φ</span> · (1 − Sw) / Boi
        </code>
      </div>
      {INPUT_KEYS.map((key) => (
        <InputCard key={key} k={key} input={value.inputs[key]} prepared={prepared[key]} messages={messagesAt(messages, `inputs.${key}`)} dispatch={dispatch} />
      ))}
      {value.inputs.density ? (
        <InputCard
          k="density"
          input={value.inputs.density}
          prepared={prepared.density}
          messages={messagesAt(messages, "inputs.density")}
          dispatch={dispatch}
          onRemove={() => dispatch({ type: "remove-density" })}
        />
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-[14px] border border-dashed border-line-5 px-3.5 py-3">
          <div>
            <h3 className="m-0 text-[14px] font-medium text-ink-2">Oil density</h3>
            <p className="m-0 mt-0.5 text-[12px] text-ink-3">Optional. Needed for results in tonnes.</p>
          </div>
          <button type="button" className="ghost h-[30px] px-3.5 text-[12.5px]" onClick={() => dispatch({ type: "add-density" })} aria-label="Add oil density">
            <Plus />
            Add
          </button>
        </div>
      )}
      <CorrelationsCard value={value} messages={messagesAt(messages, "correlations")} result={result} resultCase={resultCase} dispatch={dispatch} />
      <SimulationCard value={value} messages={messagesAt(messages, "simulation")} dispatch={dispatch} />
    </div>
  );
}

type Kept = { input: Input; prepared: PreparedInput };

function usePreparedInputs(value: Case, validation: Validation): Partial<Record<CorrelatableKey, PreparedInput>> {
  const kept = useRef<Partial<Record<CorrelatableKey, Kept>>>({});
  return useMemo(() => {
    const live = validation.prepared?.inputs;
    const shown: Partial<Record<CorrelatableKey, PreparedInput>> = {};
    for (const [key, input] of Object.entries(value.inputs) as [CorrelatableKey, Input | undefined][]) {
      if (!input) continue;
      const fresh = live?.[key];
      if (fresh) {
        kept.current[key] = { input, prepared: fresh };
        shown[key] = fresh;
      } else if (kept.current[key]?.input === input) {
        shown[key] = kept.current[key]!.prepared;
      }
    }
    return shown;
  }, [value, validation]);
}

function CorrelationsCard({
  value,
  messages,
  result,
  resultCase,
  dispatch,
}: {
  value: Case;
  messages: Message[];
  result: RunResult | null;
  resultCase: Case | null;
  dispatch: Dispatch<CaseAction>;
}) {
  const id = useId();
  const [adding, setAdding] = useState<{ a: CorrelatableKey; b: CorrelatableKey } | null>(null);
  const errors = messages.filter((message) => message.severity === "error");
  const warnings = messages.filter((message) => message.severity === "warning");
  const present = (Object.keys(value.inputs) as CorrelatableKey[]).filter((key) => value.inputs[key as keyof Case["inputs"]]);
  const achieved = result && resultCase === value ? result.correlations : null;
  const rowErrors = (index: number) => errors.filter((message) => message.field === `correlations.${index}`);
  const general = errors.filter((message) => !/^correlations\.\d+$/.test(message.field));

  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <div className="card-head">
        <div className="flex items-center gap-1">
          <h3 id={`${id}-title`} className="m-0 text-[14px] font-medium">
            Correlations
          </h3>
          <Explainer term="correlation" />
        </div>
        <span className="text-[12px] text-ink-3">Spearman rank</span>
      </div>
      {value.correlations.map((pair, index) => {
        const reached = achieved?.find((entry) => entry.a === pair.a && entry.b === pair.b);
        const own = rowErrors(index);
        return (
          <div key={`${pair.a}-${pair.b}-${index}`} className="flex flex-col gap-1.5 border-b border-line-1 px-3.5 py-2">
            <div className="flex items-center justify-between gap-3">
              <CorrelationMark rho={pair.spearman} className="shrink-0 text-ink-2" />
              <label htmlFor={`${id}-${index}`} className="min-w-0 flex-1">
                {pairName(pair.a, pair.b)}
                {reached && (
                  <span className="num block text-[11px] text-ink-3" title="Rank correlation reached in the last run">
                    reached {signed(reached.achieved, 3)}
                  </span>
                )}
              </label>
              <NumberField
                id={`${id}-${index}`}
                className="field w-[78px] text-right"
                value={pair.spearman}
                format={(v) => (v === undefined || !Number.isFinite(v) ? "" : signed(v, 2))}
                invalid={own.length > 0}
                onValue={(spearman) => dispatch({ type: "set-correlation", index, pair: { spearman } })}
              />
              <button
                type="button"
                className="info"
                aria-label={`Remove the ${pairName(pair.a, pair.b)} correlation`}
                onClick={() => dispatch({ type: "remove-correlation", index })}
              >
                <Close />
              </button>
            </div>
            <ErrorBox lines={own.map((message) => ({ text: message.text }))} />
          </div>
        );
      })}
      {adding && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line-1 px-3.5 py-2.5">
          <select
            aria-label="First input"
            className="field w-auto flex-1"
            value={adding.a}
            onChange={(event) => setAdding({ ...adding, a: event.target.value as CorrelatableKey })}
          >
            {present.map((key) => (
              <option key={key} value={key}>
                {SHORT_NAMES[key]}
              </option>
            ))}
          </select>
          <span className="text-[12px] text-ink-3">and</span>
          <select
            aria-label="Second input"
            className="field w-auto flex-1"
            value={adding.b}
            onChange={(event) => setAdding({ ...adding, b: event.target.value as CorrelatableKey })}
          >
            {present.map((key) => (
              <option key={key} value={key}>
                {SHORT_NAMES[key]}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <button
              type="button"
              className="ghost h-[30px] px-3 text-[12.5px]"
              onClick={() => {
                dispatch({ type: "add-correlation", pair: { a: adding.a, b: adding.b, spearman: 0 } });
                setAdding(null);
              }}
            >
              Add
            </button>
            <button type="button" className="ghost h-[30px] px-3 text-[12.5px]" onClick={() => setAdding(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <div className="flex flex-col gap-2 px-3.5 pb-3 pt-2.5">
        <ErrorBox lines={general.map((message) => ({ text: message.text }))} />
        <WarningBox lines={warnings.map((message) => ({ text: message.text }))} />
        <div className="flex items-center justify-between gap-3">
          {errors.length === 0 ? (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-2">
              {value.correlations.length > 0 ? (
                <>
                  <Check style={{ color: "var(--good)" }} />
                  These correlations can coexist
                </>
              ) : (
                <span className="inline-flex items-start gap-1.5 text-ink-3">
                  <Info style={{ flex: "none", marginTop: 1 }} />
                  No correlations: every input is sampled independently.
                </span>
              )}
            </span>
          ) : (
            <span />
          )}
          {!adding && (
            <button
              type="button"
              className="ghost h-7 px-3 text-[12.5px]"
              onClick={() => {
                const pair = suggestPair(value);
                setAdding({ a: pair.a, b: pair.b });
              }}
            >
              Add pair
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function SimulationCard({ value, messages, dispatch }: { value: Case; messages: Message[]; dispatch: Dispatch<CaseAction> }) {
  const id = useId();
  const runsErrors = messages.filter((message) => message.field === "simulation.runs" && message.severity === "error");
  const seedErrors = messages.filter((message) => message.field === "simulation.seed" && message.severity === "error");
  const other = messages.filter((message) => !runsErrors.includes(message) && !seedErrors.includes(message));
  const { runs, seed, sampling } = value.simulation;
  return (
    <section className="card" aria-labelledby={`${id}-title`} data-simulation>
      <div className="card-head">
        <h3 id={`${id}-title`} className="m-0 text-[14px] font-medium">
          Simulation
        </h3>
      </div>
      <div className="card-body gap-3">
        <div className="grid grid-cols-2 gap-2">
          <div className="min-w-0">
            <div className="flex items-center justify-between">
              <label className="label m-0" htmlFor={`${id}-runs`}>
                Runs
              </label>
              <Explainer term="runs" align="right" />
            </div>
            <NumberField
              id={`${id}-runs`}
              value={runs}
              format={countText}
              inputMode="numeric"
              invalid={runsErrors.length > 0}
              onValue={(next) => dispatch({ type: "runs", value: next })}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center justify-between">
              <label className="label m-0" htmlFor={`${id}-seed`}>
                Seed
              </label>
              <Explainer term="seed" align="right" />
            </div>
            <NumberField
              id={`${id}-seed`}
              value={seed}
              format={fieldTextWhole}
              inputMode="numeric"
              invalid={seedErrors.length > 0}
              onValue={(next) => dispatch({ type: "seed", value: next })}
            />
          </div>
        </div>
        <ErrorBox lines={[...runsErrors, ...seedErrors].map((message) => ({ text: message.text }))} />
        <div role="radiogroup" aria-label="Sampling" className="seg grid grid-cols-2">
          {(
            [
              ["mc", "Monte Carlo"],
              ["lhs", "Latin Hypercube"],
            ] as const
          ).map(([option, label]) => {
            const Mark = SAMPLING_MARKS[option];
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={sampling === option}
                className="method !h-[30px] !px-2 !text-[12.5px]"
                data-sampling={option}
                onClick={() => dispatch({ type: "sampling", value: option })}
              >
                <Mark />
                {label}
              </button>
            );
          })}
        </div>
        <div className="message note" data-tone="simulation" data-sampling-note={sampling} style={{ ["--tone" as string]: "var(--method)" }}>
          <SamplingNoteMark sampling={sampling} />
          <TermText term={sampling} />
        </div>
        {runs > LIVE_RUN_LIMIT && Number.isFinite(runs) && (
          <Note tone="simulation">Above {countText(LIVE_RUN_LIMIT)} runs, results update when you press Run.</Note>
        )}
        <ErrorBox lines={other.filter((message) => message.severity === "error").map((message) => ({ text: message.text }))} />
        <WarningBox lines={other.filter((message) => message.severity === "warning").map((message) => ({ text: message.text }))} />
      </div>
    </section>
  );
}

function SamplingNoteMark({ sampling }: { sampling: Case["simulation"]["sampling"] }) {
  const Mark = SAMPLING_MARKS[sampling];
  return <Mark size={14} />;
}

function fieldTextWhole(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "";
  return Number.isInteger(value) && value <= MAX_SEED ? String(value) : fieldText(value);
}
