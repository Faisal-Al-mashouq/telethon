import type { Metadata } from "next";
import en from "@/messages/en/common.json";
import { defaultLocale, isLocale } from "./config";
import { messages } from "./messages";
import { translate } from "./translate";

export type Page = keyof typeof en.pageTitle;

/**
 * A page's `generateMetadata`: the browser tab title in the route's language, so an Arabic route
 * never shows an English title. The root layout adds " · CaseRelay".
 */
export function pageTitle(page: Page) {
  return async ({
    params,
  }: {
    params: Promise<{ lang: string }>;
  }): Promise<Metadata> => {
    const { lang } = await params;
    const locale = isLocale(lang) ? lang : defaultLocale;
    return {
      title: translate(messages[locale].common, locale, `pageTitle.${page}`),
    };
  };
}
