import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { StatusTracker } from "./StatusTracker";

describe("StatusTracker", () => {
  it("lists the four steps and marks the current one", () => {
    renderIn("en", <StatusTracker status="diagnosing" language="en" />);
    const steps = screen.getAllByRole("listitem");
    expect(
      steps.map((s) => s.querySelector("[data-label]")?.textContent),
    ).toEqual(["Received", "Finding the cause", "Being fixed", "Fixed"]);
    expect(steps[1]).toHaveAttribute("aria-current", "step");
    expect(steps[0]).toHaveTextContent("done");
    expect(steps[3]).toHaveTextContent("not yet");
    expect(
      screen.getByText("Our specialist team is checking what went wrong."),
    ).toBeInTheDocument();
  });

  it("says which language the updates come in", () => {
    renderIn("en", <StatusTracker status="received" language="ar" />);
    expect(screen.getByText("Updates in Arabic")).toBeInTheDocument();
  });

  it("names the update language in Arabic without a tatweel seam", () => {
    renderIn("ar", <StatusTracker status="received" language="ar" />);
    expect(screen.getByText("التحديثات باللغة العربية")).toBeInTheDocument();
  });

  it("shows every step done once it's fixed", () => {
    renderIn("ar", <StatusTracker status="fixed" language="ar" />);
    const steps = screen.getAllByRole("listitem");
    expect(steps[3]).toHaveAttribute("aria-current", "step");
    expect(
      steps.slice(0, 3).every((s) => s.textContent?.includes("مكتملة")),
    ).toBe(true);
    expect(screen.getByRole("heading", { name: "حالتك" })).toBeInTheDocument();
  });

  it("never shows a case ID", () => {
    renderIn("en", <StatusTracker status="with_provider" language="en" />);
    expect(document.body).not.toHaveTextContent(/CR-|ORD-/);
  });
});
