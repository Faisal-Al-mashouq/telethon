import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { approve, tick, triggerScenario } from "@/data/engine";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { McpScreen } from "./McpScreen";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => {
  resetNav();
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

function sendNovaCase() {
  const start = useDemo.getState().data;
  const t0 = start.demoStartedAt;
  let d = triggerScenario(start, 5, t0);
  const caseId = Object.values(d.cases).find(
    (c) => c.openedAt === t0 && c.scenarioId === 5,
  )!.id;
  d = tick(d, t0 + 30_000);
  d = approve(d, caseId, "layla", t0 + 30_000);
  useDemo.setState({ data: d });
  return d.cases[caseId].aggregatorCaseId!;
}

describe("McpScreen", () => {
  it("shows the connection, the tools and an empty log before any case", () => {
    renderIn("en", <McpScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: "MCP connection" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("https://mcp.caserelay.soob.sa/v1/aggregators/nova"),
    ).toBeInTheDocument();
    expect(screen.getByText("Connected")).toBeInTheDocument();
    expect(screen.getByText("No agent activity yet")).toBeInTheDocument();
  });

  it("logs the new-case notice once Soob sends a case", () => {
    const acId = sendNovaCase();
    renderIn("en", <McpScreen />);
    expect(
      screen.getByText(`New case ${acId} available to the agent`),
    ).toBeInTheDocument();
  });

  it("pauses the agent through the store", async () => {
    renderIn("en", <McpScreen />);
    await userEvent.click(
      screen.getByRole("switch", { name: "Work cases automatically" }),
    );
    expect(useDemo.getState().data.agentAuto).toBe(false);
  });

  it("has loading, error and empty states", () => {
    useDemo.setState({ ready: false });
    const first = renderIn("en", <McpScreen />);
    expect(
      screen.getByRole("status", { name: "Loading…" }),
    ).toBeInTheDocument();
    first.unmount();
    useDemo.setState({ ready: true });
    nav.search = "state=error";
    const second = renderIn("en", <McpScreen />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load this");
    second.unmount();
    nav.search = "state=empty";
    renderIn("ar", <McpScreen />);
    expect(screen.getByText("لا نشاط للوكيل بعد")).toBeInTheDocument();
  });
});
