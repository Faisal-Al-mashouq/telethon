import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { esimEscalated, fullDemoSnapshot } from "@/test/sentinelFixture";
import { HumanQueue } from "./HumanQueue";

describe("HumanQueue", () => {
  it("lists escalated customers by masked line, rule and reason", () => {
    renderIn("en", <HumanQueue items={esimEscalated} />);
    const list = screen.getByRole("list", { name: "Needs a person" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText("+966 5• ••• ••11")).toHaveAttribute(
      "dir",
      "ltr",
    );
    expect(
      within(rows[0]).getByText("eSIM code issued, never downloaded"),
    ).toBeInTheDocument();
    expect(within(rows[0]).getByText("Fix didn't verify")).toBeInTheDocument();
    expect(
      screen.getByText(
        "These customers haven't contacted us. A reviewer follows up from here.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the first few and counts the rest", () => {
    renderIn("en", <HumanQueue items={fullDemoSnapshot.humanQueue} />);
    expect(
      within(screen.getByRole("list")).getAllByRole("listitem"),
    ).toHaveLength(6);
    expect(screen.getByText("+4 more")).toBeInTheDocument();
  });

  it("counts everyone waiting, not just the newest the snapshot carries", () => {
    renderIn(
      "en",
      <HumanQueue items={fullDemoSnapshot.humanQueue} total={312} />,
    );
    const header = screen.getByRole("heading", {
      name: "Needs a person",
    }).parentElement!;
    expect(within(header).getByText("312")).toBeInTheDocument();
    expect(screen.getByText("+306 more")).toBeInTheDocument();
  });

  it("reads in Arabic", () => {
    renderIn("ar", <HumanQueue items={esimEscalated} />);
    expect(
      screen.getByRole("list", { name: "يحتاج موظف" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("الإصلاح ما تأكّد")).toHaveLength(3);
  });

  it("renders nothing when no one is waiting", () => {
    const { container } = renderIn("en", <HumanQueue items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
