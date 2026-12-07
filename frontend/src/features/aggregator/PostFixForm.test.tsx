import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { approve, tick, triggerScenario } from "@/data/engine";
import { useDemo } from "@/store/demo";
import { renderIn } from "@/test/render";
import { PostFixForm } from "./PostFixForm";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  vi.mocked(toast.success).mockReset();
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
