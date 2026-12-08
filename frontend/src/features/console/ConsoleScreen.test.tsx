import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { ConsoleScreen } from "./ConsoleScreen";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => {
  resetNav();
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

describe("ConsoleScreen", () => {
  it("shows no case until one is picked, and opens it through the router", async () => {
    renderIn("en", <ConsoleScreen />);
    expect(screen.getByText("No case selected")).toBeInTheDocument();
    expect(
      screen.getByText("Pick a case from the queue to review it."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Approve and send/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("option", { selected: true }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("option")[0]);
    expect(nav.replace).toHaveBeenCalledWith("/en/console?case=CR-24814", {
      scroll: false,
    });
  });

  it("ignores the decision shortcuts while no case is open", () => {
    renderIn("en", <ConsoleScreen />);
    const before = useDemo.getState().data;
    act(() => {
      fireEvent.keyDown(window, { key: "a", code: "KeyA" });
    });
    act(() => {
      fireEvent.keyDown(window, { key: "a", code: "KeyA" });
    });
    expect(useDemo.getState().data).toBe(before);
  });

  it("opens a picked case with its verdict and evidence", () => {
    nav.search = "case=CR-24814";
    renderIn("en", <ConsoleScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: /port-in/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "L1 verdict" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Evidence" }),
    ).toBeInTheDocument();
  });

  it("sets the owner against the other aggregators when the scenario compares them", () => {
    nav.search = "case=CR-24701";
    renderIn("en", <ConsoleScreen />);
    const rows = within(
      screen
        .getByRole("heading", { name: "Across aggregators" })
        .closest("section")!,
    ).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Nova Mobile");
    expect(rows[0]).toHaveTextContent("0 of 23");
  });

  it("shows no comparison for a scenario without one", () => {
    nav.search = "case=CR-24814";
    renderIn("en", <ConsoleScreen />);
    expect(
      screen.queryByRole("heading", { name: "Across aggregators" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the decided case on screen and focuses its outcome", async () => {
    nav.search = "case=CR-24814";
    renderIn("en", <ConsoleScreen />);
    screen.getByRole("button", { name: /Approve and send/ }).focus();
    await userEvent.keyboard("{Enter}");
    expect(
      screen.getByRole("heading", { level: 1, name: /port-in/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Approved and sent")).toHaveFocus();
  });

  it("doesn't let a held A run down the queue", () => {
    nav.search = "case=CR-24814";
    renderIn("en", <ConsoleScreen />);
    const pending = () =>
      Object.values(useDemo.getState().data.cases).filter(
        (c) => c.stage === "with_owner",
      ).length;
    const before = pending();
    act(() => {
      fireEvent.keyDown(window, { key: "a", code: "KeyA" });
    });
    act(() => {
      fireEvent.keyDown(window, { key: "a", code: "KeyA" });
    });
    for (let i = 0; i < 6; i++)
      act(() => {
        fireEvent.keyDown(window, { key: "a", code: "KeyA", repeat: true });
      });
    expect(pending()).toBe(before + 1);
    expect(
      screen.getByRole("heading", { level: 1, name: /port-in/i }),
    ).toBeInTheDocument();
  });

  it("opens the case named in the URL and selects another through the router", async () => {
    nav.search = "case=CR-24826";
    renderIn("en", <ConsoleScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: /Nafath/ }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("option")[0]);
    expect(nav.replace).toHaveBeenCalledWith("/en/console?case=CR-24814", {
      scroll: false,
    });
  });

  it("doesn't move through the queue with J or K", async () => {
    renderIn("en", <ConsoleScreen />);
    await userEvent.keyboard("jk");
    act(() => {
      fireEvent.keyDown(window, { key: "ت", code: "KeyJ" });
    });
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("says the queue is clear when there are no cases at all", () => {
    const { data } = useDemo.getState();
    useDemo.setState({ data: { ...data, cases: {}, incidents: {} } });
    renderIn("en", <ConsoleScreen />);
    expect(screen.getByText("Queue is clear")).toBeInTheDocument();
    expect(screen.queryByText("No case selected")).not.toBeInTheDocument();
  });

  it("shows a loading skeleton until the demo is loaded", () => {
    useDemo.setState({ ready: false });
    renderIn("en", <ConsoleScreen />);
    expect(
      screen.getByRole("status", { name: "Loading…" }),
    ).toBeInTheDocument();
  });

  it("shows the error state with a retry", () => {
    nav.search = "state=error";
    renderIn("en", <ConsoleScreen />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load this");
  });

  it("shows the empty state when nothing needs review", () => {
    nav.search = "state=empty";
    renderIn("en", <ConsoleScreen />);
    expect(screen.getByText("Queue is clear")).toBeInTheDocument();
  });

  it("says when the case in the URL doesn't exist", () => {
    nav.search = "case=CR-00000";
    renderIn("en", <ConsoleScreen />);
    expect(screen.getByText("We couldn't find that.")).toBeInTheDocument();
  });

  it("brings the verdict in when L1 finishes while you watch, but not when you arrive", () => {
    const setStage = (stage: "investigating" | "review") => {
      const { data } = useDemo.getState();
      const c = data.cases["CR-24826"];
      // Started in the future, so L1 is still working whatever the clock says.
      const investigationStartedAt = Date.now() + 3_600_000;
      useDemo.setState({
        data: {
          ...data,
          cases: {
            ...data.cases,
            "CR-24826": { ...c, stage, investigationStartedAt },
          },
        },
      });
    };
    nav.search = "case=CR-24826";
    renderIn("en", <ConsoleScreen />);
    const card = () =>
      screen.getByRole("heading", { name: "L1 verdict" }).closest("section");
    expect(card()).not.toHaveClass("animate-enter");

    act(() => setStage("investigating"));
    expect(
      screen.queryByRole("heading", { name: "L1 verdict" }),
    ).not.toBeInTheDocument();
    act(() => setStage("review"));
    expect(card()).toHaveClass("animate-enter");
    expect(
      screen.getByRole("heading", { name: "Evidence" }).closest("section"),
    ).toHaveClass("animate-enter");
  });

  it("sets the verdict a little apart from the customer", () => {
    nav.search = "case=CR-24811";
    renderIn("en", <ConsoleScreen />);
    const findings = screen
      .getByRole("heading", { name: "L1 verdict" })
      .closest("section")?.parentElement;
    expect(findings).toHaveAttribute("data-slot", "findings");
    expect(findings).toHaveClass("pt-4");
  });

  it("with a backend, shows the checks L1 ran under its verdict", async () => {
    vi.stubEnv("NEXT_PUBLIC_CASERELAY_API_URL", "http://api.test");
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () =>
        new Response(
          JSON.stringify({
            caseId: "CR-24814",
            scenarioId: 6,
            mode: "rigged",
            status: "done",
            calls: [
              {
                id: "call-1",
                tool: "logfire.query_traces",
                args: { order: "ORD-1" },
                ref: "trace:c07b5e21a9f3d684",
                finding: "3 spans, 1 failing: sahab.port_request on sahab-np",
                signal: true,
                atMs: 750,
              },
            ],
            verdict: {
              owner: "aggregator",
              aggregatorId: "sahab",
              confidence: 0.58,
              summary: "Sahab likely rejected the port-in on an ID check",
              evidence: ["trace:c07b5e21a9f3d684"],
              gated: false,
              matchesCase: true,
            },
          }),
        ),
    );
    vi.stubGlobal("fetch", fetch);
    try {
      nav.search = "case=CR-24814";
      renderIn("en", <ConsoleScreen />);
      expect(await screen.findByText("How L1 got here")).toBeInTheDocument();
      expect(screen.getByText("logfire.query_traces")).toBeInTheDocument();
      expect(fetch.mock.calls[0][0]).toBe(
        "http://api.test/api/cases/CR-24814/investigation",
      );
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});
