"use client";

import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Toaster, toast } from "sonner";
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
  // Toasts echo staff decisions; a customer must never see "Approved and sent".
  const customerView = /^\/[a-z]{2}\/chat(\/|$)/.test(usePathname() ?? "");
  // The chat follows only the customer's own view of the demo; every other screen, the whole of it.
  useEffect(() => {
    void hydrateDemo(customerView ? "customer" : "staff");
  }, [customerView]);
  useEffect(() => {
    if (customerView) toast.dismiss();
  }, [customerView]);

  return (
    <I18nProvider locale={locale}>
      {children}
      <AgentRunner />
      <PresenterBar />
      {!customerView && (
        <Toaster
          dir={dir}
          // Bottom centre, above the presenter bar. The bottom corners covered the decision rail
          // and the timeline; the top covered the case header and the incident grouping beat.
          // The decision itself is confirmed in the rail, so the toast is only an echo.
          position="bottom-center"
          offset={{ bottom: "calc(var(--presenter-h) + 16px)" }}
          duration={3000}
          toastOptions={{ className: "font-sans" }}
        />
      )}
    </I18nProvider>
  );
}
