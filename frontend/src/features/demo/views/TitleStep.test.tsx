import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { stagedSentinel } from "../stagedSentinel";
import { TitleStep } from "./TitleStep";

const view = stagedSentinel({}, 10_000);

describe("TitleStep", () => {
  it("says all clear and shows the live events, LTR tokens and all", () => {
    renderIn("en", <TitleStep sentinel={view} reveal={Infinity} motion />);
    expect(
      screen.getByRole("heading", { name: "All clear" }),
    ).toBeInTheDocument();
    const ticker = screen.getByRole("list", { name: "Live events" });
    const rows = within(ticker).getAllByRole("listitem");
    expect(rows).toHaveLength(8);
    expect(rows[0].querySelector("bdi")).toHaveAttribute("dir", "ltr");
  });

  it("puts the scale up front: 12,000 pilot lines and the events per second", () => {
    renderIn("en", <TitleStep sentinel={view} reveal={Infinity} motion />);
    expect(screen.getByText("12,000")).toBeInTheDocument();
    expect(screen.getByText("pilot lines watched")).toBeInTheDocument();
    expect(screen.getByText("14.2")).toBeInTheDocument();
  });

  it("reads in Arabic with Western digits", () => {
    renderIn(
      "ar",
      <TitleStep sentinel={view} reveal={Infinity} motion={false} />,
    );
    expect(
      screen.getByRole("heading", { name: "كل شيء سليم" }),
    ).toBeInTheDocument();
    expect(screen.getByText("12,000")).toBeInTheDocument();
  });
});
