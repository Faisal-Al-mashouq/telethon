import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { HumanStamp } from "./HumanStamp";

describe("HumanStamp", () => {
  it("says who acted and when", () => {
    const at = Date.UTC(2026, 11, 7, 8, 4);
    renderIn("en", <HumanStamp by="layla" at={at} />);
    expect(screen.getByText("Layla Al-Qahtani")).toBeInTheDocument();
    expect(screen.getByText("11:04")).toBeInTheDocument();
    expect(screen.getByText("LA")).toHaveAttribute("aria-hidden", "true");
  });
});
