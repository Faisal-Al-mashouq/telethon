import { act, fireEvent, screen } from "@testing-library/react";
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
  useDemo.setState({ ready: true, shortcuts: true });
});

describe("ConsoleScreen", () => {
  it("opens the most urgent case when none is picked", () => {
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

  it("keeps the decided case on screen and focuses its outcome when none was picked", async () => {
    renderIn("en", <ConsoleScreen />);
    screen.getByRole("button", { name: /Approve and send/ }).focus();
    await userEvent.keyboard("{Enter}");
    expect(
      screen.getByRole("heading", { level: 1, name: /port-in/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Approved and sent")).toHaveFocus();
  });

  it("doesn't let a held A run down the queue", () => {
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

  it("moves through the queue with J, unless shortcuts are off", async () => {
    renderIn("en", <ConsoleScreen />);
    await userEvent.keyboard("j");
    expect(nav.replace).toHaveBeenCalledTimes(1);
    useDemo.getState().setShortcuts(false);
    await userEvent.keyboard("j");
    expect(nav.replace).toHaveBeenCalledTimes(1);
  });

  it("ignores J in the focused queue when shortcuts are off", async () => {
    useDemo.getState().setShortcuts(false);
    renderIn("en", <ConsoleScreen />);
    screen.getByRole("listbox", { name: "Cases to review" }).focus();
    await userEvent.keyboard("j");
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("moves with J on an Arabic keyboard layout too", () => {
    renderIn("ar", <ConsoleScreen />);
    act(() => {
      fireEvent.keyDown(window, { key: "ت", code: "KeyJ" });
    });
    expect(nav.replace).toHaveBeenCalledTimes(1);
  });

  it("says the queue is clear when there are no cases at all", () => {
    const { data } = useDemo.getState();
    useDemo.setState({ data: { ...data, cases: {}, incidents: {} } });
    renderIn("en", <ConsoleScreen />);
    expect(screen.getByText("Queue is clear")).toBeInTheDocument();
    expect(screen.queryByText("Pick a case to review")).not.toBeInTheDocument();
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
});
