import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { CustomerCount } from "./CustomerCount";

const chip = (text: string) => screen.getByText(text).closest("[data-tone]");

describe("CustomerCount", () => {
  it("says how many customers, still on arrival", () => {
    renderIn("en", <CustomerCount count={3} scope="INC-1" />);
    expect(chip("3 customers")).not.toHaveClass("animate-flash");
  });

  it("flashes when cases join while you watch", () => {
    const { rerender } = renderIn(
      "en",
      <CustomerCount count={3} scope="INC-1" />,
    );
    rerender(<CustomerCount count={21} scope="INC-1" />);
    expect(chip("21 customers")).toHaveClass("animate-flash");
  });

  it("doesn't flash when you move to another incident", () => {
    const { rerender } = renderIn(
      "en",
      <CustomerCount count={3} scope="INC-1" />,
    );
    rerender(<CustomerCount count={21} scope="INC-2" />);
    expect(chip("21 customers")).not.toHaveClass("animate-flash");
  });
});
