import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import { playbooks } from "@/test/sentinelFixture";
import { PlaybookTable } from "./PlaybookTable";

describe("PlaybookTable", () => {
  it("lists every playbook with its risk, where it runs and whether it is automatic", () => {
    renderIn(
      "en",
      <PlaybookTable playbooks={playbooks} busy={{}} onToggle={() => {}} />,
    );
    const table = screen.getByRole("table", { name: "Playbooks" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(9);
    const pb03 = rows[2];
    expect(pb03).toHaveTextContent("PB-03");
    expect(pb03).toHaveTextContent(
      "Re-send the eSIM profile on the last good template",
    );
    expect(pb03).toHaveTextContent("Aggregator");
    expect(pb03).toHaveTextContent("Approval");
    expect(rows[0]).toHaveTextContent("Auto");
  });

  it("throws a playbook's kill switch from its Enabled switch", async () => {
    const onToggle = vi.fn();
    renderIn(
      "en",
      <PlaybookTable playbooks={playbooks} busy={{}} onToggle={onToggle} />,
    );
    const toggle = screen.getByRole("switch", {
      name: "PB-03 Re-send the eSIM profile on the last good template enabled",
    });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await userEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledWith("PB-03", false);
  });

  it("marks a stopped playbook", () => {
    const stopped = playbooks.map((p) =>
      p.id === "PB-01" ? { ...p, enabled: false } : p,
    );
    renderIn(
      "en",
      <PlaybookTable playbooks={stopped} busy={{}} onToggle={() => {}} />,
    );
    const row = screen.getAllByRole("row")[1];
    expect(within(row).getByRole("switch")).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(within(row).getByText("Stopped by kill switch")).toBeInTheDocument();
  });

  it("holds a switch still while its change is on the way", () => {
    renderIn(
      "en",
      <PlaybookTable
        playbooks={playbooks}
        busy={{ "playbook:PB-01": true }}
        onToggle={() => {}}
      />,
    );
    expect(screen.getAllByRole("switch")[0]).toBeDisabled();
  });

  it("reads in Arabic", () => {
    renderIn(
      "ar",
      <PlaybookTable playbooks={playbooks} busy={{}} onToggle={() => {}} />,
    );
    expect(
      screen.getByRole("table", { name: "خطط الإصلاح" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "مفعّل" }),
    ).toBeInTheDocument();
  });
});
