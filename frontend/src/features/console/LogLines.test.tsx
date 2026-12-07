import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { scenarios } from "@/data/scenarios";
import { renderIn } from "@/test/render";
import { LogLines } from "./LogLines";

describe("LogLines", () => {
  it("lists log lines with their level, errors marked", () => {
    renderIn("en", <LogLines lines={scenarios[5].evidence.logs} />);
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    expect(rows[2]).toHaveAttribute("data-level", "error");
    expect(rows[2]).toHaveTextContent("Error");
    expect(rows[2]).toHaveTextContent("profile_state=CONFIRMED");
  });
});
