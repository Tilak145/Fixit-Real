import type { Metadata } from "next";
import { Poppins, Nunito_Sans } from "next/font/google";
import "./globals.css";
import "./spk-theme.css";
import { AppShell } from "@/components/app/app-shell";
import { AppProviders } from "./providers";
import designTheme from "./spk-design-theme.mjs";
import { getLocale } from "@/lib/i18n/server";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const nunito = Nunito_Sans({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  // Proves to Google Search Console that this site is the owner's. Keep it.
  verification: { google: "6b95sEOPJISohLrQRXKyODRCWT4b4lnlYHp0nDmZiyM" },
  title: "FixIt — Home Repair Pros in Akron, Ohio",
  description:
    "Compare prices from local plumbers, electricians, HVAC, roofers, cleaners and more in Akron and Cuyahoga Falls, Ohio. Free to request.",
  // Every page names its own plain address as the main one, so a city-filtered
  // copy such as /?city=Kent, OH is not counted by Google as a separate page.
  metadataBase: new URL("https://www.fixitls.com"),
  alternates: { canonical: "./" },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // The visitor's chosen language, remembered in a cookie.
  const locale = await getLocale();
  return (
    <html lang={locale} suppressHydrationWarning className={`${poppins.variable} ${nunito.variable}`}>
      <body>
        <AppProviders designTheme={designTheme} locale={locale}>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
