"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import type { Locale, Localized } from "@/data/types";
import { dirOf } from "./config";
import { messages, type MessageKey, type Namespace } from "./messages";
import { translate, type Vars } from "./translate";

const LocaleContext = createContext<Locale>("en");

export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return (
    <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
  );
}

export function useLocale() {
  const locale = useContext(LocaleContext);
  return useMemo(() => ({ locale, dir: dirOf(locale) }), [locale]);
}

/** `t(key, vars)` for one namespace, typed to its keys. */
export function useT<N extends Namespace>(namespace: N) {
  const locale = useContext(LocaleContext);
  return useCallback(
    (key: MessageKey<N>, vars?: Vars) =>
      translate(messages[locale][namespace], locale, key, vars),
    [locale, namespace],
  );
}

/** Pick the current language's side of a Localized value from fixtures. */
export function useL() {
  const locale = useContext(LocaleContext);
  return useCallback((value: Localized) => value[locale], [locale]);
}
