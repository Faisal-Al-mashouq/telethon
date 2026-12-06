import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { I18nProvider, useLocale, useT } from "./I18nProvider";

function Probe() {
  const t = useT("common");
  const { locale, dir } = useLocale();
  return (
    <p>
      {t("stage.review")} | {t("customers", { count: 2 })} | {locale} | {dir}
    </p>
  );
}

describe("I18nProvider", () => {
  it("translates in English", () => {
    render(
      <I18nProvider locale="en">
        <Probe />
      </I18nProvider>,
    );
    expect(
      screen.getByText("Needs review | 2 customers | en | ltr"),
    ).toBeInTheDocument();
  });

  it("translates in Arabic with the dual form and right-to-left direction", () => {
    render(
      <I18nProvider locale="ar">
        <Probe />
      </I18nProvider>,
    );
    expect(
      screen.getByText("بانتظار المراجعة | عميلان | ar | rtl"),
    ).toBeInTheDocument();
  });
});
