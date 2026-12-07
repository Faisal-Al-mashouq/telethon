"use client";

import { useEffect, type ReactNode } from "react";
import { Toaster } from "sonner";
import type { Locale } from "@/data/types";
import { dirOf } from "@/i18n/config";
import { I18nProvider } from "@/i18n/I18nProvider";
import { hydrateDemo } from "@/store/demo";
import { AgentRunner } from "./AgentRunner";
import { PresenterBar } from "./PresenterBar";

/** Everything a screen needs on the client: language, demo data, the agent clock, toasts and the presenter bar. */
export function AppProviders({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const dir = dirOf(locale);
  useEffect(() => {
    void hydrateDemo();
  }, []);

  return (
    <I18nProvider locale={locale}>
      {children}
      <AgentRunner />
      <PresenterBar />
      <Toaster
        dir={dir}
        // Top centre: at the bottom corners toasts covered the decision rail and incident
        // timeline exactly when the demo wants eyes there.
        position="top-center"
        offset={{ top: "calc(var(--staff-header-h) + 8px)" }}
        duration={3000}
        toastOptions={{ className: "font-sans" }}
      />
    </I18nProvider>
  );
}
