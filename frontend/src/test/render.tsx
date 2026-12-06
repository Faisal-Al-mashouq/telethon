import { render, type RenderOptions } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import type { Locale } from "@/data/types";
import { I18nProvider } from "@/i18n/I18nProvider";

/** Render inside the i18n provider, with `dir` set the way the [lang] layout sets it. */
export function renderIn(
  locale: Locale,
  ui: ReactElement,
  options?: RenderOptions,
) {
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <I18nProvider locale={locale}>{children}</I18nProvider>
  );
  return render(ui, { wrapper: Wrapper, ...options });
}
