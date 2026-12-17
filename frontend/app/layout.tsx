import type { Metadata, Viewport } from "next";
import { Geist_Mono, Manrope, Young_Serif } from "next/font/google";
import "./globals.css";
import SiteChrome from "@/components/SiteChrome";
import CookieConsent from "@/components/cookies/CookieConsent";
import ChatWidget from "@/components/chatbot/ChatWidget";
import HideOnAdmin from "@/components/common/HideOnAdmin";
import { APP_NAME } from "@/lib/config";
import { SITE_URL } from "@/lib/site";

/** Single brand family — weights used site-wide. */
const brand = Manrope({
  subsets: ["latin"],
  variable: "--font-brand",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

/** Display serif used only for editorial section headings (e.g. creators timeline). */
const serif = Young_Serif({
  subsets: ["latin"],
  variable: "--font-serif",
  weight: "400",
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#01306f",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description:
    "Find opportunities. Grow your career. Earn on verified clicks and registrations with Upclift.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/images/upclift-icon.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/images/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${brand.variable} ${serif.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-body antialiased">
        <SiteChrome>{children}</SiteChrome>
        <HideOnAdmin>
          <ChatWidget />
          <CookieConsent />
        </HideOnAdmin>
      </body>
    </html>
  );
}
