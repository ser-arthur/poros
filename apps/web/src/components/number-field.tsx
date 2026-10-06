"use client";

import { useEffect, useState } from "react";
import { fieldText, parseNumber } from "@/lib/number";

type NumberFieldProps = {
  id: string;
  value: number | undefined;
  onValue: (value: number) => void;
  invalid?: boolean;
  describedBy?: string;
  label?: string;
  format?: (value: number | undefined) => string;
  className?: string;
  inputMode?: "decimal" | "numeric";
};

function matches(text: string, value: number | undefined): boolean {
  const parsed = parseNumber(text);
  if (parsed === null) return value === undefined || Number.isNaN(value);
  return Object.is(parsed, value);
}

export function NumberField({
  id,
  value,
  onValue,
  invalid,
  describedBy,
  label,
  format = fieldText,
  className = "field",
  inputMode = "decimal",
}: NumberFieldProps) {
  const [draft, setDraft] = useState(() => format(value));

  useEffect(() => {
    setDraft((current) => (matches(current, value) ? current : format(value)));
  }, [value, format]);

  return (
    <input
      id={id}
      className={className}
      type="text"
      inputMode={inputMode}
      autoComplete="off"
      spellCheck={false}
      value={draft}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      aria-label={label}
      onChange={(event) => {
        const text = event.target.value;
        setDraft(text);
        onValue(parseNumber(text) ?? NaN);
      }}
      onBlur={() => {
        const parsed = parseNumber(draft);
        if (parsed !== null) setDraft(format(parsed));
      }}
    />
  );
}
