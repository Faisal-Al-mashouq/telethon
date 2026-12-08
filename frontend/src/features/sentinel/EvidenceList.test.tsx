import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { esimIncident } from "@/test/sentinelFixture";
import { EvidenceList } from "./EvidenceList";

describe("EvidenceList", () => {
  it("lists each claim with its time, oldest first", () => {
    renderIn("en", <EvidenceList items={esimIncident.evidence} />);
    const list = screen.getByRole("list", { name: "Evidence" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(
      "Nova changed the vendor B profile template 5 minutes before the first failure",
    );
    expect(within(items[0]).getByText("chg-nova-77")).toHaveAttribute(
      "dir",
      "ltr",
    );
  });

  it("shows the Arabic claim", () => {
    renderIn("ar", <EvidenceList items={esimIncident.evidence} />);
    expect(screen.getByRole("list", { name: "الأدلة" })).toHaveTextContent(
      "غيّرت نوفا قالب ملفات",
    );
  });

  it("renders nothing without evidence", () => {
    const { container } = renderIn("en", <EvidenceList items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
