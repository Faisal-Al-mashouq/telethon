import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { IncidentsScreen } from "./IncidentsScreen";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => {
  resetNav();
  nav.pathname = "/en/incidents";
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

describe("IncidentsScreen", () => {
  it("sits in the same page column as the scorecard", () => {
    renderIn("en", <IncidentsScreen />);
    expect(
      screen
        .getByRole("heading", { level: 1, name: "Incidents" })
        .closest("[data-page-container]"),
    ).not.toBeNull();
  });

  it("lists each incident with its customers, owner, stage and clock", () => {
    renderIn("en", <IncidentsScreen />);
    const rows = within(
      screen.getByRole("table", { name: "Incidents" }),
    ).getAllByRole("row");
    expect(rows).toHaveLength(2);
    const row = rows[1];
    expect(row).toHaveTextContent("Activation stuck at provisioning");
    expect(row).toHaveTextContent("INC-0409");
    expect(row).toHaveTextContent("3");
    expect(row).toHaveTextContent("Rawabi Connect");
    // Confidence lives on the incident page; the list only marks the owner as AI's call.
    expect(
      within(row).getByRole("img", { name: /^Written by AI$/ }),
    ).toBeInTheDocument();
    expect(row).not.toHaveTextContent("%");
    expect(row).toHaveTextContent("Needs review");
    expect(row).toHaveTextContent("Review");
    expect(
      within(row).getByRole("link", { name: /Activation stuck/ }),
    ).toHaveAttribute("href", "/en/incidents/INC-0409");
  });

  it("puts a new, more urgent incident first and opens it from the row", async () => {
    useDemo.getState().spawn(20, 5);
    renderIn("en", <IncidentsScreen />);
    const rows = within(
      screen.getByRole("table", { name: "Incidents" }),
    ).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("Activation stuck at provisioning");
    expect(rows[2]).toHaveTextContent("eSIM");
    expect(rows[2]).toHaveTextContent("20");
    await userEvent.click(within(rows[2]).getByText("Nova Mobile"));
    expect(nav.push).toHaveBeenCalledWith(
      expect.stringMatching(/^\/en\/incidents\/INC-\d+$/),
    );
  });

  it("formats large customer counts", () => {
    useDemo.setState((s) => {
      const incident = s.data.incidents["INC-0409"];
      const lead = s.data.cases[incident.caseIds[0]];
      const cases = { ...s.data.cases };
      const extra = Array.from(
        { length: 1_234 - incident.caseIds.length },
        (_, i) => `CR-9${String(i).padStart(4, "0")}`,
      );
      for (const id of extra) cases[id] = { ...lead, id };
      return {
        data: {
          ...s.data,
          cases,
          incidents: {
            ...s.data.incidents,
            "INC-0409": {
              ...incident,
              caseIds: [...incident.caseIds, ...extra],
            },
          },
        },
      };
    });
    renderIn("en", <IncidentsScreen />);
    const row = within(
      screen.getByRole("table", { name: "Incidents" }),
    ).getAllByRole("row")[1];
    expect(within(row).getAllByRole("cell")[1]).toHaveTextContent(/^1,234$/);
  });

  it("shows the empty state when there are no incidents", () => {
    useDemo.setState((s) => ({ data: { ...s.data, incidents: {} } }));
    renderIn("ar", <IncidentsScreen />);
    expect(screen.getByText("لا حوادث بعد")).toBeInTheDocument();
  });

  it("keeps the empty state to one line, with Sentinel's week still below it", () => {
    useDemo.setState((s) => ({ data: { ...s.data, incidents: {} } }));
    renderIn("en", <IncidentsScreen />);
    expect(screen.getByRole("status")).toHaveTextContent("No incidents yet");
    expect(
      screen.getByRole("heading", { name: "Found by Sentinel · last 7 days" }),
    ).toBeInTheDocument();
  });

  it("adds what Sentinel found in the last seven days, apart from the relay incidents", () => {
    renderIn("en", <IncidentsScreen />);
    expect(
      screen.getByRole("heading", { name: "Found by Sentinel · last 7 days" }),
    ).toBeInTheDocument();
    const sentinel = screen.getByRole("table", {
      name: "Incidents Sentinel caught in the last 7 days, newest first",
    });
    expect(within(sentinel).getAllByRole("row")).toHaveLength(9);
    // Without Sentinel to ask, the value uses the deck's SAR 6.59 per contact, as the backend does.
    const value = screen.getByText("Value protected", { selector: "dt" });
    expect(value.parentElement!.querySelector("dd")).toHaveTextContent(
      "SAR 1,298",
    );
    expect(screen.getByRole("link", { name: "Open Sentinel" })).toHaveAttribute(
      "href",
      "/en/sentinel",
    );
    // The relay table still lists only the relay's own incident.
    expect(
      within(screen.getByRole("table", { name: "Incidents" })).getAllByRole(
        "row",
      ),
    ).toHaveLength(2);
  });

  it("shows the Sentinel section in Arabic", () => {
    renderIn("ar", <IncidentsScreen />);
    expect(
      screen.getByRole("heading", { name: "لقطها الحارس · آخر 7 أيام" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "افتح الحارس" })).toHaveAttribute(
      "href",
      "/ar/sentinel",
    );
  });

  it("shows loading and error states", () => {
    nav.search = "state=loading";
    const { unmount } = renderIn("en", <IncidentsScreen />);
    expect(
      screen.getByRole("status", { name: "Loading…" }),
    ).toBeInTheDocument();
    unmount();
    nav.search = "state=error";
    renderIn("en", <IncidentsScreen />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});
