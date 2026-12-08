import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { AllClearCompact } from "./AllClearCompact";

describe("AllClearCompact", () => {
  it("says all clear with no pre-cases open", () => {
    renderIn("en", <AllClearCompact precases={0} />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("All clear today");
    expect(status).toHaveTextContent("0 pre-cases open");
  });

  it("keeps the handled-alone wording when single pre-cases were fixed", () => {
    renderIn("en", <AllClearCompact precases={4} />);
    expect(
      screen.getByText(
        "4 pre-cases handled on their own, none big enough for an incident",
      ),
    ).toBeInTheDocument();
  });

  it("uses the singular for one pre-case", () => {
    renderIn("en", <AllClearCompact precases={1} />);
    expect(
      screen.getByText(
        "1 pre-case handled on its own, none big enough for an incident",
      ),
    ).toBeInTheDocument();
  });

  it("reads in Arabic with the right number agreement", () => {
    renderIn("ar", <AllClearCompact precases={3} />);
    expect(screen.getByText("كل شي سليم اليوم")).toBeInTheDocument();
    expect(screen.getByText(/^3 حالات استباقية/)).toBeInTheDocument();
  });

  it("stays one compact row, not the tall card", () => {
    renderIn("en", <AllClearCompact precases={0} />);
    expect(screen.getByRole("status").className).not.toMatch(/min-h-96/);
  });
});
