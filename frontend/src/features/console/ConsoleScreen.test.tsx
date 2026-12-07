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
});
