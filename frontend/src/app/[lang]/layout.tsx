import type { Metadata, Viewport } from "next";
import {
  IBM_Plex_Mono,
  IBM_Plex_Sans,
  IBM_Plex_Sans_Arabic,
} from "next/font/google";
import { notFound } from "next/navigation";
import { AppProviders } from "@/components/app/AppProviders";
import { dirOf, isLocale, locales } from "@/i18n/config";
import "../globals.css";

const latin = IBM_Plex_Sans({
  variable: "--font-latin",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  // The metric-matched fallback is Arial, which has Arabic glyphs: it would catch Arabic text on
  // English pages before IBM Plex Sans Arabic in the stack ever got the chance.
  adjustFontFallback: false,
});
const arabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});
const mono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const dynamicParams = false;
export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export const metadata: Metadata = {
  title: { default: "CaseRelay", template: "%s · CaseRelay" },
  description: "AI-assisted support with a human in the loop, for Soob.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#1b2230" };

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <html
      lang={lang}
      dir={dirOf(lang)}
      data-presenter="open"
      className={`${latin.variable} ${arabic.variable} ${mono.variable}`}
    >
      <body className="min-h-dvh pb-[var(--presenter-h)]">
        <AppProviders locale={lang}>{children}</AppProviders>
      </body>
    </html>
  );
}
