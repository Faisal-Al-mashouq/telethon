import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { approve, postFix, tick, triggerScenario } from "@/data/engine";
import { useDemo } from "@/store/demo";
import { renderIn } from "@/test/render";
import { ReturnCaseForm } from "./ReturnCaseForm";

beforeEach(() => {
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
  return { acId: d.cases[caseId].aggregatorCaseId!, caseId };
}

/** Re-reads the case from the store, as the screen does. */
function Harness({ id }: { id: string }) {
  const ac = useDemo((s) => s.data.aggregatorCases[id]);
  return <ReturnCaseForm ac={ac} />;
}

const REASON = "Why isn't this yours?";

describe("ReturnCaseForm", () => {
  it("stays folded until someone opens it", () => {
    const { acId } = sendNovaCase();
    renderIn("en", <Harness id={acId} />);
    expect(
      screen.getByText("Not your fault?").closest("details"),
    ).not.toHaveAttribute("open");
  });

  it("asks for a reason before returning the case", async () => {
    const { acId } = sendNovaCase();
    renderIn("en", <Harness id={acId} />);
    await userEvent.click(screen.getByText("Not your fault?"));
    await userEvent.click(
      screen.getByRole("button", { name: "Return to Soob" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Give a reason before you return it.",
    );
    expect(screen.getByRole("textbox", { name: REASON })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(useDemo.getState().data.aggregatorCases[acId].status).toBe("new");
  });

  it("returns the case to Soob's reviewer with the reason", async () => {
    const { acId, caseId } = sendNovaCase();
    renderIn("en", <Harness id={acId} />);
    await userEvent.click(screen.getByText("Not your fault?"));
    await userEvent.type(
      screen.getByRole("textbox", { name: REASON }),
      "  These profiles were released at 09:35.  ",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Return to Soob" }),
    );
    const { data } = useDemo.getState();
    expect(data.aggregatorCases[acId].status).toBe("returned");
    expect(data.aggregatorCases[acId].thread.at(-1)).toMatchObject({
      kind: "returned",
      author: "nova-ops",
      body: { en: "These profiles were released at 09:35." },
    });
    expect(data.cases[caseId].stage).toBe("review");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Returned to Soob. A Soob reviewer has your reason",
    );
    expect(
      screen.queryByRole("button", { name: "Return to Soob" }),
    ).not.toBeInTheDocument();
  });

  it("is gone once the case is fixed", () => {
    const { acId } = sendNovaCase();
    const d = useDemo.getState().data;
    useDemo.setState({
      data: postFix(d, acId, { by: "nova-ops", note: "done" }, d.demoStartedAt),
    });
    const { container } = renderIn("en", <Harness id={acId} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("reads in Arabic", () => {
    const { acId } = sendNovaCase();
    renderIn("ar", <Harness id={acId} />);
    expect(screen.getByText("ليس العطل من جهتكم؟")).toBeInTheDocument();
  });
});
