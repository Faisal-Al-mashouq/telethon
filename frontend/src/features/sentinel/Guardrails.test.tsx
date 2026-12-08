import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { Guardrails } from "./Guardrails";

describe("Guardrails", () => {
  it("states every guardrail Sentinel works under", () => {
    renderIn("en", <Guardrails />);
    const list = screen.getByRole("list", { name: "Guardrails" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(9);
    expect(list).toHaveTextContent(
      "Nothing runs on a partner's systems without a person's approval.",
    );
    expect(list).toHaveTextContent("Blast-radius cap of 200");
    expect(list).toHaveTextContent("Cohort statistics need at least 30 lines.");
  });

  it("reads in Arabic", () => {
    renderIn("ar", <Guardrails />);
    expect(screen.getByRole("list", { name: "الضوابط" })).toHaveTextContent(
      "ما يتنفّذ شي على أنظمة شريك بدون اعتماد موظف.",
    );
  });
});
