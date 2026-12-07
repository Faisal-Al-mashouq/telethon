// @vitest-environment node
import { describe, expect, it } from "vitest";
import { matchBackendFixture } from "@/test/backendFixture";
import { commandTypes } from "./commands";
import { createInitialData } from "./engine";
import { STORY_T0, runStory, story, storyFile } from "./engineStory";
import type { DemoData } from "./state";
import { applyDelta } from "./storyDelta";

const run = runStory();
const before = (i: number): DemoData =>
  i === 0 ? createInitialData(STORY_T0) : run.steps[i - 1].data;

describe("engine story", () => {
  it("is one clock tick or one command per step, in time order", () => {
    expect(story.length).toBeGreaterThan(0);
    for (const [i, step] of story.entries()) {
      expect(
        (step.command === undefined) !== (step.tick === undefined),
        `step ${i}`,
      ).toBe(true);
      if (i > 0) expect(step.at).toBeGreaterThanOrEqual(story[i - 1].at);
    }
  });

  it("records the data after every step", () => {
    expect(run.t0).toBe(STORY_T0);
    expect(run.steps).toHaveLength(story.length);
    expect(run.steps.map((s) => s.at)).toEqual(story.map((s) => s.at));
  });

  it("uses every command type", () => {
    const used = new Set(story.map((s) => s.command?.type));
    expect(commandTypes.filter((t) => !used.has(t))).toEqual([]);
  });

  it("covers what the clock does on its own", () => {
    const kinds = new Set<string>();
    run.steps.forEach((s, i) => {
      if (!s.tick) return;
      const prev = before(i);
      const cases = Object.values(s.data.cases);
      if (
        cases.some(
          (c) =>
            prev.cases[c.id]?.stage === "investigating" && c.stage === "review",
        )
      )
        kinds.add("investigation finished");
      if (
        Object.keys(s.data.incidents).length >
        Object.keys(prev.incidents).length
      )
        kinds.add("grouped");
      for (const ac of Object.values(s.data.aggregatorCases)) {
        const was = prev.aggregatorCases[ac.id];
        if (!was) continue;
        if (ac.remindersSent > was.remindersSent)
          kinds.add(`reminder ${ac.remindersSent}`);
        if (ac.status !== was.status) kinds.add(`agent ${ac.status}`);
      }
    });
    expect([...kinds].sort()).toEqual(
      [
        "investigation finished",
        "grouped",
        "reminder 1",
        "reminder 2",
        "reminder 3",
        "agent acknowledged",
        "agent fixing",
        "agent fixed",
      ].sort(),
    );
  });

  it("only sends a case to an aggregator when a human approves", () => {
    run.steps.forEach((s, i) => {
      const added =
        Object.keys(s.data.aggregatorCases).length -
        Object.keys(before(i).aggregatorCases).length;
      if (s.command?.type === "approve" || s.command?.type === "reset") return;
      expect(added, `step ${i} at +${s.at / 1000}s`).toBe(0);
    });
    const approvals = run.steps.filter(
      (s, i) =>
        s.command?.type === "approve" &&
        Object.keys(s.data.aggregatorCases).length >
          Object.keys(before(i).aggregatorCases).length,
    );
    expect(approvals.length).toBeGreaterThanOrEqual(2);
  });

  it("ends on a fresh demo", () => {
    const last = run.steps.at(-1)!;
    expect(last.command?.type).toBe("reset");
    expect(last.data).toEqual(createInitialData(STORY_T0 + last.at));
  });

  it("rebuilds every state from the initial state and the deltas, as the backend will", () => {
    const file = JSON.parse(JSON.stringify(storyFile(run)));
    expect(file.initial).toEqual(
      JSON.parse(JSON.stringify(createInitialData(STORY_T0))),
    );
    let data: DemoData = file.initial;
    file.steps.forEach((step: { at: number; delta: object }, i: number) => {
      data = applyDelta(data, step.delta);
      const expected = run.steps[i].data;
      expect(data, `step ${i}`).toEqual(JSON.parse(JSON.stringify(expected)));
      for (const key of [
        "customers",
        "orders",
        "cases",
        "incidents",
        "aggregatorCases",
      ] as const)
        expect(Object.keys(data[key]), `step ${i} ${key}`).toEqual(
          Object.keys(expected[key]),
        );
    });
  });

  it("matches the committed backend/tests/golden/story.json", () => {
    matchBackendFixture(
      "backend/tests/golden/story.json",
      storyFile(run),
      "engineStory",
      // Pretty-printed it is over the pre-commit hook's 500 KB limit.
      { compact: true },
    );
  });
});
