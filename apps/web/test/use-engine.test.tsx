import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COURSE_CASE, runCase, type Case } from "@poros/engine";
import type { Runner, RunOutcome } from "../src/lib/runner";
import { LIVE_DELAY_MS, useEngine } from "../src/lib/use-engine";

type Call = { c: Case; resolve: (outcome: RunOutcome) => void };

function fakeRunner() {
  const calls: Call[] = [];
  let disposed = 0;
  const create = (): Runner => ({
    run: (c) => new Promise<RunOutcome>((resolve) => calls.push({ c, resolve })),
    dispose: () => {
      disposed++;
    },
  });
  return { create, calls, disposed: () => disposed };
}

const sized = (runs: number, seed = 3): Case => ({ ...COURSE_CASE, simulation: { runs, seed, sampling: "lhs" } });

async function finish(call: Call) {
  await act(async () => {
    call.resolve(runCase(call.c));
  });
}

describe("the engine hook", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("runs the case it opens with straight away, whatever its size", async () => {
    const runner = fakeRunner();
    const big = sized(200_000);
    const { result } = renderHook(() => useEngine(big, true, runner.create));
    expect(runner.calls).toHaveLength(1);
    expect(result.current.running).toBe(true);
    runner.calls[0].c = sized(2_000);
    await finish(runner.calls[0]);
    expect(result.current.running).toBe(false);
    expect(result.current.resultCase).toBe(big);
    expect(result.current.upToDate).toBe(true);
  });

  it("re-runs 300 ms after the last edit up to 100,000 runs", async () => {
    const runner = fakeRunner();
    const { result, rerender } = renderHook(({ c }) => useEngine(c, true, runner.create), { initialProps: { c: sized(2_000) } });
    await finish(runner.calls[0]);
    const edited = sized(2_000, 4);
    rerender({ c: edited });
    expect(result.current.upToDate).toBe(false);
    act(() => vi.advanceTimersByTime(LIVE_DELAY_MS - 1));
    expect(runner.calls).toHaveLength(1);
    const again = sized(2_000, 5);
    rerender({ c: again });
    act(() => vi.advanceTimersByTime(LIVE_DELAY_MS - 1));
    expect(runner.calls).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1));
    expect(runner.calls).toHaveLength(2);
    expect(runner.calls[1].c).toBe(again);
    await finish(runner.calls[1]);
    expect(result.current.resultCase).toBe(again);
    expect(result.current.upToDate).toBe(true);
  });

  it("waits for Run above 100,000 runs and keeps the old results meanwhile", async () => {
    const runner = fakeRunner();
    const first = sized(2_000);
    const { result, rerender } = renderHook(({ c }) => useEngine(c, true, runner.create), { initialProps: { c: first } });
    await finish(runner.calls[0]);
    const big = sized(150_000);
    rerender({ c: big });
    act(() => vi.advanceTimersByTime(5_000));
    expect(runner.calls).toHaveLength(1);
    expect(result.current.live).toBe(false);
    expect(result.current.resultCase).toBe(first);
    act(() => result.current.run());
    expect(runner.calls).toHaveLength(2);
    expect(runner.calls[1].c).toBe(big);
  });

  it("never runs an invalid case", () => {
    const runner = fakeRunner();
    const { result } = renderHook(() => useEngine(sized(2_000), false, runner.create));
    act(() => vi.advanceTimersByTime(5_000));
    act(() => result.current.run());
    expect(runner.calls).toHaveLength(0);
  });

  it("queues only the latest case while a run is in flight", async () => {
    const runner = fakeRunner();
    const { result, rerender } = renderHook(({ c }) => useEngine(c, true, runner.create), { initialProps: { c: sized(2_000) } });
    const second = sized(2_000, 8);
    const third = sized(2_000, 9);
    rerender({ c: second });
    act(() => vi.advanceTimersByTime(LIVE_DELAY_MS));
    rerender({ c: third });
    act(() => vi.advanceTimersByTime(LIVE_DELAY_MS));
    expect(runner.calls).toHaveLength(1);
    await finish(runner.calls[0]);
    expect(runner.calls).toHaveLength(2);
    expect(runner.calls[1].c).toBe(third);
    expect(result.current.running).toBe(true);
    await finish(runner.calls[1]);
    expect(result.current.resultCase).toBe(third);
    expect(result.current.running).toBe(false);
  });

  it("keeps the last results when a run fails validation in the worker and reports a crash", async () => {
    const runner = fakeRunner();
    const { result, rerender } = renderHook(({ c }) => useEngine(c, true, runner.create), { initialProps: { c: sized(2_000) } });
    await finish(runner.calls[0]);
    const kept = result.current.result;
    rerender({ c: sized(10) });
    act(() => vi.advanceTimersByTime(LIVE_DELAY_MS));
    await finish(runner.calls[1]);
    expect(result.current.failure?.ok).toBe(false);
    expect(result.current.result).toBe(kept);
  });

  it("disposes of its runner when unmounted", () => {
    const runner = fakeRunner();
    const { unmount } = renderHook(() => useEngine(sized(2_000), true, runner.create));
    unmount();
    expect(runner.disposed()).toBe(1);
  });
});
