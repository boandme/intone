import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { TransportProvider } from "@/components/Transport";
import "./globals.css";

const lexend = localFont({ src: "./fonts/lexend.woff2", weight: "100 900", variable: "--font-lexend", display: "swap" });

const TITLE = "Intone: sing the words back";
const DESCRIPTION = "A home practice studio for Melodic Intonation Therapy. Type the phrases that matter, hear them as two-note songs, sing and tap along, and see your voice drawn over the melody.";
// absolute links for link previews (chat apps and email show the title, the description and a picture of the landing page)
export const metadata: Metadata = {
  metadataBase: new URL("https://boandme.github.io/intone/"),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, type: "website", url: "./", images: [{ url: "og.png", width: 1200, height: 630, alt: "The Intone home page" }] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["og.png"] },
};
export const viewport: Viewport = { themeColor: "#a3195b", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={lexend.variable}>
      <body className="min-h-screen flex flex-col">
        <a href="#main" className="sr-only bg-white px-4 py-2 font-semibold focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50">Skip to content</a>
        <TransportProvider>
          <main id="main" className="flex-1">{children}</main>
          <footer className="no-print bg-white">
            <div className="mx-auto max-w-6xl border-t-[3px] border-ink px-4 py-6 space-y-1 text-[15px] text-muted">
              <p><strong className="text-ink">Educational practice prototype, not a medical device and not medical advice.</strong> Intone supports practice between sessions; it does not diagnose, treat or replace a speech-language pathologist.</p>
              <p>Your voice is analyzed on this device and never uploaded. Practice history stays in this browser.</p>
            </div>
          </footer>
        </TransportProvider>
      </body>
    </html>
  );
}
