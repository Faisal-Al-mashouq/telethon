import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { useDemo } from "@/store/demo";
import { renderIn } from "@/test/render";
import { CustomerSummary } from "./CustomerSummary";

beforeEach(() => {
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

function renderCase(id: string) {
  const { data } = useDemo.getState();
  return renderIn("en", <CustomerSummary data={data} kase={data.cases[id]} />);
}

describe("CustomerSummary", () => {
  it("masks the customer's name and phone until someone reveals them", async () => {
    const { data } = useDemo.getState();
    const customer = data.customers[data.cases["CR-24811"].customerId];
    const { rerender } = renderCase("CR-24811");
    expect(screen.queryByText(customer.name.en)).not.toBeInTheDocument();
    await userEvent.click(
      screen.getAllByRole("button", {
        name: "Reveal customer details (logged)",
      })[0],
    );
    const after = useDemo.getState().data;
    rerender(<CustomerSummary data={after} kase={after.cases["CR-24811"]} />);
    expect(screen.getByText(customer.name.en)).toBeInTheDocument();
    expect(
      screen.getAllByText("Revealed by Layla Al-Qahtani").length,
    ).toBeGreaterThan(0);
  });

  it("quotes the customer in the language they used", () => {
    const { data } = useDemo.getState();
    const { statement } = data.cases["CR-24811"];
    renderCase("CR-24811");
    const quote = screen
      .getByText(statement.text, { exact: false })
      .closest("blockquote");
    expect(quote).toHaveAttribute("lang", statement.locale);
  });

  it("mentions the other customers in an incident", () => {
    renderCase("CR-24818");
    expect(
      screen.getByText("and 2 more customers with the same fault"),
    ).toBeInTheDocument();
  });
});
