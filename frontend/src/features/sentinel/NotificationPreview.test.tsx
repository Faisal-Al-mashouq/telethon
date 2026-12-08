import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import {
  esimDone,
  esimIncident,
  paymentIncident,
} from "@/test/sentinelFixture";
import { NotificationPreview } from "./NotificationPreview";
import type { SentinelIncident } from "./types";

const view = (i: SentinelIncident) => (
  <NotificationPreview
    notifications={i.notifications}
    remediation={i.remediation}
  />
);

describe("NotificationPreview", () => {
  it("previews both messages in English and Arabic before anything is sent", () => {
    renderIn("en", view(esimIncident));
    expect(
      screen.getByText(esimIncident.notifications.fixed.en),
    ).toHaveAttribute("lang", "en");
    expect(screen.getAllByText("Preview · sends after verify")).toHaveLength(2);
    expect(screen.getAllByText("English · 94 customers")).toHaveLength(2);
    expect(screen.getAllByText("Arabic · 218 customers")).toHaveLength(2);
  });

  it("sets Arabic right to left, masked, with no internal ids (T9)", () => {
    renderIn("ar", view(esimIncident));
    const ar = screen.getByText(esimIncident.notifications.fixed.ar);
    expect(ar).toHaveAttribute("lang", "ar");
    expect(ar).toHaveAttribute("dir", "rtl");
    const text = ar.textContent ?? "";
    expect(text).toContain("••31");
    expect(text.match(/\p{L}/u)?.[0]).toMatch(/\p{Script=Arabic}/u);
    for (const leak of [
      "pc_",
      "inc_",
      "PB-",
      "0c7d19e2",
      "SB-",
      "Nova",
      "نوفا",
    ])
      expect(text).not.toContain(leak);
  });

  it("puts the page's language first", () => {
    renderIn("ar", view(esimIncident));
    const fixed = screen.getByRole("group", { name: "إذا انحلّت" });
    const langs = within(fixed)
      .getAllByRole("figure")
      .map((f) => f.querySelector("p")?.getAttribute("lang"));
    expect(langs).toEqual(["ar", "en"]);
  });

  it("says how many got each message once sent", () => {
    renderIn("en", view(esimDone));
    expect(screen.getByText("Sent to 309 customers")).toBeInTheDocument();
    expect(screen.getByText("Sent to 3 customers")).toBeInTheDocument();
  });

  it("says the fallback wasn't needed when every fix verified", () => {
    renderIn("en", view(paymentIncident));
    expect(screen.getByText("Sent to 37 customers")).toBeInTheDocument();
    expect(
      screen.getByText("Not needed: every fix verified"),
    ).toBeInTheDocument();
  });
});
