import { encodeShareLink, parseCase, type Case } from "@poros/engine";

export const SAVED_LIMIT = 3;
export const SLOTS = [1, 2, 3] as const;
export type Slot = (typeof SLOTS)[number];

export type Scenario = { id: string; slot: Slot; case: Case; savedAt: string };

const SCENARIOS_KEY = "poros-scenarios";
const CURRENT_KEY = "poros-current-case";

type Store = Pick<Storage, "getItem" | "setItem">;

function store(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function read(key: string, storage: Store | null): unknown {
  try {
    const text = storage?.getItem(key);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown, storage: Store | null): boolean {
  try {
    storage?.setItem(key, JSON.stringify(value));
    return storage !== null;
  } catch {
    return false;
  }
}

export function caseKey(c: Case): string {
  return encodeShareLink(c);
}

export function readScenarios(storage: Store | null = store()): Scenario[] {
  const raw = read(SCENARIOS_KEY, storage);
  if (!Array.isArray(raw)) return [];
  const out: Scenario[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const { id, slot, savedAt } = entry as Record<string, unknown>;
    const parsed = parseCase((entry as Record<string, unknown>).case);
    if (!parsed.ok || typeof id !== "string" || !SLOTS.includes(slot as Slot) || out.some((s) => s.slot === slot)) continue;
    out.push({ id, slot: slot as Slot, case: parsed.case, savedAt: typeof savedAt === "string" ? savedAt : "" });
    if (out.length === SAVED_LIMIT) break;
  }
  return out;
}

export function writeScenarios(list: Scenario[], storage: Store | null = store()): boolean {
  return write(SCENARIOS_KEY, list, storage);
}

export type SaveOutcome =
  | { kind: "saved"; list: Scenario[]; scenario: Scenario }
  | { kind: "duplicate"; list: Scenario[] }
  | { kind: "full"; list: Scenario[] };

export function addScenario(list: Scenario[], c: Case, now = new Date()): SaveOutcome {
  const key = caseKey(c);
  if (list.some((scenario) => caseKey(scenario.case) === key)) return { kind: "duplicate", list };
  const slot = SLOTS.find((candidate) => !list.some((scenario) => scenario.slot === candidate));
  if (slot === undefined) return { kind: "full", list };
  const scenario: Scenario = { id: `s${now.getTime().toString(36)}${slot}`, slot, case: c, savedAt: now.toISOString() };
  return { kind: "saved", list: [...list, scenario], scenario };
}

export function removeScenario(list: Scenario[], id: string): Scenario[] {
  return list.filter((scenario) => scenario.id !== id);
}

export function readCurrent(storage: Store | null = store()): Case | null {
  const parsed = parseCase(read(CURRENT_KEY, storage));
  return parsed.ok ? parsed.case : null;
}

export function writeCurrent(c: Case, storage: Store | null = store()): boolean {
  return write(CURRENT_KEY, c, storage);
}

export type SaveTone = "good" | "info" | "warning";

export function saveTone(outcome: SaveOutcome): SaveTone {
  return outcome.kind === "saved" ? "good" : outcome.kind === "duplicate" ? "info" : "warning";
}

export function saveMessage(outcome: SaveOutcome): string {
  switch (outcome.kind) {
    case "saved": {
      const left = SAVED_LIMIT - outcome.list.length;
      return left === 0 ? "Saved to Compare. All three places are now used." : `Saved to Compare. ${left === 1 ? "One place" : "Two places"} left.`;
    }
    case "duplicate":
      return "Compare already holds this exact case.";
    case "full":
      return "Compare holds three saved cases. Remove one there first.";
  }
}
