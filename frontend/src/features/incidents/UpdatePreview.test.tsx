import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { editVerdict } from "@/data/engine";
import { scenarios } from "@/data/scenarios";
import { renderIn } from "@/test/render";
import { UpdatePreview } from "./UpdatePreview";
import { languageCounts } from "./select";
import { T0, novaApproved, novaFixed, novaInReview } from "./__tests__/world";

describe("UpdatePreview", () => {
  it("previews both updates in English and Arabic before anything is sent", () => {
    const { d, incident } = novaInReview(22);
    renderIn("en", <UpdatePreview data={d} incident={incident} />);
    const s5 = scenarios[5];
    expect(screen.getByText(s5.customerAck.en)).toHaveAttribute("lang", "en");
    const ar = screen.getByText(s5.customerAck.ar);
    expect(ar).toHaveAttribute("lang", "ar");
    expect(ar).toHaveAttribute("dir", "rtl");
    expect(screen.getByText(s5.customerUpdate.ar)).toBeInTheDocument();
    expect(screen.getByText("Sends after approval")).toBeInTheDocument();
    expect(screen.getByText("Sends after the fix")).toBeInTheDocument();
    expect(screen.getAllByText("Preview")).toHaveLength(2);
  });

  it("says how many customers get each language", () => {
    const { d, incident } = novaInReview(22);
    const counts = languageCounts(d, incident);
    renderIn("en", <UpdatePreview data={d} incident={incident} />);
    expect(
      screen.getAllByText(`English · ${counts.en} customers`),
    ).toHaveLength(2);
    expect(screen.getAllByText(`Arabic · ${counts.ar} customers`)).toHaveLength(
      2,
    );
  });

  it("says who it went to once sent", () => {
    const approved = novaApproved(22);
    renderIn(
      "en",
      <UpdatePreview data={approved.d} incident={approved.incident} />,
    );
    expect(screen.getByText("Sent to 22 customers")).toBeInTheDocument();
    expect(screen.getByText("Sends after the fix")).toBeInTheDocument();
  });

  it("shows both as sent after the fix, in Arabic", () => {
    const fixed = novaFixed(22);
    renderIn("ar", <UpdatePreview data={fixed.d} incident={fixed.incident} />);
    expect(screen.getAllByText("أُرسل إلى 22 عميلًا")).toHaveLength(2);
    expect(screen.queryByText("معاينة")).not.toBeInTheDocument();
  });

  it("previews the owner a person set, not the one L1 guessed", () => {
    const { d: before, incident } = novaInReview(22);
    const d = editVerdict(
      before,
      incident.caseIds[0],
      { owner: "soob" },
      "layla",
      T0,
    );
    renderIn(
      "en",
      <UpdatePreview data={d} incident={d.incidents[incident.id]} />,
    );
    expect(
      screen.queryByText(scenarios[5].customerAck.en),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/it's on our side/)).toBeInTheDocument();
  });
});
