"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Case, RunFailure, RunResult } from "@poros/engine";
import type { Runner } from "./runner";

export const LIVE_RUN_LIMIT = 100_000;
export const LIVE_DELAY_MS = 300;

export type EngineState = {
  result: RunResult | null;
  resultCase: Case | null;
  failure: RunFailure | null;
  running: boolean;
  crashed: string | null;
};

export type Engine = EngineState & {
  upToDate: boolean;
  live: boolean;
  run: () => void;
};

export function useEngine(current: Case, valid: boolean, createRunner: () => Runner): Engine {
  const [state, setState] = useState<EngineState>({ result: null, resultCase: null, failure: null, running: false, crashed: null });
  const runner = useRef<Runner | null>(null);
  const inFlight = useRef<Case | null>(null);
  const queued = useRef<Case | null>(null);
  const started = useRef(false);
  const latest = useRef(current);
  latest.current = current;

  const post = useCallback((c: Case) => {
    const active = runner.current;
    if (!active) return;
    inFlight.current = c;
    setState((s) => ({ ...s, running: true, crashed: null }));
    active.run(c).then(
      (outcome) => {
        inFlight.current = null;
        const nextCase = queued.current;
        queued.current = null;
        setState((s) => ({
          ...s,
          running: nextCase !== null,
          result: outcome.ok ? outcome : s.result,
          resultCase: outcome.ok ? c : s.resultCase,
          failure: outcome.ok ? null : outcome,
        }));
        if (nextCase) post(nextCase);
      },
      (error: Error) => {
        inFlight.current = null;
        queued.current = null;
        setState((s) => ({ ...s, running: false, crashed: error.message }));
      },
    );
  }, []);

  const request = useCallback(
    (c: Case) => {
      if (inFlight.current) queued.current = c;
      else post(c);
    },
    [post],
  );

  useEffect(() => {
    runner.current = createRunner();
    return () => {
      runner.current?.dispose();
      runner.current = null;
      inFlight.current = null;
      queued.current = null;
      started.current = false;
    };
  }, [createRunner]);

  const live = current.simulation.runs <= LIVE_RUN_LIMIT;

  useEffect(() => {
    if (!valid) return;
    if (!started.current) {
      started.current = true;
      request(current);
      return;
    }
    if (!live) return;
    if (inFlight.current === current || queued.current === current) return;
    const timer = setTimeout(() => request(current), LIVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [current, valid, live, request]);

  const run = useCallback(() => {
    if (valid) request(latest.current);
  }, [valid, request]);

  return {
    ...state,
    upToDate: state.resultCase === current && !state.running,
    live,
    run,
  };
}
