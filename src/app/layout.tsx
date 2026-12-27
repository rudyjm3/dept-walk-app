import type { Metadata, Viewport } from "next";
import { NavBar } from "@/components/NavBar";
import { OfflineSync } from "@/components/OfflineSync";
import { Toast } from "@/components/Toast";
import { configured } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  title: "Department Walk",
  description: "Walk the aisles and track what needs work.",
  appleWebApp: { capable: true, title: "Dept Walk" },
};

export const viewport: Viewport = { themeColor: "#0f5f52" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <Toast />
        {configured && <OfflineSync />}
        {configured ? children : (
          <main className="page">
            <h1>Almost ready</h1>
            <p>Add your Supabase URL and publishable key to <code>.env.local</code>, then restart. The README has the steps.</p>
          </main>
        )}
        {configured && <NavBar />}
      </body>
    </html>
  );
}
