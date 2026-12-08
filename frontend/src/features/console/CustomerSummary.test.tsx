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
        name: "Reveal name (logged)",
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

  it("names each reveal button for what it shows", () => {
    renderCase("CR-24811");
    expect(
      screen.getByRole("button", { name: "Reveal name (logged)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reveal phone (logged)" }),
    ).toBeInTheDocument();
  });

  it("masks personal data in the customer's own words until revealed", async () => {
    const { data } = useDemo.getState();
    const c = data.cases["CR-24811"];
    useDemo.setState({
      data: {
        ...data,
        cases: {
          ...data.cases,
          "CR-24811": {
            ...c,
            statement: {
              text: "Write to hana.yousef@gmail.com about TXN-88412093",
              locale: "en",
            },
          },
        },
      },
    });
    const { rerender } = renderCase("CR-24811");
    const quote = screen.getByRole("blockquote");
    expect(quote).not.toHaveTextContent(/gmail|88412093/);
    await userEvent.click(
      screen.getByRole("button", { name: "Reveal name (logged)" }),
    );
    const after = useDemo.getState().data;
    rerender(<CustomerSummary data={after} kase={after.cases["CR-24811"]} />);
    expect(screen.getByRole("blockquote")).toHaveTextContent(
      "hana.yousef@gmail.com",
    );
  });

  it("masks the customer's own name in their words", () => {
    const { data } = useDemo.getState();
    const c = data.cases["CR-24811"];
    const name = data.customers[c.customerId].name.en;
    useDemo.setState({
      data: {
        ...data,
        cases: {
          ...data.cases,
          "CR-24811": {
            ...c,
            statement: { text: `Hello, this is ${name}.`, locale: "en" },
          },
        },
      },
    });
    renderCase("CR-24811");
    expect(screen.getByRole("blockquote")).not.toHaveTextContent(name);
  });

  it("says so when no statement was captured", () => {
    const { data } = useDemo.getState();
    const c = data.cases["CR-24811"];
    useDemo.setState({
      data: {
        ...data,
        cases: {
          ...data.cases,
          "CR-24811": { ...c, statement: { text: "  ", locale: "en" } },
        },
      },
    });
    renderCase("CR-24811");
    expect(screen.getByText("No statement captured.")).toBeInTheDocument();
  });

  describe("keeps the verdict below it at the same height on every case", () => {
    it("reserves room for a few lines of the customer's words", () => {
      renderCase("CR-24811");
      expect(screen.getByRole("figure")).toHaveClass("min-h-[8.5rem]");
    });

    it("puts the other customers beside the heading, not under the details", () => {
      renderCase("CR-24818");
      const heading = screen.getByRole("heading", { name: "Customer" });
      expect(heading.parentElement).toContainElement(
        screen.getByText("and 2 more customers with the same fault"),
      );
      expect(heading.parentElement).toContainElement(
        screen.getByRole("link", { name: "View incident" }),
      );
    });
  });
});

describe("CustomerSummary, after the chat escalated", () => {
  it("shows what the customer added in the chat later, as L0 promised them", () => {
    const s = useDemo.getState();
    s.chatAppend([{ from: "customer", text: "My eSIM won't activate" }]);
    s.escalate({
      orderId: "ORD-77812",
      text: "My eSIM won't activate",
      locale: "en",
      channel: "chat",
    });
    s.chatAppend([
      { from: "l0", textKey: "l0.escalatedEn", widget: "tracker" },
    ]);
    s.chatAppend([
      { from: "customer", text: "I already restarted and reinstalled it" },
    ]);
    s.chatAppend([{ from: "l0", textKey: "l0.noted" }]);
    const { data } = useDemo.getState();

    renderIn(
      "en",
      <CustomerSummary data={data} kase={data.cases[data.chat.caseId!]} />,
    );

    const added = screen.getByRole("list", { name: "Added later in the chat" });
    expect(added).toHaveTextContent("I already restarted and reinstalled it");
    expect(added).not.toHaveTextContent("My eSIM won't activate");
  });

  it("shows nothing extra for a case the chat didn't open", () => {
    renderCase("CR-24811");
    expect(
      screen.queryByRole("list", { name: "Added later in the chat" }),
    ).not.toBeInTheDocument();
  });
});
