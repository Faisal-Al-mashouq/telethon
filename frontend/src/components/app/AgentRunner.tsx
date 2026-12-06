"use client";

import { useEffect } from "react";
import { useDemo } from "@/store/demo";

/** Drives time-based demo behaviour (L1 finishing, reminders, the aggregator's agent) once a second. */
export function AgentRunner() {
  const ready = useDemo((s) => s.ready);
  useEffect(() => {
    if (!ready) return;
    const id = window.setInterval(() => useDemo.getState().tick(), 1000);
    return () => window.clearInterval(id);
  }, [ready]);
  return null;
}
