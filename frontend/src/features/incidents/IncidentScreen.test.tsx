import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { IncidentScreen } from "./IncidentScreen";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => {
  resetNav();
  nav.pathname = "/en/incidents/INC-0409";
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

describe("IncidentScreen", () => {
  it("sits in the shared page column and keeps L1's confidence", () => {
    renderIn("en", <IncidentScreen id="INC-0409" />);
    expect(
      screen
        .getByRole("heading", { level: 1 })
        .closest("[data-page-container]"),
    ).not.toBeNull();
    expect(
      screen.getAllByRole("img", { name: /^Written by AI, \d+% confidence$/ })
        .length,
    ).toBeGreaterThan(0);
  });

  it("puts the root cause first, then the owner, timeline, customers and updates", () => {
    renderIn("en", <IncidentScreen id="INC-0409" />);
    const headings = [
      ...screen.getAllByRole("heading", { level: 1 }),
      ...screen.getAllByRole("heading", { level: 2 }),
    ]
      .sort((a, b) =>
        a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
          ? -1
          : 1,
      )
      .map((h) => h.textContent);
    expect(headings).toEqual([
      "Activation stuck at provisioning",
      "L1 verdict",
      "Affected customers",
      "Customer updates",
      "Fix owner",
      "Timeline",
    ]);
    expect(screen.getByText("Waiting for L2 approval")).toBeInTheDocument();
  });

  it("follows the story as the reviewer approves in the console", () => {
    renderIn("en", <IncidentScreen id="INC-0409" />);
    useDemo.getState().approve("CR-24818");
    return screen.findByText("Sent to 3 customers").then((el) => {
      expect(el).toBeInTheDocument();
      expect(screen.getAllByText("Layla Al-Qahtani").length).toBeGreaterThan(0);
    });
  });

  it("shows the storefront between the owner and the timeline once an approval pauses a listing", async () => {
    useDemo.getState().spawn(3, 5);
    const incident = Object.values(useDemo.getState().data.incidents).find(
      (i) => i.scenarioId === 5,
    )!;
    renderIn("en", <IncidentScreen id={incident.id} />);
    expect(
      screen.queryByRole("heading", { name: "Storefront" }),
    ).not.toBeInTheDocument();
    useDemo.getState().approve(incident.caseIds[0]);
    const storefront = await screen.findByRole("region", {
      name: "Storefront",
    });
    expect(storefront).toHaveTextContent("Nova 5G Unlimited eSIM");
    expect(storefront.querySelector("[data-tone]")).toHaveTextContent("Paused");
    const asideHeadings = screen
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent)
      .filter((text) =>
        ["Fix owner", "Storefront", "Timeline"].includes(text ?? ""),
      );
    expect(asideHeadings).toEqual(["Fix owner", "Storefront", "Timeline"]);
  });

  it("treats an unknown owner as a decision for a human", () => {
    useDemo.getState().spawn(2, 3);
    const id = Object.values(useDemo.getState().data.incidents).find(
      (i) => i.scenarioId === 3,
    )!.id;
    renderIn("en", <IncidentScreen id={id} />);
    expect(
      screen.getByText("L1 couldn't tell who owns this"),
    ).toBeInTheDocument();
    expect(screen.getByText("No owner yet")).toBeInTheDocument();
  });

  it("warns when L1's confidence is low", () => {
    useDemo.getState().spawn(1, 6);
    const id = Object.values(useDemo.getState().data.incidents).find(
      (i) => i.scenarioId === 6,
    )!.id;
    renderIn("en", <IncidentScreen id={id} />);
    expect(
      screen.getByText("L1 is unsure. Check the evidence before approving."),
    ).toBeInTheDocument();
  });

  it("says when the incident doesn't exist", () => {
    renderIn("en", <IncidentScreen id="INC-9999" />);
    expect(screen.getByText("No incident called INC-9999")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All incidents" })).toHaveAttribute(
      "href",
      "/en/incidents",
    );
  });

  it("shows a loading skeleton until the demo is loaded", () => {
    useDemo.setState({ ready: false });
    renderIn("en", <IncidentScreen id="INC-0409" />);
    expect(
      screen.getByRole("status", { name: "Loading…" }),
    ).toBeInTheDocument();
  });

  it("shows the error state with a retry", () => {
    nav.search = "state=error";
    renderIn("ar", <IncidentScreen id="INC-0409" />);
    expect(screen.getByRole("alert")).toHaveTextContent("حاول مجددًا");
  });

  it("shows the empty state when forced", () => {
    nav.search = "state=empty";
    renderIn("en", <IncidentScreen id="INC-0409" />);
    expect(screen.getByText("No incidents yet")).toBeInTheDocument();
  });
});
