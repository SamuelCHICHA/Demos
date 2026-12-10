import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { Providers } from "@/components/providers";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SkipLink } from "@/components/skip-link";
import { defaultLocale } from "@/i18n/request";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("HomePage");

  return {
    // Turns the addresses in shared-link previews into full addresses.
    metadataBase: new URL(
      process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
    ),
    title: { default: "Demos", template: "%s · Demos" },
    description: t("intro"),
    other: {
      // Follow the text size the user chose in their phone or computer settings.
      "text-scale": "scale",
    },
  };
}

export const viewport: Viewport = {
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang={defaultLocale}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider>
          <Providers>
            <SkipLink />
            <SiteHeader />
            <main
              id="contenu"
              tabIndex={-1}
              className="mx-auto w-full max-w-5xl flex-1 px-6 py-12 focus:outline-none"
            >
              {children}
            </main>
            <SiteFooter />
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
