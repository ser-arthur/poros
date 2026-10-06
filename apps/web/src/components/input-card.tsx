"use client";

import { useId, useMemo, type Dispatch } from "react";
import {
  FIELD_LABELS,
  INPUT_NAMES,
  UNITS,
  apiGravity,
  convert,
  densityCurve,
  formatNumber,
  limitsIn,
  type CorrelatableKey,
  type Input,
  type Message,
  type PreparedInput,
} from "@poros/engine";
import { DIST_LABELS, choicesFor, fieldMessages, fieldValue, fieldsOf, formOf, unitChoices, type CaseAction, type DistField } from "@/lib/case-state";
import { INPUT_NOTES } from "@/lib/explainers";
import { quantityText, unitButtonLabel, unitLabel } from "@/lib/labels";
import { Explainer, InfoButton } from "./explainer";
import { Close } from "./icons";
import { AreaMark, DensityMark, DistributionMark, Droplet, GrossThicknessMark, NetToGrossMark, PorosityMark, SaturationMark, ShrinkageMark } from "./marks";
import { ErrorBox, Note, WarningBox } from "./messages";
import { MenuButton } from "./menu";
import { NumberField } from "./number-field";

export const SHOW_EFFECTIVE_ABOVE = 0.001;

const FRACTIONS: readonly CorrelatableKey[] = ["ntg", "porosity", "sw"];

type InputCardProps = {
  k: CorrelatableKey;
  input: Input;
  prepared: PreparedInput | undefined;
  messages: Message[];
  dispatch: Dispatch<CaseAction>;
  onRemove?: () => void;
};

