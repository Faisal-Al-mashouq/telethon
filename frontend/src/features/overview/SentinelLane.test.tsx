import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { SentinelSnapshot } from "@/features/sentinel/types";
import {
  esimAwaitingSnapshot,
  esimDone,
  esimIncident,
  esimRunning,
  fullDemoSnapshot,
  openingSnapshot,
  paymentIncident,
} from "@/test/sentinelFixture";
import { renderIn } from "@/test/render";
import { sentinelSummary } from "./select";
import { SentinelLane } from "./SentinelLane";

const live = (s: SentinelSnapshot) =>
  ({ status: "live", summary: sentinelSummary(s) }) as const;

const cells = () =>
  within(screen.getByRole("list", { name: "Sentinel's lane" })).getAllByRole(
    "listitem",
  );

describe("SentinelLane", () => {
  it("collapses to one calm line while everything is clear", () => {
    renderIn("en", <SentinelLane sentinel={live(openingSnapshot)} />);
    expect(
      screen.getByText("All clear · 12,000 pilot lines watched"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Sentinel/ })).toHaveAttribute(
      "href",
      "/en/sentinel",
    );
  });

  it("holds its line while connecting, and says so quietly if Sentinel stops answering", () => {
    const { unmount } = renderIn(
      "en",
      <SentinelLane sentinel={{ status: "pending" }} />,
    );
    expect(screen.getByText("Connecting…")).toBeInTheDocument();
    unmount();
    renderIn("en", <SentinelLane sentinel={{ status: "lost" }} />);
    expect(
      screen.getByText("Not answering right now · retrying"),
    ).toBeInTheDocument();
  });

  it("runs under the same five stages once it has caught something", () => {
    renderIn("en", <SentinelLane sentinel={live(esimAwaitingSnapshot)} />);
    const [detect, attribute, approve, fix, tell] = cells();
    // Sentinel's own words: the eSIM incident is open, the payment one already fixed.
    expect(detect).toHaveTextContent("2 incidents");
    expect(detect).toHaveTextContent("Open: 1 · Fixed: 1");
    expect(detect).not.toHaveTextContent(/open incident/);
    expect(detect).toHaveTextContent("349 customers hit · found in 0.4 s");
    expect(within(attribute).getByRole("img", { name: /90%/ })).toBeVisible();
    expect(approve).toHaveTextContent("1 fix waits for a person");
    expect(approve).toHaveTextContent("312 customers");
    expect(fix).toHaveTextContent("0 fixing");
    expect(tell).toHaveTextContent("37 customer updates sent");
    expect(tell).toHaveTextContent("0 contacts from affected customers");
    expect(tell).not.toHaveTextContent(/told first/);
  });

  it("after an approved fix, words the incident exactly as Sentinel's page does", () => {
    const { unmount } = renderIn(
      "en",
      <SentinelLane
        sentinel={live({ ...esimAwaitingSnapshot, incidents: [esimDone] })}
      />,
    );
    const detect = cells()[0];
    expect(detect).toHaveTextContent("1 incident");
    expect(detect).toHaveTextContent("Fixed · 3 with a person");
    expect(detect).not.toHaveTextContent(/open/i);
    unmount();
    renderIn(
      "ar",
      <SentinelLane
        sentinel={live({ ...esimAwaitingSnapshot, incidents: [esimDone] })}
      />,
    );
    const ar = within(
      screen.getByRole("list", { name: "مسار الحارس" }),
    ).getAllByRole("listitem")[0];
    expect(ar).toHaveTextContent("حادثة واحدة");
    expect(ar).toHaveTextContent("تم الإصلاح · 3 عند موظف");
  });

  it("doesn't repeat the lines with a person under Approve when the status already says so", () => {
    renderIn(
      "en",
      <SentinelLane
        sentinel={live({
          ...fullDemoSnapshot,
          incidents: [esimDone],
          humanQueue: fullDemoSnapshot.humanQueue.slice(0, 3),
        })}
      />,
    );
    const [detect, , approve] = cells();
    expect(detect).toHaveTextContent("Fixed · 3 with a person");
    expect(approve).toHaveTextContent("1 fix approved by a person");
    expect(approve).toHaveTextContent("312 customers");
    expect(approve).not.toHaveTextContent(/handed to a person/);
  });

  it("calls the person who takes a line the same in Arabic as Sentinel's page: a member of staff", () => {
    renderIn(
      "ar",
      <SentinelLane
        sentinel={live({ ...fullDemoSnapshot, incidents: [paymentIncident] })}
      />,
    );
    const approve = within(
      screen.getByRole("list", { name: "مسار الحارس" }),
    ).getAllByRole("listitem")[2];
    expect(approve).toHaveTextContent("حُوّلت إلى موظف");
    expect(approve).not.toHaveTextContent("لشخص");
  });

  it("never draws a Sentinel status in the accent, which belongs to Approve", () => {
    renderIn(
      "en",
      <SentinelLane
        sentinel={live({ ...esimAwaitingSnapshot, incidents: [esimRunning] })}
      />,
    );
    const detect = cells()[0];
    expect(detect).toHaveTextContent("Fixing");
    expect(detect.querySelector("[class*='accent']")).toBeNull();
  });

  it("keeps the person's approval on record once the big fix runs", () => {
    renderIn(
      "en",
      <SentinelLane
        sentinel={live({
          ...esimAwaitingSnapshot,
          incidents: [esimRunning, paymentIncident],
        })}
      />,
    );
    const approve = cells()[2];
    expect(approve).toHaveTextContent("1 fix approved by a person");
    expect(approve).toHaveTextContent("312 customers");
  });

  it("names each owner once when open incidents belong to different owners", () => {
    renderIn(
      "en",
      <SentinelLane
        sentinel={live({
          ...esimAwaitingSnapshot,
          incidents: [
            esimIncident,
            {
              ...paymentIncident,
              status: "open",
              owner: "soob",
            },
          ],
        })}
      />,
    );
    const attribute = cells()[1];
    expect(attribute).toHaveTextContent("Nova Mobile");
    expect(attribute).toHaveTextContent("Soob");
    expect(within(attribute).queryByRole("img", { name: /%/ })).toBeNull();
  });

  it("says small fixes run on their own, and that big ones wait, when none waits now", () => {
    renderIn(
      "en",
      <SentinelLane
        sentinel={live({ ...fullDemoSnapshot, incidents: [paymentIncident] })}
      />,
    );
    const approve = cells()[2];
    expect(approve).toHaveTextContent("Small fixes run on their own");
    expect(approve).toHaveTextContent(
      "Fixes for over 200 customers wait for a person",
    );
    expect(approve).toHaveTextContent(
      `${fullDemoSnapshot.humanQueue.length} lines handed to a person`,
    );
  });

  it("never shows a phone number or subscriber id", () => {
    const { container } = renderIn(
      "en",
      <SentinelLane sentinel={live(fullDemoSnapshot)} />,
    );
    for (const p of fullDemoSnapshot.humanQueue) {
      expect(container).not.toHaveTextContent(p.msisdnMasked);
      expect(container).not.toHaveTextContent(p.subscriberId);
    }
  });

  it("speaks Arabic, in the console's register", () => {
    renderIn("ar", <SentinelLane sentinel={live(openingSnapshot)} />);
    expect(
      screen.getByText("لا خلل حتى الآن · 12,000 خط ضمن التجربة تحت المراقبة"),
    ).toBeInTheDocument();
  });
});
