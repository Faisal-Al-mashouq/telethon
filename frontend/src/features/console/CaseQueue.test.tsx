import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createInitialData, triggerScenario } from "@/data/engine";
import { decidedQueue, reviewQueue } from "@/data/selectors";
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
    expect(options).toHaveLength(6);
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
      within(lowConfidence).getByRole("img", { name: "Written by AI" }),
    ).toBeInTheDocument();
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

  it("tags every owner verdict as AI but keeps its confidence inside the case", () => {
    setup();
    const list = screen.getByRole("listbox", { name: "Cases to review" });
    for (const option of within(list).getAllByRole("option")) {
      expect(
        within(option).getByRole("img", { name: "Written by AI" }),
      ).toBeInTheDocument();
      expect(option.textContent).not.toMatch(/\d+\s*%/);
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

  it("has no shortcuts footer or switch", () => {
    setup();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.queryByText(/J K/)).not.toBeInTheDocument();
  });

  it("ignores J and K in the focused list", async () => {
    const onSelect = setup();
    screen.getByRole("listbox", { name: "Cases to review" }).focus();
    await userEvent.keyboard("jk");
    expect(onSelect).not.toHaveBeenCalled();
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

  it("marks no row when no case is picked", () => {
    setup("");
    expect(
      screen.queryByRole("option", { selected: true }),
    ).not.toBeInTheDocument();
  });

  describe("search and filters", () => {
    const toReview = () =>
      within(
        screen.getByRole("listbox", { name: "Cases to review" }),
      ).getAllByRole("option");

    it("finds a customer by phone without showing the number or name", async () => {
      setup();
      const search = screen.getByRole("searchbox", { name: "Search cases" });
      for (const query of ["0507734520", "+966507734520", "507 734"]) {
        await userEvent.clear(search);
        await userEvent.type(search, query);
        expect(toReview()).toHaveLength(1);
        const [row] = toReview();
        expect(row).toHaveAttribute("data-case", "CR-24827");
        expect(row.textContent).not.toMatch(/507|Fahad|فهد/);
      }
    });

    it("shows how many of the queue are left in the heading", async () => {
      setup();
      await userEvent.type(
        screen.getByRole("searchbox", { name: "Search cases" }),
        "fahad",
      );
      expect(
        screen.getByRole("heading", { name: /To review/ }),
      ).toHaveTextContent("1 of 6");
    });

    it("filters both lists by owner, channel and assignee", async () => {
      setup();
      const pick = async (filter: RegExp, option: string) => {
        await userEvent.click(screen.getByRole("button", { name: filter }));
        await userEvent.click(
          screen.getByRole("menuitemradio", { name: option }),
        );
      };
      await pick(/^Owner/, "Customer");
      expect(toReview().map((o) => o.dataset.case)).toEqual(["CR-24827"]);
      expect(screen.getByRole("button", { name: /^Owner/ })).toHaveTextContent(
        "Customer",
      );
      await pick(/^Owner/, "Any");
      await pick(/^Channel/, "Voice");
      expect(toReview().map((o) => o.dataset.case)).toEqual([
        "CR-24811",
        "CR-24818",
        "CR-24826",
      ]);
      const decided = screen.getByRole("listbox", { name: "Decided today" });
      expect(
        within(decided)
          .getAllByRole("option")
          .map((o) => o.dataset.case),
      ).toEqual(["CR-24772"]);
      await userEvent.click(screen.getByRole("button", { name: /^Assignee/ }));
      expect(
        screen.getByRole("menuitemradio", { name: "Majed Al-Otaibi" }),
      ).toBeInTheDocument();
    });

    it("offers a clear button beside the count only while something is filtered", async () => {
      setup();
      expect(
        screen.queryByRole("button", { name: "Clear filters" }),
      ).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: /^Channel/ }));
      await userEvent.click(
        screen.getByRole("menuitemradio", { name: "Chat" }),
      );
      const clear = screen.getByRole("button", { name: "Clear filters" });
      expect(
        screen.getByRole("heading", { name: /To review/ }).parentElement,
      ).toContainElement(clear);
      await userEvent.click(clear);
      expect(toReview()).toHaveLength(6);
      expect(
        screen.getByRole("button", { name: /^Channel/ }),
      ).toHaveAccessibleName("Channel");
    });

    it("toggles Past SLA as a pressed button", async () => {
      setup();
      const past = screen.getByRole("button", { name: "Past SLA" });
      expect(past).toHaveAttribute("aria-pressed", "false");
      await userEvent.click(past);
      expect(past).toHaveAttribute("aria-pressed", "true");
    });

    it("says when nothing matches and clears every filter", async () => {
      setup();
      await userEvent.type(
        screen.getByRole("searchbox", { name: "Search cases" }),
        "zzzz",
      );
      await userEvent.click(screen.getByRole("button", { name: "Past SLA" }));
      expect(screen.getByText("No cases match")).toBeInTheDocument();
      expect(
        screen.queryByRole("listbox", { name: "Decided today" }),
      ).not.toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", { name: "Clear filters" }),
      );
      expect(
        screen.getByRole("searchbox", { name: "Search cases" }),
      ).toHaveValue("");
      expect(screen.getByRole("button", { name: "Past SLA" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      expect(toReview()).toHaveLength(6);
    });
  });
});
