import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { approve, tick, triggerScenario } from "@/data/engine";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { AggregatorCaseScreen } from "./AggregatorCaseScreen";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  resetNav();
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

afterEach(() => {
  vi.useRealTimers();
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

describe("AggregatorCaseScreen", () => {
  it("shows an open case with its timer, evidence, thread and the fix form", () => {
    const acId = sendNovaCase();
    renderIn("en", <AggregatorCaseScreen id={acId} />);
    expect(
      screen.getByRole("heading", { level: 1, name: /eSIM/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(acId)).toBeInTheDocument();
    expect(screen.getByText(/left$/)).toHaveAttribute("data-risk", "ok");
    expect(
      screen.getByRole("region", { name: "Evidence pack" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("list", { name: "Messages on this case" }),
    ).toHaveTextContent("Layla Al-Qahtani");
    expect(screen.getByRole("link", { name: /All cases/ })).toHaveAttribute(
      "href",
      "/en/nova",
    );
  });

  it("dates the received and due times when they aren't today", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 12, 6, 30)));
    useDemo.getState().reset();
    useDemo.setState({ ready: true });
    const acId = sendNovaCase();
    const { data } = useDemo.getState();
    const ac = data.aggregatorCases[acId];
    useDemo.setState({
      data: {
        ...data,
        aggregatorCases: {
          ...data.aggregatorCases,
          [acId]: {
            ...ac,
            sentAt: Date.UTC(2026, 11, 2, 22, 4), // 01:04 on 3 Dec in Riyadh
            slaDueAt: Date.UTC(2026, 11, 3, 2, 4),
          },
        },
      },
    });
    renderIn("en", <AggregatorCaseScreen id={acId} />);
    expect(screen.getByText("Received 3 Dec, 01:04")).toBeInTheDocument();
    expect(screen.getByText("Due 3 Dec, 05:04")).toBeInTheDocument();
  });

  it("shows only the clock time for today", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 12, 6, 30)));
    useDemo.getState().reset();
    useDemo.setState({ ready: true });
    const acId = sendNovaCase();
    renderIn("en", <AggregatorCaseScreen id={acId} />);
    expect(screen.getByText(/^Received \d\d:\d\d$/)).toBeInTheDocument();
    expect(screen.getByText(/^Due \d\d:\d\d$/)).toBeInTheDocument();
  });

  it("stops the timer and marks the case fixed when a fix is posted", async () => {
    const acId = sendNovaCase();
    renderIn("en", <AggregatorCaseScreen id={acId} />);
    await userEvent.type(
      screen.getByRole("textbox", { name: "What did you fix?" }),
      "Released the stuck profiles.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Post fix" }));
    expect(screen.getByText("Fixed").closest("[data-tone]")).toHaveAttribute(
      "data-tone",
      "success",
    );
    expect(screen.getByText(/^Stopped after/)).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Response time used" }),
    ).toHaveAttribute("data-risk", "stopped");
    expect(
      screen.getByRole("list", { name: "Messages on this case" }),
    ).toHaveTextContent("Released the stuck profiles.");
  });

  it("shows a fixed case without the form", () => {
    renderIn("en", <AggregatorCaseScreen id="AC-1031" />);
    expect(screen.getByText("Stopped after 1h 14m")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("hides cases that belong to another partner, and unknown ids", () => {
    renderIn("en", <AggregatorCaseScreen id="AC-1036" />);
    expect(screen.getByText("We couldn't find that.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("shows a loading skeleton until the demo is loaded", () => {
    useDemo.setState({ ready: false });
    renderIn("en", <AggregatorCaseScreen id="AC-1031" />);
    expect(
      screen.getByRole("status", { name: "Loading…" }),
    ).toBeInTheDocument();
  });

  it("shows the error and empty states", () => {
    nav.search = "state=error";
    const { unmount } = renderIn("en", <AggregatorCaseScreen id="AC-1031" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load this");
    unmount();
    nav.search = "state=empty";
    renderIn("ar", <AggregatorCaseScreen id="AC-1031" />);
    expect(screen.getByText("لا حالات مفتوحة من صوب")).toBeInTheDocument();
  });
});
