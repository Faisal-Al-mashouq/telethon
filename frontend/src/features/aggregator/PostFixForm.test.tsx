import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { approve, tick, triggerScenario } from "@/data/engine";
import { configureDemoBackend, useDemo } from "@/store/demo";
import { pendingBackend } from "@/test/pendingBackend";
import { renderIn } from "@/test/render";
import { PostFixForm } from "./PostFixForm";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  vi.mocked(toast.success).mockReset();
  vi.mocked(toast.error).mockReset();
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

/** Re-reads the case from the store, as the screen does. */
function Harness({ id }: { id: string }) {
  const ac = useDemo((s) => s.data.aggregatorCases[id]);
  return <PostFixForm ac={ac} />;
}

describe("PostFixForm", () => {
  it("stops the note at the server's 2000-character limit", () => {
    renderIn("en", <Harness id={sendNovaCase()} />);
    expect(
      screen.getByRole("textbox", { name: "What did you fix?" }),
    ).toHaveAttribute("maxlength", "2000");
  });

  it("asks for a note before posting", async () => {
    const acId = sendNovaCase();
    renderIn("en", <Harness id={acId} />);
    await userEvent.click(screen.getByRole("button", { name: "Post fix" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Describe the fix before you post it.",
    );
    expect(
      screen.getByRole("textbox", { name: "What did you fix?" }),
    ).toHaveAttribute("aria-invalid", "true");
    expect(useDemo.getState().data.aggregatorCases[acId].status).toBe("new");
  });

  it("posts the fix, stops the timer and confirms it", async () => {
    const acId = sendNovaCase();
    renderIn("en", <Harness id={acId} />);
    await userEvent.type(
      screen.getByRole("textbox", { name: "What did you fix?" }),
      "  Released the stuck profiles.  ",
    );
    await userEvent.click(screen.getByRole("button", { name: "Post fix" }));
    const ac = useDemo.getState().data.aggregatorCases[acId];
    expect(ac.status).toBe("fixed");
    expect(ac.stoppedAt).toBeDefined();
    expect(ac.thread.at(-1)).toMatchObject({
      kind: "fix",
      author: "nova-ops",
      body: { en: "Released the stuck profiles." },
    });
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringMatching(/^Fix posted\. Timer stopped at /),
    );
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText("Fix posted")).toBeInTheDocument();
  });

  it("shows who fixed a case that is already fixed, in Arabic", () => {
    renderIn("ar", <Harness id="AC-1031" />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText("نُشر الإصلاح")).toBeInTheDocument();
    expect(screen.getByText("مساعد نوفا")).toBeInTheDocument();
  });
});

describe("PostFixForm, against the backend", () => {
  let server: ReturnType<typeof pendingBackend>;
  beforeEach(() => {
    server = pendingBackend();
  });
  afterEach(() => {
    configureDemoBackend(undefined);
    vi.restoreAllMocks();
  });

  async function post(acId: string) {
    configureDemoBackend(server.api);
    renderIn("en", <Harness id={acId} />);
    await userEvent.type(
      screen.getByRole("textbox", { name: "What did you fix?" }),
      "Released the stuck profiles.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Post fix" }));
  }

  it("confirms the fix and its stopped time only once the server has it", async () => {
    const acId = sendNovaCase();
    await post(acId);
    expect(server.sent).toEqual([
      {
        type: "postFix",
        aggregatorCaseId: acId,
        by: "nova-ops",
        note: "Released the stuck profiles.",
      },
    ]);
    expect(toast.success).not.toHaveBeenCalled();

    await server.confirm();
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringMatching(/^Fix posted\. Timer stopped at /),
    );
    expect(screen.getByText("Fix posted")).toBeInTheDocument();
  });

  it("keeps the note and says nothing was posted when the server refuses", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const acId = sendNovaCase();
    await post(acId);
    await server.refuse(0);

    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      "Can't reach the server. Check your connection and try again.",
      expect.anything(),
    );
    expect(
      screen.getByRole("textbox", { name: "What did you fix?" }),
    ).toHaveValue("Released the stuck profiles.");
  });
});
