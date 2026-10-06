import { ALL_KEYS, INPUT_NAMES, UNITS, type Case, type CorrelatableKey, type RunResult } from "@poros/engine";

export function slug(text: string): string {
  const cleaned = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "case";
}

export function caseFileName(c: Case): string {
  return `poros-${slug(c.meta.name)}.json`;
}

export function caseJson(c: Case): string {
  return `${JSON.stringify(c, null, 2)}\n`;
}

export function runsFileName(result: RunResult): string {
  return `poros-${slug(result.name)}-seed${result.seed}-runs.csv`;
}

function unitLabel(unit: string): string {
  return UNITS[unit as keyof typeof UNITS]?.label ?? unit;
}

function csvCell(text: string): string {
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function runsHeader(result: RunResult): { keys: CorrelatableKey[]; header: string } {
  const columns = result.columns ?? {};
  const keys = ALL_KEYS.filter((key) => columns[key] !== undefined);
  const names = keys.map((key) => `${INPUT_NAMES[key]} (${unitLabel(result.inputs[key]!.unit)})`);
  const header = ["Run", ...names, `STOIIP (${unitLabel(result.unit)} at ${result.standardConditions})`].map(csvCell).join(",");
  return { keys, header };
}

export function runsCsvParts(result: RunResult, chunk = 20_000): string[] {
  const { keys, header } = runsHeader(result);
  const columns = keys.map((key) => result.columns![key]!);
  const parts = [`${header}\n`];
  const n = result.values.length;
  for (let start = 0; start < n; start += chunk) {
    const end = Math.min(n, start + chunk);
    const rows: string[] = new Array(end - start);
    for (let i = start; i < end; i++) {
      let row = String(i + 1);
      for (const column of columns) row += `,${column[i]}`;
      rows[i - start] = `${row},${result.values[i]}`;
    }
    parts.push(`${rows.join("\n")}\n`);
  }
  return parts;
}

export function download(parts: BlobPart[], type: string, name: string): void {
  const url = URL.createObjectURL(new Blob(parts, { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
