import { describe, expect, it } from "vitest";
import { COURSE_CASE, type Case } from "@poros/engine";
import {
  SAVED_LIMIT,
  addScenario,
  caseKey,
  readCurrent,
  readScenarios,
  removeScenario,
  saveMessage,
  saveTone,
  writeCurrent,
  writeScenarios,
  type Scenario,
} from "../src/lib/scenarios";

function memory(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
    key: () => null,
    get length() {
      return map.size;
    },
  };
}

const variant = (seed: number, name = `Seed ${seed}`): Case => ({
  ...COURSE_CASE,
  meta: { ...COURSE_CASE.meta, name },
  simulation: { ...COURSE_CASE.simulation, seed },
});

describe("saved scenarios", () => {
  it("adds cases into the lowest free slot and refuses duplicates and a fourth", () => {
    let list: Scenario[] = [];
    for (const seed of [1, 2, 3]) {
      const outcome = addScenario(list, variant(seed), new Date(2026, 9, 6, 12, seed));
      expect(outcome.kind).toBe("saved");
      list = outcome.list;
    }
    expect(list.map((s) => s.slot)).toEqual([1, 2, 3]);
    expect(SAVED_LIMIT).toBe(3);
    expect(addScenario(list, variant(1)).kind).toBe("duplicate");
    expect(addScenario(list, variant(9)).kind).toBe("full");
    const fewer = removeScenario(list, list[0].id);
    const again = addScenario(fewer, variant(9));
    expect(again.kind).toBe("saved");
    if (again.kind === "saved") expect(again.scenario.slot).toBe(1);
  });

  it("keeps each scenario's colour slot when others are removed", () => {
    let list: Scenario[] = [];
    for (const seed of [1, 2, 3]) list = (addScenario(list, variant(seed)) as { list: Scenario[] }).list;
    const without = removeScenario(list, list[1].id);
    expect(without.map((s) => s.slot)).toEqual([1, 3]);
  });

  it("round-trips through storage and drops anything that is not a valid case", () => {
    const storage = memory();
    const list = (addScenario([], variant(4)) as { list: Scenario[] }).list;
    expect(writeScenarios(list, storage)).toBe(true);
    expect(readScenarios(storage)).toEqual(list);
    storage.setItem(
      "poros-scenarios",
      JSON.stringify([
        ...list,
        { id: "x", slot: 2, case: { schema: 1 } },
        { id: "y", slot: 1, case: COURSE_CASE },
        "junk",
        { id: "z", slot: 9, case: COURSE_CASE },
      ]),
    );
    expect(readScenarios(storage).map((s) => s.id)).toEqual([list[0].id]);
    storage.setItem("poros-scenarios", "{not json");
    expect(readScenarios(storage)).toEqual([]);
    expect(readScenarios(null)).toEqual([]);
  });

  it("remembers the workspace's current case", () => {
    const storage = memory();
    expect(readCurrent(storage)).toBeNull();
    expect(writeCurrent(variant(7), storage)).toBe(true);
    expect(caseKey(readCurrent(storage)!)).toBe(caseKey(variant(7)));
    expect(writeCurrent(COURSE_CASE, null)).toBe(false);
  });

  it("reports a storage failure instead of throwing", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readScenarios(broken)).toEqual([]);
    expect(writeScenarios([], broken)).toBe(false);
  });

  it("explains each outcome in a sentence", () => {
    const one = addScenario([], variant(1));
    expect(saveMessage(one)).toBe("Saved to Compare. Two places left.");
    const two = addScenario(one.list, variant(2));
    expect(saveMessage(two)).toBe("Saved to Compare. One place left.");
    const three = addScenario(two.list, variant(3));
    expect(saveMessage(three)).toBe("Saved to Compare. All three places are now used.");
    expect(saveMessage(addScenario(three.list, variant(3)))).toBe("Compare already holds this exact case.");
    expect(saveMessage(addScenario(three.list, variant(4)))).toBe("Compare holds three saved cases. Remove one there first.");
  });
});

describe("save toasts", () => {
  it("say how the save went with a tone to match", () => {
    const first = addScenario([], COURSE_CASE);
    expect(saveTone(first)).toBe("good");
    if (first.kind !== "saved") throw new Error("expected a save");
    expect(saveTone(addScenario(first.list, COURSE_CASE))).toBe("info");
    const full = [1, 2, 3].reduce<ReturnType<typeof readScenarios>>((list, seed) => {
      const outcome = addScenario(list, { ...COURSE_CASE, simulation: { ...COURSE_CASE.simulation, seed } });
      return outcome.kind === "saved" ? outcome.list : list;
    }, []);
    expect(saveTone(addScenario(full, { ...COURSE_CASE, simulation: { ...COURSE_CASE.simulation, seed: 9 } }))).toBe("warning");
  });
});
