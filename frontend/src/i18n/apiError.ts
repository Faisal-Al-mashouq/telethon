// What a person is told when a backend request fails. The server's own `detail` is for the
// console; people get a short, translated line that says what happened and what to do.

import { DemoApiError } from "@/data/api";
import type { Locale } from "@/data/types";
import { isLocale } from "./config";
import { messages } from "./messages";
import { translate } from "./translate";

export type ApiErrorKind =
  "network" | "forbidden" | "notFound" | "conflict" | "invalid" | "server";

export function apiErrorKind(err: unknown): ApiErrorKind {
  if (!(err instanceof DemoApiError)) return "server";
  const { status } = err;
  if (status === 0) return "network";
  if (status === 401 || status === 403) return "forbidden";
  if (status === 404) return "notFound";
  if (status === 409) return "conflict";
  if (status === 400 || status === 422) return "invalid";
  return "server";
}

export function apiErrorMessage(err: unknown, locale: Locale): string {
  return translate(
    messages[locale].common,
    locale,
    `remote.${apiErrorKind(err)}`,
  );
}

/** The language of the page, for messages raised outside React. The [lang] layout sets it. */
export function documentLocale(): Locale {
  const lang =
    typeof document === "undefined" ? "" : document.documentElement.lang;
  return isLocale(lang) ? lang : "en";
}
