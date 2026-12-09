import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Suspense } from "react";
import { NavLinks, NavLinksFallback } from "@/components/NavLinks";
import { ThemeToggle } from "@/components/ThemeToggle";

// Runs before paint so the saved theme applies without a flash of the wrong colours.
const themeInit = `(function(){try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark"||t==="grey"){document.documentElement.dataset.theme=t;}}catch(e){}})();`;

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Trade Journal",
  description: "Personal backtest and trade journal",
  appleWebApp: { capable: true, title: "Trade Journal", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1014" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="min-h-full flex flex-col">
        <header className="sticky top-0 z-20 border-b border-border bg-card/90 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:py-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />
              <span className="truncate text-sm font-semibold tracking-tight max-[480px]:hidden">Trade Journal</span>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <Suspense fallback={<NavLinksFallback />}>
                <NavLinks />
              </Suspense>
              <ThemeToggle />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-4 pb-10 sm:py-6">{children}</main>
      </body>
    </html>
  );
}
