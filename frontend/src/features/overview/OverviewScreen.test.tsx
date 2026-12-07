import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { OverviewScreen } from "./OverviewScreen";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => {
  resetNav();
  nav.pathname = "/en/overview";
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

describe("OverviewScreen", () => {
  it("greets the reviewer by first name and sums up the queue", () => {
    renderIn("en", <OverviewScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: /, Layla$/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "6 cases are waiting for your review. One is past its SLA.",
      ),
    ).toBeInTheDocument();
  });

  it("brings the tiles, lists, owner split and agents together", () => {
    renderIn("en", <OverviewScreen />);
    expect(
      screen.getByRole("list", { name: "At a glance" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Needs your review" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Open incidents" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Where open cases sit" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "AI agents" }),
    ).toBeInTheDocument();
  });

  it("shows a skeleton until the demo data is loaded", () => {
    useDemo.setState({ ready: false });
    renderIn("en", <OverviewScreen />);
    expect(
      screen.getByRole("status", { name: "Loading…" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("shows an error with a retry", async () => {
    nav.search = "state=error";
    renderIn("en", <OverviewScreen />);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(nav.replace).toHaveBeenCalledWith("/en/overview");
  });

  it("shows the empty state when forced, or when there are no cases", () => {
    nav.search = "state=empty";
    const { unmount } = renderIn("en", <OverviewScreen />);
    expect(screen.getByText("No cases yet")).toBeInTheDocument();
    unmount();

    nav.search = "";
    useDemo.setState((s) => ({
      data: { ...s.data, cases: {}, incidents: {}, aggregatorCases: {} },
    }));
    renderIn("en", <OverviewScreen />);
    expect(screen.getByText("No cases yet")).toBeInTheDocument();
  });

  it("greets in Arabic", () => {
    nav.pathname = "/ar/overview";
    renderIn("ar", <OverviewScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: /ليلى$/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/بانتظار مراجعتك\./)).toBeInTheDocument();
  });
});
