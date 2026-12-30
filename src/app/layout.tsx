import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/react";
import { Funnel_Display, Onest, JetBrains_Mono } from "next/font/google";
import { FinancialPrivacyInlineScript } from "@/components/financial-privacy/FinancialPrivacyInlineScript";
import { FinancialPrivacyProvider } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { getServerFinancialValuesHidden } from "@/lib/financial-privacy/server";
import "../styles/globals.css";

const funnelDisplay = Funnel_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-funnel-display",
  display: "swap",
});

const onest = Onest({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-onest",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DRYOS Studio",
  description: "Sistema operacional interno da DRYOS.",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon.png", type: "image/png", sizes: "32x32" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: "/favicon.ico",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const initialHidden = await getServerFinancialValuesHidden();

  return (
    <html
      lang="pt-BR"
      className={`${funnelDisplay.variable} ${onest.variable} ${jetbrainsMono.variable}`}
      {...(initialHidden ? { "data-financial-values-hidden": "true" } : {})}
    >
      <head>
        <FinancialPrivacyInlineScript />
      </head>
      <body className="font-body bg-bg text-ink-soft antialiased">
        <FinancialPrivacyProvider initialHidden={initialHidden}>
          {children}
        </FinancialPrivacyProvider>
        <Analytics />
      </body>
    </html>
  );
}
