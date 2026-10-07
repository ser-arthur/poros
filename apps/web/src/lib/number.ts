import { formatCount } from "@poros/engine";

const PATTERN = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;

export function parseNumber(text: string): number | null {
  const cleaned = text
    .trim()
    .replace(/−/g, "-")
    .replace(/[\s,_]/g, "");
  if (!PATTERN.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export function fieldText(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "";
  if (value === 0) return "0";
  return String(Number(value.toPrecision(6))).replace("-", "−");
}

export function countText(value: number | undefined): string {
  return value === undefined || !Number.isFinite(value) ? "" : formatCount(value);
}

export function roundTo(value: number, significant: number): number {
  if (value === 0 || !Number.isFinite(value)) return value;
  return Number(value.toPrecision(significant));
}

export function signed(value: number, digits = 2): string {
  const text = Math.abs(value).toFixed(digits);
  if (Number(text) === 0) return text;
  return `${value < 0 ? "−" : "+"}${text}`;
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

export function countWord(count: number): string {
  return WORDS[count] ?? formatCount(count);
}
