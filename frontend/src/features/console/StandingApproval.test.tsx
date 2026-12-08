import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { approve, spawnCustomers, tick, triggerScenario } from "@/data/engine";
import { useDemo } from "@/store/demo";
import { renderIn } from "@/test/render";
import { StandingApproval } from "./StandingApproval";

beforeEach(() => {
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

/** Two Nova eSIM reports grouped and approved, then `late` more that join under that approval. */
function approvedIncident(late = 0) {
  const start = useDemo.getState().data;
  const t0 = start.demoStartedAt;
  let d = triggerScenario(start, 5, t0);
  d = triggerScenario(d, 5, t0 + 1000);
  d = tick(d, t0 + 30_000);
  const caseId = Object.values(d.cases).find(
    (c) => c.openedAt === t0 && c.scenarioId === 5,
  )!.id;
  d = approve(d, caseId, "layla", t0 + 31_000);
  if (late) d = spawnCustomers(d, late, 5, t0 + 60_000);
  useDemo.setState({ data: d });
  return { caseId, incidentId: d.cases[caseId].incidentId! };
}

/** Re-reads the case from the store, as the screen does. */
function Harness({ id }: { id: string }) {
  const data = useDemo((s) => s.data);
  return <StandingApproval data={data} kase={data.cases[id]} />;
}

describe("StandingApproval", () => {
  it("says how many later reports went to the owner without a second review", () => {
    const { caseId, incidentId } = approvedIncident(3);
    renderIn("en", <Harness id={caseId} />);
    const box = screen
      .getByRole("heading", { name: "Standing approval" })
      .closest("section")!;
    expect(box).toHaveTextContent(incidentId);
    expect(box).toHaveTextContent("Layla Al-Qahtani");
    expect(box).toHaveTextContent(
      "the aggregator, the product and the failure state all match",
    );
    expect(box).toHaveTextContent("Joined this way so far: 3");
  });

  it("lets the reviewer stop it, and then says who did", async () => {
    const { caseId, incidentId } = approvedIncident(1);
    renderIn("en", <Harness id={caseId} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Stop auto-join" }),
    );
    expect(
      useDemo.getState().data.incidents[incidentId].autoJoinStopped,
    ).toMatchObject({ by: "layla" });
    expect(
      screen.queryByRole("button", { name: "Stop auto-join" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      /Auto-join stopped by Layla Al-Qahtani at .+\. Later reports of this fault wait for review\./,
    );
  });

  it("shows nothing for a case that isn't on an approved incident", () => {
    const start = useDemo.getState().data;
    const d = tick(
      triggerScenario(start, 5, start.demoStartedAt),
      start.demoStartedAt + 30_000,
    );
    const lone = Object.values(d.cases).find(
      (c) => c.openedAt === start.demoStartedAt && c.scenarioId === 5,
    )!;
    useDemo.setState({ data: d });
    const { container } = renderIn("en", <Harness id={lone.id} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("reads in Arabic", () => {
    const { caseId } = approvedIncident(1);
    renderIn("ar", <Harness id={caseId} />);
    expect(
      screen.getByRole("heading", { name: "اعتماد سارٍ" }),
    ).toBeInTheDocument();
  });
});
