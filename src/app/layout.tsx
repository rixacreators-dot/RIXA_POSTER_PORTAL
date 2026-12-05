import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { Toaster } from "sonner";
import { FONT_FAMILIES } from "@/modules/poster-engine/catalog";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const display = Space_Grotesk({ variable: "--font-display", subsets: ["latin"], weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "Campus Canvas AI", template: "%s · Campus Canvas AI" },
  description: "Every Achievement Deserves a Unique Design. AI-powered university appreciation posters by RIXA AI STUDIO.",
  applicationName: "Campus Canvas AI",
};

export const viewport: Viewport = { themeColor: "#0a1438", width: "device-width", initialScale: 1 };

/** Poster typefaces are loaded from Google Fonts so the canvas renderer can draw them. */
const posterFontsHref = `https://fonts.googleapis.com/css2?${FONT_FAMILIES.map((f) => `family=${f}`).join("&")}&display=swap`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable} h-full`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={posterFontsHref} />
      </head>
      <body className="min-h-full">
        {children}
        <Toaster richColors position="top-right" closeButton />
      </body>
    </html>
  );
}
