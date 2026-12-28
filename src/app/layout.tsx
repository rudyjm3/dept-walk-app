import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { NavBar } from "@/components/NavBar";
import { OfflineSync } from "@/components/OfflineSync";
import { Toast } from "@/components/Toast";
import { configured } from "@/lib/env";
import "./globals.css";

// Kept in the project so building and running never depend on a font service.
const barlow = localFont({
  variable: "--font-barlow",
  src: [
    { path: "./fonts/barlow-latin-400-normal.woff2", weight: "400" },
    { path: "./fonts/barlow-latin-500-normal.woff2", weight: "500" },
    { path: "./fonts/barlow-latin-600-normal.woff2", weight: "600" },
    { path: "./fonts/barlow-latin-700-normal.woff2", weight: "700" },
  ],
});
const condensed = localFont({
  variable: "--font-barlow-condensed",
  src: [
    { path: "./fonts/barlow-condensed-latin-600-normal.woff2", weight: "600" },
    { path: "./fonts/barlow-condensed-latin-700-normal.woff2", weight: "700" },
  ],
});

export const metadata: Metadata = {
  title: "Department Walk",
  description: "Walk the aisles and track what needs work.",
  appleWebApp: { capable: true, title: "Dept Walk" },
};

export const viewport: Viewport = { themeColor: "#12283d" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${barlow.variable} ${condensed.variable}`}>
      <body>
        <Toast />
        {configured && <OfflineSync />}
        {configured ? children : (
          <main className="page py-5">
            <h1>Almost ready</h1>
            <p>Add your Supabase URL and publishable key to <code>.env.local</code>, then restart. The README has the steps.</p>
          </main>
        )}
        {configured && <NavBar />}
      </body>
    </html>
  );
}