export function InputCard({ k, input, prepared, messages, dispatch, onRemove }: InputCardProps) {
  const id = useId();
  const fields = fieldsOf(input.dist);
  const form = formOf(input.dist);
  const errors = messages.filter((message) => message.severity === "error");
  const warnings = messages.filter((message) => message.severity === "warning");
  const unattached = errors.filter((message) => !fields.some((field) => message.field === `inputs.${k}.dist.${field}`));
  const name = INPUT_NAMES[k];
  const p50 = prepared && FRACTIONS.includes(k) ? convert(prepared.effective.p50, input.unit, "fraction") : undefined;

  return (
    <section className="card" aria-labelledby={`${id}-title`} data-input={k}>
      <div className="card-head">
        <div className="flex min-w-0 items-center gap-1">
          <InputMark k={k} value={p50} waiting={!prepared} />
          <h3 id={`${id}-title`} className="m-0 truncate text-[14px] font-medium">
            {name}
          </h3>
          {k === "grossThickness" ? (
            <Explainer term="gross-thickness" />
          ) : (
            <InfoButton label={`About ${k === "boi" ? "Boi" : name.toLowerCase()}`} text={INPUT_NOTES[k as keyof typeof INPUT_NOTES]} />
          )}
        </div>
        <div className="flex items-center gap-2">
          <MenuButton
            className="unit inline-flex h-[26px] items-center gap-1 rounded-full border border-transparent bg-transparent px-1.5 hover:border-line-4"
            ariaLabel={unitButtonLabel(name, input.unit)}
            value={input.unit}
            align="right"
            options={unitChoices(k).map((unit) => ({ value: unit, label: UNITS[unit].name, detail: UNITS[unit].label }))}
            onSelect={(unit) => dispatch({ type: "unit", key: k, unit })}
          >
            {unitLabel(input.unit)}
          </MenuButton>
          <MenuButton
            className="chip h-[26px] px-2.5 text-[12px]"
            ariaLabel={`${name} distribution: ${DIST_LABELS[input.dist.type]}`}
            value={input.dist.type}
            align="right"
            options={choicesFor(k, input).map((choice) => ({
              value: choice.type,
              label: DIST_LABELS[choice.type],
              icon: <DistributionMark type={choice.type} />,
              disabled: !choice.available,
              note: choice.available ? undefined : "Needs a range with both ends",
            }))}
            onSelect={(dist) => dispatch({ type: "distribution", key: k, dist })}
          >
            <DistributionMark type={input.dist.type} />
            {DIST_LABELS[input.dist.type]}
          </MenuButton>
          {onRemove && (
            <button type="button" className="info" aria-label={`Remove ${name.toLowerCase()}`} onClick={onRemove}>
              <Close />
            </button>
          )}
        </div>
      </div>
      <div className="card-body">
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.max(fields.length, 2)}, minmax(0, 1fr))` }}>
          {fields.map((field) => (
            <Field key={field} k={k} input={input} field={field} id={`${id}-${field}`} messages={fieldMessages(errors, k, field)} dispatch={dispatch} />
          ))}
        </div>
        <ErrorBox lines={errors.map((message) => ({ text: message.text }))} name={name} />
        <Preview k={k} input={input} prepared={unattached.length === 0 && errors.length === 0 ? prepared : undefined} />
        {k === "density" && prepared && <ApiNote input={input} prepared={prepared} />}
        {k === "sw" && (
          <Note tone="oil" icon={<SaturationMark value={p50} size={15} />}>
            Oil saturation is calculated as 1 − Sw.
          </Note>
        )}
        {k === "boi" && (
          <p className="message note" data-tone="oil" style={{ ["--tone" as string]: "var(--data)" }}>
            <Droplet />
            <span>Held at 1.00 or above: oil cannot expand on its way to surface.</span>
            <Explainer term="limits" align="right" />
          </p>
        )}
        <WarningBox lines={warnings.map((message) => ({ text: message.text }))} name={name} />
        {form && (
          <button
            type="button"
            className="self-start border-0 bg-transparent p-0 text-[12px] text-ink-3 underline decoration-line-4 underline-offset-4 hover:text-ink-1"
            onClick={() => dispatch({ type: "form", key: k, form: form === "moments" ? "percentiles" : "moments" })}
          >
            {form === "moments" ? "Enter P90, P50 and P10 instead" : "Enter mean and standard deviation instead"}
          </button>
        )}
      </div>
    </section>
  );
}

function Field({
  k,
  input,
  field,
  id,
  messages,
  dispatch,
}: {
  k: CorrelatableKey;
  input: Input;
  field: DistField;
  id: string;
  messages: Message[];
  dispatch: Dispatch<CaseAction>;
}) {
  return (
    <div className="min-w-0">
      <label className="label truncate" htmlFor={id}>
        {FIELD_LABELS[field]}
      </label>
      <NumberField
        id={id}
        value={fieldValue(input.dist, field)}
        invalid={messages.length > 0}
        onValue={(value) => dispatch({ type: "field", key: k, field, value })}
      />
    </div>
  );
}

function Preview({ k, input, prepared }: { k: CorrelatableKey; input: Input; prepared: PreparedInput | undefined }) {
  const shape = useMemo(() => {
    if (!prepared) return null;
    const limit = limitsIn(k, input.unit);
    const { p90, p50, p10 } = prepared.effective;
    if (prepared.fixed) {
      const span = Math.abs(p50) * 0.2 || 1;
      return { domain: [p50 - span, p50 + span] as const, path: null, limit, p90, p50, p10 };
    }
    const curve = densityCurve(prepared.truncated, 61);
    const x0 = curve.x[0];
    const x1 = curve.x[curve.x.length - 1];
    const pad = (x1 - x0) * 0.06 || 1;
    const domain = [x0 - pad, x1 + pad] as const;
    let peak = 0;
    for (const y of curve.y) if (Number.isFinite(y) && y > peak) peak = y;
    const sx = (x: number) => (200 * (x - domain[0])) / (domain[1] - domain[0]);
    const sy = (y: number) => 66 - (58 * (Number.isFinite(y) ? y : 0)) / (peak || 1);
    let path = `M${sx(domain[0]).toFixed(1)} 66 L${sx(x0).toFixed(1)} 66`;
    for (let i = 0; i < curve.x.length; i++) path += ` L${sx(curve.x[i]).toFixed(1)} ${sy(curve.y[i]).toFixed(1)}`;
    path += ` L${sx(x1).toFixed(1)} 66 L200 66`;
    return { domain, path, limit, p90, p50, p10 };
  }, [k, input.unit, prepared]);

  if (!shape) {
    return (
      <p className="m-0 flex h-[47px] items-center justify-center rounded-lg bg-field text-[12px] text-ink-3" data-preview="waiting">
        The preview returns once the entries are valid.
      </p>
    );
  }

  const { domain, path, limit, p90, p50, p10 } = shape;
  const pct = (x: number) => Math.min(100, Math.max(0, (100 * (x - domain[0])) / (domain[1] - domain[0])));
  const shadeLow = limit.min > domain[0] ? pct(limit.min) : 0;
  const shadeHigh = limit.max < domain[1] ? pct(limit.max) : 100;
  const name = INPUT_NAMES[k];
  return (
    <div className="flex flex-col gap-[5px]">
      <svg viewBox="0 0 200 70" preserveAspectRatio="none" className="block h-[34px] w-full" aria-hidden="true">
        {shadeLow > 0 && (
          <>
            <rect x="0" y="4" width={2 * shadeLow} height="62" fill="var(--shade)" />
            <path d={`M${2 * shadeLow} 4V66`} stroke="var(--muted-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          </>
        )}
        {shadeHigh < 100 && (
          <>
            <rect x={2 * shadeHigh} y="4" width={200 - 2 * shadeHigh} height="62" fill="var(--shade)" />
            <path d={`M${2 * shadeHigh} 4V66`} stroke="var(--muted-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          </>
        )}
        {path ? (
          <path d={path} fill="none" stroke="var(--ink-3)" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
        ) : (
          <path d="M100 6V66" stroke="var(--ink-3)" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      <div
        className="capsule"
        role="img"
        aria-label={`${name} range from P90 ${quantityText(p90, input.unit)} to P10 ${quantityText(p10, input.unit)}, with P50 ${quantityText(p50, input.unit)} marked`}
      >
        <span className="band" style={{ left: `${pct(p90)}%`, width: `${Math.max(pct(p10) - pct(p90), 0.8)}%` }} />
        <span className="tick" style={{ left: `${pct(p50)}%` }} />
      </div>
      {prepared!.excluded >= SHOW_EFFECTIVE_ABOVE && (
        <p className="message num text-[11.5px] text-ink-2" data-effective={k}>
          <span className="sans text-ink-3">After limits: </span>P90 {formatNumber(p90)} · P50 {formatNumber(p50)} · P10 {formatNumber(p10)}
        </p>
      )}
    </div>
  );
}

function ApiNote({ input, prepared }: { input: Input; prepared: PreparedInput }) {
  const api = (value: number) => apiGravity(convert(value, input.unit, "kg/m3"));
  const { p90, p50, p10 } = prepared.effective;
  return (
    <Note tone="oil" icon={<Droplet />}>
      About <span className="num text-ink-2">{formatNumber(api(p50))} °API</span> at the P50 density (<span className="num">{formatNumber(api(p10))}</span> to{" "}
      <span className="num">{formatNumber(api(p90))}</span> °API from P10 to P90).
    </Note>
  );
}

function InputMark({ k, value, waiting }: { k: CorrelatableKey; value: number | undefined; waiting: boolean }) {
  const style = { flex: "none", marginRight: 6, ...(waiting ? { opacity: 0.4 } : null) };
  switch (k) {
    case "area":
      return <AreaMark className="text-ink-2" style={style} />;
    case "grossThickness":
      return <GrossThicknessMark style={style} />;
    case "ntg":
      return <NetToGrossMark value={value} style={style} />;
    case "porosity":
      return <PorosityMark value={value} style={style} />;
    case "sw":
      return <SaturationMark value={value} style={style} />;
    case "boi":
      return <ShrinkageMark style={style} />;
    case "density":
      return <DensityMark style={style} />;
  }
}
