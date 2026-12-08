import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, IBM_Plex_Sans_Arabic } from "next/font/google";
import { notFound } from "next/navigation";
import { AppProviders } from "@/components/app/AppProviders";
import { dirOf, isLocale, locales } from "@/i18n/config";
import { appearanceInitScript } from "@/lib/appearance";
import "../globals.css";

const latin = Geist({
  variable: "--font-latin",
  subsets: ["latin"],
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
const mono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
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
  // The commit this build was made from (scripts/demo.ps1 sets it); preflight compares it with
  // the backend's /api/health commit.
  other: {
    "caserelay-build": process.env.NEXT_PUBLIC_BUILD_SHA?.trim() || "dev",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eceef3" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0c10" },
  ],
  colorScheme: "light dark",
};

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
      data-presenter="closed"
      className={`${latin.variable} ${arabic.variable} ${mono.variable}`}
      // The appearance script below sets data attributes on <html> before React hydrates.
      suppressHydrationWarning
    >
      <head>
        {/* Apply the saved appearance before first paint, so the page never flashes the default. */}
        <script dangerouslySetInnerHTML={{ __html: appearanceInitScript }} />
      </head>
      <body className="min-h-dvh pb-[var(--presenter-h)]">
        <AppProviders locale={lang}>{children}</AppProviders>
      </body>
    </html>
  );
}
