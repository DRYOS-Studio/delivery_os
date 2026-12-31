import type { Metadata } from "next";
import localFont from "next/font/local";
import { FinancialPrivacyInlineScript } from "@/components/financial-privacy/FinancialPrivacyInlineScript";
import { FinancialPrivacyProvider } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { getServerFinancialValuesHidden } from "@/lib/financial-privacy/server";
import "../styles/globals.css";

// Servidas do repo: next/font/google baixa as fontes no build, e o Turbopack falha
// quando o Google responde URLs com "&" (vercel/next.js#99114).
const funnelDisplay = localFont({
  src: "../fonts/funnel-display.woff2",
  weight: "300 800",
  variable: "--font-funnel-display",
  display: "swap",
});

const onest = localFont({
  src: "../fonts/onest.woff2",
  weight: "100 900",
  variable: "--font-onest",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: "../fonts/jetbrains-mono.woff2",
  weight: "100 800",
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
    >
      <head>
        <FinancialPrivacyInlineScript />
      </head>
      <body className="font-body bg-bg text-ink-soft antialiased">
        <FinancialPrivacyProvider initialHidden={initialHidden}>
          {children}
        </FinancialPrivacyProvider>
      </body>
    </html>
  );
}
