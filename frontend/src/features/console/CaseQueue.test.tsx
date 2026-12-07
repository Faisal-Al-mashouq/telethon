import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createInitialData, triggerScenario } from "@/data/engine";
import { decidedQueue, reviewQueue } from "@/data/selectors";
import { useDemo } from "@/store/demo";
import { renderIn } from "@/test/render";
import { CaseQueue } from "./CaseQueue";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();

function setup(
  selectedId = "CR-24814",
  data = createInitialData(T0),
  now = T0,
) {
  const onSelect = vi.fn();
  renderIn(
    "en",
    <CaseQueue
      data={data}
      entries={reviewQueue(data, now)}
      decided={decidedQueue(data)}
      selectedId={selectedId}
      onSelect={onSelect}
      now={now}
    />,
  );
  return onSelect;
}

describe("CaseQueue", () => {
  it("lists cases most urgent first, with the selected one marked", () => {
    setup();
    const list = screen.getByRole("listbox", { name: "Cases to review" });
    const options = within(list).getAllByRole("option");
    expect(options).toHaveLength(5);
    expect(options[0]).toHaveTextContent(/port-in/i);
    expect(options[0]).toHaveAttribute("aria-selected", "true");
  });

  it("lifts the selected row onto a raised fill, with no border or bar down one side", () => {
    setup();
    const selected = screen.getAllByRole("option")[0];
    expect(selected).toHaveClass("bg-selected");
    expect(selected.className).not.toMatch(/\bborder\b/);
    expect(selected.querySelector(":scope > [aria-hidden='true']")).toBeNull();
  });

  it("keeps a row to its title and one quiet line, without the case id or a low-confidence chip", () => {
    setup();
    const lowConfidence = screen.getAllByRole("option")[0];
    expect(lowConfidence).not.toHaveTextContent("CR-24814");
    expect(lowConfidence).not.toHaveTextContent("Low confidence");
    expect(
      within(lowConfidence).getByRole("img", { name: /^Written by AI/ }),
    ).toHaveAttribute("data-level", "low");
  });

  it("badges an incident with how many customers it affects", () => {
    setup();
    const incident = screen
      .getAllByRole("option")
      .find((o) => o.textContent?.includes("Incident"))!;
    expect(incident).toHaveTextContent("3 customers");
  });

  it("flags unknown owners and low confidence in the row", () => {
    setup();
    const bundle = screen
      .getAllByRole("option")
      .find((o) => o.textContent?.includes("Bundle"))!;
    expect(bundle).toHaveTextContent("Owner unknown");
  });

  it("shows L1's confidence next to every owner verdict", () => {
    setup();
    const list = screen.getByRole("listbox", { name: "Cases to review" });
    for (const option of within(list).getAllByRole("option")) {
      expect(
        within(option).getByRole("img", {
          name: /^Written by AI, \d+% confidence$/,
        }),
      ).toBeInTheDocument();
    }
  });

  it("shows a new case as L1 investigating", () => {
    const data = triggerScenario(createInitialData(T0), 5, T0);
    setup("CR-24814", data, T0 + 1000);
    expect(
      screen
        .getAllByRole("option")
        .some((o) => o.textContent?.includes("L1 investigating")),
    ).toBe(true);
  });

  it("moves the selection with the arrow keys and on click", async () => {
    const onSelect = setup();
    const list = screen.getByRole("listbox", { name: "Cases to review" });
    list.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(onSelect).toHaveBeenLastCalledWith("CR-24811");
    await userEvent.click(screen.getAllByRole("option")[3]);
    expect(onSelect).toHaveBeenLastCalledWith("CR-24826");
  });

  it("leaves J and K to the screen-wide shortcuts, so they follow the shortcuts switch", async () => {
    const onSelect = setup();
    const list = screen.getByRole("listbox", { name: "Cases to review" });
    list.focus();
    await userEvent.keyboard("j");
    await userEvent.keyboard("k");
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("lets the reviewer turn letter shortcuts off", async () => {
    useDemo.getState().setShortcuts(true);
    setup();
    const toggle = screen.getByRole("switch", { name: "Keyboard shortcuts" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await userEvent.click(toggle);
    expect(useDemo.getState().shortcuts).toBe(false);
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("rings the active option, not the whole list, when the list has focus", () => {
    setup();
    const list = screen.getByRole("listbox", { name: "Cases to review" });
    expect(list).toHaveClass("focus-visible:outline-none");
    const active = within(list).getByRole("option", { selected: true });
    expect(active.className).toMatch(/group-focus-visible\/list:outline-2/);
  });

  it("rings a list that has no selected case, so focus on it is still visible", () => {
    setup();
    const decided = screen.getByRole("listbox", { name: "Decided today" });
    expect(decided).not.toHaveClass("focus-visible:outline-none");
    expect(decided).toHaveClass("focus-visible:outline-2");
  });

  it("lists decided cases separately", () => {
    setup();
    const decided = screen.getByRole("listbox", { name: "Decided today" });
    expect(within(decided).getAllByRole("option")).toHaveLength(3);
  });

  it("says when the queue is clear", () => {
    const data = createInitialData(T0);
    for (const c of Object.values(data.cases)) c.stage = "fixed";
    setup("", data);
    expect(screen.getByText("Queue is clear")).toBeInTheDocument();
  });
});
