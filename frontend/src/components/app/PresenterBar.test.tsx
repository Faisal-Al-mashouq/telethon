import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureDemoBackend, useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { pendingBackend } from "@/test/pendingBackend";
import { renderIn } from "@/test/render";
import { PresenterBar } from "./PresenterBar";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);
vi.mock("sonner", () => ({
  toast: { message: vi.fn(), success: vi.fn(), error: vi.fn() },
}));

beforeEach(() => {
  resetNav();
  vi.mocked(toast.message).mockClear();
  vi.mocked(toast.error).mockClear();
  useDemo.getState().reset();
  useDemo.setState({ ready: true, presenterOpen: true, presenterTimer: {} });
});

describe("PresenterBar", () => {
  it("offers seven scenario triggers that each open a new case", async () => {
    renderIn("en", <PresenterBar />);
    const before = Object.keys(useDemo.getState().data.cases).length;
    const triggers = screen.getAllByRole("button", { name: /^New case:/ });
    expect(triggers).toHaveLength(7);
    await userEvent.click(triggers[3]);
    expect(Object.keys(useDemo.getState().data.cases)).toHaveLength(before + 1);
  });

  it("spawns 20 customers with the same fault", async () => {
    renderIn("en", <PresenterBar />);
    const before = Object.keys(useDemo.getState().data.cases).length;
    await userEvent.click(
      screen.getByRole("button", { name: "Spawn 20 customers" }),
    );
    expect(Object.keys(useDemo.getState().data.cases)).toHaveLength(
      before + 20,
    );
  });

  it("swaps the scenario buttons for Sentinel's own on the Sentinel route", () => {
    nav.pathname = "/en/sentinel";
    renderIn("en", <PresenterBar />);
    expect(
      screen.getByRole("group", { name: "Sentinel demo" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reset Sentinel" }),
    ).toBeInTheDocument();
    expect(
      screen.queryAllByRole("button", { name: /^New case:/ }),
    ).toHaveLength(0);
    expect(
      screen.queryByRole("button", { name: "Spawn 20 customers" }),
    ).not.toBeInTheDocument();
    // Posting a partner's fix is a CaseRelay control too: it stays on the case screens.
    expect(
      screen.queryByRole("button", { name: /fix/i }),
    ).not.toBeInTheDocument();
  });

  it("keeps Sentinel's controls off every other route", () => {
    nav.pathname = "/en/console";
    renderIn("en", <PresenterBar />);
    expect(
      screen.queryByRole("group", { name: "Sentinel demo" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sentinel" })).toHaveAttribute(
      "href",
      "/en/sentinel",
    );
  });

  it("posts the fix for a partner that has no portal or agent here, so its loop closes", async () => {
    // Sahab's open case (Scenario 6) can't be fixed from any screen: Sahab has neither.
    renderIn("en", <PresenterBar />);
    await userEvent.click(
      screen.getByRole("button", { name: "Post Sahab Telecom's fix" }),
    );
    const ac = useDemo.getState().data.aggregatorCases["AC-1036"];
    expect(ac.status).toBe("fixed");
    expect(ac.thread.at(-1)?.author).toBe("sahab-ops");
    expect(
      screen.getByRole("button", { name: "No partner fix to post" }),
    ).toBeDisabled();
  });

  it("starts the big timer", async () => {
    renderIn("en", <PresenterBar />);
    expect(screen.getByRole("timer")).toHaveTextContent("00:00");
    await userEvent.click(screen.getByRole("button", { name: "Start timer" }));
    expect(useDemo.getState().presenterTimer.startedAt).toBeDefined();
  });

  it("asks for a second click before resetting the demo", async () => {
    useDemo.getState().trigger(1);
    const count = Object.keys(useDemo.getState().data.cases).length;
    renderIn("en", <PresenterBar />);
    await userEvent.click(screen.getByRole("button", { name: "Reset demo" }));
    expect(Object.keys(useDemo.getState().data.cases)).toHaveLength(count);
    await userEvent.click(
      screen.getByRole("button", { name: "Click again to reset" }),
    );
    expect(Object.keys(useDemo.getState().data.cases)).toHaveLength(count - 1);
  });

  it("hides completely when collapsed, leaving no handle on screen", async () => {
    const { container } = renderIn("en", <PresenterBar />);
    await userEvent.click(
      screen.getByRole("button", { name: "Hide presenter controls" }),
    );
    expect(container).toBeEmptyDOMElement();
    expect(document.documentElement.dataset.presenter).toBe("closed");
  });

  it("opens and closes on Shift+D, so judges never see it", async () => {
    useDemo.setState({ presenterOpen: false });
    const { container } = renderIn("en", <PresenterBar />);
    expect(container).toBeEmptyDOMElement();

    await userEvent.keyboard("{Shift>}D{/Shift}");
    expect(
      screen.getByRole("button", { name: "Spawn 20 customers" }),
    ).toBeInTheDocument();
    expect(document.documentElement.dataset.presenter).toBe("open");

    await userEvent.keyboard("{Shift>}D{/Shift}");
    expect(container).toBeEmptyDOMElement();
  });

  it("reads Shift+D by key position, so it works on an Arabic layout", () => {
    useDemo.setState({ presenterOpen: false });
    renderIn("ar", <PresenterBar />);
    fireEvent.keyDown(window, { key: "ي", code: "KeyD", shiftKey: true });
    expect(useDemo.getState().presenterOpen).toBe(true);
  });

  it("ignores Shift+D while someone types, and a plain D", async () => {
    useDemo.setState({ presenterOpen: false });
    renderIn(
      "en",
      <>
        <input aria-label="Reply" />
        <PresenterBar />
      </>,
    );
    await userEvent.keyboard("d");
    await userEvent.type(screen.getByRole("textbox"), "{Shift>}D{/Shift}");
    expect(screen.getByRole("textbox")).toHaveValue("D");
    expect(useDemo.getState().presenterOpen).toBe(false);
  });

  it("links to every demo surface in the current language", () => {
    nav.pathname = "/ar/console";
    renderIn("ar", <PresenterBar />);
    expect(screen.getByRole("link", { name: "المحادثة" })).toHaveAttribute(
      "href",
      "/ar/chat",
    );
    expect(screen.getByRole("link", { name: "الأداء" })).toHaveAttribute(
      "href",
      "/ar/scorecard",
    );
  });

  it("leaves Nova's portal out: it is opened by its own address", () => {
    renderIn("en", <PresenterBar />);
    expect(
      screen.getAllByRole("link").map((a) => a.getAttribute("href")),
    ).toEqual([
      "/en/chat",
      "/en/console",
      "/en/incidents/INC-0409",
      "/en/scorecard",
      "/en/sentinel",
    ]);
  });

  it("opens the newest incident, so the grouping moment is one click away", async () => {
    renderIn("en", <PresenterBar />);
    expect(screen.getByRole("link", { name: "Incident" })).toHaveAttribute(
      "href",
      "/en/incidents/INC-0409",
    );

    await userEvent.click(
      screen.getAllByRole("button", { name: /^New case:/ })[4],
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Spawn 20 customers" }),
    );

    const incidents = Object.values(useDemo.getState().data.incidents);
    const newest = incidents.reduce((a, b) =>
      b.createdAt > a.createdAt ? b : a,
    );
    expect(newest.id).not.toBe("INC-0409");
    expect(screen.getByRole("link", { name: "Incident" })).toHaveAttribute(
      "href",
      `/en/incidents/${newest.id}`,
    );
  });
  it("slides the agent switch thumb with a transform, not a layout property", () => {
    renderIn("en", <PresenterBar />);
    const sw = screen.getByRole("switch");
    const thumb = sw.querySelector("span[aria-hidden] > span");
    expect(thumb?.className).not.toMatch(/inset-inline-start/);
    expect(thumb?.className).toMatch(/transition-transform/);
  });
});

describe("PresenterBar, local mode", () => {
  it("announces a new case at once", async () => {
    renderIn("en", <PresenterBar />);
    await userEvent.click(
      screen.getAllByRole("button", { name: /^New case:/ })[0],
    );
    expect(toast.message).toHaveBeenCalledWith(
      expect.stringMatching(/^New case from a customer: /),
    );
  });
});

describe("PresenterBar, against the backend", () => {
  let server: ReturnType<typeof pendingBackend>;
  beforeEach(() => {
    server = pendingBackend();
    configureDemoBackend(server.api);
  });
  afterEach(() => {
    configureDemoBackend(undefined);
    vi.restoreAllMocks();
  });

  it("announces a new case and a spawn only once the server has them", async () => {
    renderIn("en", <PresenterBar />);
    await userEvent.click(
      screen.getAllByRole("button", { name: /^New case:/ })[0],
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Spawn 20 customers" }),
    );
    expect(toast.message).not.toHaveBeenCalled();

    await server.confirm();
    expect(toast.message).toHaveBeenCalledTimes(1);
    expect(toast.message).toHaveBeenCalledWith(
      expect.stringMatching(/^New case from a customer: /),
    );
    await server.confirm();
    expect(toast.message).toHaveBeenCalledWith(
      "20 more customers reported the same fault",
    );
  });

  it("does not say the demo was reset when the server refuses", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderIn("en", <PresenterBar />);
    await userEvent.click(screen.getByRole("button", { name: "Reset demo" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Click again to reset" }),
    );
    expect(server.sent).toEqual([{ type: "reset" }]);
    await server.refuse(503);

    expect(toast.message).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      "Something went wrong on the server. Try again in a moment.",
      expect.anything(),
    );
  });
});
