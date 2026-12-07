import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { maskName, maskPhone } from "@/lib/mask";
import { useDemo } from "@/store/demo";
import { renderIn } from "@/test/render";
import { AffectedCustomers } from "./AffectedCustomers";
import { MIN, T0, novaApproved, novaInReview, seeded } from "./__tests__/world";

beforeEach(() => {
  useDemo.getState().reset();
});

function Live({ id }: { id: string }) {
  const data = useDemo((s) => s.data);
  return (
    <AffectedCustomers data={data} incident={data.incidents[id]} now={T0} />
  );
}

describe("AffectedCustomers", () => {
  it("lists every customer with masked personal data", () => {
    const d = seeded();
    renderIn(
      "en",
      <AffectedCustomers
        data={d}
        incident={d.incidents["INC-0409"]}
        now={T0}
      />,
    );
    const table = screen.getByRole("table", {
      name: "Customers in this incident",
    });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(4);
    const first = d.customers[d.cases["CR-24818"].customerId];
    expect(screen.queryByText(first.name.en)).not.toBeInTheDocument();
    expect(
      within(rows[1]).getByText(maskName(first.name.en)),
    ).toBeInTheDocument();
    expect(
      within(rows[1]).getByText(maskPhone(first.phone)),
    ).toBeInTheDocument();
    expect(within(rows[1]).getByText("CR-24818")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Not sent")).toBeInTheDocument();
  });

  it("handles a large incident and shows who has been told", () => {
    const { d, incident } = novaApproved(25);
    renderIn(
      "en",
      <AffectedCustomers data={d} incident={incident} now={T0 + 3 * MIN} />,
    );
    expect(screen.getAllByRole("row")).toHaveLength(26);
    expect(screen.getAllByText("Cause sent")).toHaveLength(25);
    expect(screen.getAllByText("With owner")).toHaveLength(25);
  });

  it("reveals a customer only on request, and logs who did it", async () => {
    renderIn("en", <Live id="INC-0409" />);
    const d = useDemo.getState().data;
    const name = d.customers[d.cases["CR-24818"].customerId].name.en;
    const rows = screen.getAllByRole("row");
    await userEvent.click(
      within(rows[1]).getAllByRole("button", { name: /Reveal/ })[0],
    );
    expect(screen.getByText(name)).toBeInTheDocument();
    expect(
      useDemo.getState().data.cases["CR-24818"].actions.at(-1),
    ).toMatchObject({ kind: "revealed", by: "layla" });
  });

  it("names languages in Arabic", () => {
    const { d, incident } = novaInReview(4);
    renderIn("ar", <AffectedCustomers data={d} incident={incident} now={T0} />);
    expect(
      screen.getByRole("columnheader", { name: "اللغة" }),
    ).toBeInTheDocument();
  });
});
