import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { SlaProgress } from "./SlaProgress";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const H = 3_600_000;

describe("SlaProgress", () => {
  it("shows how much of the response time is used, coloured by risk", () => {
    renderIn("en", <SlaProgress sentAt={T0} dueAt={T0 + 4 * H} now={T0 + H} />);
    const bar = screen.getByRole("progressbar", { name: "Response time used" });
    expect(bar).toHaveAttribute("aria-valuenow", "25");
    expect(bar).toHaveAttribute("data-risk", "ok");
  });

  it("turns red near the deadline and stays full once it has passed", () => {
    renderIn(
      "en",
      <SlaProgress sentAt={T0} dueAt={T0 + 4 * H} now={T0 + 5 * H} />,
    );
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveAttribute("data-risk", "breached");
  });

  it("freezes where the fix landed", () => {
    renderIn(
      "ar",
      <SlaProgress
        sentAt={T0}
        dueAt={T0 + 4 * H}
        stoppedAt={T0 + 2 * H}
        now={T0 + 3.9 * H}
      />,
    );
    const bar = screen.getByRole("progressbar", {
      name: "المستهلك من مهلة الاستجابة",
    });
    expect(bar).toHaveAttribute("aria-valuenow", "50");
    expect(bar).toHaveAttribute("data-risk", "stopped");
  });
});
