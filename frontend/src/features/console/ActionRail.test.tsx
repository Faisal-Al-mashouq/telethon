import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNow } from "@/store/clock";
import { configureDemoBackend, useDemo } from "@/store/demo";
import { pendingBackend } from "@/test/pendingBackend";
import { renderIn } from "@/test/render";
import { ActionRail } from "./ActionRail";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

beforeEach(() => {
  vi.mocked(toast).mockClear();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
  useDemo.getState().reset();
  useDemo.setState({ ready: true, shortcuts: true });
});

function Live({ id }: { id: string }) {
  const data = useDemo((s) => s.data);
  const now = useNow();
  return <ActionRail data={data} kase={data.cases[id]} now={now} />;
}

describe("ActionRail", () => {
  it("says nothing leaves Soob without a person approving it", () => {
    renderIn("en", <Live id="CR-24818" />);
    expect(
      screen.getByText("Nothing leaves Soob until a person approves it."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Sends the case and evidence to Rawabi Connect, then tells 3 customers/,
      ),
    ).toBeInTheDocument();
  });

  it("approves in one click and shows where the case went", async () => {
    renderIn("en", <Live id="CR-24818" />);
    await userEvent.click(
      screen.getByRole("button", { name: /Approve and send/ }),
    );
    expect(useDemo.getState().data.cases["CR-24818"].stage).toBe("with_owner");
    expect(screen.getByText("Approved and sent")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open incident" })).toHaveAttribute(
      "href",
      "/en/incidents/INC-0409",
    );
    expect(screen.getByText("Layla Al-Qahtani")).toBeInTheDocument();
  });

  it("says before approving that it also pauses the failing listing, then that it did", async () => {
    useDemo.getState().spawn(3, 5);
    const { incidents } = useDemo.getState().data;
    const lead = Object.values(incidents).find((i) => i.scenarioId === 5)!
      .caseIds[0];
    renderIn("en", <Live id={lead} />);
    expect(
      screen.getByText(
        "Also pauses Nova 5G Unlimited eSIM on Soob until an install confirms the fix.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: /Approve and send/ }),
    );
    const outcome = screen.getByRole("status");
    expect(outcome).toHaveTextContent("Approved and sent");
    expect(outcome).toHaveTextContent("Nova 5G Unlimited eSIM");
    expect(outcome).toHaveTextContent(/Paused on Soob since \d\d:\d\d/);
  });

  it("pauses no listing for an aggregator the comparison doesn't show failing", async () => {
    renderIn("en", <Live id="CR-24818" />);
    expect(screen.queryByText(/Also pauses/)).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: /Approve and send/ }),
    );
    expect(screen.getByText("Approved and sent")).toBeInTheDocument();
    expect(screen.queryByText(/Paused on Soob/)).not.toBeInTheDocument();
  });

  it("doesn't link into the aggregator's portal: that is their own app", async () => {
    renderIn("en", <Live id="CR-24818" />);
    await userEvent.click(
      screen.getByRole("button", { name: /Approve and send/ }),
    );
    expect(
      useDemo.getState().data.cases["CR-24818"].aggregatorCaseId,
    ).toBeDefined();
    expect(
      screen.getAllByRole("link").map((a) => a.getAttribute("href")),
    ).toEqual(["/en/incidents/INC-0409"]);
  });

  it("puts focus on the owner choice when the edit form opens", async () => {
    renderIn("en", <Live id="CR-24814" />);
    await userEvent.click(screen.getByRole("button", { name: /Edit verdict/ }));
    expect(screen.getByRole("radio", { name: "Aggregator" })).toHaveFocus();
  });

  it("blocks approval until a person sets an unknown owner", async () => {
    renderIn("en", <Live id="CR-24829" />);
    expect(
      screen.getByRole("button", { name: /Approve and send/ }),
    ).toBeDisabled();
    expect(screen.getByText("Set the fault owner first")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Edit verdict/ }));
    await userEvent.click(screen.getByRole("radio", { name: "Soob" }));
    await userEvent.click(screen.getByRole("button", { name: "Save verdict" }));
    expect(useDemo.getState().data.cases["CR-24829"].verdict.owner).toBe(
      "soob",
    );
    expect(
      screen.getByRole("button", { name: /Approve and send/ }),
    ).toBeEnabled();
  });

  it("needs a reason to reject", async () => {
    renderIn("en", <Live id="CR-24811" />);
    await userEvent.click(screen.getByRole("button", { name: /^Reject/ }));
    await userEvent.click(
      screen.getByRole("button", { name: "Reject verdict" }),
    );
    expect(
      screen.getByText("Add a reason, so L1 can learn from it."),
    ).toBeInTheDocument();
    expect(useDemo.getState().data.cases["CR-24811"].stage).toBe("review");
    await userEvent.type(
      screen.getByLabelText("Why is the verdict wrong?"),
      "Retry succeeded",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Reject verdict" }),
    );
    expect(useDemo.getState().data.cases["CR-24811"].stage).toBe("rejected");
    expect(screen.getByText("Verdict rejected")).toBeInTheDocument();
  });

  it("reassigns to another person or team", async () => {
    renderIn("en", <Live id="CR-24811" />);
    await userEvent.click(screen.getByRole("button", { name: /^Reassign/ }));
    await userEvent.selectOptions(
      screen.getByLabelText("Reassign to"),
      "majed",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Reassign case" }),
    );
    expect(useDemo.getState().data.cases["CR-24811"].assignee).toBe("majed");
  });

  it("approves from the keyboard only on a second A, so a stray key can't send a case", async () => {
    renderIn("en", <Live id="CR-24811" />);
    await act(async () => {
      await userEvent.keyboard("a");
    });
    expect(useDemo.getState().data.cases["CR-24811"].stage).toBe("review");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Press A again to approve and send",
    );
    await act(async () => {
      await userEvent.keyboard("a");
    });
    expect(useDemo.getState().data.cases["CR-24811"].stage).toBe("with_owner");
  });

  it("never approves while A is held down, only on a second deliberate press", () => {
    renderIn("en", <Live id="CR-24811" />);
    act(() => {
      fireEvent.keyDown(window, { key: "a", code: "KeyA" });
    });
    for (let i = 0; i < 6; i++)
      act(() => {
        fireEvent.keyDown(window, { key: "a", code: "KeyA", repeat: true });
      });
    expect(useDemo.getState().data.cases["CR-24811"].stage).toBe("review");
  });

  it("opens Reassign with G while L1 is still investigating, as the button does", () => {
    const { data } = useDemo.getState();
    useDemo.setState({
      data: {
        ...data,
        cases: {
          ...data.cases,
          "CR-24826": {
            ...data.cases["CR-24826"],
            stage: "investigating",
            investigationStartedAt: Date.now() + 3_600_000,
          },
        },
      },
    });
    renderIn("en", <Live id="CR-24826" />);
    act(() => {
      fireEvent.keyDown(window, { key: "g", code: "KeyG" });
    });
    expect(
      screen.getByRole("button", { name: /Reassign/, expanded: true }),
    ).toBeInTheDocument();
  });

  it("leaves Escape alone when the reviewer is working elsewhere on the screen", async () => {
    renderIn(
      "en",
      <>
        <button type="button">Queue</button>
        <Live id="CR-24811" />
      </>,
    );
    await userEvent.click(screen.getByRole("button", { name: /Edit verdict/ }));
    const outside = screen.getByRole("button", { name: "Queue" });
    outside.focus();
    await userEvent.keyboard("{Escape}");
    expect(outside).toHaveFocus();
  });

  it("disarms a keyboard approval on Escape", async () => {
    renderIn("en", <Live id="CR-24811" />);
    await act(async () => {
      await userEvent.keyboard("a{Escape}a");
    });
    expect(useDemo.getState().data.cases["CR-24811"].stage).toBe("review");
  });

  it("folds the customer messages away until the reviewer opens them", () => {
    renderIn("en", <Live id="CR-24818" />);
    const preview = screen.getByRole("figure", {
      name: "What customers will read",
    });
    const fold = preview.closest("details");
    expect(fold).not.toBeNull();
    expect(fold).not.toHaveAttribute("open");
  });

  it("shows what the customer will be told, and follows an edit to the owner", async () => {
    renderIn("en", <Live id="CR-24814" />);
    const preview = screen.getByRole("figure", {
      name: "What customers will read",
    });
    expect(preview).toHaveTextContent(/Sahab Telecom's side/);
    await userEvent.click(screen.getByRole("button", { name: /Edit verdict/ }));
    await userEvent.click(screen.getByRole("radio", { name: "Soob" }));
    await userEvent.click(screen.getByRole("button", { name: "Save verdict" }));
    expect(
      screen.getByRole("figure", { name: "What customers will read" }),
    ).not.toHaveTextContent(/Sahab/);
  });

  it("lets a person close a Soob-owned case once the team fixes it", async () => {
    renderIn("en", <Live id="CR-24811" />);
    await userEvent.click(
      screen.getByRole("button", { name: /Approve and send/ }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Mark fixed and tell customers" }),
    );
    const c = useDemo.getState().data.cases["CR-24811"];
    expect(c.stage).toBe("fixed");
    expect(c.actions.at(-1)).toMatchObject({ kind: "fix_posted", by: "layla" });
  });

  it("says a customer-side fix goes to the customer, not a partner", () => {
    renderIn("en", <Live id="CR-24827" />);
    expect(
      screen.getByText(
        /Sends 1 customer the steps to fix it on their side\. Nothing goes to a partner\./,
      ),
    ).toBeInTheDocument();
  });

  it("closes a customer-side case once the customer confirms the fix worked", async () => {
    renderIn("en", <Live id="CR-24827" />);
    await userEvent.click(
      screen.getByRole("button", { name: /Approve and send/ }),
    );
    expect(toast.success).toHaveBeenCalledWith(
      "Approved. Fix steps sent to the customer.",
    );
    expect(screen.getByText("Customer")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Customer confirmed it works" }),
    );
    const c = useDemo.getState().data.cases["CR-24827"];
    expect(c.stage).toBe("fixed");
    expect(c.actions.at(-1)).toMatchObject({ kind: "fix_posted", by: "layla" });
  });

  it("lets the reviewer put the fault on the customer's side", async () => {
    renderIn("en", <Live id="CR-24814" />);
    await userEvent.click(screen.getByRole("button", { name: /Edit verdict/ }));
    await userEvent.click(screen.getByRole("radio", { name: "Customer" }));
    await userEvent.click(screen.getByRole("button", { name: "Save verdict" }));
    const { verdict } = useDemo.getState().data.cases["CR-24814"];
    expect(verdict.owner).toBe("customer");
    expect(verdict.aggregatorId).toBeUndefined();
  });

  it("shows whose approval covered a case that joined after it", () => {
    const { data } = useDemo.getState();
    const c = data.cases["CR-24811"];
    useDemo.setState({
      data: {
        ...data,
        cases: {
          ...data.cases,
          "CR-24811": {
            ...c,
            stage: "with_owner",
            actions: [
              {
                kind: "covered",
                by: "layla",
                at: c.openedAt,
                note: "INC-0409",
              },
            ],
          },
        },
      },
    });
    renderIn("en", <Live id="CR-24811" />);
    const activity = screen.getByRole("list", { name: "Activity" });
    expect(
      within(activity).getByText(/Covered by the approval of/),
    ).toHaveTextContent("INC-0409");
    expect(within(activity).getByText("Layla Al-Qahtani")).toBeInTheDocument();
  });

  it("returns focus to the button that opened a panel when it closes", async () => {
    renderIn("en", <Live id="CR-24811" />);
    const edit = screen.getByRole("button", { name: /Edit verdict/ });
    await userEvent.click(edit);
    await userEvent.keyboard("{Escape}");
    expect(edit).toHaveFocus();
    const reassign = screen.getByRole("button", { name: /Reassign/ });
    await userEvent.click(reassign);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(reassign).toHaveFocus();
  });

  it("reads shortcuts by key position, so they work on an Arabic layout", () => {
    renderIn("ar", <Live id="CR-24811" />);
    act(() => {
      fireEvent.keyDown(window, { key: "ش", code: "KeyA" });
    });
    act(() => {
      fireEvent.keyDown(window, { key: "ش", code: "KeyA" });
    });
    expect(useDemo.getState().data.cases["CR-24811"].stage).toBe("with_owner");
  });

  it("moves focus to the outcome after approving from the keyboard", async () => {
    renderIn("en", <Live id="CR-24818" />);
    screen.getByRole("button", { name: /Approve and send/ }).focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByText("Approved and sent")).toHaveFocus();
  });

  it("moves focus to the outcome after a rejection", async () => {
    renderIn("en", <Live id="CR-24811" />);
    await userEvent.click(screen.getByRole("button", { name: /^Reject/ }));
    await userEvent.type(
      screen.getByLabelText("Why is the verdict wrong?"),
      "Retry succeeded",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Reject verdict" }),
    );
    expect(screen.getByText("Verdict rejected")).toHaveFocus();
  });

  it("moves focus to the outcome after marking a Soob case fixed", async () => {
    renderIn("en", <Live id="CR-24811" />);
    await userEvent.click(
      screen.getByRole("button", { name: /Approve and send/ }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Mark fixed and tell customers" }),
    );
    expect(screen.getByText(/^Fixed/)).toHaveFocus();
  });

  it("previews the fixed message too, so the reviewer sees both updates", () => {
    renderIn("en", <Live id="CR-24814" />);
    const preview = screen.getByRole("figure", {
      name: "What customers will read",
    });
    expect(within(preview).getByText("Now")).toBeInTheDocument();
    expect(within(preview).getByText("When it's fixed")).toBeInTheDocument();
  });

  it("doesn't log an edit when nothing changed", async () => {
    renderIn("en", <Live id="CR-24814" />);
    await userEvent.click(screen.getByRole("button", { name: /Edit verdict/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save verdict" }));
    const c = useDemo.getState().data.cases["CR-24814"];
    expect(c.verdictEditedBy).toBeUndefined();
    expect(c.actions.some((a) => a.kind === "edited")).toBe(false);
  });

  it("stops the description and the reject reason at the server's 2000-character limit", async () => {
    renderIn("en", <Live id="CR-24814" />);
    await userEvent.click(screen.getByRole("button", { name: /Edit verdict/ }));
    expect(screen.getByLabelText(/description/i)).toHaveAttribute(
      "maxlength",
      "2000",
    );
    await userEvent.click(screen.getByRole("button", { name: /^Cancel/ }));
    await userEvent.click(screen.getByRole("button", { name: /^Reject/ }));
    expect(screen.getByLabelText("Why is the verdict wrong?")).toHaveAttribute(
      "maxlength",
      "2000",
    );
  });

  it("asks for a description instead of sending an empty one", async () => {
    renderIn("en", <Live id="CR-24814" />);
    await userEvent.click(screen.getByRole("button", { name: /Edit verdict/ }));
    await userEvent.clear(screen.getByLabelText(/description/i));
    await userEvent.click(screen.getByRole("button", { name: "Save verdict" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Describe the fault");
    expect(
      useDemo.getState().data.cases["CR-24814"].verdictEditedBy,
    ).toBeUndefined();
  });

  it("shows the outcome at once after a decision, since decisions are often made from the keyboard", async () => {
    renderIn("en", <Live id="CR-24818" />);
    await act(async () => {
      await userEvent.keyboard("aa");
    });
    expect(screen.getByRole("status").className).not.toMatch(/animate-/);
  });
});

describe("ActionRail, local mode", () => {
  it("confirms a rejection and a reassignment at once", async () => {
    renderIn("en", <Live id="CR-24811" />);
    await userEvent.click(screen.getByRole("button", { name: /^Reassign/ }));
    await userEvent.click(
      screen.getByRole("button", { name: "Reassign case" }),
    );
    expect(toast).toHaveBeenCalledWith(
      expect.stringMatching(/^Reassigned to /),
    );

    await userEvent.click(screen.getByRole("button", { name: /^Reject/ }));
    await userEvent.type(
      screen.getByLabelText("Why is the verdict wrong?"),
      "Retry succeeded",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Reject verdict" }),
    );
    expect(toast).toHaveBeenCalledWith("Verdict rejected");
  });
});

describe("ActionRail, against the backend", () => {
  let server: ReturnType<typeof pendingBackend>;
  beforeEach(() => {
    server = pendingBackend();
    configureDemoBackend(server.api);
  });
  afterEach(() => {
    configureDemoBackend(undefined);
    vi.restoreAllMocks();
  });

  it("confirms an approval only once the server has applied it", async () => {
    renderIn("en", <Live id="CR-24818" />);
    await userEvent.click(
      screen.getByRole("button", { name: /Approve and send/ }),
    );
    expect(server.sent).toEqual([{ type: "approve", caseId: "CR-24818" }]);
    expect(toast.success).not.toHaveBeenCalled();

    await server.confirm();
    expect(toast.success).toHaveBeenCalledWith(
      "Approved. Sent to Rawabi Connect.",
    );
    expect(screen.getByText("Approved and sent")).toBeInTheDocument();
  });

  it("never says an approval worked when the server refuses it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderIn("en", <Live id="CR-24818" />);
    await userEvent.click(
      screen.getByRole("button", { name: /Approve and send/ }),
    );
    await server.refuse(409, "Case CR-24818 is not in review");

    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      "Someone already changed this. Check the latest and try again.",
      expect.anything(),
    );
  });

  it("confirms an edit, a rejection and a reassignment only after the server", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderIn("en", <Live id="CR-24811" />);

    await userEvent.click(screen.getByRole("button", { name: /Edit verdict/ }));
    await userEvent.click(screen.getByRole("radio", { name: "Customer" }));
    await userEvent.click(screen.getByRole("button", { name: "Save verdict" }));
    expect(toast.success).not.toHaveBeenCalled();
    await server.confirm();
    expect(toast.success).toHaveBeenCalledWith("Verdict updated");

    await userEvent.click(screen.getByRole("button", { name: /^Reassign/ }));
    await userEvent.click(
      screen.getByRole("button", { name: "Reassign case" }),
    );
    expect(toast).not.toHaveBeenCalled();
    await server.refuse(500);
    expect(toast).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: /^Reject/ }));
    await userEvent.type(
      screen.getByLabelText("Why is the verdict wrong?"),
      "Retry succeeded",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Reject verdict" }),
    );
    expect(toast).not.toHaveBeenCalled();
    await server.confirm();
    expect(toast).toHaveBeenCalledWith("Verdict rejected");
  });

  it("holds the approve button while the server decides, so a double click sends one approval", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderIn("en", <Live id="CR-24818" />);
    const approve = screen.getByRole("button", { name: /Approve and send/ });
    await userEvent.click(approve);
    expect(approve).toBeDisabled();
    await userEvent.click(approve);
    act(() => {
      fireEvent.keyDown(window, { key: "a", code: "KeyA" });
      fireEvent.keyDown(window, { key: "a", code: "KeyA" });
    });
    expect(server.sent).toHaveLength(1);

    // A refusal hands the button back so the reviewer can act again.
    await server.refuse(500);
    expect(approve).toBeEnabled();
  });

  it("holds the mark-fixed button while the server decides", async () => {
    renderIn("en", <Live id="CR-24811" />);
    await userEvent.click(
      screen.getByRole("button", { name: /Approve and send/ }),
    );
    await server.confirm();
    const fixed = screen.getByRole("button", {
      name: "Mark fixed and tell customers",
    });
    await userEvent.click(fixed);
    expect(fixed).toBeDisabled();
    await userEvent.click(fixed);
    expect(server.sent.filter((c) => c.type === "markFixed")).toHaveLength(1);

    vi.spyOn(console, "error").mockImplementation(() => {});
    await server.refuse(500);
    expect(fixed).toBeEnabled();
  });

  it("says a case is fixed only once the server agrees", async () => {
    renderIn("en", <Live id="CR-24811" />);
    await userEvent.click(
      screen.getByRole("button", { name: /Approve and send/ }),
    );
    await server.confirm();
    await userEvent.click(
      screen.getByRole("button", { name: "Mark fixed and tell customers" }),
    );
    expect(toast.success).not.toHaveBeenCalledWith(
      "Marked fixed. Customers told.",
    );
    await server.confirm();
    expect(toast.success).toHaveBeenCalledWith("Marked fixed. Customers told.");
  });
});

describe("ActionRail shortcuts switch", () => {
  it("ignores letter shortcuts when the reviewer turned them off", async () => {
    useDemo.getState().setShortcuts(false);
    renderIn("en", <Live id="CR-24811" />);
    await act(async () => {
      await userEvent.keyboard("aae");
    });
    expect(useDemo.getState().data.cases["CR-24811"].stage).toBe("review");
    expect(
      screen.getByRole("button", { name: /Edit/, expanded: false }),
    ).toBeInTheDocument();
    expect(screen.queryByText("A")).not.toBeInTheDocument();
  });

  it("lets the reviewer turn letter shortcuts off from the rail", async () => {
    renderIn("en", <Live id="CR-24811" />);
    const toggle = screen.getByRole("switch", { name: "Keyboard shortcuts" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await userEvent.click(toggle);
    expect(useDemo.getState().shortcuts).toBe(false);
    expect(screen.getByRole("button", { name: /Approve/ })).not.toHaveAttribute(
      "aria-keyshortcuts",
    );
  });
});
