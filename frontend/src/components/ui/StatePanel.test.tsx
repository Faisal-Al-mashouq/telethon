import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import { StatePanel } from "./StatePanel";

describe("StatePanel", () => {
  it("shows an error with a retry action, announced to screen readers", async () => {
    const onRetry = vi.fn();
    renderIn("en", <StatePanel kind="error" onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load this");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalled();
  });

  it("shows a custom empty message in Arabic", () => {
    renderIn(
      "ar",
      <StatePanel kind="empty" title="لا حالات" body="كل شيء تمت مراجعته." />,
    );
    expect(screen.getByText("لا حالات")).toBeInTheDocument();
    expect(screen.getByText("كل شيء تمت مراجعته.")).toBeInTheDocument();
  });
});
